"""
crowd_agent_api.py
~~~~~~~~~~~~~~~~~~
Thin stdin → stdout JSON wrapper around CrowdAgent.
Called by the Next.js API route via child_process.spawn.

Protocol  (identical to route_agent_api.py)
-------------------------------------------
  stdin:  JSON object matching CrowdAgentInput fields
  stdout: JSON object — { station_id, platforms: { PX: {...} }, summary, errors }
  stderr: error messages only
  exit 0: success  |  exit 1: failure (error written to stderr)

Input JSON shape
----------------
{
  "station_id": "NDLS",
  "platforms": [
    { "id": "P1", "people_count": 95, "capacity": 200, "status": "open" },
    ...
  ]
}

Output JSON shape
-----------------
{
  "station_id": "NDLS",
  "summary": "[CrowdAgent v1.0.0] Station: NDLS | ...",
  "platforms": {
    "P1": { "people_count": 95, "capacity": 200, "density": 0.475, "level": "MODERATE", "status": "open" }
  },
  "errors": []
}
"""

from __future__ import annotations

import json
import sys
import os

# Ensure this module's directory is on the path so crowd_agent imports cleanly
# regardless of where the process is launched from.
sys.path.insert(0, os.path.dirname(__file__))

from crowd_agent import CrowdAgent, CrowdAgentInput, CrowdPlatformInput


def _parse_input(raw: dict) -> CrowdAgentInput:
    platforms = [
        CrowdPlatformInput(
            id=p["id"],
            people_count=p["people_count"],
            capacity=p["capacity"],
            status=p["status"],
        )
        for p in raw["platforms"]
    ]
    return CrowdAgentInput(
        station_id=raw["station_id"],
        platforms=platforms,
    )


def _serialize_output(output) -> dict:
    return {
        "station_id": output.station_id,
        "summary":    output.summary,
        "platforms": {
            pid: {
                "people_count": p.people_count,
                "capacity":     p.capacity,
                "density":      p.density,
                "level":        p.level,
                "status":       p.status,
            }
            for pid, p in output.platforms.items()
        },
        "errors": output.errors,
    }


def main() -> None:
    try:
        raw_input = sys.stdin.read()
        data      = json.loads(raw_input)
        agent_input = _parse_input(data)
        agent       = CrowdAgent()
        output      = agent.run(agent_input)
        print(json.dumps(_serialize_output(output)))
    except Exception as exc:  # noqa: BLE001
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
