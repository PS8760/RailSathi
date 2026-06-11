from __future__ import annotations

from safety.models import (
    AlertChannel,
    EvolutionRisk,
    IncidentType,
    RiskCategory,
    SafetyReport,
    UrgencyLevel,
)
from safety.rules import apply_rules


def _report(**overrides) -> SafetyReport:
    defaults = dict(
        incidentType=IncidentType.TRAIN_DELAY,
        severity=5,
        riskCategory=RiskCategory.MEDIUM,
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
        incidentEvolutionRisk=EvolutionRisk.STABLE,
    )
    defaults.update(overrides)
    return SafetyReport(**defaults)


class TestAlwaysEscalate:
    def test_fire_mandatory_escalation(self):
        r = _report(incidentType=IncidentType.FIRE_INCIDENT, escalationRequired=False)
        result = apply_rules(r)
        assert result.report.escalationRequired is True
        assert any("ESCALATION_MANDATORY_TYPE" in a.rule_id for a in result.applications)

    def test_medical_mandatory_escalation(self):
        r = _report(incidentType=IncidentType.MEDICAL_EMERGENCY, escalationRequired=False)
        result = apply_rules(r)
        assert result.report.escalationRequired is True

    def test_track_damage_mandatory_escalation(self):
        r = _report(incidentType=IncidentType.TRACK_DAMAGE, escalationRequired=False)
        result = apply_rules(r)
        assert result.report.escalationRequired is True

    def test_security_threat_mandatory_escalation(self):
        r = _report(incidentType=IncidentType.SECURITY_THREAT, escalationRequired=False)
        result = apply_rules(r)
        assert result.report.escalationRequired is True

    def test_train_delay_not_mandatory(self):
        r = _report(incidentType=IncidentType.TRAIN_DELAY, escalationRequired=False)
        result = apply_rules(r)
        assert result.report.escalationRequired is False


class TestEscalationBySeverity:
    def test_platform_congestion_high_severity(self):
        r = _report(incidentType=IncidentType.PLATFORM_CONGESTION, severity=8, escalationRequired=False)
        result = apply_rules(r)
        assert result.report.escalationRequired is True

    def test_platform_congestion_low_severity(self):
        r = _report(incidentType=IncidentType.PLATFORM_CONGESTION, severity=5, escalationRequired=False)
        result = apply_rules(r)
        assert result.report.escalationRequired is False

    def test_signal_failure_threshold(self):
        r = _report(incidentType=IncidentType.SIGNAL_FAILURE, severity=6, escalationRequired=False)
        result = apply_rules(r)
        assert result.report.escalationRequired is True

    def test_signal_failure_below_threshold(self):
        r = _report(incidentType=IncidentType.SIGNAL_FAILURE, severity=5, escalationRequired=False)
        result = apply_rules(r)
        assert result.report.escalationRequired is False


class TestSeverityRiskConsistency:
    def test_severity_9_requires_critical(self):
        r = _report(severity=9, riskCategory=RiskCategory.HIGH)
        result = apply_rules(r)
        assert result.report.riskCategory == RiskCategory.CRITICAL

    def test_severity_7_requires_high(self):
        r = _report(severity=7, riskCategory=RiskCategory.MEDIUM)
        result = apply_rules(r)
        assert result.report.riskCategory == RiskCategory.HIGH

    def test_severity_4_requires_medium(self):
        r = _report(severity=4, riskCategory=RiskCategory.LOW)
        result = apply_rules(r)
        assert result.report.riskCategory == RiskCategory.MEDIUM

    def test_severity_3_no_change(self):
        r = _report(severity=3, riskCategory=RiskCategory.LOW)
        result = apply_rules(r)
        assert result.report.riskCategory == RiskCategory.LOW


class TestSeverityUrgencyConsistency:
    def test_severity_9_requires_immediate(self):
        r = _report(severity=9, urgency=UrgencyLevel.HIGH)
        result = apply_rules(r)
        assert result.report.urgency == UrgencyLevel.IMMEDIATE

    def test_severity_7_requires_high(self):
        r = _report(severity=7, urgency=UrgencyLevel.MODERATE)
        result = apply_rules(r)
        assert result.report.urgency == UrgencyLevel.HIGH


class TestImmediateLifeRisk:
    def test_life_risk_sets_urgency(self):
        r = _report(immediateLifeRisk=True, urgency=UrgencyLevel.MODERATE)
        result = apply_rules(r)
        assert result.report.urgency == UrgencyLevel.IMMEDIATE

    def test_life_risk_sets_escalation(self):
        r = _report(immediateLifeRisk=True, escalationRequired=False)
        result = apply_rules(r)
        assert result.report.escalationRequired is True

    def test_life_risk_boosts_severity(self):
        r = _report(immediateLifeRisk=True, severity=3)
        result = apply_rules(r)
        assert result.report.severity == 7

    def test_no_life_risk_no_change(self):
        r = _report(immediateLifeRisk=False, urgency=UrgencyLevel.MODERATE)
        result = apply_rules(r)
        assert result.report.urgency == UrgencyLevel.MODERATE


class TestRapidEscalationUrgency:
    def test_rapidly_escalating_needs_high(self):
        r = _report(incidentEvolutionRisk=EvolutionRisk.RAPIDLY_ESCALATING, urgency=UrgencyLevel.MODERATE)
        result = apply_rules(r)
        assert result.report.urgency == UrgencyLevel.HIGH

    def test_contained_no_change(self):
        r = _report(incidentEvolutionRisk=EvolutionRisk.CONTAINED, urgency=UrgencyLevel.MODERATE)
        result = apply_rules(r)
        assert result.report.urgency == UrgencyLevel.MODERATE


class TestConfidenceHumanReview:
    def test_low_confidence_triggers_review(self):
        r = _report(confidence=0.3, requiresHumanReview=False)
        result = apply_rules(r)
        assert result.report.requiresHumanReview is True

    def test_high_confidence_no_review(self):
        r = _report(confidence=0.8, requiresHumanReview=False)
        result = apply_rules(r)
        assert result.report.requiresHumanReview is False


class TestWelfareScoreFloor:
    def test_critical_risk_floor_applied(self):
        r = _report(riskCategory=RiskCategory.CRITICAL, humanWelfareScore=30)
        result = apply_rules(r)
        assert result.report.humanWelfareScore >= 70

    def test_high_risk_no_floor(self):
        r = _report(riskCategory=RiskCategory.HIGH, humanWelfareScore=30)
        result = apply_rules(r)
        assert result.report.humanWelfareScore == 30


class TestAuditLog:
    def test_applications_logged(self):
        r = _report(
            incidentType=IncidentType.FIRE_INCIDENT,
            escalationRequired=False,
            severity=9,
            riskCategory=RiskCategory.LOW,
        )
        result = apply_rules(r)
        assert len(result.applications) > 0
        strings = result.overrides_as_strings()
        assert all(s.startswith("[") for s in strings)

    def test_no_overrides_empty_log(self):
        r = _report(
            severity=3,
            riskCategory=RiskCategory.LOW,
            urgency=UrgencyLevel.LOW,
            confidence=0.9,
            requiresHumanReview=False,
            escalationRequired=False,
            immediateLifeRisk=False,
        )
        result = apply_rules(r)
        assert len(result.applications) == 0
