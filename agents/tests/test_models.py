from __future__ import annotations

import pytest
from pydantic import ValidationError

from safety.models import (
    AssessmentRequest,
    AssessmentResponse,
    ErrorDetail,
    ExecutionInfo,
    IncidentType,
    InputModality,
    Language,
    ResourceRequirement,
    ResourceUrgency,
    RiskCategory,
    SafetyReport,
    TokenUsage,
    UrgencyLevel,
    build_fallback_report,
)


class TestAssessmentRequest:
    def test_valid_request(self):
        req = AssessmentRequest(
            incident="Fire in coach B3 at CST",
            language=Language.en,
            modality=InputModality.text,
        )
        assert req.incident == "Fire in coach B3 at CST"
        assert req.language == Language.en
        assert req.modality == InputModality.text
        assert req.image is None

    def test_minimal_request(self):
        req = AssessmentRequest(incident="Test")
        assert req.incident == "Test"
        assert req.language == Language.en
        assert req.modality == InputModality.text

    def test_empty_incident_raises(self):
        with pytest.raises(ValidationError):
            AssessmentRequest(incident="")

    def test_hindi_language(self):
        req = AssessmentRequest(
            incident="प्लेटफॉर्म 1 पर भीड़",
            language=Language.hi,
            modality=InputModality.text,
        )
        assert req.language == Language.hi

    def test_image_modality_with_base64(self):
        req = AssessmentRequest(
            incident="Smoke near engine",
            image="iVBORw0KGgoAAAANSUhEUg...",
            modality=InputModality.image,
        )
        assert req.image == "iVBORw0KGgoAAAANSUhEUg..."

    def test_modality_extras_default(self):
        req = AssessmentRequest(incident="Test")
        assert req.modalityExtras.fileName is None
        assert req.modalityExtras.captureMethod is None


class TestSafetyReport:
    def test_valid_report(self):
        report = SafetyReport(
            incidentType=IncidentType.FIRE_INCIDENT,
            severity=8,
            riskCategory=RiskCategory.CRITICAL,
            impact="MULTIPLE",
            urgency=UrgencyLevel.IMMEDIATE,
            confidence=0.85,
            escalationRequired=True,
            requiresHumanReview=False,
            narrativeAnalysis="EXPERT BRIEFING: Fire reported...",
            affectedPassengers=500,
            locationDetails="CST Station, Platform 1",
            alertChannels=[],
            specificActions=["Evacuate platform"],
        )
        assert report.severity == 8
        assert report.riskCategory == RiskCategory.CRITICAL
        assert report.humanWelfareScore == 0.0  # default

    def test_severity_out_of_range_low(self):
        with pytest.raises(ValidationError):
            SafetyReport(
                incidentType=IncidentType.TRAIN_DELAY,
                severity=0,
                riskCategory=RiskCategory.LOW,
                impact="OPERATIONS",
                urgency=UrgencyLevel.LOW,
                confidence=0.5,
                escalationRequired=False,
                requiresHumanReview=False,
                narrativeAnalysis="",
                affectedPassengers=0,
                locationDetails="",
                alertChannels=[],
                specificActions=[],
            )

    def test_severity_out_of_range_high(self):
        with pytest.raises(ValidationError):
            SafetyReport(
                incidentType=IncidentType.TRAIN_DELAY,
                severity=11,
                riskCategory=RiskCategory.LOW,
                impact="OPERATIONS",
                urgency=UrgencyLevel.LOW,
                confidence=0.5,
                escalationRequired=False,
                requiresHumanReview=False,
                narrativeAnalysis="",
                affectedPassengers=0,
                locationDetails="",
                alertChannels=[],
                specificActions=[],
            )

    def test_confidence_bounds(self):
        with pytest.raises(ValidationError):
            SafetyReport(
                incidentType=IncidentType.TRAIN_DELAY,
                severity=5,
                riskCategory=RiskCategory.LOW,
                impact="OPERATIONS",
                urgency=UrgencyLevel.LOW,
                confidence=1.5,
                escalationRequired=False,
                requiresHumanReview=False,
                narrativeAnalysis="",
                affectedPassengers=0,
                locationDetails="",
                alertChannels=[],
                specificActions=[],
            )


class TestAssessmentResponse:
    def test_success_response(self):
        resp = AssessmentResponse(
            success=True,
            data=SafetyReport(
                incidentType=IncidentType.TRAIN_DELAY,
                severity=5,
                riskCategory=RiskCategory.MEDIUM,
                impact="OPERATIONS",
                urgency=UrgencyLevel.MODERATE,
                confidence=0.5,
                escalationRequired=False,
                requiresHumanReview=False,
                narrativeAnalysis="",
                affectedPassengers=0,
                locationDetails="",
                alertChannels=[],
                specificActions=[],
            ),
            executionInfo=ExecutionInfo(
                agentVersion="3.0.0",
                modelUsed="llama-3.1-8b-instant",
                latencyMs=1500,
                tokenUsage=TokenUsage(prompt=100, completion=50, total=150),
                attemptCount=1,
            ),
        )
        assert resp.success is True
        assert resp.data is not None
        assert resp.executionInfo.modelUsed == "llama-3.1-8b-instant"

    def test_error_response(self):
        resp = AssessmentResponse(
            success=False,
            error=ErrorDetail(code="RATE_LIMITED", message="Too many requests"),
        )
        assert resp.success is False
        assert resp.error is not None
        assert resp.error.code == "RATE_LIMITED"


class TestBuildFallbackReport:
    def test_defaults(self):
        report = build_fallback_report()
        assert report.incidentType == IncidentType.TRAIN_DELAY
        assert report.severity == 5
        assert report.riskCategory == RiskCategory.MEDIUM
        assert report.confidence == 0.1
        assert report.dataQuality.value == "AMBIGUOUS"
        assert report.requiresHumanReview is True
        assert report.narrativeAnalysis == ""


class TestResourceRequirement:
    def test_valid_resource(self):
        r = ResourceRequirement(
            type="MEDICAL",
            count=2,
            urgency=ResourceUrgency.IMMEDIATE,
            reason="Direct patient care",
        )
        assert r.type == "MEDICAL"
        assert r.count == 2

    def test_zero_count(self):
        r = ResourceRequirement(
            type="TEST",
            count=0,
            urgency=ResourceUrgency.WITHIN_HOUR,
            reason="Test",
        )
        assert r.count == 0
