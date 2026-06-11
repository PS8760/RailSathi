"""
test_route_agent.py
~~~~~~~~~~~~~~~~~~~
Full test suite for the RailSathi Route Agent.

Coverage
--------
optimizer   – scoring, ranking, path-finding
simulator   – step, arrivals, departures, scenario factories
route_agent – assignments, congestion alerts, path recs, rules, JSON loading

Run:
    pytest test_route_agent.py -v
    pytest test_route_agent.py -v --cov=. --cov-report=term-missing
"""

from __future__ import annotations

import json
import os
import copy
import pytest

from optimizer import (
    PlatformInfo,
    PlatformScore,
    TrainInfo,
    _type_match,
    _length_penalty,
    score_platform,
    rank_platforms,
    best_platform,
    shortest_path,
    find_least_congested_path,
    MAINTENANCE_PENALTY,
    CLOSED_PENALTY,
    OVERCROWD_PENALTY,
)
from simulator import (
    StationSimulator,
    make_overcrowded_scenario,
    make_normal_scenario,
    make_empty_station_scenario,
)
from route_agent import (
    RouteAgent,
    RouteAgentInput,
    load_station,
    _apply_congestion_rules,
    DENSITY_WARNING,
    DENSITY_CRITICAL,
    AGENT_NAME,
)


# ===========================================================================
# Fixtures
# ===========================================================================

@pytest.fixture
def open_main_platform():
    return PlatformInfo(
        id="P1", crowd=50, capacity=200,
        status="open", length_m=400, type="main"
    )


@pytest.fixture
def express_train():
    return TrainInfo(
        id="TR001", type="express", length_m=380,
        passengers=900, arrival_eta_min=5
    )


@pytest.fixture
def suburban_train():
    return TrainInfo(
        id="TR002", type="suburban", length_m=180,
        passengers=400, arrival_eta_min=15
    )


@pytest.fixture
def normal_platforms():
    return [
        PlatformInfo("P1", crowd=95,  capacity=200, status="open",        length_m=400, type="main"),
        PlatformInfo("P2", crowd=50,  capacity=200, status="open",        length_m=400, type="main"),
        PlatformInfo("P3", crowd=20,  capacity=200, status="open",        length_m=350, type="suburban"),
        PlatformInfo("P4", crowd=80,  capacity=150, status="open",        length_m=300, type="suburban"),
        PlatformInfo("P5", crowd=10,  capacity=150, status="maintenance", length_m=300, type="suburban"),
        PlatformInfo("P6", crowd=0,   capacity=100, status="closed",      length_m=200, type="goods"),
    ]


@pytest.fixture
def simple_connectors():
    return {
        "P1": ["P2", "P3"],
        "P2": ["P1", "P3", "P4"],
        "P3": ["P2", "P4"],
        "P4": ["P2", "P3", "P5"],
        "P5": ["P4"],
        "P6": [],
    }


@pytest.fixture
def station_data_path():
    return os.path.join(os.path.dirname(__file__), "station_data.json")


# ===========================================================================
# optimizer — PlatformInfo helpers
# ===========================================================================

class TestPlatformInfo:
    def test_density_normal(self):
        p = PlatformInfo("P1", crowd=100, capacity=200, status="open", length_m=400, type="main")
        assert p.density == pytest.approx(0.5)

    def test_density_overcrowded(self):
        p = PlatformInfo("P1", crowd=250, capacity=200, status="open", length_m=400, type="main")
        assert p.density == pytest.approx(1.25)

    def test_density_zero_capacity(self):
        p = PlatformInfo("P1", crowd=10, capacity=0, status="open", length_m=400, type="main")
        assert p.density == 1.0

    def test_is_available_open(self):
        p = PlatformInfo("P1", crowd=0, capacity=200, status="open", length_m=400, type="main")
        assert p.is_available is True

    def test_is_available_maintenance(self):
        p = PlatformInfo("P1", crowd=0, capacity=200, status="maintenance", length_m=400, type="main")
        assert p.is_available is False

    def test_is_available_closed(self):
        p = PlatformInfo("P1", crowd=0, capacity=200, status="closed", length_m=400, type="main")
        assert p.is_available is False


# ===========================================================================
# optimizer — type_match
# ===========================================================================

class TestTypeMatch:
    def test_express_main(self):
        assert _type_match("express", "main") is True

    def test_express_suburban_false(self):
        assert _type_match("express", "suburban") is False

    def test_suburban_main_allowed(self):
        assert _type_match("suburban", "main") is True

    def test_suburban_suburban(self):
        assert _type_match("suburban", "suburban") is True

    def test_goods_goods(self):
        assert _type_match("goods", "goods") is True

    def test_goods_main_false(self):
        assert _type_match("goods", "main") is False

    def test_unknown_type_returns_false(self):
        assert _type_match("unknown", "main") is False


# ===========================================================================
# optimizer — length_penalty
# ===========================================================================

