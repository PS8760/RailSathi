"""
test_crowd_route_integration.py
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
Integration tests: CrowdAgent output fed directly into RouteAgent.

These tests exercise the complete chain:
    CrowdAgent.run()  →  crowd_data dict  →  RouteAgent.run()

Coverage
--------
  crowd output format       – shape, types, all required keys present
  density calculation       – CrowdAgent computes correct values fed to Route
  prediction logic          – predictor is invoked when crowd_data supplied
  route agent integration   – assignments carry confidence + recommendation_reasons
                            – rule override recorded
                            – existing scoring intact
  stdin/stdout round-trip   – crowd_agent_api subprocess produces valid JSON

Run:
    cd agents/crowd
    pytest test_crowd_route_integration.py -v
    pytest test_crowd_route_integration.py -v --cov=. --cov-report=term-missing
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import pytest

# Resolve imports regardless of cwd
_CROWD_DIR = os.path.dirname(__file__)
_ROUTE_DIR = os.path.join(_CROWD_DIR, "..", "route")
sys.path.insert(0, _CROWD_DIR)
sys.path.insert(0, _ROUTE_DIR)

from crowd_agent import (
    CrowdAgent,
    CrowdAgentInput,
    CrowdPlatformInput,
    compute_density,
    classify_level,
)
from crowd_agent_api import _parse_input as crowd_parse, _serialize_output as crowd_serialize

from route_agent import RouteAgent, RouteAgentInput
from optimizer import PlatformInfo, TrainInfo


# ===========================================================================
# Helpers
# ===========================================================================

def _make_crowd_output(platforms: list[PlatformInfo]) -> dict[str, dict]:
    """
    Run the CrowdAgent on a list of PlatformInfo objects and return the
    crowd_data dict that RouteAgent.run() expects.
    """
    crowd_inp = CrowdAgentInput(
        station_id="TEST",
        platforms=[
            CrowdPlatformInput(
                id=p.id,
                people_count=p.crowd,
                capacity=p.capacity,
                status=p.status,
            )
            for p in platforms
        ],
    )
    crowd_out = CrowdAgent().run(crowd_inp)
    return {
        pid: {
            "people_count": pr.people_count,
            "capacity":     pr.capacity,
            "density":      pr.density,
            "level":        pr.level,
            "status":       pr.status,
        }
        for pid, pr in crowd_out.platforms.items()
    }


def _make_route_input(
    platforms: list[PlatformInfo],
    trains: list[TrainInfo],
    connectors: dict | None = None,
    crowd_data: dict | None = None,
) -> RouteAgentInput:
    return RouteAgentInput(
        station_id="TEST",
        platforms=platforms,
        connectors=connectors or {},
        trains=trains,
        crowd_data=crowd_data,
    )


# ===========================================================================
# 1. Crowd Agent output format
# ===========================================================================

class TestCrowdOutputFormat:
    """
    Verify the crowd_data dict produced by CrowdAgent has exactly the shape
    that RouteAgent.run() expects.
    """

    def test_output_is_dict(self):
        platforms = [PlatformInfo("P1", 100, 200, "open", 400, "main")]
        result = _make_crowd_output(platforms)
        assert isinstance(result, dict)

    def test_keys_are_platform_ids(self):
        platforms = [
            PlatformInfo("P1", 100, 200, "open", 400, "main"),
            PlatformInfo("P2", 50,  200, "open", 400, "main"),
        ]
        result = _make_crowd_output(platforms)
        assert set(result.keys()) == {"P1", "P2"}

    def test_each_value_has_people_count(self):
        platforms = [PlatformInfo("P1", 80, 200, "open", 400, "main")]
        result = _make_crowd_output(platforms)
        assert "people_count" in result["P1"]

    def test_each_value_has_capacity(self):
        platforms = [PlatformInfo("P1", 80, 200, "open", 400, "main")]
        result = _make_crowd_output(platforms)
        assert "capacity" in result["P1"]

    def test_each_value_has_density(self):
        platforms = [PlatformInfo("P1", 80, 200, "open", 400, "main")]
        result = _make_crowd_output(platforms)
        assert "density" in result["P1"]

    def test_each_value_has_level(self):
        platforms = [PlatformInfo("P1", 80, 200, "open", 400, "main")]
        result = _make_crowd_output(platforms)
        assert "level" in result["P1"]

    def test_each_value_has_status(self):
        platforms = [PlatformInfo("P1", 80, 200, "open", 400, "main")]
        result = _make_crowd_output(platforms)
        assert "status" in result["P1"]

    def test_people_count_value_correct(self):
        platforms = [PlatformInfo("P1", 80, 200, "open", 400, "main")]
        result = _make_crowd_output(platforms)
        assert result["P1"]["people_count"] == 80

    def test_capacity_value_correct(self):
        platforms = [PlatformInfo("P1", 80, 200, "open", 400, "main")]
        result = _make_crowd_output(platforms)
        assert result["P1"]["capacity"] == 200

    def test_density_value_correct(self):
        platforms = [PlatformInfo("P1", 100, 200, "open", 400, "main")]
        result = _make_crowd_output(platforms)
        assert result["P1"]["density"] == pytest.approx(0.5)

    def test_level_valid_value(self):
        platforms = [PlatformInfo("P1", 80, 200, "open", 400, "main")]
        result = _make_crowd_output(platforms)
        assert result["P1"]["level"] in ("LOW", "MODERATE", "HIGH", "CRITICAL", "UNAVAILABLE")

    def test_unavailable_platforms_included(self):
        platforms = [
            PlatformInfo("P1", 10, 200, "open",        400, "main"),
            PlatformInfo("P2", 0,  200, "maintenance", 400, "main"),
            PlatformInfo("P3", 0,  100, "closed",      200, "goods"),
        ]
        result = _make_crowd_output(platforms)
        assert "P2" in result
        assert "P3" in result
        assert result["P2"]["level"] == "UNAVAILABLE"
        assert result["P3"]["level"] == "UNAVAILABLE"

    def test_output_is_json_serializable(self):
        platforms = [PlatformInfo("P1", 80, 200, "open", 400, "main")]
        result = _make_crowd_output(platforms)
        serialized = json.dumps(result)
        assert len(serialized) > 0


# ===========================================================================
# 2. Density calculation — Crowd Agent values fed into Route Agent
# ===========================================================================

class TestDensityCalculation:
    """CrowdAgent.compute_density is called correctly and flows into crowd_data."""

    def test_density_matches_compute_density(self):
        crowd = 120
        cap   = 300
        platforms = [PlatformInfo("P1", crowd, cap, "open", 400, "main")]
        result = _make_crowd_output(platforms)
        assert result["P1"]["density"] == pytest.approx(compute_density(crowd, cap))

    def test_density_zero_for_empty_platform(self):
        platforms = [PlatformInfo("P1", 0, 200, "open", 400, "main")]
        result = _make_crowd_output(platforms)
        assert result["P1"]["density"] == pytest.approx(0.0)

    def test_density_one_for_full_platform(self):
        platforms = [PlatformInfo("P1", 200, 200, "open", 400, "main")]
        result = _make_crowd_output(platforms)
        assert result["P1"]["density"] == pytest.approx(1.0)

    def test_classify_level_matches_crowd_agent(self):
        crowd = 185
        cap   = 200
        platforms = [PlatformInfo("P1", crowd, cap, "open", 400, "main")]
        result = _make_crowd_output(platforms)
        density = compute_density(crowd, cap)
        expected_level = classify_level(density, "open")
        assert result["P1"]["level"] == expected_level

    def test_three_platforms_independent_densities(self):
        platforms = [
            PlatformInfo("P1", 20,  200, "open", 400, "main"),
            PlatformInfo("P2", 100, 200, "open", 400, "main"),
            PlatformInfo("P3", 180, 200, "open", 400, "main"),
        ]
        result = _make_crowd_output(platforms)
        assert result["P1"]["density"] < result["P2"]["density"] < result["P3"]["density"]


# ===========================================================================
# 3. Prediction logic — predictor invoked via crowd_data
# ===========================================================================

class TestPredictionLogic:
    """When crowd_data is passed to RouteAgent, the predictor runs."""

    def test_crowd_data_triggers_rule_override(self):
        platforms = [PlatformInfo("P1", 50, 200, "open", 400, "main")]
        trains    = [TrainInfo("T1", "express", 300, 200, 5)]
        crowd_data = _make_crowd_output(platforms)
        output = RouteAgent().run(_make_route_input(platforms, trains, crowd_data=crowd_data))
        assert any("crowd_agent" in r for r in output.rule_overrides)

    def test_prediction_confidence_in_range(self):
        platforms = [PlatformInfo("P1", 50, 200, "open", 400, "main")]
        trains    = [TrainInfo("T1", "express", 300, 200, 5)]
        crowd_data = _make_crowd_output(platforms)
        output = RouteAgent().run(_make_route_input(platforms, trains, crowd_data=crowd_data))
        for a in output.assignments:
            assert 0.0 <= a.confidence <= 1.0

    def test_high_density_platform_lowers_confidence(self):
        # P1 nearly full — predictor reduces confidence
        platforms = [PlatformInfo("P1", 170, 200, "open", 400, "main")]
        trains    = [TrainInfo("T1", "express", 300, 100, 5)]
        crowd_data = _make_crowd_output(platforms)
        output = RouteAgent().run(_make_route_input(platforms, trains, crowd_data=crowd_data))
        if output.assignments:
            assert output.assignments[0].confidence < 1.0

    def test_low_density_platform_full_confidence(self):
        platforms = [PlatformInfo("P1", 10, 200, "open", 400, "main")]
        trains    = [TrainInfo("T1", "express", 300, 50, 5)]
        crowd_data = _make_crowd_output(platforms)
        output = RouteAgent().run(_make_route_input(platforms, trains, crowd_data=crowd_data))
        if output.assignments:
            assert output.assignments[0].confidence == pytest.approx(1.0)

    def test_recommendation_reasons_from_predictor(self):
        platforms = [PlatformInfo("P1", 50, 200, "open", 400, "main")]
        trains    = [TrainInfo("T1", "express", 300, 200, 5)]
        crowd_data = _make_crowd_output(platforms)
        output = RouteAgent().run(_make_route_input(platforms, trains, crowd_data=crowd_data))
        for a in output.assignments:
            assert len(a.recommendation_reasons) > 0
            assert any(isinstance(r, str) for r in a.recommendation_reasons)

    def test_organic_growth_mentioned_in_reasons(self):
        platforms = [PlatformInfo("P1", 50, 200, "open", 400, "main")]
        trains    = [TrainInfo("T1", "express", 300, 0, 5)]
        crowd_data = _make_crowd_output(platforms)
        output = RouteAgent().run(_make_route_input(platforms, trains, crowd_data=crowd_data))
        reasons_text = " ".join(
            r for a in output.assignments for r in a.recommendation_reasons
        ).lower()
        assert "organic" in reasons_text

    def test_no_crowd_data_still_works(self):
        platforms = [PlatformInfo("P1", 50, 200, "open", 400, "main")]
        trains    = [TrainInfo("T1", "express", 300, 200, 5)]
        output = RouteAgent().run(_make_route_input(platforms, trains, crowd_data=None))
        assert output.success is True
        assert len(output.assignments) == 1

    def test_no_crowd_data_confidence_is_one(self):
        platforms = [PlatformInfo("P1", 50, 200, "open", 400, "main")]
        trains    = [TrainInfo("T1", "express", 300, 200, 5)]
        output = RouteAgent().run(_make_route_input(platforms, trains, crowd_data=None))
        assert output.assignments[0].confidence == pytest.approx(1.0)

    def test_no_crowd_data_fallback_reason(self):
        platforms = [PlatformInfo("P1", 50, 200, "open", 400, "main")]
        trains    = [TrainInfo("T1", "express", 300, 200, 5)]
        output = RouteAgent().run(_make_route_input(platforms, trains, crowd_data=None))
        reasons = " ".join(output.assignments[0].recommendation_reasons).lower()
        assert "static" in reasons or "no crowd" in reasons


# ===========================================================================
# 4. Route Agent integration — full pipeline
# ===========================================================================

class TestRouteAgentIntegration:

    def test_success_flag_with_crowd_data(self):
        platforms  = [PlatformInfo("P1", 50, 200, "open", 400, "main")]
        trains     = [TrainInfo("T1", "express", 300, 200, 5)]
        crowd_data = _make_crowd_output(platforms)
        output     = RouteAgent().run(_make_route_input(platforms, trains, crowd_data=crowd_data))
        assert output.success is True

    def test_assignment_placed_with_crowd_data(self):
        platforms  = [PlatformInfo("P1", 50, 200, "open", 400, "main")]
        trains     = [TrainInfo("T1", "express", 300, 200, 5)]
        crowd_data = _make_crowd_output(platforms)
        output     = RouteAgent().run(_make_route_input(platforms, trains, crowd_data=crowd_data))
        assert len(output.assignments) == 1

    def test_prefers_less_crowded_based_on_crowd_output(self):
        platforms = [
            PlatformInfo("P1", 180, 200, "open", 400, "main"),   # crowded
            PlatformInfo("P2", 20,  200, "open", 400, "main"),   # sparse
        ]
        trains     = [TrainInfo("T1", "express", 300, 200, 5)]
        crowd_data = _make_crowd_output(platforms)
        output     = RouteAgent().run(_make_route_input(platforms, trains, crowd_data=crowd_data))
        assert output.assignments[0].platform_id == "P2"

    def test_closed_platform_excluded_even_with_crowd_data(self):
        platforms = [
            PlatformInfo("P1", 0,  200, "closed", 400, "main"),
            PlatformInfo("P2", 10, 200, "open",   400, "main"),
        ]
        trains     = [TrainInfo("T1", "express", 300, 100, 5)]
        crowd_data = _make_crowd_output(platforms)
        output     = RouteAgent().run(_make_route_input(platforms, trains, crowd_data=crowd_data))
        assert output.assignments[0].platform_id == "P2"

    def test_no_double_assignment_with_crowd_data(self):
        platforms = [
            PlatformInfo("P1", 10, 200, "open", 400, "main"),
            PlatformInfo("P2", 15, 200, "open", 400, "main"),
        ]
        trains = [
            TrainInfo("T1", "express", 300, 200, 3),
            TrainInfo("T2", "express", 300, 200, 5),
        ]
        crowd_data = _make_crowd_output(platforms)
        output     = RouteAgent().run(_make_route_input(platforms, trains, crowd_data=crowd_data))
        assigned = [a.platform_id for a in output.assignments]
        assert len(set(assigned)) == len(assigned)

    def test_assignments_have_confidence_field(self):
        platforms  = [PlatformInfo("P1", 50, 200, "open", 400, "main")]
        trains     = [TrainInfo("T1", "express", 300, 200, 5)]
        crowd_data = _make_crowd_output(platforms)
        output     = RouteAgent().run(_make_route_input(platforms, trains, crowd_data=crowd_data))
        for a in output.assignments:
            assert hasattr(a, "confidence")

    def test_assignments_have_recommendation_reasons_field(self):
        platforms  = [PlatformInfo("P1", 50, 200, "open", 400, "main")]
        trains     = [TrainInfo("T1", "express", 300, 200, 5)]
        crowd_data = _make_crowd_output(platforms)
        output     = RouteAgent().run(_make_route_input(platforms, trains, crowd_data=crowd_data))
        for a in output.assignments:
            assert hasattr(a, "recommendation_reasons")
            assert isinstance(a.recommendation_reasons, list)

    def test_congestion_alerts_still_emitted(self):
        platforms = [
            PlatformInfo("P1", 185, 200, "open", 400, "main"),
            PlatformInfo("P2", 10,  200, "open", 400, "main"),
        ]
        crowd_data = _make_crowd_output(platforms)
        output = RouteAgent().run(_make_route_input(platforms, [], crowd_data=crowd_data))
        assert any(a.level == "CRITICAL" for a in output.congestion_alerts)

    def test_path_recommendations_still_built(self):
        connectors = {"P1": ["P2"], "P2": ["P1"]}
        platforms  = [
            PlatformInfo("P1", 185, 200, "open", 400, "main"),
            PlatformInfo("P2", 10,  200, "open", 400, "main"),
        ]
        crowd_data = _make_crowd_output(platforms)
        output = RouteAgent().run(
            _make_route_input(platforms, [], connectors=connectors, crowd_data=crowd_data)
        )
        assert len(output.path_recommendations) >= 1

    def test_three_station_full_pipeline(self):
        """Simulate NDLS-like setup end to end."""
        platforms = [
            PlatformInfo("P1", 95,  200, "open",        400, "main"),
            PlatformInfo("P2", 50,  200, "open",        400, "main"),
            PlatformInfo("P3", 20,  200, "open",        350, "suburban"),
            PlatformInfo("P4", 80,  150, "open",        300, "suburban"),
            PlatformInfo("P5", 10,  150, "maintenance", 300, "suburban"),
            PlatformInfo("P6", 0,   100, "closed",      200, "goods"),
        ]
        connectors = {
            "P1": ["P2", "P3"],
            "P2": ["P1", "P3", "P4"],
            "P3": ["P2", "P4"],
            "P4": ["P2", "P3", "P5"],
            "P5": ["P4"],
            "P6": [],
        }
        trains = [
            TrainInfo("TR001", "express",  420, 1200, 5),
            TrainInfo("TR002", "express",  300, 800,  12),
            TrainInfo("TR004", "express",  380, 1000, 25),
        ]
        crowd_data = _make_crowd_output(platforms)
        output     = RouteAgent().run(
            _make_route_input(platforms, trains, connectors=connectors, crowd_data=crowd_data)
        )
        assert output.success is True
        assert len(output.assignments) == 3
        for a in output.assignments:
            assert 0.0 <= a.confidence <= 1.0
            assert len(a.recommendation_reasons) > 0
        assert any("crowd_agent" in r for r in output.rule_overrides)


# ===========================================================================
# 5. stdin/stdout round-trip — crowd_agent_api subprocess
# ===========================================================================

class TestCrowdAgentApiSubprocess:
    """
    Verify crowd_agent_api.py correctly handles stdin→stdout JSON communication
    by calling it as a subprocess (same as Next.js does).
    """

    _SCRIPT = os.path.join(_CROWD_DIR, "crowd_agent_api.py")
    _PYTHON = sys.executable

    def _run(self, payload: dict) -> dict:
        proc = subprocess.run(
            [self._PYTHON, self._SCRIPT],
            input=json.dumps(payload),
            capture_output=True,
            text=True,
            timeout=15,
        )
        assert proc.returncode == 0, f"stderr: {proc.stderr}"
        return json.loads(proc.stdout)

    def test_exit_zero_on_valid_input(self):
        payload = {
            "station_id": "TEST",
            "platforms": [
                {"id": "P1", "people_count": 50, "capacity": 200, "status": "open"},
            ],
        }
        proc = subprocess.run(
            [self._PYTHON, self._SCRIPT],
            input=json.dumps(payload),
            capture_output=True,
            text=True,
            timeout=15,
        )
        assert proc.returncode == 0

    def test_exit_nonzero_on_invalid_json(self):
        proc = subprocess.run(
            [self._PYTHON, self._SCRIPT],
            input="not valid json",
            capture_output=True,
            text=True,
            timeout=15,
        )
        assert proc.returncode != 0

    def test_output_has_station_id(self):
        result = self._run({
            "station_id": "HWH",
            "platforms": [{"id": "P1", "people_count": 70, "capacity": 250, "status": "open"}],
        })
        assert result["station_id"] == "HWH"

    def test_output_has_platforms_key(self):
        result = self._run({
            "station_id": "TEST",
            "platforms": [{"id": "P1", "people_count": 50, "capacity": 200, "status": "open"}],
        })
        assert "platforms" in result

    def test_output_has_summary_key(self):
        result = self._run({
            "station_id": "TEST",
            "platforms": [{"id": "P1", "people_count": 50, "capacity": 200, "status": "open"}],
        })
        assert "summary" in result

    def test_output_has_errors_key(self):
        result = self._run({
            "station_id": "TEST",
            "platforms": [{"id": "P1", "people_count": 50, "capacity": 200, "status": "open"}],
        })
        assert "errors" in result

    def test_density_correct_in_subprocess_output(self):
        result = self._run({
            "station_id": "TEST",
            "platforms": [{"id": "P1", "people_count": 100, "capacity": 200, "status": "open"}],
        })
        assert result["platforms"]["P1"]["density"] == pytest.approx(0.5)

    def test_level_correct_in_subprocess_output(self):
        result = self._run({
            "station_id": "TEST",
            "platforms": [{"id": "P1", "people_count": 185, "capacity": 200, "status": "open"}],
        })
        assert result["platforms"]["P1"]["level"] == "CRITICAL"

    def test_multiple_platforms_in_subprocess(self):
        result = self._run({
            "station_id": "TEST",
            "platforms": [
                {"id": "P1", "people_count": 10,  "capacity": 200, "status": "open"},
                {"id": "P2", "people_count": 150, "capacity": 200, "status": "open"},
                {"id": "P3", "people_count": 0,   "capacity": 100, "status": "closed"},
            ],
        })
        assert set(result["platforms"].keys()) == {"P1", "P2", "P3"}

    def test_errors_empty_on_valid_input(self):
        result = self._run({
            "station_id": "TEST",
            "platforms": [{"id": "P1", "people_count": 50, "capacity": 200, "status": "open"}],
        })
        assert result["errors"] == []

    def test_output_is_valid_json(self):
        payload = {
            "station_id": "TEST",
            "platforms": [{"id": "P1", "people_count": 50, "capacity": 200, "status": "open"}],
        }
        proc = subprocess.run(
            [self._PYTHON, self._SCRIPT],
            input=json.dumps(payload),
            capture_output=True,
            text=True,
            timeout=15,
        )
        # Must not raise
        parsed = json.loads(proc.stdout)
        assert isinstance(parsed, dict)
