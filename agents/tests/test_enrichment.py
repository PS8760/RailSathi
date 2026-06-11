from __future__ import annotations

from safety.enrichment import enrich_report
from safety.models import (
    IncidentType,
    InputModality,
    ResourceUrgency,
    SafetyReport,
    UrgencyLevel,
)


def _minimal_report(**overrides) -> SafetyReport:
    defaults = dict(
        incidentType=IncidentType.TRAIN_DELAY,
        severity=5,
        riskCategory="MEDIUM",
        impact="OPERATIONS",
        urgency=UrgencyLevel.MODERATE,
        confidence=0.7,
        escalationRequired=False,
        requiresHumanReview=False,
        narrativeAnalysis="Test",
        affectedPassengers=0,
        locationDetails="",
        alertChannels=[],
        specificActions=[],
        humanWelfareScore=50.0,
        immediateLifeRisk=False,
    )
    defaults.update(overrides)
    return SafetyReport(**defaults)


class TestResourceDerivation:
    def test_fire_incident_resources(self):
        report = _minimal_report(incidentType=IncidentType.FIRE_INCIDENT, urgency=UrgencyLevel.IMMEDIATE)
        enriched = enrich_report(report, {}, modality=InputModality.text, used_vision_fallback=False, has_audio_transcript=False, video_frame_count=None)
        types = [r.type for r in enriched.resourcesRequired]
        assert "FIRE" in types
        assert "MEDICAL" in types
        assert "CROWD_CONTROL" in types
        assert all(r.urgency == ResourceUrgency.IMMEDIATE for r in enriched.resourcesRequired)

    def test_medical_emergency_resources(self):
        report = _minimal_report(incidentType=IncidentType.MEDICAL_EMERGENCY)
        enriched = enrich_report(report, {}, modality=InputModality.text, used_vision_fallback=False, has_audio_transcript=False, video_frame_count=None)
        types = [r.type for r in enriched.resourcesRequired]
        assert "MEDICAL" in types
        assert "SECURITY" in types

    def test_track_damage_resources(self):
        report = _minimal_report(incidentType=IncidentType.TRACK_DAMAGE)
        enriched = enrich_report(report, {}, modality=InputModality.text, used_vision_fallback=False, has_audio_transcript=False, video_frame_count=None)
        types = [r.type for r in enriched.resourcesRequired]
        assert "OPERATIONS" in types
        assert "MANAGEMENT" in types

    def test_platform_congestion_staff_scaling(self):
        report = _minimal_report(incidentType=IncidentType.PLATFORM_CONGESTION, affectedPassengers=500)
        enriched = enrich_report(report, {}, modality=InputModality.text, used_vision_fallback=False, has_audio_transcript=False, video_frame_count=None)
        crowd = [r for r in enriched.resourcesRequired if r.type == "CROWD_CONTROL"]
        assert crowd
        assert crowd[0].count >= 3


class TestCascadeRisks:
    def test_extracts_from_reasoning(self):
        reasoning = {
            "hazardChain": {
                "cascadeRisks": ["Platform congestion", "Missed connections", "Crowd surge", "Extra risk", "Another risk"],
            },
        }
        report = _minimal_report()
        enriched = enrich_report(report, reasoning, modality=InputModality.text, used_vision_fallback=False, has_audio_transcript=False, video_frame_count=None)
        assert len(enriched.cascadeRisks) <= 4
        assert "Platform congestion" in enriched.cascadeRisks

    def test_empty_when_no_risks(self):
        report = _minimal_report()
        enriched = enrich_report(report, {}, modality=InputModality.text, used_vision_fallback=False, has_audio_transcript=False, video_frame_count=None)
        assert enriched.cascadeRisks == []


class TestConfidencePenalties:
    def test_vision_fallback_penalty(self):
        report = _minimal_report(confidence=0.9)
        enriched = enrich_report(report, {}, modality=InputModality.text, used_vision_fallback=True, has_audio_transcript=False, video_frame_count=None)
        assert enriched.confidence < 0.9
        assert any("vision" in gap.lower() for gap in enriched.informationGaps)

    def test_no_audio_transcript_penalty(self):
        report = _minimal_report(confidence=0.8)
        enriched = enrich_report(report, {}, modality=InputModality.audio, used_vision_fallback=False, has_audio_transcript=False, video_frame_count=None)
        assert enriched.confidence < 0.8

    def test_single_video_frame_penalty(self):
        report = _minimal_report(confidence=0.8)
        enriched = enrich_report(report, {}, modality=InputModality.video, used_vision_fallback=False, has_audio_transcript=False, video_frame_count=1)
        assert enriched.confidence < 0.8

    def test_combined_penalties(self):
        report = _minimal_report(confidence=1.0)
        enriched = enrich_report(report, {}, modality=InputModality.video, used_vision_fallback=True, has_audio_transcript=False, video_frame_count=1)
        assert enriched.confidence == 0.77  # 1.0 - 0.15 (vision fallback) - 0.08 (single frame) = 0.77


class TestTemporalContext:
    def test_temporal_label_present(self):
        from datetime import datetime, timezone
        dt = datetime(2026, 3, 15, 14, 30, tzinfo=timezone.utc)  # afternoon
        report = _minimal_report()
        enriched = enrich_report(report, {}, modality=InputModality.text, used_vision_fallback=False, has_audio_transcript=False, video_frame_count=None, current_time=dt.isoformat())
        assert enriched.temporalContextLabel in ("MIDDAY",)
        assert enriched.isPeakHour is False

    def test_morning_peak(self):
        from datetime import datetime, timezone
        dt = datetime(2026, 3, 15, 8, 30, tzinfo=timezone.utc)
        report = _minimal_report()
        enriched = enrich_report(report, {}, modality=InputModality.text, used_vision_fallback=False, has_audio_transcript=False, video_frame_count=None, current_time=dt.isoformat())
        assert enriched.temporalContextLabel == "MORNING_PEAK"
        assert enriched.isPeakHour is True

    def test_invalid_time_falls_back(self):
        report = _minimal_report()
        enriched = enrich_report(report, {}, modality=InputModality.text, used_vision_fallback=False, has_audio_transcript=False, video_frame_count=None, current_time="not-a-date")
        assert isinstance(enriched.temporalContextLabel, str)
        assert isinstance(enriched.isPeakHour, bool)


class TestPassengerVulnerability:
    def test_vulnerable_passengers_present(self):
        reasoning = {
            "passengerImpactAssessment": {
                "vulnerablePassengersPresent": True,
                "vulnerabilityFactors": ["Elderly", "Children", "Disabled"],
            },
        }
        report = _minimal_report()
        enriched = enrich_report(report, reasoning, modality=InputModality.text, used_vision_fallback=False, has_audio_transcript=False, video_frame_count=None)
        assert enriched.passengerVulnerabilityIndex > 0.3

    def test_no_vulnerable_passengers(self):
        reasoning = {
            "passengerImpactAssessment": {
                "vulnerablePassengersPresent": False,
                "vulnerabilityFactors": [],
            },
        }
        report = _minimal_report()
        enriched = enrich_report(report, reasoning, modality=InputModality.text, used_vision_fallback=False, has_audio_transcript=False, video_frame_count=None)
        assert enriched.passengerVulnerabilityIndex == 0.1