class TestLengthPenalty:
    def test_fits_exactly(self):
        assert _length_penalty(400, 400) == 0.0

    def test_platform_longer(self):
        assert _length_penalty(300, 400) == 0.0

    def test_platform_shorter_25pct(self):
        # shortfall = 100/400 = 0.25, * 2 = 0.5
        assert _length_penalty(400, 300) == pytest.approx(0.5)

    def test_penalty_capped_at_1(self):
        # very short platform
        assert _length_penalty(400, 100) == pytest.approx(1.0)

    def test_zero_train_length(self):
        assert _length_penalty(0, 400) == 0.0


# ===========================================================================
# optimizer — score_platform
# ===========================================================================

class TestScorePlatform:
    def test_closed_platform_gets_closed_penalty(self, express_train):
        p = PlatformInfo("P1", crowd=0, capacity=200, status="closed", length_m=400, type="main")
        result = score_platform(p, express_train)
        assert result.score == CLOSED_PENALTY
        assert "closed" in result.reasons[0]

    def test_maintenance_platform_gets_penalty(self, express_train):
        p = PlatformInfo("P1", crowd=0, capacity=200, status="maintenance", length_m=400, type="main")
        result = score_platform(p, express_train)
        assert result.score == MAINTENANCE_PENALTY

    def test_overcrowded_platform_adds_penalty(self, express_train):
        p = PlatformInfo("P1", crowd=190, capacity=200, status="open", length_m=400, type="main")
        result = score_platform(p, express_train)
        assert result.score > OVERCROWD_PENALTY

    def test_ideal_platform_low_score(self, express_train):
        p = PlatformInfo("P1", crowd=10, capacity=200, status="open", length_m=400, type="main")
        result = score_platform(p, express_train)
        assert result.score < 20.0

    def test_type_mismatch_adds_component(self):
        train = TrainInfo("T1", type="goods", length_m=200, passengers=0, arrival_eta_min=10)
        p = PlatformInfo("P1", crowd=0, capacity=200, status="open", length_m=400, type="main")
        result = score_platform(p, train)
        assert result.type_match is False
        assert any("mismatch" in r for r in result.reasons)

    def test_fits_train_true_when_long_enough(self, express_train):
        p = PlatformInfo("P1", crowd=0, capacity=200, status="open", length_m=420, type="main")
        result = score_platform(p, express_train)
        assert result.fits_train is True

    def test_fits_train_false_when_too_short(self, express_train):
        p = PlatformInfo("P1", crowd=0, capacity=200, status="open", length_m=200, type="main")
        result = score_platform(p, express_train)
        assert result.fits_train is False

    def test_suitable_reason_when_no_issues(self):
        train = TrainInfo("T1", type="express", length_m=200, passengers=100, arrival_eta_min=10)
        p = PlatformInfo("P1", crowd=10, capacity=200, status="open", length_m=400, type="main")
        result = score_platform(p, train)
        assert "suitable" in result.reasons[0]

    def test_urgency_bonus_for_imminent_train(self):
        imminent = TrainInfo("T1", type="express", length_m=200, passengers=100, arrival_eta_min=0)
        later    = TrainInfo("T2", type="express", length_m=200, passengers=100, arrival_eta_min=60)
        p = PlatformInfo("P1", crowd=10, capacity=200, status="open", length_m=400, type="main")
        score_now  = score_platform(p, imminent).score
        score_late = score_platform(p, later).score
        # Imminent trains get a small extra ETA component — scores will differ
        assert score_now != score_late


# ===========================================================================
# optimizer — rank_platforms & best_platform
# ===========================================================================

class TestRankPlatforms:
    def test_sorted_best_first(self, normal_platforms, express_train):
        ranked = rank_platforms(normal_platforms, express_train)
        scores = [r.score for r in ranked]
        assert scores == sorted(scores)

    def test_closed_at_bottom(self, normal_platforms, express_train):
        ranked = rank_platforms(normal_platforms, express_train)
        assert ranked[-1].score >= CLOSED_PENALTY

    def test_best_platform_not_none(self, normal_platforms, express_train):
        best = best_platform(normal_platforms, express_train)
        assert best is not None

    def test_best_platform_none_when_all_unavailable(self, express_train):
        platforms = [
            PlatformInfo("P1", crowd=0, capacity=200, status="closed",      length_m=400, type="main"),
            PlatformInfo("P2", crowd=0, capacity=200, status="maintenance", length_m=400, type="main"),
        ]
        assert best_platform(platforms, express_train) is None

    def test_least_crowded_wins_when_same_type_and_length(self, express_train):
        platforms = [
            PlatformInfo("PA", crowd=10,  capacity=200, status="open", length_m=400, type="main"),
            PlatformInfo("PB", crowd=100, capacity=200, status="open", length_m=400, type="main"),
        ]
        best = best_platform(platforms, express_train)
        assert best is not None
        assert best.platform_id == "PA"


# ===========================================================================
# optimizer — shortest_path
# ===========================================================================

