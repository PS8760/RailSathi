from __future__ import annotations

from typing import Any

import pytest

from safety.models import (
    AlertChannel,
    AssessmentRequest,
    AssessmentResponse,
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
)


@pytest.fixture
def sample_safety_report() -> SafetyReport:
    return SafetyReport(
        incidentType=IncidentType.SIGNAL_FAILURE,
        severity=6,
        riskCategory=RiskCategory.HIGH,
        impact="OPERATIONS",
        urgency=UrgencyLevel.HIGH,
        confidence=0.78,
        escalationRequired=True,
        requiresHumanReview=False,
        narrativeAnalysis="EXPERT BRIEFING: Signal failure at Andheri station...",
        affectedPassengers=200,
        locationDetails="Andheri Station, Platform 2, Western Line",
        alertChannels=[
            AlertChannel(role="STATION_MANAGER", reason="Signal interlocking failure", priority="IMMEDIATE"),
        ],
        specificActions=["ACTION: Dispatch signal maintenance team to Andheri"],
        humanWelfareScore=45.0,
        immediateLifeRisk=False,
    )


@pytest.fixture
def sample_assessment_request() -> AssessmentRequest:
    return AssessmentRequest(
        incident="Signal failure at Andheri station on platform 2. Trains are backed up.",
        language=Language.en,
        modality=InputModality.text,
    )


@pytest.fixture
def sample_reasoning_dict() -> dict[str, Any]:
    return {
        "incidentType": "SIGNAL_FAILURE",
        "inputValidation": {"isRailwayIncident": True, "validityConfidence": 0.95, "rejectionReason": None},
        "evidenceQuality": {
            "modalityAssessment": "Text report from station master",
            "keyObservations": ["Signal interlocking failure at Platform 2"],
            "limitations": ["No visual confirmation"],
            "inferenceRisk": "LOW",
        },
        "situationUnderstanding": {
            "whatHappened": "Signal failure at Andheri station",
            "whereExactly": "Platform 2, Andheri Station, Western Line",
            "whoIsAffected": "Commuter passengers on Western Line",
            "whenContext": "Morning peak hours",
            "immediateHazards": ["Train collision risk", "Passenger confusion"],
            "underlyingCauses": ["Equipment malfunction"],
        },
        "hazardChain": {
            "currentState": "Signal showing red for all approaches",
            "in5Minutes": "Backup starts building",
            "in30Minutes": "Severe delays across Western Line",
            "cascadeRisks": ["Platform congestion", "Missed connections", "Crowd surge"],
            "containmentPoints": ["Manual signaling at Andheri"],
        },
        "severityReasoning": {
            "lifeRiskPresent": False,
            "lifeRiskExplanation": "No direct life risk",
            "injuryProbability": "LOW",
            "operationalDisruption": "Major disruption to Western Line",
            "severityScore": 6,
            "severityJustification": "Signal failure during peak hours",
            "riskCategory": "HIGH",
            "riskJustification": "Operational impact high",
        },
        "passengerImpactAssessment": {
            "estimationMethod": "Platform occupancy + train frequency",
            "baseEstimate": 200,
            "peakHourAdjustment": 1.5,
            "finalEstimate": 300,
            "vulnerablePassengersPresent": False,
            "vulnerabilityFactors": [],
        },
        "responsePriorities": {
            "immediateActions": ["Deploy manual signaling"],
            "shortTermActions": ["Dispatch maintenance team"],
            "coordinationNeeded": ["Station manager", "Control room"],
            "informationNeeded": ["Estimated repair time"],
        },
        "confidenceEvaluation": {
            "dataRichness": "ADEQUATE",
            "keyUncertainties": ["Repair timeline unknown"],
            "assumptionsMade": ["Standard repair time applies"],
            "overallConfidence": 0.78,
            "humanReviewNeeded": False,
            "humanReviewReason": "",
        },
        "expertJudgment": {
            "summary": "Signal failure requires immediate manual intervention",
            "criticalInsight": "Peak hour amplifies disruption",
            "warningSigns": ["Cascading delays"],
            "positiveFactors": ["Maintenance team available"],
        },
    }


@pytest.fixture
def sample_llm_output() -> dict[str, Any]:
    return {
        "incidentType": "SIGNAL_FAILURE",
        "severity": 6,
        "riskCategory": "HIGH",
        "impact": "OPERATIONS",
        "urgency": "HIGH",
        "confidence": 0.78,
        "escalationRequired": True,
        "requiresHumanReview": False,
        "narrativeAnalysis": "EXPERT BRIEFING: Signal failure at Andheri station...",
        "affectedPassengers": 200,
        "locationDetails": "Andheri Station, Platform 2, Western Line",
        "alertChannels": [
            {"role": "STATION_MANAGER", "reason": "Signal interlocking failure", "priority": "IMMEDIATE"},
        ],
        "specificActions": ["ACTION: Dispatch signal maintenance team to Andheri"],
        "humanWelfareScore": 45.0,
        "immediateLifeRisk": False,
        "incidentEvolutionRisk": "ESCALATING",
        "estimatedResponseTime": 15.0,
        "timeToAct": 10.0,
        "dataQuality": "ADEQUATE",
        "informationGaps": ["Repair timeline unknown"],
        "decisionBasis": "Based on station master report",
        "criticalInsight": "Peak hour amplifies disruption",
    }
