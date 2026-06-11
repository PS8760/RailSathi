"""
test_crowd_agent.py
~~~~~~~~~~~~~~~~~~~
Full test suite for the RailSathi Crowd Agent.

Coverage
--------
crowd_agent  – compute_density, classify_level, CrowdAgent.run(), load_station
crowd_agent_api – _parse_input, _serialize_output

Run:
    cd agents/crowd
    pytest test_crowd_agent.py -v
    pytest test_crowd_agent.py -v --cov=. --cov-report=term-missing
"""

from __future__ import annotations

import json
import os
import sys
import pytest

# Make sure imports resolve whether pytest is run from agents/crowd or repo root
sys.path.insert(0, os.path.dirname(__file__))

from crowd_agent import (
    CrowdAgent,
    CrowdAgentInput,
    CrowdAgentOutput,
    CrowdPlatformInput,
    CrowdPlatformResult,
    compute_density,
    classify_level,
    load_station,
    AGENT_NAME,
    DENSITY_LOW,
    DENSITY_MODERATE,
    DENSITY_HIGH,
)
from crowd_agent_api import _parse_input, _serialize_output


# ===========================================================================
# Fixtures
# ===========================================================================

@pytest.fixture
def station_data_path():
    return os.path.join(
        os.path.dirname(__file__), "..", "route", "station_data.json"
    )


@pytest.fixture
def single_open_platform():
    return CrowdPlatformInput(id="P1", people_count=100, capacity=200, status="open")


@pytest.fixture
def ndls_input():
    return CrowdAgentInput(
        station_id="NDLS",
        platforms=[
            CrowdPlatformInput("P1", people_count=95,  capacity=200, status="open"),
            CrowdPlatformInput("P2", people_count=50,  capacity=200, status="open"),
            CrowdPlatformInput("P3", people_count=20,  capacity=200, status="open"),
            CrowdPlatformInput("P4", people_count=80,  capacity=150, status="open"),
            CrowdPlatformInput("P5", people_count=10,  capacity=150, status="maintenance"),
            CrowdPlatformInput("P6", people_count=0,   capacity=100, status="closed"),
        ],
    )


# ===========================================================================
# compute_density
# ===========================================================================

class TestComputeDensity:
    def test_half_full(self):
        assert compute_density(100, 200) == pytest.approx(0.5)

    def test_empty_platform(self):
        assert compute_density(0, 200) == pytest.approx(0.0)

    def test_full_platform(self):
        assert compute_density(200, 200) == pytest.approx(1.0)

    def test_overcrowded_exceeds_one(self):
        assert compute_density(250, 200) == pytest.approx(1.25)

    def test_zero_capacity_returns_one(self):
        assert compute_density(10, 0) == 1.0

    def test_negative_capacity_returns_one(self):
        assert compute_density(5, -1) == 1.0

    def test_rounded_to_three_decimal_places(self):
        # 1 / 3 = 0.333...
        result = compute_density(1, 3)
        assert result == pytest.approx(0.333, abs=1e-3)
        assert len(str(result).split(".")[-1]) <= 3

    def test_single_person(self):
        assert compute_density(1, 200) == pytest.approx(0.005)


# ===========================================================================
# classify_level
# ===========================================================================

class TestClassifyLevel:
    # --- unavailable statuses always return UNAVAILABLE ---
    def test_maintenance_is_unavailable(self):
        assert classify_level(0.95, "maintenance") == "UNAVAILABLE"

    def test_closed_is_unavailable(self):
        assert classify_level(0.0, "closed") == "UNAVAILABLE"

    def test_closed_high_density_still_unavailable(self):
        assert classify_level(1.0, "closed") == "UNAVAILABLE"

    # --- open platforms follow density thresholds ---
    def test_low_below_threshold(self):
        assert classify_level(0.0, "open") == "LOW"

    def test_low_just_below_moderate(self):
        assert classify_level(DENSITY_LOW - 0.001, "open") == "LOW"

    def test_moderate_at_threshold(self):
        assert classify_level(DENSITY_LOW, "open") == "MODERATE"

    def test_moderate_mid(self):
        assert classify_level(0.55, "open") == "MODERATE"

    def test_moderate_just_below_high(self):
        assert classify_level(DENSITY_MODERATE - 0.001, "open") == "MODERATE"

    def test_high_at_threshold(self):
        assert classify_level(DENSITY_MODERATE, "open") == "HIGH"

    def test_high_mid(self):
        assert classify_level(0.80, "open") == "HIGH"

    def test_high_just_below_critical(self):
        assert classify_level(DENSITY_HIGH - 0.001, "open") == "HIGH"

    def test_critical_at_threshold(self):
        assert classify_level(DENSITY_HIGH, "open") == "CRITICAL"

    def test_critical_above_threshold(self):
        assert classify_level(0.99, "open") == "CRITICAL"

    def test_critical_overcrowded(self):
        assert classify_level(1.25, "open") == "CRITICAL"