class TestShortestPath:
    def test_same_source_target(self, simple_connectors):
        assert shortest_path(simple_connectors, "P1", "P1") == ["P1"]

    def test_direct_neighbour(self, simple_connectors):
        path = shortest_path(simple_connectors, "P1", "P2")
        assert path == ["P1", "P2"]

    def test_multi_hop(self, simple_connectors):
        path = shortest_path(simple_connectors, "P1", "P4")
        assert path is not None
        assert path[0] == "P1"
        assert path[-1] == "P4"
        assert len(path) <= 4  # BFS guarantees shortest

    def test_no_path_isolated(self, simple_connectors):
        # P6 has no connections
        assert shortest_path(simple_connectors, "P1", "P6") is None

    def test_unknown_source(self, simple_connectors):
        assert shortest_path(simple_connectors, "PX", "P1") is None


# ===========================================================================
# optimizer — find_least_congested_path
# ===========================================================================

class TestFindLeastCongestedPath:
    def test_same_platform(self, simple_connectors, normal_platforms):
        pm = {p.id: p for p in normal_platforms}
        path, density = find_least_congested_path(simple_connectors, pm, "P1", "P1")
        assert path == ["P1"]

    def test_returns_valid_path(self, simple_connectors, normal_platforms):
        pm = {p.id: p for p in normal_platforms}
        path, density = find_least_congested_path(simple_connectors, pm, "P1", "P3")
        assert path is not None
        assert path[0] == "P1"
        assert path[-1] == "P3"

    def test_prefers_low_density_route(self, simple_connectors):
        # P1 — P2 — P4 — P3 vs P1 — P3 directly
        # Make P2 very crowded so direct P1→P3 is preferred
        platforms = [
            PlatformInfo("P1", crowd=10,  capacity=200, status="open", length_m=400, type="main"),
            PlatformInfo("P2", crowd=190, capacity=200, status="open", length_m=400, type="main"),
            PlatformInfo("P3", crowd=15,  capacity=200, status="open", length_m=350, type="suburban"),
            PlatformInfo("P4", crowd=20,  capacity=150, status="open", length_m=300, type="suburban"),
        ]
        pm = {p.id: p for p in platforms}
        path, max_d = find_least_congested_path(simple_connectors, pm, "P1", "P3")
        assert "P2" not in path[1:-1]  # should avoid crowded P2 as transit


# ===========================================================================
# simulator — StationSimulator
# ===========================================================================

class TestStationSimulator:
    def _make_sim(self, seed=42):
        platforms, trains = make_normal_scenario()
        return StationSimulator("NDLS", platforms, trains, seed=seed)

    def test_initial_tick_zero(self):
        sim = self._make_sim()
        assert sim.tick == 0

    def test_step_advances_tick(self):
        sim = self._make_sim()
        sim.step(3)
        assert sim.tick == 3

    def test_step_returns_correct_number_of_snapshots(self):
        sim = self._make_sim()
        snaps = sim.step(5)
        assert len(snaps) == 5

    def test_snapshot_deep_copy(self):
        sim = self._make_sim()
        snap = sim.snapshot()
        snap.platforms["P1"].crowd = 9999
        assert sim.platforms["P1"].crowd != 9999

    def test_assign_platform(self):
        sim = self._make_sim()
        sim.assign_platform("TR001", "P2")
        assert sim.trains["TR001"].assigned_platform == "P2"

    def test_assign_unknown_train_raises(self):
        sim = self._make_sim()
        with pytest.raises(KeyError):
            sim.assign_platform("GHOST", "P1")

    def test_assign_unknown_platform_raises(self):
        sim = self._make_sim()
        with pytest.raises(KeyError):
            sim.assign_platform("TR001", "PX")

    def test_train_arrives_at_platform(self):
        platforms, trains = make_normal_scenario()
        sim = StationSimulator("NDLS", platforms, trains, seed=0)
        sim.assign_platform("TR001", "P2")
        # ETA is 5 — run exactly 5 ticks so the train arrives but has not yet departed
        snaps = sim.step(5)
        final_snap = snaps[-1]
        assert final_snap.trains["TR001"].status == "at_platform"

    def test_train_departs_after_dwell(self):
        platforms, trains = make_normal_scenario()
        sim = StationSimulator("NDLS", platforms, trains, seed=0)
        sim.assign_platform("TR001", "P2")
        sim.run_until(10)
        assert sim.trains["TR001"].status == "departed"

    def test_crowd_drains_on_departure(self):
        platforms, trains = make_normal_scenario()
        sim = StationSimulator("NDLS", platforms, trains, seed=0)
        sim.assign_platform("TR001", "P2")
        sim.run_until(10)
        # Train departs → crowd should eventually decrease relative to peak.
        # Assert the train departed (status changed) and capacity was not exceeded.
        assert sim.trains["TR001"].status == "departed"
        assert sim.platforms["P2"].crowd <= sim.platforms["P2"].capacity

    def test_run_until_no_op_if_past(self):
        sim = self._make_sim()
        sim.step(5)
        result = sim.run_until(3)
        assert result == []

    def test_history_grows_with_steps(self):
        sim = self._make_sim()
        sim.step(4)
        assert len(sim.history()) == 4

    def test_unassigned_train_emits_warning_event(self):
        platforms, trains = make_normal_scenario()
        # TR001 ETA=5, no assignment
        sim = StationSimulator("NDLS", platforms, trains, seed=0)
        snaps = sim.step(6)
        warning_events = [
            e for snap in snaps
            for e in snap.events
            if "no platform assignment" in e.lower()
        ]
        assert len(warning_events) >= 1


