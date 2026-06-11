"""
test_predictor.py
~~~~~~~~~~~~~~~~~
Dedicated test suite for agents/route/predictor.py.

Coverage
--------
  predict_density      – formula, clamping, confidence, reasons, edge cases
  build_platform_predictions – batch helper, ordering, defaults
  PredictionResult     – all fields present and correctly typed
  Monotonicity         – more passengers → higher predicted density

Run:
    cd agents/route
    pytest test_predictor.py -v
    pytest test_predictor.py -v --cov=predictor --cov-report=term-missing
"""

from __future__ import annotations

import pytest

from predictor import (
    predict_density,
    build_platform_predictions,
    PredictionResult,
    ARRIVAL_WEIGHT,
    ORGANIC_GROWTH_RATE,
    HIGH_DENSITY_THRESHOLD,
    HIGH_DENSITY_CONFIDENCE_PENALTY,
)


# ===========================================================================
# Fixtures
# ===========================================================================

@pytest.fixture
def low_density_result():
    return predict_density(0.2, 0, 200)


@pytest.fixture
def high_density_result():
    return predict_density(HIGH_DENSITY_THRESHOLD + 0.01, 0, 200)


# ===========================================================================
# PredictionResult — field presence and types
# ===========================================================================

class TestPredictionResultFields:
    def test_has_current_density(self, low_density_result):
        assert hasattr(low_density_result, "current_density")

    def test_has_predicted_density(self, low_density_result):
        assert hasattr(low_density_result, "predicted_density")

    def test_has_delta(self, low_density_result):
        assert hasattr(low_density_result, "delta")

    def test_has_confidence(self, low_density_result):
        assert hasattr(low_density_result, "confidence")

    def test_has_reasons(self, low_density_result):
        assert hasattr(low_density_result, "reasons")

    def test_current_density_is_float(self, low_density_result):
        assert isinstance(low_density_result.current_density, float)

    def test_predicted_density_is_float(self, low_density_result):
        assert isinstance(low_density_result.predicted_density, float)

    def test_delta_is_float(self, low_density_result):
        assert isinstance(low_density_result.delta, float)

    def test_confidence_is_float(self, low_density_result):
        assert isinstance(low_density_result.confidence, float)

    def test_reasons_is_list(self, low_density_result):
        assert isinstance(low_density_result.reasons, list)

    def test_reasons_items_are_strings(self, low_density_result):
        for r in low_density_result.reasons:
            assert isinstance(r, str)


# ===========================================================================
# predict_density — formula correctness
# ===========================================================================

class TestPredictDensityFormula:

    def test_zero_passengers_adds_only_organic(self):
        result = predict_density(0.3, 0, 200)
        expected = round(0.3 + ORGANIC_GROWTH_RATE, 3)
        assert result.predicted_density == pytest.approx(expected, abs=1e-3)

    def test_arrival_fraction_applied_correctly(self):
        # 100 passengers, capacity 200 → fraction = (100/200)*ARRIVAL_WEIGHT
        result = predict_density(0.0, 100, 200)
        arrival_fraction = (100 / 200) * ARRIVAL_WEIGHT
        expected = round(arrival_fraction + ORGANIC_GROWTH_RATE, 3)
        assert result.predicted_density == pytest.approx(expected, abs=1e-3)

    def test_full_capacity_arrival(self):
        # 200 passengers on 200-cap platform → arrival_fraction = ARRIVAL_WEIGHT
        result = predict_density(0.0, 200, 200)
        expected = round(ARRIVAL_WEIGHT + ORGANIC_GROWTH_RATE, 3)
        assert result.predicted_density == pytest.approx(expected, abs=1e-3)

    def test_current_density_preserved_exactly(self):
        result = predict_density(0.475, 0, 200)
        assert result.current_density == pytest.approx(0.475)

    def test_delta_equals_predicted_minus_current(self):
        result = predict_density(0.4, 50, 200)
        assert result.delta == pytest.approx(
            result.predicted_density - result.current_density, abs=1e-3
        )

    def test_delta_positive_when_increasing(self):
        result = predict_density(0.3, 100, 200)
        assert result.delta > 0

    def test_delta_positive_even_with_zero_passengers(self):
        # Organic growth always adds a positive delta
        result = predict_density(0.3, 0, 200)
        assert result.delta > 0

    def test_large_station_capacity(self):
        # 50 people arriving at a 10 000-cap station — tiny fraction
        result = predict_density(0.1, 50, 10_000)
        expected_arrival = (50 / 10_000) * ARRIVAL_WEIGHT
        expected = round(0.1 + expected_arrival + ORGANIC_GROWTH_RATE, 3)
        assert result.predicted_density == pytest.approx(expected, abs=1e-3)

    def test_small_station_capacity(self):
        result = predict_density(0.2, 10, 20)
        expected_arrival = (10 / 20) * ARRIVAL_WEIGHT
        expected = round(min(0.2 + expected_arrival + ORGANIC_GROWTH_RATE, 1.0), 3)
        assert result.predicted_density == pytest.approx(expected, abs=1e-3)


