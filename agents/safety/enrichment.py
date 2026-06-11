"""
enrichment.py — Post-rules enrichment pass.

Computes fields that are derived deterministically from the report + reasoning data:
  - Resource requirements (type, count, urgency)
  - Cascade risks from reasoning chain
  - Passenger vulnerability index
  - Temporal context label
  - Confidence penalty for media quality issues
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Optional

from .models import (
    DataQuality,
    EvolutionRisk,
    IncidentType,
    InputModality,
    ResourceRequirement,
    ResourceUrgency,
    SafetyReport,
    UrgencyLevel,
)

logger = logging.getLogger(__name__)


# ─────────────────────────────────────────────
# Confidence penalty constants
# ─────────────────────────────────────────────

_PENALTY_VISION_FALLBACK = 0.15
_PENALTY_NO_AUDIO_TRANSCRIPT = 0.12
_PENALTY_SINGLE_VIDEO_FRAME = 0.08


# ─────────────────────────────────────────────
# Resource requirements
# ─────────────────────────────────────────────

def _derive_resources(report: SafetyReport) -> list[ResourceRequirement]:
    urgency: ResourceUrgency = (
        ResourceUrgency.IMMEDIATE if report.urgency == UrgencyLevel.IMMEDIATE
        else ResourceUrgency.WITHIN_5_MIN if report.urgency == UrgencyLevel.HIGH
        else ResourceUrgency.WITHIN_15_MIN
    )

    it = report.incidentType

    if it == IncidentType.FIRE_INCIDENT:
        return [
            ResourceRequirement(type="FIRE", count=2, urgency=ResourceUrgency.IMMEDIATE, reason="Fire suppression and evacuation coordination"),
            ResourceRequirement(type="MEDICAL", count=3, urgency=ResourceUrgency.IMMEDIATE, reason="Burns, smoke inhalation casualties"),
            ResourceRequirement(type="CROWD_CONTROL", count=6, urgency=ResourceUrgency.IMMEDIATE, reason="Panic crowd evacuation management"),
            ResourceRequirement(type="MANAGEMENT", count=1, urgency=ResourceUrgency.IMMEDIATE, reason="Emergency command authority"),
        ]

    if it == IncidentType.MEDICAL_EMERGENCY:
        return [
            ResourceRequirement(type="MEDICAL", count=2, urgency=ResourceUrgency.IMMEDIATE, reason="Direct patient resuscitation/care"),
            ResourceRequirement(type="SECURITY", count=2, urgency=ResourceUrgency.WITHIN_5_MIN, reason="Crowd clearance, access route for ambulance"),
        ]

    if it == IncidentType.SECURITY_THREAT:
        return [
            ResourceRequirement(type="SECURITY", count=6, urgency=ResourceUrgency.IMMEDIATE, reason="Threat neutralization and perimeter control"),
            ResourceRequirement(type="MANAGEMENT", count=1, urgency=ResourceUrgency.WITHIN_5_MIN, reason="Incident command, law enforcement liaison"),
            ResourceRequirement(type="CROWD_CONTROL", count=4, urgency=ResourceUrgency.WITHIN_5_MIN, reason="Evacuation management"),
        ]

    if it == IncidentType.PLATFORM_CONGESTION:
        staff_count = max(3, -(-report.affectedPassengers // 150))  # ceil division
        return [
            ResourceRequirement(type="CROWD_CONTROL", count=staff_count, urgency=urgency, reason="Crowd dispersal, crush prevention"),
            ResourceRequirement(type="OPERATIONS", count=2, urgency=urgency, reason="Train holding, boarding coordination"),
        ]

    if it == IncidentType.TRACK_DAMAGE:
        return [
            ResourceRequirement(type="OPERATIONS", count=4, urgency=ResourceUrgency.WITHIN_5_MIN, reason="Emergency track inspection team"),
            ResourceRequirement(type="MANAGEMENT", count=1, urgency=ResourceUrgency.WITHIN_5_MIN, reason="Train movement suspension authority"),
            ResourceRequirement(type="SECURITY", count=2, urgency=ResourceUrgency.WITHIN_15_MIN, reason="Track area cordon, unauthorized access prevention"),
        ]

    if it == IncidentType.SIGNAL_FAILURE:
        return [
            ResourceRequirement(type="OPERATIONS", count=2, urgency=ResourceUrgency.WITHIN_5_MIN, reason="Manual signalling team deployment"),
            ResourceRequirement(type="MANAGEMENT", count=1, urgency=urgency, reason="Train control authority during manual operation"),
        ]

    if it == IncidentType.POWER_FAILURE:
        return [
            ResourceRequirement(type="OPERATIONS", count=3, urgency=ResourceUrgency.WITHIN_5_MIN, reason="Backup power activation, OHE isolation"),
            ResourceRequirement(type="CROWD_CONTROL", count=2, urgency=urgency, reason="Passenger management in darkened/disrupted areas"),
        ]

    if it == IncidentType.UNAUTHORIZED_ACCESS:
        return [
            ResourceRequirement(type="SECURITY", count=4, urgency=ResourceUrgency.IMMEDIATE, reason="Intruder apprehension, track clearance"),
            ResourceRequirement(type="OPERATIONS", count=1, urgency=ResourceUrgency.IMMEDIATE, reason="Train halt authority on affected section"),
        ]

    # default
    return [ResourceRequirement(type="OPERATIONS", count=1, urgency=urgency, reason="Incident response coordination")]


# ─────────────────────────────────────────────
# Temporal context
# ─────────────────────────────────────────────

def _get_temporal_label(current_time: Optional[datetime] = None) -> tuple[str, bool]:
    """Returns (label, is_peak_hour)."""
    hour = (current_time or datetime.now(timezone.utc)).hour
    if hour < 5:
        return "LATE_NIGHT", False
    if hour < 7:
        return "EARLY_MORNING", False
    if hour < 10:
        return "MORNING_PEAK", True
    if hour < 16:
        return "MIDDAY", False
    if hour < 20:
        return "EVENING_PEAK", True
    if hour < 23:
        return "NIGHT", False
    return "LATE_NIGHT", False


# ─────────────────────────────────────────────
# Main enrichment function
# ─────────────────────────────────────────────

def enrich_report(
    report: SafetyReport,
    reasoning: dict,
    *,
    modality: InputModality,
    used_vision_fallback: bool,
    has_audio_transcript: bool,
    video_frame_count: Optional[int],
    current_time: Optional[str] = None,
) -> SafetyReport:
    """
    Apply all enrichment steps and confidence penalties, returning updated report.
    """
    updates: dict = {}

    # ── Resource requirements ─────────────────
    updates["resourcesRequired"] = _derive_resources(report)

    # ── Cascade risks from reasoning chain ────
    hazard_chain: dict = reasoning.get("hazardChain", {}) or {}
    cascade_risks: list[str] = [
        str(r) for r in (hazard_chain.get("cascadeRisks") or [])
        if r
    ][:4]
    updates["cascadeRisks"] = cascade_risks

    # ── Passenger vulnerability index ─────────
    passenger_data: dict = reasoning.get("passengerImpactAssessment", {}) or {}
    if passenger_data:
        vuln_factors: list = passenger_data.get("vulnerabilityFactors") or []
        updates["passengerVulnerabilityIndex"] = (
            min(0.95, 0.3 + len(vuln_factors) * 0.12)
            if passenger_data.get("vulnerablePassengersPresent")
            else 0.1
        )

    # ── Temporal context ──────────────────────
    parsed_time: Optional[datetime] = None
    if current_time:
        try:
            parsed_time = datetime.fromisoformat(current_time)
        except (ValueError, TypeError):
            pass
    label, is_peak = _get_temporal_label(parsed_time)
    updates["temporalContextLabel"] = label
    updates["isPeakHour"] = is_peak

    # ── Confidence penalties for media issues ─
    penalty = 0.0
    info_gaps: list[str] = list(report.informationGaps)

    if used_vision_fallback:
        penalty += _PENALTY_VISION_FALLBACK
        info_gaps.append("Visual image could not be analyzed — vision model unavailable, text-only assessment")

    if modality == InputModality.audio and not has_audio_transcript:
        penalty += _PENALTY_NO_AUDIO_TRANSCRIPT
        info_gaps.append("Audio transcript unavailable — assessment based on context description only")

    if modality == InputModality.video and (not video_frame_count or video_frame_count <= 1):
        penalty += _PENALTY_SINGLE_VIDEO_FRAME
        info_gaps.append("Only single video frame analyzed — full temporal sequence unavailable")

    if penalty > 0:
        updates["confidence"] = max(0.0, min(1.0, report.confidence - penalty))
    updates["informationGaps"] = list(dict.fromkeys(info_gaps))  # deduplicate, preserve order

    return report.model_copy(update=updates)