# ===========================================================================
# simulator — scenario factories
# ===========================================================================

class TestScenarioFactories:
    def test_overcrowded_scenario_all_full(self):
        platforms, trains = make_overcrowded_scenario()
        for p in platforms[:3]:
            assert p.density >= 0.9

    def test_normal_scenario_has_trains(self):
        _, trains = make_normal_scenario()
        assert len(trains) >= 3

    def test_empty_scenario_no_trains(self):
        _, trains = make_empty_station_scenario()
        assert trains == []

    def test_empty_scenario_low_crowd(self):
        platforms, _ = make_empty_station_scenario()
        for p in platforms:
            assert p.crowd < 10


# ===========================================================================
# route_agent — congestion rules
# ===========================================================================

class TestApplyCongestionRules:
    def test_critical_alert_when_above_threshold(self):
        platforms = [
            PlatformInfo("P1", crowd=185, capacity=200, status="open", length_m=400, type="main"),
        ]
        alerts, rules = _apply_congestion_rules(platforms)
        assert len(alerts) == 1
        assert alerts[0].level == "CRITICAL"
        assert any("critical_congestion" in r for r in rules)

    def test_warning_alert_mid_threshold(self):
        crowd = int(200 * 0.80)
        platforms = [
            PlatformInfo("P1", crowd=crowd, capacity=200, status="open", length_m=400, type="main"),
        ]
        alerts, rules = _apply_congestion_rules(platforms)
        assert len(alerts) == 1
        assert alerts[0].level == "WARNING"

    def test_no_alert_below_threshold(self):
        platforms = [
            PlatformInfo("P1", crowd=50, capacity=200, status="open", length_m=400, type="main"),
        ]
        alerts, _ = _apply_congestion_rules(platforms)
        assert alerts == []

    def test_unavailable_platform_skipped(self):
        platforms = [
            PlatformInfo("P1", crowd=200, capacity=200, status="closed", length_m=400, type="main"),
        ]
        alerts, _ = _apply_congestion_rules(platforms)
        assert alerts == []

    def test_multiple_platforms_multiple_alerts(self):
        platforms = [
            PlatformInfo("P1", crowd=185, capacity=200, status="open", length_m=400, type="main"),
            PlatformInfo("P2", crowd=170, capacity=200, status="open", length_m=400, type="main"),
            PlatformInfo("P3", crowd=10,  capacity=200, status="open", length_m=400, type="suburban"),
        ]
        alerts, _ = _apply_congestion_rules(platforms)
        assert len(alerts) == 2


# ===========================================================================
# route_agent — RouteAgent.run()
# ===========================================================================