# ===========================================================================
# predict_density — clamping
# ===========================================================================

class TestPredictDensityClamping:

    def test_never_exceeds_one(self):
        result = predict_density(0.99, 500, 200)
        assert result.predicted_density <= 1.0

    def test_exactly_one_at_ceiling(self):
        result = predict_density(1.0, 500, 200)
        assert result.predicted_density == pytest.approx(1.0)

    def test_never_below_zero(self):
        result = predict_density(0.0, 0, 200)
        assert result.predicted_density >= 0.0

    def test_current_above_one_still_clamps(self):
        # overcrowded platform as starting point
        result = predict_density(1.1, 0, 200)
        assert result.predicted_density == pytest.approx(1.0)

    def test_rounded_to_three_dp(self):
        result = predict_density(1 / 3, 0, 200)
        s = str(result.predicted_density)
        decimals = s.split(".")[-1] if "." in s else ""
        assert len(decimals) <= 3


# ===========================================================================
# predict_density — confidence
# ===========================================================================

class TestPredictDensityConfidence:

    def test_full_confidence_below_threshold(self):
        result = predict_density(HIGH_DENSITY_THRESHOLD - 0.01, 0, 200)
        assert result.confidence == pytest.approx(1.0)

    def test_confidence_reduced_at_threshold(self):
        result = predict_density(HIGH_DENSITY_THRESHOLD, 0, 200)
        expected = round(1.0 - HIGH_DENSITY_CONFIDENCE_PENALTY, 3)
        assert result.confidence == pytest.approx(expected)

    def test_confidence_reduced_above_threshold(self):
        result = predict_density(0.95, 0, 200)
        assert result.confidence < 1.0

    def test_confidence_never_below_zero(self):
        result = predict_density(1.0, 0, 1)
        assert result.confidence >= 0.0

    def test_confidence_never_above_one(self):
        result = predict_density(0.0, 0, 200)
        assert result.confidence <= 1.0

    def test_confidence_range_across_spectrum(self):
        for d in [0.0, 0.3, 0.5, 0.79, 0.80, 0.90, 1.0]:
            r = predict_density(d, 0, 200)
            assert 0.0 <= r.confidence <= 1.0, f"confidence out of range at density={d}"

    def test_high_density_reason_in_reasons(self):
        result = predict_density(HIGH_DENSITY_THRESHOLD, 0, 200)
        assert any("confidence" in r.lower() for r in result.reasons)


# ===========================================================================
# predict_density — reasons
# ===========================================================================

class TestPredictDensityReasons:

    def test_organic_growth_always_present(self):
        result = predict_density(0.3, 0, 200)
        assert any("organic" in r.lower() for r in result.reasons)

    def test_arrival_reason_present_with_passengers(self):
        result = predict_density(0.3, 100, 200)
        assert any("arrival" in r.lower() for r in result.reasons)

    def test_no_arrival_reason_with_zero_passengers(self):
        result = predict_density(0.3, 0, 200)
        assert not any("arrival spike" in r.lower() for r in result.reasons)

    def test_reasons_not_empty(self):
        result = predict_density(0.5, 50, 200)
        assert len(result.reasons) >= 1


# ===========================================================================
# predict_density — invalid / edge inputs
# ===========================================================================

class TestPredictDensityEdgeCases:

    def test_zero_capacity_returns_full(self):
        result = predict_density(0.5, 100, 0)
        assert result.predicted_density == pytest.approx(1.0)

    def test_zero_capacity_confidence_zero(self):
        result = predict_density(0.5, 100, 0)
        assert result.confidence == pytest.approx(0.0)

    def test_zero_capacity_reason_mentions_invalid(self):
        result = predict_density(0.5, 100, 0)
        assert any("invalid" in r.lower() for r in result.reasons)

    def test_negative_capacity_treated_same_as_zero(self):
        result = predict_density(0.5, 100, -1)
        assert result.predicted_density == pytest.approx(1.0)

    def test_zero_passengers_zero_current_density(self):
        result = predict_density(0.0, 0, 200)
        assert result.predicted_density == pytest.approx(ORGANIC_GROWTH_RATE, abs=1e-3)

    def test_very_large_passenger_count_clamped(self):
        result = predict_density(0.0, 1_000_000, 200)
        assert result.predicted_density <= 1.0

    def test_float_current_density_accepted(self):
        result = predict_density(0.3333, 50, 200)
        assert isinstance(result.predicted_density, float)