# ===========================================================================
# CrowdAgent.run()
# ===========================================================================

class TestCrowdAgentRun:

    def _make_input(self, platforms: list[CrowdPlatformInput], station_id: str = "TEST"):
        return CrowdAgentInput(station_id=station_id, platforms=platforms)

    def test_success_flag_always_true(self, ndls_input):
        agent = CrowdAgent()
        output = agent.run(ndls_input)
        assert output.success is True

    def test_returns_crowd_agent_output_type(self, ndls_input):
        agent = CrowdAgent()
        output = agent.run(ndls_input)
        assert isinstance(output, CrowdAgentOutput)

    def test_station_id_preserved(self, ndls_input):
        agent = CrowdAgent()
        output = agent.run(ndls_input)
        assert output.station_id == "NDLS"

    def test_all_platforms_present_in_output(self, ndls_input):
        agent = CrowdAgent()
        output = agent.run(ndls_input)
        # P5 (maintenance) and P6 (closed) should still appear
        assert set(output.platforms.keys()) == {"P1", "P2", "P3", "P4", "P5", "P6"}

    def test_density_computed_correctly(self):
        agent = CrowdAgent()
        inp = self._make_input([
            CrowdPlatformInput("P1", people_count=120, capacity=300, status="open"),
        ])
        output = agent.run(inp)
        assert output.platforms["P1"].density == pytest.approx(0.4)

    def test_level_low_for_sparse_platform(self):
        agent = CrowdAgent()
        inp = self._make_input([
            CrowdPlatformInput("P1", people_count=10, capacity=200, status="open"),
        ])
        output = agent.run(inp)
        assert output.platforms["P1"].level == "LOW"

    def test_level_moderate(self):
        agent = CrowdAgent()
        inp = self._make_input([
            CrowdPlatformInput("P1", people_count=110, capacity=200, status="open"),
        ])
        output = agent.run(inp)
        assert output.platforms["P1"].level == "MODERATE"

    def test_level_high(self):
        agent = CrowdAgent()
        inp = self._make_input([
            CrowdPlatformInput("P1", people_count=160, capacity=200, status="open"),
        ])
        output = agent.run(inp)
        assert output.platforms["P1"].level == "HIGH"

    def test_level_critical(self):
        agent = CrowdAgent()
        inp = self._make_input([
            CrowdPlatformInput("P1", people_count=185, capacity=200, status="open"),
        ])
        output = agent.run(inp)
        assert output.platforms["P1"].level == "CRITICAL"

    def test_maintenance_platform_is_unavailable(self):
        agent = CrowdAgent()
        inp = self._make_input([
            CrowdPlatformInput("P5", people_count=10, capacity=150, status="maintenance"),
        ])
        output = agent.run(inp)
        assert output.platforms["P5"].level == "UNAVAILABLE"

    def test_closed_platform_is_unavailable(self):
        agent = CrowdAgent()
        inp = self._make_input([
            CrowdPlatformInput("P6", people_count=0, capacity=100, status="closed"),
        ])
        output = agent.run(inp)
        assert output.platforms["P6"].level == "UNAVAILABLE"

    def test_invalid_capacity_skipped_with_error(self):
        agent = CrowdAgent()
        inp = self._make_input([
            CrowdPlatformInput("PX", people_count=50, capacity=0, status="open"),
        ])
        output = agent.run(inp)
        assert "PX" not in output.platforms
        assert len(output.errors) == 1
        assert "PX" in output.errors[0]

    def test_valid_platforms_unaffected_by_invalid_one(self):
        agent = CrowdAgent()
        inp = self._make_input([
            CrowdPlatformInput("P1", people_count=50, capacity=200, status="open"),
            CrowdPlatformInput("PX", people_count=10, capacity=0,   status="open"),
        ])
        output = agent.run(inp)
        assert "P1" in output.platforms
        assert "PX" not in output.platforms

    def test_empty_platform_list(self):
        agent = CrowdAgent()
        inp = self._make_input([])
        output = agent.run(inp)
        assert output.success is True
        assert output.platforms == {}

    def test_people_count_preserved(self):
        agent = CrowdAgent()
        inp = self._make_input([
            CrowdPlatformInput("P1", people_count=77, capacity=200, status="open"),
        ])
        output = agent.run(inp)
        assert output.platforms["P1"].people_count == 77

    def test_capacity_preserved(self):
        agent = CrowdAgent()
        inp = self._make_input([
            CrowdPlatformInput("P1", people_count=77, capacity=200, status="open"),
        ])
        output = agent.run(inp)
        assert output.platforms["P1"].capacity == 200

    def test_status_preserved(self):
        agent = CrowdAgent()
        inp = self._make_input([
            CrowdPlatformInput("P1", people_count=10, capacity=200, status="open"),
        ])
        output = agent.run(inp)
        assert output.platforms["P1"].status == "open"

    def test_no_errors_on_clean_input(self, ndls_input):
        agent = CrowdAgent()
        output = agent.run(ndls_input)
        assert output.errors == []