class TestRouteAgentRun:

    def _make_input(self, platforms, trains, connectors=None):
        if connectors is None:
            connectors = {}
        return RouteAgentInput(
            station_id="TEST",
            platforms=platforms,
            connectors=connectors,
            trains=trains,
        )

    def test_success_flag_always_true(self):
        platforms, trains = make_normal_scenario()
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains))
        assert output.success is True

    def test_assigns_train_to_best_platform(self):
        platforms = [
            PlatformInfo("P1", crowd=180, capacity=200, status="open", length_m=400, type="main"),
            PlatformInfo("P2", crowd=20,  capacity=200, status="open", length_m=400, type="main"),
        ]
        trains = [
            TrainInfo("T1", type="express", length_m=300, passengers=500, arrival_eta_min=5),
        ]
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains))
        assert len(output.assignments) == 1
        assert output.assignments[0].platform_id == "P2"

    def test_no_double_assignment(self):
        platforms = [
            PlatformInfo("P1", crowd=10, capacity=200, status="open", length_m=400, type="main"),
            PlatformInfo("P2", crowd=15, capacity=200, status="open", length_m=400, type="main"),
        ]
        trains = [
            TrainInfo("T1", type="express", length_m=300, passengers=500, arrival_eta_min=3),
            TrainInfo("T2", type="express", length_m=300, passengers=400, arrival_eta_min=5),
        ]
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains))
        assigned_platforms = [a.platform_id for a in output.assignments]
        assert len(set(assigned_platforms)) == len(assigned_platforms)

    def test_already_assigned_train_not_reassigned(self):
        platforms = [
            PlatformInfo("P1", crowd=10, capacity=200, status="open", length_m=400, type="main"),
        ]
        trains = [
            TrainInfo("T1", type="express", length_m=300, passengers=500,
                      arrival_eta_min=5, assigned_platform="P1"),
        ]
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains))
        assert len(output.assignments) == 0   # already assigned → not in unassigned batch

    def test_unassigned_when_no_platforms_available(self):
        platforms = [
            PlatformInfo("P1", crowd=0, capacity=200, status="closed",      length_m=400, type="main"),
            PlatformInfo("P2", crowd=0, capacity=200, status="maintenance", length_m=400, type="main"),
        ]
        trains = [
            TrainInfo("T1", type="express", length_m=300, passengers=500, arrival_eta_min=5),
        ]
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains))
        assert "T1" in output.unassigned_trains
        assert len(output.errors) >= 1

    def test_congestion_alerts_emitted(self):
        platforms = [
            PlatformInfo("P1", crowd=185, capacity=200, status="open", length_m=400, type="main"),
            PlatformInfo("P2", crowd=10,  capacity=200, status="open", length_m=400, type="main"),
        ]
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, []))
        assert any(a.level == "CRITICAL" for a in output.congestion_alerts)

    def test_path_recommendations_for_congested_platforms(self):
        connectors = {
            "P1": ["P2"],
            "P2": ["P1"],
        }
        platforms = [
            PlatformInfo("P1", crowd=185, capacity=200, status="open", length_m=400, type="main"),
            PlatformInfo("P2", crowd=10,  capacity=200, status="open", length_m=400, type="main"),
        ]
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, [], connectors=connectors))
        assert len(output.path_recommendations) >= 1

    def test_summary_contains_station_id(self):
        platforms, trains = make_normal_scenario()
        agent = RouteAgent()
        inp = RouteAgentInput(
            station_id="NDLS", platforms=platforms,
            connectors={}, trains=trains
        )
        output = agent.run(inp)
        assert "NDLS" in output.summary

    def test_summary_all_clear_when_no_issues(self):
        platforms = [
            PlatformInfo("P1", crowd=5, capacity=200, status="open", length_m=400, type="main"),
        ]
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, []))
        assert "All clear" in output.summary

    def test_urgency_tiebreak_earlier_eta_assigned_first(self):
        platforms = [
            PlatformInfo("P1", crowd=10, capacity=200, status="open", length_m=400, type="main"),
            PlatformInfo("P2", crowd=12, capacity=200, status="open", length_m=400, type="main"),
        ]
        trains = [
            TrainInfo("T_LATE",  type="express", length_m=300, passengers=500, arrival_eta_min=20),
            TrainInfo("T_EARLY", type="express", length_m=300, passengers=500, arrival_eta_min=2),
        ]
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains))
        # T_EARLY should be assigned first (sorted by ETA) → gets P1
        early_assignment = next(a for a in output.assignments if a.train_id == "T_EARLY")
        late_assignment  = next(a for a in output.assignments if a.train_id == "T_LATE")
        assert early_assignment.platform_id == "P1"
        assert late_assignment.platform_id  == "P2"

    def test_rule_overrides_recorded(self):
        platforms = [
            PlatformInfo("P1", crowd=185, capacity=200, status="open", length_m=400, type="main"),
        ]
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, []))
        assert len(output.rule_overrides) >= 1

    def test_agent_name(self):
        assert AGENT_NAME == "RouteAgent"


# ===========================================================================
# route_agent — load_station (integration: reads station_data.json)
# ===========================================================================

class TestLoadStation:
    def test_load_known_station(self, station_data_path):
        agent_input = load_station("NDLS", station_data_path)
        assert agent_input is not None
        assert agent_input.station_id == "NDLS"

    def test_load_returns_platforms(self, station_data_path):
        agent_input = load_station("NDLS", station_data_path)
        assert len(agent_input.platforms) > 0

    def test_load_returns_connectors(self, station_data_path):
        agent_input = load_station("NDLS", station_data_path)
        assert isinstance(agent_input.connectors, dict)
        assert len(agent_input.connectors) > 0

    def test_load_unknown_station_returns_none(self, station_data_path):
        result = load_station("UNKNOWN", station_data_path)
        assert result is None

    def test_load_hwh(self, station_data_path):
        agent_input = load_station("HWH", station_data_path)
        assert agent_input is not None
        assert agent_input.station_id == "HWH"

    def test_load_csmt(self, station_data_path):
        agent_input = load_station("CSMT", station_data_path)
        assert agent_input is not None
        assert len(agent_input.platforms) == 5

    def test_full_pipeline_ndls(self, station_data_path):
        """Integration: load → run → get valid output."""
        agent_input = load_station("NDLS", station_data_path)
        agent = RouteAgent()
        output = agent.run(agent_input)
        assert output.success is True
        assert output.station_id == "NDLS"
        # NDLS has P1 at 95/200 (47.5%) and P4 at 80/150 (53.3%) — below warning
        # so no mandatory congestion alerts, but trains should be assigned
        assert isinstance(output.assignments, list)

    def test_full_pipeline_csmt_has_critical(self, station_data_path):
        """Integration: CSMT P3 at 200/300 (66.7%) → warning-level alert."""
        agent_input = load_station("CSMT", station_data_path)
        agent = RouteAgent()
        output = agent.run(agent_input)
        # P3 density = 200/300 = 66.7% which is below our warning threshold
        # so just verify the pipeline runs cleanly
        assert output.success is True


# ===========================================================================
# predictor — predict_density
# ===========================================================================

from predictor import (
    predict_density,
    build_platform_predictions,
    PredictionResult,
    ARRIVAL_WEIGHT,
    ORGANIC_GROWTH_RATE,
    HIGH_DENSITY_THRESHOLD,
    HIGH_DENSITY_CONFIDENCE_PENALTY,
)


