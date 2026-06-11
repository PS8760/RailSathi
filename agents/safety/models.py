"""
models.py — Pydantic request/response models.

Mirror the TypeScript types exactly so the Next.js frontend needs zero changes.
All enum values, field names and shapes are identical to the TS side.
"""

from __future__ import annotations

from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field


# ─────────────────────────────────────────────
# Enums
# ─────────────────────────────────────────────

class IncidentType(str, Enum):
    TRAIN_DELAY = "TRAIN_DELAY"
    PLATFORM_CONGESTION = "PLATFORM_CONGESTION"
    SIGNAL_FAILURE = "SIGNAL_FAILURE"
    TRACK_DAMAGE = "TRACK_DAMAGE"
    FIRE_INCIDENT = "FIRE_INCIDENT"
    MEDICAL_EMERGENCY = "MEDICAL_EMERGENCY"
    SECURITY_THREAT = "SECURITY_THREAT"
    POWER_FAILURE = "POWER_FAILURE"
    UNAUTHORIZED_ACCESS = "UNAUTHORIZED_ACCESS"


class RiskCategory(str, Enum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class Impact(str, Enum):
    PASSENGERS = "PASSENGERS"
    OPERATIONS = "OPERATIONS"
    INFRASTRUCTURE = "INFRASTRUCTURE"
    MULTIPLE = "MULTIPLE"


class UrgencyLevel(str, Enum):
    LOW = "LOW"
    MODERATE = "MODERATE"
    HIGH = "HIGH"
    IMMEDIATE = "IMMEDIATE"


class Language(str, Enum):
    en = "en"
    hi = "hi"
    mr = "mr"


class InputModality(str, Enum):
    text = "text"
    image = "image"
    audio = "audio"
    video = "video"


class AlertPriority(str, Enum):
    IMMEDIATE = "IMMEDIATE"
    HIGH = "HIGH"
    NORMAL = "NORMAL"


class EvolutionRisk(str, Enum):
    STABLE = "STABLE"
    ESCALATING = "ESCALATING"
    RAPIDLY_ESCALATING = "RAPIDLY_ESCALATING"
    CONTAINED = "CONTAINED"


class DataQuality(str, Enum):
    RICH = "RICH"
    ADEQUATE = "ADEQUATE"
    SPARSE = "SPARSE"
    AMBIGUOUS = "AMBIGUOUS"


class ResourceUrgency(str, Enum):
    IMMEDIATE = "IMMEDIATE"
    WITHIN_5_MIN = "WITHIN_5_MIN"
    WITHIN_15_MIN = "WITHIN_15_MIN"
    WITHIN_HOUR = "WITHIN_HOUR"


# ─────────────────────────────────────────────
# Sub-models
# ─────────────────────────────────────────────

class AlertChannel(BaseModel):
    role: str
    reason: str
    priority: AlertPriority = AlertPriority.NORMAL


class ResourceRequirement(BaseModel):
    type: str
    count: int
    urgency: ResourceUrgency
    reason: str


class TokenUsage(BaseModel):
    prompt: int = 0
    completion: int = 0
    total: int = 0


class ExecutionInfo(BaseModel):
    agentVersion: str
    modelUsed: str
    latencyMs: int
    tokenUsage: TokenUsage
    attemptCount: int
    reasoningPassMs: int = 0
    synthesisPassMs: int = 0
    validationPassMs: int = 0
    totalPasses: int = 0
    contextEnrichmentApplied: bool = False


# ─────────────────────────────────────────────
# Request body
# ─────────────────────────────────────────────

class ModalityExtras(BaseModel):
    fileName: Optional[str] = None
    captureMethod: Optional[str] = None          # "upload" | "camera" | "recording"
    audioTranscript: Optional[str] = None
    audioDurationSeconds: Optional[float] = None
    videoFrameCount: Optional[int] = None
    videoDurationSeconds: Optional[float] = None
    imageWidth: Optional[int] = None
    imageHeight: Optional[int] = None


class AssessmentRequest(BaseModel):
    incident: str = Field(..., min_length=1, max_length=10_000)
    image: Optional[str] = None               # base64 JPEG
    language: Language = Language.en
    modality: InputModality = InputModality.text
    modalityExtras: ModalityExtras = Field(default_factory=ModalityExtras)
    currentTime: Optional[str] = None         # ISO-8601


# ─────────────────────────────────────────────
# Safety report (LLM output + enrichment)
# ─────────────────────────────────────────────

class SafetyReport(BaseModel):
    # ── Core fields ──────────────────────────
    incidentType: IncidentType
    severity: int = Field(..., ge=1, le=10)
    riskCategory: RiskCategory
    impact: Impact
    urgency: UrgencyLevel
    confidence: float = Field(..., ge=0.0, le=1.0)
    escalationRequired: bool
    requiresHumanReview: bool
    narrativeAnalysis: str
    affectedPassengers: int = Field(..., ge=0)
    locationDetails: str
    alertChannels: list[AlertChannel]
    specificActions: list[str]

    # ── Advanced fields ───────────────────────
    humanWelfareScore: float = Field(default=0.0, ge=0, le=100)
    immediateLifeRisk: bool = False
    incidentEvolutionRisk: EvolutionRisk = EvolutionRisk.STABLE
    estimatedResponseTime: float = 0.0
    timeToAct: float = 0.0
    dataQuality: DataQuality = DataQuality.ADEQUATE
    informationGaps: list[str] = Field(default_factory=list)
    decisionBasis: str = ""
    criticalInsight: str = ""

    # ── Enrichment (computed, not from LLM) ───
    resourcesRequired: list[ResourceRequirement] = Field(default_factory=list)
    passengerVulnerabilityIndex: float = 0.0
    cascadeRisks: list[str] = Field(default_factory=list)
    temporalContextLabel: str = ""
    isPeakHour: bool = False


# ─────────────────────────────────────────────
# API response
# ─────────────────────────────────────────────

class ErrorDetail(BaseModel):
    code: str
    message: str


class AssessmentResponse(BaseModel):
    success: bool
    data: Optional[SafetyReport] = None
    error: Optional[ErrorDetail] = None
    executionInfo: Optional[ExecutionInfo] = None
    ruleOverridesApplied: Optional[list[str]] = None
    agentUpgrades: list[str] = Field(default_factory=list)
    analysisId: str = ""


# ─────────────────────────────────────────────
# Fallback report returned on hard failures
# ─────────────────────────────────────────────

def build_fallback_report() -> SafetyReport:
    return SafetyReport(
        incidentType=IncidentType.TRAIN_DELAY,
        severity=5,
        riskCategory=RiskCategory.MEDIUM,
        impact=Impact.OPERATIONS,
        urgency=UrgencyLevel.MODERATE,
        confidence=0.1,
        escalationRequired=False,
        requiresHumanReview=True,
        narrativeAnalysis="",
        affectedPassengers=0,
        locationDetails="",
        alertChannels=[],
        specificActions=[],
        humanWelfareScore=0.0,
        immediateLifeRisk=False,
        incidentEvolutionRisk=EvolutionRisk.STABLE,
        estimatedResponseTime=0.0,
        timeToAct=0.0,
        dataQuality=DataQuality.AMBIGUOUS,
        informationGaps=[],
        decisionBasis="Assessment failed — manual review required",
        criticalInsight="",
    )
