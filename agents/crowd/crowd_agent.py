"""
crowd_agent.py
~~~~~~~~~~~~~~
RailSathi Crowd Agent — computes real-time platform density and classifies
crowd levels for every platform in a station.

Architecture (mirrors route_agent.py pattern)
---------------------------------------------
  CrowdAgentInput  →  CrowdAgent.run()
                             │
                   ┌─────────┴──────────┐
                   │                    │
            _compute_density    _classify_level
                   │                    │
            _apply_rules         _build_output
                   └─────────┬──────────┘
                       CrowdAgentOutput

Public surface
--------------
  run(input)     – main entry point, returns CrowdAgentOutput
  CrowdAgent     – class (stateless, reuse freely)
  load_station   – parses station_data.json (same file used by route agent)
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from typing import Optional

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

AGENT_NAME = "CrowdAgent"
VERSION    = "1.0.0"

# Density thresholds — intentionally mirror route_agent.py so both agents
# agree on what WARNING and CRITICAL mean.
DENSITY_LOW      = 0.40   # < 40 %  → LOW
DENSITY_MODERATE = 0.70   # 40–70 % → MODERATE
DENSITY_HIGH     = 0.90   # 70–90 % → HIGH
                           # ≥ 90 %  → CRITICAL

DEFAULT_STATION_DATA_PATH = os.path.join(
    os.path.dirname(__file__), "..", "route", "station_data.json"
)


# ---------------------------------------------------------------------------
# I/O types
# ---------------------------------------------------------------------------

@dataclass
class CrowdPlatformInput:
    """Raw sensor reading for one platform."""
    id: str
    people_count: int
    capacity: int
    status: str      # "open" | "maintenance" | "closed"


@dataclass
class CrowdPlatformResult:
    """Crowd Agent output for one platform."""
    id: str
    people_count: int
    capacity: int
    density: float   # people_count / capacity, rounded to 3 dp
    level: str       # "LOW" | "MODERATE" | "HIGH" | "CRITICAL" | "UNAVAILABLE"
    status: str


@dataclass
class CrowdAgentInput:
    station_id: str
    platforms: list[CrowdPlatformInput]


@dataclass
class CrowdAgentOutput:
    success: bool
    station_id: str
    # keyed by platform id — matches the spec: { "P1": { ... }, "P2": { ... } }
    platforms: dict[str, CrowdPlatformResult]
    summary: str
    errors: list[str] = field(default_factory=list)


# ---------------------------------------------------------------------------
# Pure functions (same style as optimizer.py in route agent)
# ---------------------------------------------------------------------------

def compute_density(people_count: int, capacity: int) -> float:
    """
    Return density = people_count / capacity, rounded to 3 decimal places.
    Returns 1.0 if capacity is 0 or negative (safety guard).
    """
    if capacity <= 0:
        return 1.0
    return round(people_count / capacity, 3)


def classify_level(density: float, status: str) -> str:
    """
    Return a crowd level label.
    Unavailable platforms (maintenance / closed) always return "UNAVAILABLE"
    regardless of their density value.
    """
    if status != "open":
        return "UNAVAILABLE"
    if density >= DENSITY_HIGH:
        return "CRITICAL"
    if density >= DENSITY_MODERATE:
        return "HIGH"
    if density >= DENSITY_LOW:
        return "MODERATE"
    return "LOW"


# ---------------------------------------------------------------------------
# Core agent
# ---------------------------------------------------------------------------

class CrowdAgent:
    """
    Stateless crowd analysis agent.
    Instantiate once, call .run() many times.
    """

    def __init__(self, name: str = AGENT_NAME) -> None:
        self.name = name

    # ------------------------------------------------------------------
    # Public
    # ------------------------------------------------------------------

    def run(self, input_data: CrowdAgentInput) -> CrowdAgentOutput:
        """
        Main entry point.
        Accepts a CrowdAgentInput and returns a fully populated CrowdAgentOutput.
        """
        errors: list[str] = []
        results: dict[str, CrowdPlatformResult] = {}

        for p in input_data.platforms:
            if p.capacity <= 0:
                errors.append(
                    f"Platform {p.id} has invalid capacity ({p.capacity}); skipped."
                )
                continue

            density = compute_density(p.people_count, p.capacity)
            level   = classify_level(density, p.status)

            results[p.id] = CrowdPlatformResult(
                id=p.id,
                people_count=p.people_count,
                capacity=p.capacity,
                density=density,
                level=level,
                status=p.status,
            )

        summary = self._build_summary(input_data.station_id, results)

        return CrowdAgentOutput(
            success=True,
            station_id=input_data.station_id,
            platforms=results,
            summary=summary,
            errors=errors,
        )

    # ------------------------------------------------------------------
    # Private
    # ------------------------------------------------------------------

    @staticmethod
    def _build_summary(
        station_id: str,
        platforms: dict[str, CrowdPlatformResult],
    ) -> str:
        counts: dict[str, int] = {
            "CRITICAL": 0, "HIGH": 0, "MODERATE": 0, "LOW": 0, "UNAVAILABLE": 0,
        }
        for p in platforms.values():
            counts[p.level] = counts.get(p.level, 0) + 1

        parts = [f"[{AGENT_NAME} v{VERSION}] Station: {station_id}"]
        parts.append(f"Platforms analysed: {len(platforms)}")
        if counts["CRITICAL"]:
            parts.append(f"CRITICAL: {counts['CRITICAL']}")
        if counts["HIGH"]:
            parts.append(f"HIGH: {counts['HIGH']}")
        if counts["MODERATE"]:
            parts.append(f"MODERATE: {counts['MODERATE']}")
        if counts["LOW"]:
            parts.append(f"LOW: {counts['LOW']}")
        return " | ".join(parts)


# ---------------------------------------------------------------------------
# Helper — load from station_data.json (same file used by route agent)
# ---------------------------------------------------------------------------

def load_station(
    station_id: str,
    data_path: str = DEFAULT_STATION_DATA_PATH,
) -> Optional[CrowdAgentInput]:
    """
    Parse station_data.json and return a CrowdAgentInput for *station_id*.
    Returns None if the station is not found.
    """
    with open(data_path, "r", encoding="utf-8") as fh:
        data = json.load(fh)

    for station in data["stations"]:
        if station["id"] == station_id:
            platforms = [
                CrowdPlatformInput(
                    id=p["id"],
                    people_count=p["crowd"],
                    capacity=p["capacity"],
                    status=p["status"],
                )
                for p in station["platforms"]
            ]
            return CrowdAgentInput(
                station_id=station_id,
                platforms=platforms,
            )
    return None


# ---------------------------------------------------------------------------
# CLI entry point  (mirrors route_agent.py main())
# ---------------------------------------------------------------------------

def main() -> None:
    import sys

    station_id = sys.argv[1] if len(sys.argv) > 1 else "NDLS"
    agent_input = load_station(station_id)

    if agent_input is None:
        print(f"Station '{station_id}' not found in station_data.json")
        sys.exit(1)

    agent  = CrowdAgent()
    output = agent.run(agent_input)

    print(f"\n{'='*60}")
    print(output.summary)
    print(f"{'='*60}")

    for pid, p in output.platforms.items():
        filled = int(p.density * 20)
        bar    = "█" * filled + "░" * (20 - filled)
        print(f"  {pid}  [{bar}]  {p.density:.0%}  {p.level}")

    if output.errors:
        print("\nErrors:")
        for e in output.errors:
            print(f"  • {e}")


if __name__ == "__main__":
    main()