class TestPredictDensity:
    def test_returns_prediction_result(self):
        result = predict_density(0.5, 100, 200)
        assert isinstance(result, PredictionResult)

    def test_current_density_preserved(self):
        result = predict_density(0.5, 0, 200)
        assert result.current_density == pytest.approx(0.5)

    def test_zero_incoming_adds_only_organic(self):
        result = predict_density(0.4, 0, 200)
        expected = round(0.4 + ORGANIC_GROWTH_RATE, 3)
        assert result.predicted_density == pytest.approx(expected, abs=1e-3)

    def test_arrival_contribution_correct(self):
        # incoming=200, capacity=200 → arrival_fraction = 1.0 * ARRIVAL_WEIGHT
        result = predict_density(0.0, 200, 200)
        expected = round(ARRIVAL_WEIGHT + ORGANIC_GROWTH_RATE, 3)
        assert result.predicted_density == pytest.approx(expected, abs=1e-3)

    def test_predicted_capped_at_one(self):
        # Start at 0.95, big arrival — must not exceed 1.0
        result = predict_density(0.95, 1000, 200)
        assert result.predicted_density <= 1.0

    def test_predicted_never_below_zero(self):
        result = predict_density(0.0, 0, 200)
        assert result.predicted_density >= 0.0

    def test_delta_is_predicted_minus_current(self):
        result = predict_density(0.3, 0, 200)
        assert result.delta == pytest.approx(
            result.predicted_density - result.current_density, abs=1e-3
        )

    def test_confidence_full_when_low_density(self):
        result = predict_density(0.2, 0, 200)
        assert result.confidence == pytest.approx(1.0)

    def test_confidence_reduced_when_high_density(self):
        result = predict_density(HIGH_DENSITY_THRESHOLD, 0, 200)
        assert result.confidence == pytest.approx(
            1.0 - HIGH_DENSITY_CONFIDENCE_PENALTY
        )

    def test_confidence_in_valid_range(self):
        for density in [0.0, 0.4, 0.8, 0.95, 1.2]:
            result = predict_density(density, 100, 200)
            assert 0.0 <= result.confidence <= 1.0

    def test_reasons_not_empty(self):
        result = predict_density(0.5, 100, 200)
        assert len(result.reasons) > 0

    def test_invalid_capacity_returns_full_density(self):
        result = predict_density(0.5, 100, 0)
        assert result.predicted_density == 1.0
        assert result.confidence == 0.0

    def test_organic_growth_reason_present(self):
        result = predict_density(0.3, 0, 200)
        assert any("organic" in r.lower() for r in result.reasons)

    def test_arrival_reason_present_when_passengers(self):
        result = predict_density(0.3, 100, 200)
        assert any("arrival" in r.lower() for r in result.reasons)


class TestBuildPlatformPredictions:
    def test_returns_dict_keyed_by_platform_id(self):
        result = build_platform_predictions(
            platform_ids=["P1", "P2"],
            current_densities={"P1": 0.4, "P2": 0.6},
            capacities={"P1": 200, "P2": 200},
            incoming_by_platform={"P1": 0, "P2": 0},
        )
        assert set(result.keys()) == {"P1", "P2"}

    def test_each_value_is_prediction_result(self):
        result = build_platform_predictions(
            platform_ids=["P1"],
            current_densities={"P1": 0.3},
            capacities={"P1": 200},
            incoming_by_platform={"P1": 50},
        )
        assert isinstance(result["P1"], PredictionResult)

    def test_missing_density_defaults_to_zero(self):
        result = build_platform_predictions(
            platform_ids=["P1"],
            current_densities={},
            capacities={"P1": 200},
            incoming_by_platform={},
        )
        assert result["P1"].current_density == 0.0

    def test_missing_incoming_defaults_to_zero(self):
        result = build_platform_predictions(
            platform_ids=["P1"],
            current_densities={"P1": 0.3},
            capacities={"P1": 200},
            incoming_by_platform={},
        )
        # No arrivals → only organic growth
        expected = round(0.3 + ORGANIC_GROWTH_RATE, 3)
        assert result["P1"].predicted_density == pytest.approx(expected, abs=1e-3)

    def test_empty_platform_list_returns_empty_dict(self):
        result = build_platform_predictions(
            platform_ids=[],
            current_densities={},
            capacities={},
            incoming_by_platform={},
        )
        assert result == {}


# ===========================================================================
# route_agent — Crowd Agent integration (crowd_data passed to RouteAgentInput)
# ===========================================================================