# ===========================================================================
# CrowdAgent summary
# ===========================================================================

class TestCrowdAgentSummary:

    def test_summary_contains_agent_name(self):
        agent = CrowdAgent()
        inp = CrowdAgentInput(
            station_id="HWH",
            platforms=[CrowdPlatformInput("P1", 50, 200, "open")],
        )
        output = agent.run(inp)
        assert AGENT_NAME in output.summary

    def test_summary_contains_station_id(self):
        agent = CrowdAgent()
        inp = CrowdAgentInput(
            station_id="HWH",
            platforms=[CrowdPlatformInput("P1", 50, 200, "open")],
        )
        output = agent.run(inp)
        assert "HWH" in output.summary

    def test_summary_contains_platform_count(self):
        agent = CrowdAgent()
        inp = CrowdAgentInput(
            station_id="TEST",
            platforms=[
                CrowdPlatformInput("P1", 10, 200, "open"),
                CrowdPlatformInput("P2", 10, 200, "open"),
            ],
        )
        output = agent.run(inp)
        assert "2" in output.summary

    def test_summary_mentions_critical_when_present(self):
        agent = CrowdAgent()
        inp = CrowdAgentInput(
            station_id="TEST",
            platforms=[CrowdPlatformInput("P1", 185, 200, "open")],
        )
        output = agent.run(inp)
        assert "CRITICAL" in output.summary

    def test_summary_no_critical_when_none(self):
        agent = CrowdAgent()
        inp = CrowdAgentInput(
            station_id="TEST",
            platforms=[CrowdPlatformInput("P1", 10, 200, "open")],
        )
        output = agent.run(inp)
        assert "CRITICAL" not in output.summary

    def test_agent_name_constant(self):
        assert AGENT_NAME == "CrowdAgent"


# ===========================================================================
# load_station integration
# ===========================================================================

class TestLoadStation:

    def test_load_ndls(self, station_data_path):
        result = load_station("NDLS", station_data_path)
        assert result is not None
        assert result.station_id == "NDLS"

    def test_load_hwh(self, station_data_path):
        result = load_station("HWH", station_data_path)
        assert result is not None
        assert result.station_id == "HWH"

    def test_load_csmt(self, station_data_path):
        result = load_station("CSMT", station_data_path)
        assert result is not None
        assert result.station_id == "CSMT"

    def test_unknown_station_returns_none(self, station_data_path):
        result = load_station("UNKNOWN", station_data_path)
        assert result is None

    def test_returns_crowd_agent_input_type(self, station_data_path):
        result = load_station("NDLS", station_data_path)
        assert isinstance(result, CrowdAgentInput)

    def test_platforms_not_empty(self, station_data_path):
        result = load_station("NDLS", station_data_path)
        assert len(result.platforms) > 0

    def test_platform_fields_populated(self, station_data_path):
        result = load_station("NDLS", station_data_path)
        for p in result.platforms:
            assert isinstance(p, CrowdPlatformInput)
            assert p.id != ""
            assert p.capacity > 0
            assert p.status in ("open", "maintenance", "closed")

    def test_ndls_has_six_platforms(self, station_data_path):
        result = load_station("NDLS", station_data_path)
        assert len(result.platforms) == 6

    def test_csmt_has_five_platforms(self, station_data_path):
        result = load_station("CSMT", station_data_path)
        assert len(result.platforms) == 5

    def test_full_pipeline_ndls(self, station_data_path):
        """Integration: load → run → valid output."""
        agent_input = load_station("NDLS", station_data_path)
        agent       = CrowdAgent()
        output      = agent.run(agent_input)
        assert output.success is True
        assert output.station_id == "NDLS"
        assert len(output.platforms) == 6

    def test_full_pipeline_hwh(self, station_data_path):
        agent_input = load_station("HWH", station_data_path)
        agent       = CrowdAgent()
        output      = agent.run(agent_input)
        assert output.success is True
        assert output.station_id == "HWH"

    def test_full_pipeline_csmt(self, station_data_path):
        agent_input = load_station("CSMT", station_data_path)
        agent       = CrowdAgent()
        output      = agent.run(agent_input)
        assert output.success is True
        assert output.station_id == "CSMT"

    def test_pipeline_output_matches_spec_shape(self, station_data_path):
        """
        Verify output shape matches the documented spec:
        { "platforms": { "P1": { "people_count": ..., "capacity": ..., "density": ... } } }
        """
        agent_input = load_station("NDLS", station_data_path)
        output      = CrowdAgent().run(agent_input)
        for pid, p in output.platforms.items():
            assert isinstance(p.people_count, int)
            assert isinstance(p.capacity, int)
            assert isinstance(p.density, float)
            assert 0.0 <= p.density <= 1.5   # allow slight over-capacity
            assert p.level in ("LOW", "MODERATE", "HIGH", "CRITICAL", "UNAVAILABLE")


