"""
route_agent.py
~~~~~~~~~~~~~~
RailSathi Route Agent — the authoritative decision layer for platform
assignment, passenger routing, and congestion management.

Architecture (mirrors safety agent pattern)
-------------------------------------------
  RouteAgentInput  →  RouteAgentState  →  RouteAgent.run()
                                               │
                                     ┌─────────┴──────────┐
                                     │                    │
                               _assess_platforms    _find_paths
                                     │                    │
                               _apply_rules         _build_output
                                     └─────────┬──────────┘
                                        RouteAgentOutput

Public surface
--------------
  run(input)   – main entry point, returns RouteAgentOutput
  RouteAgent   – class (useful when you need to reuse one instance)
  load_station – helper that parses station_data.json
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from typing import Optional

from optimizer import (
    PlatformInfo,
    PlatformScore,
    TrainInfo,
    best_platform,
    find_least_congested_path,
    rank_platforms,
)
from predictor import build_platform_predictions, PredictionResult


# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

AGENT_NAME = "RouteAgent"
VERSION    = "1.0.0"

# Crowd density thresholds
DENSITY_WARNING  = 0.70   # 70 % — flag as congested
DENSITY_CRITICAL = 0.90   # 90 % — flag as critical, trigger reroute advice

# How much free capacity a platform needs before we'll assign a train to it
MIN_AVAILABLE_CAPACITY_RATIO = 0.10

DEFAULT_STATION_DATA_PATH = os.path.join(
    os.path.dirname(__file__), "station_data.json"
)


# ---------------------------------------------------------------------------
# I/O types
# ---------------------------------------------------------------------------

@dataclass
class RouteAgentInput:
    """Everything the agent needs to make routing decisions."""
    station_id: str
    platforms: list[PlatformInfo]
    connectors: dict[str, list[str]]          # adjacency for path finding
    trains: list[TrainInfo]
    # Optional Crowd Agent output — { platform_id: { people_count, capacity, density, ... } }
    # When supplied, the predictor uses live density instead of station_data values.
    crowd_data: Optional[dict[str, dict]] = None
    # Optional: force analysis even if no trains need assignment
    force_analysis: bool = False


@dataclass
class PlatformAssignment:
    train_id: str
    platform_id: str
    score: float
    reasons: list[str]
    is_fallback: bool = False   # True when best pick was unavailable
    confidence: float = 1.0    # from predictor — how certain we are this is the right call
    recommendation_reasons: list[str] = field(default_factory=list)  # explainability


@dataclass
class CongestionAlert:
    platform_id: str
    density: float
    level: str              # "WARNING" | "CRITICAL"
    crowd: int
    capacity: int
    message: str


@dataclass
class PathRecommendation:
    from_platform: str
    to_platform: str
    path: list[str]
    max_density_on_path: float
    hops: int


@dataclass
class RouteAgentOutput:
    success: bool
    station_id: str
    assignments: list[PlatformAssignment]
    congestion_alerts: list[CongestionAlert]
    path_recommendations: list[PathRecommendation]
    unassigned_trains: list[str]               # trains we could NOT place
    summary: str
    rule_overrides: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


# ---------------------------------------------------------------------------
# Rules engine
# ---------------------------------------------------------------------------

def _apply_congestion_rules(
    platforms: list[PlatformInfo],
) -> tuple[list[CongestionAlert], list[str]]:
    """
    Scan platforms and emit CongestionAlerts + rule-override labels.
    Returns (alerts, rule_labels).
    """
    alerts: list[CongestionAlert] = []
    rules: list[str] = []

    for p in platforms:
        if not p.is_available:
            continue
        density = p.density
        if density >= DENSITY_CRITICAL:
            alerts.append(CongestionAlert(
                platform_id=p.id,
                density=round(density, 3),
                level="CRITICAL",
                crowd=p.crowd,
                capacity=p.capacity,
                message=(
                    f"Platform {p.id} is critically overcrowded "
                    f"({p.crowd}/{p.capacity}, {density:.0%}). "
                    "Immediate dispersal required."
                ),
            ))
            rules.append(f"rule:critical_congestion:{p.id}")
        elif density >= DENSITY_WARNING:
            alerts.append(CongestionAlert(
                platform_id=p.id,
                density=round(density, 3),
                level="WARNING",
                crowd=p.crowd,
                capacity=p.capacity,
                message=(
                    f"Platform {p.id} is congested "
                    f"({p.crowd}/{p.capacity}, {density:.0%}). "
                    "Consider diverting passengers."
                ),
            ))
            rules.append(f"rule:warning_congestion:{p.id}")

    return alerts, rules


def _apply_assignment_rules(
    assignment: PlatformAssignment,
    platform: PlatformInfo,
    train: TrainInfo,
    rule_overrides: list[str],
) -> PlatformAssignment:
    """
    Post-process a single assignment: enforce minimum capacity rules,
    flag fallbacks, record rule labels.
    """
    free_ratio = 1.0 - platform.density
    if free_ratio < MIN_AVAILABLE_CAPACITY_RATIO:
        assignment.is_fallback = True
        assignment.reasons.append(
            f"platform {platform.id} has only {free_ratio:.0%} free capacity"
        )
        rule_overrides.append(f"rule:low_capacity_fallback:{platform.id}")

    if not assignment.is_fallback and not any("suitable" in r for r in assignment.reasons):
        rule_overrides.append(f"rule:assignment_override:{assignment.platform_id}")

    return assignment


# ---------------------------------------------------------------------------
# Path recommendation builder
# ---------------------------------------------------------------------------

def _build_path_recommendations(
    platforms: list[PlatformInfo],
    connectors: dict[str, list[str]],
    alerts: list[CongestionAlert],
) -> list[PathRecommendation]:
    """
    For each critically or warning-level congested platform find the
    least-congested neighbouring platform and build a walk-path suggestion.
    """
    recommendations: list[PathRecommendation] = []
    if not alerts:
        return recommendations

    platforms_map = {p.id: p for p in platforms}
    critical_ids = {a.platform_id for a in alerts if a.level == "CRITICAL"}

    # Find the least-dense available platform (the "safe harbour")
    available = [p for p in platforms if p.is_available]
    if not available:
        return recommendations

    safe_harbour = min(available, key=lambda p: p.density)

    for alert in alerts:
        if alert.platform_id == safe_harbour.id:
            continue
        path, max_density = find_least_congested_path(
            connectors,
            platforms_map,
            alert.platform_id,
            safe_harbour.id,
        )
        if path:
            recommendations.append(PathRecommendation(
                from_platform=alert.platform_id,
                to_platform=safe_harbour.id,
                path=path,
                max_density_on_path=max_density,
                hops=len(path) - 1,
            ))

    return recommendations


# ---------------------------------------------------------------------------
# Core agent
# ---------------------------------------------------------------------------

class RouteAgent:
    """
    Stateless routing agent.  Instantiate once, call `.run()` many times.
    """

    def __init__(self, name: str = AGENT_NAME) -> None:
        self.name = name

    # ------------------------------------------------------------------
    # Public
    # ------------------------------------------------------------------

    def run(self, input_data: RouteAgentInput) -> RouteAgentOutput:
        """
        Main entry point.  Accepts a RouteAgentInput and returns a
        fully populated RouteAgentOutput.

        If input_data.crowd_data is provided (Crowd Agent output), the agent:
          1. Extracts live densities from it (overrides station_data values)
          2. Runs the predictor to forecast post-arrival densities
          3. Scores platforms with predicted density instead of current density
          4. Attaches confidence + recommendation_reasons to each assignment
        """
        rule_overrides: list[str] = []
        errors: list[str] = []

        # ── 1. Build predicted densities from Crowd Agent output ──────────────
        # crowd_data shape: { "P1": { "density": 0.47, "capacity": 200, ... }, ... }
        # If absent, predictions fall back to current platform.density values.
        predictions: dict[str, PredictionResult] = {}
        predicted_density_map: dict[str, float] = {}

        if input_data.crowd_data:
            current_densities = {
                pid: d.get("density", 0.0)
                for pid, d in input_data.crowd_data.items()
            }
            capacities = {
                pid: int(d.get("capacity", 1))
                for pid, d in input_data.crowd_data.items()
            }
            # Map each train's passengers to the platform it will arrive at.
            # We don't know the final assignment yet, so we spread each train's
            # load across all platforms proportionally — a conservative estimate.
            total_incoming = sum(
                t.passengers for t in input_data.trains
                if t.assigned_platform is None and t.status in ("scheduled", "delayed")
            )
            open_count = max(
                1,
                sum(1 for p in input_data.platforms if p.is_available),
            )
            avg_incoming = total_incoming // open_count

            incoming_by_platform: dict[str, int] = {
                pid: avg_incoming
                for pid in current_densities
            }

            predictions = build_platform_predictions(
                platform_ids=list(current_densities.keys()),
                current_densities=current_densities,
                capacities=capacities,
                incoming_by_platform=incoming_by_platform,
            )
            predicted_density_map = {
                pid: pr.predicted_density for pid, pr in predictions.items()
            }
            rule_overrides.append("crowd_agent:live_density_applied")

        # ── 2. Congestion assessment (always uses current density) ────────────
        congestion_alerts, congestion_rules = _apply_congestion_rules(
            input_data.platforms
        )
        rule_overrides.extend(congestion_rules)

        # ── 3. Platform assignments ───────────────────────────────────────────
        assignments: list[PlatformAssignment] = []
        unassigned_trains: list[str] = []

        trains_needing_assignment = [
            t for t in input_data.trains
            if t.assigned_platform is None and t.status in ("scheduled", "delayed")
        ]

        claimed: set[str] = set()
        available_platforms = [p for p in input_data.platforms if p.is_available]

        for train in sorted(trains_needing_assignment, key=lambda t: t.arrival_eta_min):
            candidates = [p for p in available_platforms if p.id not in claimed]
            if not candidates:
                unassigned_trains.append(train.id)
                errors.append(f"No available platform for train {train.id}")
                continue

            # Pass predicted densities when available; scorer falls back to
            # current density automatically when the key is absent.
            ranked = rank_platforms(
                candidates,
                train,
                predicted_densities=predicted_density_map if predicted_density_map else None,
            )
            chosen: Optional[PlatformScore] = None
            for candidate in ranked:
                if candidate.score < 9000:
                    chosen = candidate
                    break

            if chosen is None:
                unassigned_trains.append(train.id)
                errors.append(
                    f"All platforms at or above critical threshold for train {train.id}"
                )
                continue

            platform_obj = next(
                (p for p in available_platforms if p.id == chosen.platform_id), None
            )
            if platform_obj is None:
                unassigned_trains.append(train.id)
                continue

            # ── confidence + recommendation_reasons from predictor ────────────
            pred = predictions.get(chosen.platform_id)
            confidence = pred.confidence if pred else 1.0
            rec_reasons: list[str] = list(pred.reasons) if pred else ["no crowd data — using static density"]

            assignment = PlatformAssignment(
                train_id=train.id,
                platform_id=chosen.platform_id,
                score=chosen.score,
                reasons=chosen.reasons,
                confidence=round(confidence, 3),
                recommendation_reasons=rec_reasons,
            )
            assignment = _apply_assignment_rules(
                assignment, platform_obj, train, rule_overrides
            )
            assignments.append(assignment)
            claimed.add(chosen.platform_id)

        # ── 4. Path recommendations ───────────────────────────────────────────
        path_recs = _build_path_recommendations(
            input_data.platforms,
            input_data.connectors,
            congestion_alerts,
        )

        # ── 5. Summary ────────────────────────────────────────────────────────
        summary = self._build_summary(
            input_data.station_id,
            assignments,
            congestion_alerts,
            unassigned_trains,
        )

        return RouteAgentOutput(
            success=True,
            station_id=input_data.station_id,
            assignments=assignments,
            congestion_alerts=congestion_alerts,
            path_recommendations=path_recs,
            unassigned_trains=unassigned_trains,
            summary=summary,
            rule_overrides=rule_overrides,
            errors=errors,
        )

    # ------------------------------------------------------------------
    # Private
    # ------------------------------------------------------------------

    @staticmethod
    def _build_summary(
        station_id: str,
        assignments: list[PlatformAssignment],
        alerts: list[CongestionAlert],
        unassigned: list[str],
    ) -> str:
        parts = [f"[{AGENT_NAME} v{VERSION}] Station: {station_id}"]
        parts.append(f"Assignments: {len(assignments)} train(s) placed")

        critical = [a for a in alerts if a.level == "CRITICAL"]
        warning  = [a for a in alerts if a.level == "WARNING"]
        if critical:
            parts.append(
                f"CRITICAL congestion on platform(s): "
                f"{', '.join(a.platform_id for a in critical)}"
            )
        if warning:
            parts.append(
                f"WARNING congestion on platform(s): "
                f"{', '.join(a.platform_id for a in warning)}"
            )
        if unassigned:
            parts.append(f"Unassigned trains: {', '.join(unassigned)}")
        if not critical and not warning and not unassigned:
            parts.append("All clear — no congestion issues detected.")

        return " | ".join(parts)


# ---------------------------------------------------------------------------
# Helpers — load from JSON
# ---------------------------------------------------------------------------

def _parse_platforms(raw: list[dict]) -> list[PlatformInfo]:
    return [
        PlatformInfo(
            id=p["id"],
            crowd=p["crowd"],
            capacity=p["capacity"],
            status=p["status"],
            length_m=p["length_m"],
            type=p["type"],
        )
        for p in raw
    ]


def _parse_trains(raw: list[dict]) -> list[TrainInfo]:
    return [
        TrainInfo(
            id=t["id"],
            type=t["type"],
            length_m=t["length_m"],
            passengers=t["passengers"],
            arrival_eta_min=t["arrival_eta_min"],
            assigned_platform=t.get("assigned_platform"),
            status=t.get("status", "scheduled"),
        )
        for t in raw
    ]


def load_station(
    station_id: str,
    data_path: str = DEFAULT_STATION_DATA_PATH,
) -> Optional[RouteAgentInput]:
    """
    Parse station_data.json and return a RouteAgentInput for *station_id*.
    Returns None if the station is not found.
    """
    with open(data_path, "r", encoding="utf-8") as fh:
        data = json.load(fh)

    for station in data["stations"]:
        if station["id"] == station_id:
            platforms  = _parse_platforms(station["platforms"])
            connectors = station["connectors"]
            # Only trains that operate from this station
            trains = _parse_trains([
                t for t in data["trains"]
                if t["origin"] == station_id or t["destination"] == station_id
            ])
            return RouteAgentInput(
                station_id=station_id,
                platforms=platforms,
                connectors=connectors,
                trains=trains,
            )
    return None


# ---------------------------------------------------------------------------
# CLI entry point
# ---------------------------------------------------------------------------

def main() -> None:
    import sys

    station_id = sys.argv[1] if len(sys.argv) > 1 else "NDLS"
    agent_input = load_station(station_id)

    if agent_input is None:
        print(f"Station '{station_id}' not found in station_data.json")
        sys.exit(1)

    agent  = RouteAgent()
    output = agent.run(agent_input)

    print(f"\n{'='*60}")
    print(output.summary)
    print(f"{'='*60}")

    if output.assignments:
        print("\nPlatform Assignments:")
        for a in output.assignments:
            flag = " [FALLBACK]" if a.is_fallback else ""
            print(f"  {a.train_id} → {a.platform_id}  (score={a.score}){flag}")
            for r in a.reasons:
                print(f"      • {r}")

    if output.congestion_alerts:
        print("\nCongestion Alerts:")
        for alert in output.congestion_alerts:
            print(f"  [{alert.level}] {alert.message}")

    if output.path_recommendations:
        print("\nPassenger Routing Recommendations:")
        for rec in output.path_recommendations:
            print(
                f"  {rec.from_platform} → {rec.to_platform}  "
                f"via {' → '.join(rec.path)}  "
                f"(max density on path: {rec.max_density_on_path:.0%})"
            )

    if output.unassigned_trains:
        print(f"\nUnassigned trains: {', '.join(output.unassigned_trains)}")

    if output.errors:
        print("\nErrors:")
        for e in output.errors:
            print(f"  • {e}")

    if output.rule_overrides:
        print(f"\nRule overrides applied: {len(output.rule_overrides)}")
        for r in output.rule_overrides:
            print(f"  • {r}")


if __name__ == "__main__":
    main()