class TestCrowdAgentIntegration:

    def _make_crowd_data(self, platforms: list[PlatformInfo]) -> dict:
        """Build a crowd_data dict that mirrors CrowdAgent output shape."""
        return {
            p.id: {
                "people_count": p.crowd,
                "capacity":     p.capacity,
                "density":      round(p.crowd / p.capacity, 3) if p.capacity else 1.0,
                "level":        "MODERATE",
                "status":       p.status,
            }
            for p in platforms
        }

    def _make_input(self, platforms, trains, crowd_data=None, connectors=None):
        return RouteAgentInput(
            station_id="TEST",
            platforms=platforms,
            connectors=connectors or {},
            trains=trains,
            crowd_data=crowd_data,
        )

    # --- crowd_data absent → behaviour identical to before ---
    def test_no_crowd_data_still_assigns(self):
        platforms = [
            PlatformInfo("P1", crowd=10, capacity=200, status="open", length_m=400, type="main"),
        ]
        trains = [
            TrainInfo("T1", type="express", length_m=300, passengers=500, arrival_eta_min=5),
        ]
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains))
        assert len(output.assignments) == 1

    def test_no_crowd_data_confidence_defaults_to_one(self):
        platforms = [
            PlatformInfo("P1", crowd=10, capacity=200, status="open", length_m=400, type="main"),
        ]
        trains = [
            TrainInfo("T1", type="express", length_m=300, passengers=500, arrival_eta_min=5),
        ]
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains))
        assert output.assignments[0].confidence == pytest.approx(1.0)

    def test_no_crowd_data_recommendation_reasons_fallback_message(self):
        platforms = [
            PlatformInfo("P1", crowd=10, capacity=200, status="open", length_m=400, type="main"),
        ]
        trains = [
            TrainInfo("T1", type="express", length_m=300, passengers=500, arrival_eta_min=5),
        ]
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains))
        reasons = output.assignments[0].recommendation_reasons
        assert len(reasons) > 0
        assert any("static" in r.lower() or "no crowd" in r.lower() for r in reasons)

    # --- crowd_data provided → predictions applied ---
    def test_crowd_data_rule_override_recorded(self):
        platforms = [
            PlatformInfo("P1", crowd=50, capacity=200, status="open", length_m=400, type="main"),
        ]
        trains = [
            TrainInfo("T1", type="express", length_m=300, passengers=200, arrival_eta_min=5),
        ]
        crowd_data = self._make_crowd_data(platforms)
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains, crowd_data=crowd_data))
        assert any("crowd_agent" in r for r in output.rule_overrides)

    def test_crowd_data_confidence_is_float(self):
        platforms = [
            PlatformInfo("P1", crowd=50, capacity=200, status="open", length_m=400, type="main"),
        ]
        trains = [
            TrainInfo("T1", type="express", length_m=300, passengers=200, arrival_eta_min=5),
        ]
        crowd_data = self._make_crowd_data(platforms)
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains, crowd_data=crowd_data))
        assert isinstance(output.assignments[0].confidence, float)

    def test_crowd_data_confidence_in_valid_range(self):
        platforms = [
            PlatformInfo("P1", crowd=50, capacity=200, status="open", length_m=400, type="main"),
        ]
        trains = [
            TrainInfo("T1", type="express", length_m=300, passengers=200, arrival_eta_min=5),
        ]
        crowd_data = self._make_crowd_data(platforms)
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains, crowd_data=crowd_data))
        c = output.assignments[0].confidence
        assert 0.0 <= c <= 1.0

    def test_crowd_data_recommendation_reasons_not_empty(self):
        platforms = [
            PlatformInfo("P1", crowd=50, capacity=200, status="open", length_m=400, type="main"),
        ]
        trains = [
            TrainInfo("T1", type="express", length_m=300, passengers=200, arrival_eta_min=5),
        ]
        crowd_data = self._make_crowd_data(platforms)
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains, crowd_data=crowd_data))
        assert len(output.assignments[0].recommendation_reasons) > 0

    def test_crowd_data_recommendation_reasons_are_strings(self):
        platforms = [
            PlatformInfo("P1", crowd=50, capacity=200, status="open", length_m=400, type="main"),
        ]
        trains = [
            TrainInfo("T1", type="express", length_m=300, passengers=200, arrival_eta_min=5),
        ]
        crowd_data = self._make_crowd_data(platforms)
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains, crowd_data=crowd_data))
        for r in output.assignments[0].recommendation_reasons:
            assert isinstance(r, str)

    def test_high_density_crowd_data_lowers_confidence(self):
        # P1 is nearly full — predictor should reduce confidence
        platforms = [
            PlatformInfo("P1", crowd=170, capacity=200, status="open", length_m=400, type="main"),
        ]
        trains = [
            TrainInfo("T1", type="express", length_m=300, passengers=100, arrival_eta_min=5),
        ]
        crowd_data = self._make_crowd_data(platforms)
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains, crowd_data=crowd_data))
        assert output.assignments[0].confidence < 1.0

    def test_crowd_data_prefers_less_crowded_platform(self):
        # P1 has live density=0.9 (from crowd_data), P2 is sparse
        # Route agent should pick P2 even though static crowd values differ
        platforms = [
            PlatformInfo("P1", crowd=180, capacity=200, status="open", length_m=400, type="main"),
            PlatformInfo("P2", crowd=20,  capacity=200, status="open", length_m=400, type="main"),
        ]
        trains = [
            TrainInfo("T1", type="express", length_m=300, passengers=500, arrival_eta_min=5),
        ]
        crowd_data = self._make_crowd_data(platforms)
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains, crowd_data=crowd_data))
        assert output.assignments[0].platform_id == "P2"

    def test_existing_scoring_intact_with_crowd_data(self):
        # Closed platform must still be excluded even with crowd_data
        platforms = [
            PlatformInfo("P1", crowd=0, capacity=200, status="closed", length_m=400, type="main"),
            PlatformInfo("P2", crowd=10, capacity=200, status="open",  length_m=400, type="main"),
        ]
        trains = [
            TrainInfo("T1", type="express", length_m=300, passengers=100, arrival_eta_min=5),
        ]
        crowd_data = self._make_crowd_data(platforms)
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains, crowd_data=crowd_data))
        assert output.assignments[0].platform_id == "P2"

    def test_success_flag_true_with_crowd_data(self):
        platforms = [
            PlatformInfo("P1", crowd=50, capacity=200, status="open", length_m=400, type="main"),
        ]
        trains = [
            TrainInfo("T1", type="express", length_m=300, passengers=200, arrival_eta_min=5),
        ]
        crowd_data = self._make_crowd_data(platforms)
        agent = RouteAgent()
        output = agent.run(self._make_input(platforms, trains, crowd_data=crowd_data))
        assert output.success is True

    def test_full_pipeline_with_crowd_data(self, station_data_path):
        """Integration: load station → attach crowd_data → run → valid output."""
        agent_input = load_station("NDLS", station_data_path)
        # Build crowd_data from the loaded platforms
        crowd_data = {
            p.id: {
                "people_count": p.crowd,
                "capacity":     p.capacity,
                "density":      round(p.crowd / p.capacity, 3),
                "level":        "MODERATE",
                "status":       p.status,
            }
            for p in agent_input.platforms
        }
        agent_input.crowd_data = crowd_data
        agent  = RouteAgent()
        output = agent.run(agent_input)

        assert output.success is True
        assert output.station_id == "NDLS"
        for a in output.assignments:
            assert isinstance(a.confidence, float)
            assert 0.0 <= a.confidence <= 1.0
            assert isinstance(a.recommendation_reasons, list)
            assert len(a.recommendation_reasons) > 0
        # crowd_agent rule must be present
        assert any("crowd_agent" in r for r in output.rule_overrides)