# ===========================================================================
# predict_density — monotonicity
# ===========================================================================

class TestPredictDensityMonotonicity:

    def test_more_passengers_higher_predicted_density(self):
        low  = predict_density(0.3, 50,  200)
        high = predict_density(0.3, 150, 200)
        assert high.predicted_density >= low.predicted_density

    def test_higher_current_density_higher_predicted(self):
        low  = predict_density(0.2, 50, 200)
        high = predict_density(0.6, 50, 200)
        assert high.predicted_density >= low.predicted_density

    def test_larger_capacity_lower_arrival_impact(self):
        small = predict_density(0.3, 100, 200)
        large = predict_density(0.3, 100, 1000)
        assert large.predicted_density <= small.predicted_density


# ===========================================================================
# build_platform_predictions — batch helper
# ===========================================================================

class TestBuildPlatformPredictions:

    def test_returns_dict(self):
        result = build_platform_predictions(["P1"], {"P1": 0.4}, {"P1": 200}, {"P1": 0})
        assert isinstance(result, dict)

    def test_keyed_by_platform_id(self):
        result = build_platform_predictions(
            ["P1", "P2"],
            {"P1": 0.3, "P2": 0.6},
            {"P1": 200, "P2": 200},
            {"P1": 0,   "P2": 0},
        )
        assert set(result.keys()) == {"P1", "P2"}

    def test_each_value_is_prediction_result(self):
        result = build_platform_predictions(["P1"], {"P1": 0.3}, {"P1": 200}, {"P1": 0})
        assert isinstance(result["P1"], PredictionResult)

    def test_empty_platform_list_returns_empty_dict(self):
        result = build_platform_predictions([], {}, {}, {})
        assert result == {}

    def test_missing_density_defaults_to_zero(self):
        result = build_platform_predictions(["P1"], {}, {"P1": 200}, {"P1": 0})
        assert result["P1"].current_density == pytest.approx(0.0)

    def test_missing_capacity_defaults_to_one(self):
        # capacity=1 → even small arrivals clamp quickly; just assert it runs
        result = build_platform_predictions(["P1"], {"P1": 0.3}, {}, {"P1": 0})
        assert isinstance(result["P1"], PredictionResult)

    def test_missing_incoming_defaults_to_zero(self):
        result = build_platform_predictions(["P1"], {"P1": 0.3}, {"P1": 200}, {})
        expected = round(0.3 + ORGANIC_GROWTH_RATE, 3)
        assert result["P1"].predicted_density == pytest.approx(expected, abs=1e-3)

    def test_multiple_platforms_independent(self):
        result = build_platform_predictions(
            ["P1", "P2"],
            {"P1": 0.2, "P2": 0.8},
            {"P1": 200, "P2": 200},
            {"P1": 0,   "P2": 0},
        )
        assert result["P1"].predicted_density < result["P2"].predicted_density

    def test_all_fields_present_in_batch(self):
        result = build_platform_predictions(
            ["P1"],
            {"P1": 0.5},
            {"P1": 200},
            {"P1": 100},
        )
        p = result["P1"]
        assert hasattr(p, "current_density")
        assert hasattr(p, "predicted_density")
        assert hasattr(p, "delta")
        assert hasattr(p, "confidence")
        assert hasattr(p, "reasons")

    def test_crowded_platform_lower_confidence_in_batch(self):
        result = build_platform_predictions(
            ["P_LOW", "P_HIGH"],
            {"P_LOW": 0.2, "P_HIGH": HIGH_DENSITY_THRESHOLD + 0.01},
            {"P_LOW": 200, "P_HIGH": 200},
            {"P_LOW": 0,   "P_HIGH": 0},
        )
        assert result["P_HIGH"].confidence < result["P_LOW"].confidence

    def test_platform_order_preserved(self):
        ids = ["P3", "P1", "P2"]
        result = build_platform_predictions(
            ids,
            {i: 0.3 for i in ids},
            {i: 200 for i in ids},
            {i: 0   for i in ids},
        )
        assert list(result.keys()) == ids