# ===========================================================================
# crowd_agent_api — _parse_input / _serialize_output
# ===========================================================================

class TestCrowdAgentApiParsing:

    def _raw(self, **overrides) -> dict:
        base = {
            "station_id": "TEST",
            "platforms": [
                {"id": "P1", "people_count": 80, "capacity": 200, "status": "open"},
                {"id": "P2", "people_count": 10, "capacity": 150, "status": "maintenance"},
            ],
        }
        base.update(overrides)
        return base

    def test_parse_returns_crowd_agent_input(self):
        result = _parse_input(self._raw())
        assert isinstance(result, CrowdAgentInput)

    def test_parse_station_id(self):
        result = _parse_input(self._raw())
        assert result.station_id == "TEST"

    def test_parse_platform_count(self):
        result = _parse_input(self._raw())
        assert len(result.platforms) == 2

    def test_parse_platform_fields(self):
        result = _parse_input(self._raw())
        p1 = result.platforms[0]
        assert p1.id           == "P1"
        assert p1.people_count == 80
        assert p1.capacity     == 200
        assert p1.status       == "open"

    def test_parse_maintenance_status(self):
        result = _parse_input(self._raw())
        p2 = result.platforms[1]
        assert p2.status == "maintenance"

    def test_serialize_output_shape(self):
        agent  = CrowdAgent()
        inp    = _parse_input(self._raw())
        output = agent.run(inp)
        serial = _serialize_output(output)

        assert "station_id"  in serial
        assert "summary"     in serial
        assert "platforms"   in serial
        assert "errors"      in serial

    def test_serialize_platforms_keyed_by_id(self):
        agent  = CrowdAgent()
        inp    = _parse_input(self._raw())
        output = agent.run(inp)
        serial = _serialize_output(output)

        assert "P1" in serial["platforms"]
        assert "P2" in serial["platforms"]

    def test_serialize_platform_has_required_fields(self):
        agent  = CrowdAgent()
        inp    = _parse_input(self._raw())
        output = agent.run(inp)
        serial = _serialize_output(output)

        p1 = serial["platforms"]["P1"]
        assert "people_count" in p1
        assert "capacity"     in p1
        assert "density"      in p1
        assert "level"        in p1
        assert "status"       in p1

    def test_serialize_density_is_float(self):
        agent  = CrowdAgent()
        inp    = _parse_input(self._raw())
        output = agent.run(inp)
        serial = _serialize_output(output)
        assert isinstance(serial["platforms"]["P1"]["density"], float)

    def test_serialize_is_json_serializable(self):
        agent  = CrowdAgent()
        inp    = _parse_input(self._raw())
        output = agent.run(inp)
        serial = _serialize_output(output)
        # Must not raise
        json_str = json.dumps(serial)
        assert len(json_str) > 0

    def test_roundtrip_people_count(self):
        agent  = CrowdAgent()
        inp    = _parse_input(self._raw())
        output = agent.run(inp)
        serial = _serialize_output(output)
        assert serial["platforms"]["P1"]["people_count"] == 80

    def test_roundtrip_capacity(self):
        agent  = CrowdAgent()
        inp    = _parse_input(self._raw())
        output = agent.run(inp)
        serial = _serialize_output(output)
        assert serial["platforms"]["P1"]["capacity"] == 200

    def test_roundtrip_station_id(self):
        agent  = CrowdAgent()
        inp    = _parse_input(self._raw())
        output = agent.run(inp)
        serial = _serialize_output(output)
        assert serial["station_id"] == "TEST"