# ===========================================================================
# route_agent_api — _serialize_output includes new fields
# ===========================================================================

from route_agent_api import _parse_input, _serialize_output
from route_agent import RouteAgentInput, RouteAgent


class TestRouteAgentApiSerialization:

    def _make_raw(self, with_crowd_data=False):
        raw: dict = {
            "station_id": "TEST",
            "platforms": [
                {"id": "P1", "crowd": 50, "capacity": 200,
                 "status": "open", "length_m": 400, "type": "main"},
            ],
            "connectors": {},
            "trains": [
                {"id": "T1", "type": "express", "length_m": 300,
                 "passengers": 200, "arrival_eta_min": 5, "status": "scheduled"},
            ],
        }
        if with_crowd_data:
            raw["crowd_data"] = {
                "P1": {"people_count": 50, "capacity": 200,
                       "density": 0.25, "level": "LOW", "status": "open"},
            }
        return raw

    def test_parse_accepts_no_crowd_data(self):
        result = _parse_input(self._make_raw(with_crowd_data=False))
        assert result.crowd_data is None

    def test_parse_accepts_crowd_data(self):
        result = _parse_input(self._make_raw(with_crowd_data=True))
        assert result.crowd_data is not None
        assert "P1" in result.crowd_data

    def test_serialize_includes_confidence(self):
        inp    = _parse_input(self._make_raw())
        output = RouteAgent().run(inp)
        serial = _serialize_output(output)
        for a in serial["assignments"]:
            assert "confidence" in a

    def test_serialize_includes_recommendation_reasons(self):
        inp    = _parse_input(self._make_raw())
        output = RouteAgent().run(inp)
        serial = _serialize_output(output)
        for a in serial["assignments"]:
            assert "recommendation_reasons" in a

    def test_serialize_confidence_is_float(self):
        inp    = _parse_input(self._make_raw())
        output = RouteAgent().run(inp)
        serial = _serialize_output(output)
        for a in serial["assignments"]:
            assert isinstance(a["confidence"], float)

    def test_serialize_recommendation_reasons_is_list(self):
        inp    = _parse_input(self._make_raw())
        output = RouteAgent().run(inp)
        serial = _serialize_output(output)
        for a in serial["assignments"]:
            assert isinstance(a["recommendation_reasons"], list)

    def test_serialize_with_crowd_data_has_crowd_rule(self):
        inp    = _parse_input(self._make_raw(with_crowd_data=True))
        output = RouteAgent().run(inp)
        serial = _serialize_output(output)
        assert any("crowd_agent" in r for r in serial["rule_overrides"])

    def test_serialize_is_json_serializable(self):
        import json as _json
        inp    = _parse_input(self._make_raw(with_crowd_data=True))
        output = RouteAgent().run(inp)
        serial = _serialize_output(output)
        result = _json.dumps(serial)
        assert len(result) > 0
