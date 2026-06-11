"""
route_agent_api.py
~~~~~~~~~~~~~~~~~~
Thin stdin → stdout JSON wrapper around RouteAgent.
Called by the Next.js API route via child_process.spawn.

Protocol
--------
  stdin:  JSON object matching RouteAgentInput fields
  stdout: JSON object matching RouteAgentOutput fields (snake_case)
  stderr: error messages only
  exit 0: success  |  exit 1: failure (error written to stderr)
"""

from __future__ import annotations

import json
import sys

from optimizer import PlatformInfo, TrainInfo
from route_agent import RouteAgent, RouteAgentInput


def _parse_input(raw: dict) -> RouteAgentInput:
    platforms = [
        PlatformInfo(
            id=p["id"],
            crowd=p["crowd"],
            capacity=p["capacity"],
            status=p["status"],
            length_m=p["length_m"],
            type=p["type"],
        )
        for p in raw["platforms"]
    ]
    trains = [
        TrainInfo(
            id=t["id"],
            type=t["type"],
            length_m=t["length_m"],
            passengers=t["passengers"],
            arrival_eta_min=t["arrival_eta_min"],
            assigned_platform=t.get("assigned_platform"),
            status=t.get("status", "scheduled"),
        )
        for t in raw.get("trains", [])
    ]
    return RouteAgentInput(
        station_id=raw["station_id"],
        platforms=platforms,
        connectors=raw.get("connectors", {}),
        trains=trains,
        # crowd_data is the Crowd Agent output: { "P1": { density, capacity, ... } }
        crowd_data=raw.get("crowd_data") or None,
    )


def _serialize_output(output) -> dict:
    return {
        "station_id":          output.station_id,
        "summary":             output.summary,
        "assignments": [
            {
                "train_id":               a.train_id,
                "platform_id":            a.platform_id,
                "score":                  a.score,
                "reasons":                a.reasons,
                "is_fallback":            a.is_fallback,
                "confidence":             a.confidence,
                "recommendation_reasons": a.recommendation_reasons,
            }
            for a in output.assignments
        ],
        "congestion_alerts": [
            {
                "platform_id": al.platform_id,
                "density":     al.density,
                "level":       al.level,
                "crowd":       al.crowd,
                "capacity":    al.capacity,
                "message":     al.message,
            }
            for al in output.congestion_alerts
        ],
        "path_recommendations": [
            {
                "from_platform":        pr.from_platform,
                "to_platform":          pr.to_platform,
                "path":                 pr.path,
                "max_density_on_path":  pr.max_density_on_path,
                "hops":                 pr.hops,
            }
            for pr in output.path_recommendations
        ],
        "unassigned_trains": output.unassigned_trains,
        "rule_overrides":    output.rule_overrides,
        "errors":            output.errors,
    }


def main() -> None:
    try:
        raw_input = sys.stdin.read()
        data = json.loads(raw_input)
        agent_input = _parse_input(data)
        agent = RouteAgent()
        output = agent.run(agent_input)
        print(json.dumps(_serialize_output(output)))
    except Exception as exc:  # noqa: BLE001
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
