"""
rules.py — Post-LLM deterministic rules engine.

These rules enforce Indian Railways safety policy regardless of what the model
outputs. They are non-negotiable overrides applied after every LLM synthesis pass.
Fully auditable: every override is logged with ruleId, field, old value, new value.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Optional

from .models import (
    EvolutionRisk,
    IncidentType,
    RiskCategory,
    SafetyReport,
    UrgencyLevel,
)


# ─────────────────────────────────────────────
# Policy constants
# ─────────────────────────────────────────────

# These incident types ALWAYS require escalation — zero exceptions
_ALWAYS_ESCALATE: frozenset[IncidentType] = frozenset({
    IncidentType.FIRE_INCIDENT,
    IncidentType.MEDICAL_EMERGENCY,
    IncidentType.SECURITY_THREAT,
    IncidentType.TRACK_DAMAGE,
})

# Severity threshold that forces escalation per incident type (None = never threshold-based)
_ESCALATION_BY_SEVERITY: dict[IncidentType, Optional[int]] = {
    IncidentType.TRAIN_DELAY: None,
    IncidentType.PLATFORM_CONGESTION: 7,
    IncidentType.SIGNAL_FAILURE: 6,
    IncidentType.TRACK_DAMAGE: None,
    IncidentType.FIRE_INCIDENT: None,
    IncidentType.MEDICAL_EMERGENCY: None,
    IncidentType.SECURITY_THREAT: None,
    IncidentType.POWER_FAILURE: 7,
    IncidentType.UNAUTHORIZED_ACCESS: 6,
}

# severity → minimum acceptable riskCategory
_SEVERITY_RISK_FLOOR: list[tuple[int, RiskCategory]] = [
    (9, RiskCategory.CRITICAL),
    (7, RiskCategory.HIGH),
    (4, RiskCategory.MEDIUM),
]

# severity → minimum acceptable urgency
_SEVERITY_URGENCY_FLOOR: list[tuple[int, UrgencyLevel]] = [
    (9, UrgencyLevel.IMMEDIATE),
    (7, UrgencyLevel.HIGH),
    (4, UrgencyLevel.MODERATE),
]

_RISK_ORDER: dict[RiskCategory, int] = {
    RiskCategory.LOW: 0, RiskCategory.MEDIUM: 1,
    RiskCategory.HIGH: 2, RiskCategory.CRITICAL: 3,
}
_URGENCY_ORDER: dict[UrgencyLevel, int] = {
    UrgencyLevel.LOW: 0, UrgencyLevel.MODERATE: 1,
    UrgencyLevel.HIGH: 2, UrgencyLevel.IMMEDIATE: 3,
}

_HUMAN_REVIEW_CONFIDENCE_THRESHOLD = 0.65
_CRITICAL_WELFARE_FLOOR = 70


# ─────────────────────────────────────────────
# Override log entry
# ─────────────────────────────────────────────

@dataclass
class RuleApplication:
    rule_id: str
    description: str
    field: str
    previous_value: Any
    new_value: Any

    def to_string(self) -> str:
        return f"[{self.rule_id}] {self.field}: {self.previous_value!r} → {self.new_value!r}"


@dataclass
class RulesResult:
    report: SafetyReport
    applications: list[RuleApplication] = field(default_factory=list)

    def overrides_as_strings(self) -> list[str]:
        return [a.to_string() for a in self.applications]


# ─────────────────────────────────────────────
# Individual rule functions
# ─────────────────────────────────────────────

def _rule_always_escalate(r: SafetyReport, log: list[RuleApplication]) -> SafetyReport:
    if r.incidentType in _ALWAYS_ESCALATE and not r.escalationRequired:
        log.append(RuleApplication(
            rule_id="ESCALATION_MANDATORY_TYPE",
            description=f"{r.incidentType.value} always requires escalation per Indian Railways safety policy",
            field="escalationRequired",
            previous_value=False,
            new_value=True,
        ))
        return r.model_copy(update={"escalationRequired": True})
    return r


def _rule_escalation_by_severity(r: SafetyReport, log: list[RuleApplication]) -> SafetyReport:
    threshold = _ESCALATION_BY_SEVERITY.get(r.incidentType)
    if threshold is not None and r.severity >= threshold and not r.escalationRequired:
        log.append(RuleApplication(
            rule_id="ESCALATION_SEVERITY_THRESHOLD",
            description=f"{r.incidentType.value} severity {r.severity} >= threshold {threshold}",
            field="escalationRequired",
            previous_value=False,
            new_value=True,
        ))
        return r.model_copy(update={"escalationRequired": True})
    return r


def _rule_severity_risk_consistency(r: SafetyReport, log: list[RuleApplication]) -> SafetyReport:
    for min_sev, min_risk in _SEVERITY_RISK_FLOOR:
        if r.severity >= min_sev:
            if _RISK_ORDER[r.riskCategory] < _RISK_ORDER[min_risk]:
                log.append(RuleApplication(
                    rule_id="SEVERITY_RISK_CONSISTENCY",
                    description=f"Severity {r.severity} requires at least {min_risk.value} risk category",
                    field="riskCategory",
                    previous_value=r.riskCategory.value,
                    new_value=min_risk.value,
                ))
                return r.model_copy(update={"riskCategory": min_risk})
            break
    return r


def _rule_severity_urgency_consistency(r: SafetyReport, log: list[RuleApplication]) -> SafetyReport:
    for min_sev, min_urgency in _SEVERITY_URGENCY_FLOOR:
        if r.severity >= min_sev:
            if _URGENCY_ORDER[r.urgency] < _URGENCY_ORDER[min_urgency]:
                log.append(RuleApplication(
                    rule_id="SEVERITY_URGENCY_CONSISTENCY",
                    description=f"Severity {r.severity} requires at least {min_urgency.value} urgency",
                    field="urgency",
                    previous_value=r.urgency.value,
                    new_value=min_urgency.value,
                ))
                return r.model_copy(update={"urgency": min_urgency})
            break
    return r


def _rule_immediate_life_risk(r: SafetyReport, log: list[RuleApplication]) -> SafetyReport:
    if not r.immediateLifeRisk:
        return r

    updates: dict[str, Any] = {}

    if r.urgency != UrgencyLevel.IMMEDIATE:
        log.append(RuleApplication(
            rule_id="LIFE_RISK_URGENCY",
            description="Immediate life risk requires IMMEDIATE urgency",
            field="urgency",
            previous_value=r.urgency.value,
            new_value="IMMEDIATE",
        ))
        updates["urgency"] = UrgencyLevel.IMMEDIATE

    if not r.escalationRequired:
        log.append(RuleApplication(
            rule_id="LIFE_RISK_ESCALATION",
            description="Immediate life risk requires escalation",
            field="escalationRequired",
            previous_value=False,
            new_value=True,
        ))
        updates["escalationRequired"] = True

    if r.severity < 7:
        log.append(RuleApplication(
            rule_id="LIFE_RISK_SEVERITY",
            description="Immediate life risk requires severity >= 7",
            field="severity",
            previous_value=r.severity,
            new_value=7,
        ))
        updates["severity"] = 7

    return r.model_copy(update=updates) if updates else r


def _rule_rapid_escalation_urgency(r: SafetyReport, log: list[RuleApplication]) -> SafetyReport:
    if (
        r.incidentEvolutionRisk == EvolutionRisk.RAPIDLY_ESCALATING
        and _URGENCY_ORDER[r.urgency] < _URGENCY_ORDER[UrgencyLevel.HIGH]
    ):
        log.append(RuleApplication(
            rule_id="RAPID_ESCALATION_URGENCY",
            description="RAPIDLY_ESCALATING incident requires at least HIGH urgency",
            field="urgency",
            previous_value=r.urgency.value,
            new_value="HIGH",
        ))
        return r.model_copy(update={"urgency": UrgencyLevel.HIGH})
    return r


def _rule_confidence_human_review(r: SafetyReport, log: list[RuleApplication]) -> SafetyReport:
    if r.confidence < _HUMAN_REVIEW_CONFIDENCE_THRESHOLD and not r.requiresHumanReview:
        log.append(RuleApplication(
            rule_id="CONFIDENCE_HUMAN_REVIEW",
            description=(
                f"Confidence {r.confidence*100:.0f}% below "
                f"{_HUMAN_REVIEW_CONFIDENCE_THRESHOLD*100:.0f}% threshold"
            ),
            field="requiresHumanReview",
            previous_value=False,
            new_value=True,
        ))
        return r.model_copy(update={"requiresHumanReview": True})
    return r


def _rule_welfare_score_floor(r: SafetyReport, log: list[RuleApplication]) -> SafetyReport:
    if r.riskCategory == RiskCategory.CRITICAL and r.humanWelfareScore < _CRITICAL_WELFARE_FLOOR:
        new_score = max(_CRITICAL_WELFARE_FLOOR, r.humanWelfareScore)
        log.append(RuleApplication(
            rule_id="WELFARE_SCORE_CRITICAL_FLOOR",
            description=f"CRITICAL risk requires humanWelfareScore >= {_CRITICAL_WELFARE_FLOOR}",
            field="humanWelfareScore",
            previous_value=r.humanWelfareScore,
            new_value=new_score,
        ))
        return r.model_copy(update={"humanWelfareScore": new_score})
    return r


# ─────────────────────────────────────────────
# Ordered rule pipeline
# ─────────────────────────────────────────────

_RULES = [
    _rule_always_escalate,
    _rule_escalation_by_severity,
    _rule_immediate_life_risk,
    _rule_severity_risk_consistency,
    _rule_severity_urgency_consistency,
    _rule_rapid_escalation_urgency,
    _rule_confidence_human_review,
    _rule_welfare_score_floor,
]


def apply_rules(report: SafetyReport) -> RulesResult:
    """Apply all deterministic safety rules to the report and return the updated report + audit log."""
    log: list[RuleApplication] = []
    current = report
    for rule in _RULES:
        current = rule(current, log)
    return RulesResult(report=current, applications=log)
