"""
predictor.py
~~~~~~~~~~~~
Lightweight deterministic crowd-density predictor for the RailSathi Route Agent.

No ML frameworks — pure arithmetic only.

Formula
-------
  predicted_density = current_density
                    + (incoming_passengers / capacity) * ARRIVAL_WEIGHT
                    + ORGANIC_GROWTH_RATE

  clamped to [0.0, 1.0]

The result is used by the Route Agent scorer to penalise platforms that are
likely to become congested before a train departs, not just platforms that
are congested right now.

Public surface
--------------
  predict_density(current_density, incoming_passengers, capacity)
      → PredictionResult
  build_platform_predictions(platforms, trains_by_platform)
      → dict[platform_id, PredictionResult]
"""

from __future__ import annotations

from dataclasses import dataclass

# ---------------------------------------------------------------------------
# Tuning constants
# ---------------------------------------------------------------------------

# Fraction of incoming passengers that will actually reach the platform
# (accounting for stairways, queuing, dispersal).
ARRIVAL_WEIGHT     = 0.30

# Small organic growth per prediction window (captures ambient drift).
ORGANIC_GROWTH_RATE = 0.02

# Confidence degrades when current density is already high
# (harder to predict overflow behaviour).
HIGH_DENSITY_CONFIDENCE_PENALTY = 0.15
HIGH_DENSITY_THRESHOLD          = 0.80


# ---------------------------------------------------------------------------
# Output type
# ---------------------------------------------------------------------------

@dataclass
class PredictionResult:
    current_density:   float   # what the crowd agent reported
    predicted_density: float   # what we expect after arrivals
    delta:             float   # predicted - current  (can be negative if 0)
    confidence:        float   # [0.0, 1.0]
    reasons:           list[str]


# ---------------------------------------------------------------------------
# Core prediction function
# ---------------------------------------------------------------------------

def predict_density(
    current_density: float,
    incoming_passengers: int,
    capacity: int,
) -> PredictionResult:
    """
    Predict platform density after *incoming_passengers* arrive.

    Parameters
    ----------
    current_density   : float  — current crowd / capacity  (0.0 → 1.0+)
    incoming_passengers: int   — passengers about to board / alight
    capacity          : int    — maximum platform capacity

    Returns
    -------
    PredictionResult
    """
    reasons: list[str] = []

    if capacity <= 0:
        return PredictionResult(
            current_density=current_density,
            predicted_density=1.0,
            delta=1.0 - current_density,
            confidence=0.0,
            reasons=["invalid capacity — assuming full"],
        )

    # --- arrival contribution ---
    arrival_fraction = (incoming_passengers / capacity) * ARRIVAL_WEIGHT
    if arrival_fraction > 0:
        reasons.append(
            f"arrival spike +{arrival_fraction:.2%} "
            f"({incoming_passengers} pax × {ARRIVAL_WEIGHT} factor / {capacity} cap)"
        )

    # --- organic growth ---
    reasons.append(f"organic drift +{ORGANIC_GROWTH_RATE:.0%}")

    predicted = current_density + arrival_fraction + ORGANIC_GROWTH_RATE
    predicted = round(min(max(predicted, 0.0), 1.0), 3)
    delta = round(predicted - current_density, 3)

    # --- confidence ---
    confidence = 1.0
    if current_density >= HIGH_DENSITY_THRESHOLD:
        confidence -= HIGH_DENSITY_CONFIDENCE_PENALTY
        reasons.append(
            f"confidence reduced (current density {current_density:.0%} is high)"
        )
    confidence = round(min(max(confidence, 0.0), 1.0), 3)

    return PredictionResult(
        current_density=round(current_density, 3),
        predicted_density=predicted,
        delta=delta,
        confidence=confidence,
        reasons=reasons,
    )


# ---------------------------------------------------------------------------
# Batch helper used by the route agent scorer
# ---------------------------------------------------------------------------

def build_platform_predictions(
    platform_ids: list[str],
    current_densities: dict[str, float],
    capacities: dict[str, int],
    incoming_by_platform: dict[str, int],
) -> dict[str, PredictionResult]:
    """
    Predict future density for each platform in *platform_ids*.

    Parameters
    ----------
    platform_ids          : list of platform IDs to evaluate
    current_densities     : { platform_id: float }
    capacities            : { platform_id: int }
    incoming_by_platform  : { platform_id: int } — expected arrivals per platform
                            (use 0 if no train is headed there)

    Returns
    -------
    { platform_id: PredictionResult }
    """
    return {
        pid: predict_density(
            current_density=current_densities.get(pid, 0.0),
            incoming_passengers=incoming_by_platform.get(pid, 0),
            capacity=capacities.get(pid, 1),
        )
        for pid in platform_ids
    }
