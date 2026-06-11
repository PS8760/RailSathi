from __future__ import annotations

import json
import logging
import random
import string
import time
from dataclasses import dataclass, field
from typing import Optional

from .config import settings
from .enrichment import enrich_report
from .llm_client import (
    LlmResult,
    ReasoningCallResult,
    call_llm,
    call_reasoning,
    extract_json,
)
from .models import (
    AssessmentRequest,
    AssessmentResponse,
    DataQuality,
    ErrorDetail,
    ExecutionInfo,
    IncidentType,
    InputModality,
    SafetyReport,
    TokenUsage,
    build_fallback_report,
)
from .prompts import (
    build_modality_incident_text,
    build_reasoning_messages,
    build_synthesis_messages,
    build_temporal_hint,
    preclassify_incident,
)
from .rules import apply_rules
from .sanitizer import sanitize

logger = logging.getLogger(__name__)

_counter = 0


def _new_analysis_id() -> str:
    global _counter
    _counter += 1
    suffix = "".join(random.choices(string.ascii_lowercase + string.digits, k=4))
    ts = format(int(time.time() * 1000), "x")
    return f"ADV-{ts}-{suffix}-{_counter}"


@dataclass
class _Totals:
    prompt: int = 0
    completion: int = 0
    total: int = 0
    attempts: int = 0

    def add(self, r: LlmResult) -> None:
        self.prompt += r.prompt_tokens
        self.completion += r.completion_tokens
        self.total += r.total_tokens
        self.attempts += r.attempts


def _fail(
    analysis_id: str,
    start_ms: float,
    code: str,
    message: str,
    totals: _Totals,
    reasoning_ms: int = 0,
    synthesis_ms: int = 0,
    validation_ms: int = 0,
    total_passes: int = 0,
    raw_response: Optional[str] = None,
) -> AssessmentResponse:
    latency = int(time.monotonic() * 1000 - start_ms)
    return AssessmentResponse(
        success=False,
        data=None,
        error=ErrorDetail(code=code, message=message),
        executionInfo=ExecutionInfo(
            agentVersion=settings.agent_version,
            modelUsed=settings.groq_reasoning_model,
            latencyMs=latency,
            tokenUsage=TokenUsage(
                prompt=totals.prompt,
                completion=totals.completion,
                total=totals.total,
            ),
            attemptCount=totals.attempts,
            reasoningPassMs=reasoning_ms,
            synthesisPassMs=synthesis_ms,
            validationPassMs=validation_ms,
            totalPasses=total_passes,
            contextEnrichmentApplied=False,
        ),
        agentUpgrades=[],
        analysisId=analysis_id,
    )


async def assess_incident(request: AssessmentRequest) -> AssessmentResponse:
    analysis_id = _new_analysis_id()
    start_ms = time.monotonic() * 1000
    totals = _Totals()

    modality = request.modality
    language = request.language
    extras = request.modalityExtras
    incident_text_raw = request.incident.strip()

    # ── Step 0: Pre-classification (fast, no LLM) ──
    preclassify_result = preclassify_incident(incident_text_raw)
    if preclassify_result == "NON_INCIDENT":
        logger.info("[%s] Rejected by pre-classifier", analysis_id)
        return _fail(
            analysis_id, start_ms, "INVALID_INPUT",
            "This does not appear to describe a railway safety incident. "
            "Please describe a specific railway incident — e.g. 'Fire in Coach B3', "
            "'Signal failure at Andheri station', 'Passenger collapsed on Platform 1'.",
            totals, total_passes=0,
        )

    # Build rich incident text
    incident_text = build_modality_incident_text(
        user_description=incident_text_raw,
        modality=modality,
        file_name=extras.fileName,
        capture_method=extras.captureMethod,
        audio_transcript=extras.audioTranscript,
        audio_duration_seconds=extras.audioDurationSeconds,
        video_frame_count=extras.videoFrameCount,
        video_duration_seconds=extras.videoDurationSeconds,
        image_width=extras.imageWidth,
        image_height=extras.imageHeight,
    )

    temporal_hint = build_temporal_hint(request.currentTime)

    # ── Pass 1: Reasoning ─────────────────────────────────────────────────
    reasoning_start_ms = time.monotonic() * 1000

    reasoning_messages = build_reasoning_messages(
        incident_text=incident_text,
        language=language,
        temporal_hint=temporal_hint,
        modality=modality,
        image_base64=request.image,
    )

    try:
        reasoning_call: ReasoningCallResult = await call_reasoning(
            messages=reasoning_messages,
            has_image=bool(request.image),
        )
    except Exception as exc:
        msg = str(exc)
        code = "RATE_LIMITED" if "rate limit" in msg.lower() else "ASSESSMENT_FAILED"
        logger.error("[%s] Reasoning pass failed: %s", analysis_id, msg)
        return _fail(
            analysis_id, start_ms, code, f"Reasoning pass failed: {msg}",
            totals,
            reasoning_ms=int(time.monotonic() * 1000 - reasoning_start_ms),
            total_passes=1,
        )

    totals.add(reasoning_call.result)
    reasoning_ms = int(time.monotonic() * 1000 - reasoning_start_ms)
    used_vision_fallback = reasoning_call.used_vision_fallback

    try:
        reasoning_data = extract_json(reasoning_call.result.content)
    except ValueError as exc:
        logger.error("[%s] Reasoning JSON parse failed: %s", analysis_id, exc)
        return _fail(
            analysis_id, start_ms, "PARSE_ERROR", f"Reasoning parse failed: {exc}",
            totals, reasoning_ms=reasoning_ms, total_passes=1,
        )

    # Check pre-classification from LLM reasoning
    input_val = reasoning_data.get("inputValidation", {}) or {}
    if not input_val.get("isRailwayIncident", True):
        reason = input_val.get("rejectionReason") or "Input does not describe a valid railway safety incident"
        return _fail(
            analysis_id, start_ms, "INVALID_INPUT", reason,
            totals, reasoning_ms=reasoning_ms, total_passes=1,
        )

    # ── Pass 2: Synthesis ─────────────────────────────────────────────────
    synthesis_start_ms = time.monotonic() * 1000

    # Extract incidentType from reasoning chain so synthesis uses it directly
    reasoning_type = reasoning_data.get("incidentType") or ""

    synthesis_messages = build_synthesis_messages(
        incident_text=incident_text,
        reasoning_chain_json=json.dumps(reasoning_data, indent=2),
        language=language,
        modality=modality,
        used_vision_fallback=used_vision_fallback,
        has_audio_transcript=bool(extras.audioTranscript),
        audio_transcript=extras.audioTranscript,
        video_frame_count=extras.videoFrameCount,
        incident_type_override=reasoning_type or None,
    )

    try:
        synthesis_result = await call_llm(
            messages=synthesis_messages,
            model=settings.groq_synthesis_model,
            temperature=settings.synthesis_temperature,
            max_tokens=settings.synthesis_max_tokens,
            label="SYNTHESIS",
            fallback_model=settings.groq_fallback_synthesis_model,
        )
    except Exception as exc:
        msg = str(exc)
        code = "RATE_LIMITED" if "rate limit" in msg.lower() else "ASSESSMENT_FAILED"
        logger.error("[%s] Synthesis pass failed: %s", analysis_id, msg)
        return _fail(
            analysis_id, start_ms, code, f"Synthesis pass failed: {msg}",
            totals, reasoning_ms=reasoning_ms,
            synthesis_ms=int(time.monotonic() * 1000 - synthesis_start_ms),
            total_passes=2,
        )

    totals.add(synthesis_result)
    synthesis_ms = int(time.monotonic() * 1000 - synthesis_start_ms)

    try:
        raw_report_dict = extract_json(synthesis_result.content)
    except ValueError as exc:
        logger.error("[%s] Synthesis JSON parse failed: %s", analysis_id, exc)
        return _fail(
            analysis_id, start_ms, "PARSE_ERROR", f"Synthesis parse failed: {exc}",
            totals, reasoning_ms=reasoning_ms, synthesis_ms=synthesis_ms,
            total_passes=2, raw_response=synthesis_result.content,
        )

    # ── Pass 3: Sanitise + validate + rules ───────────────────────────────
    validation_start_ms = time.monotonic() * 1000

    clean_dict = sanitize(raw_report_dict)

    try:
        report = SafetyReport.model_validate(clean_dict)
    except Exception as exc:
        logger.error("[%s] SafetyReport validation failed: %s", analysis_id, exc)
        return _fail(
            analysis_id, start_ms, "VALIDATION_ERROR", f"Validation failed: {exc}",
            totals, reasoning_ms=reasoning_ms, synthesis_ms=synthesis_ms,
            validation_ms=int(time.monotonic() * 1000 - validation_start_ms),
            total_passes=3, raw_response=synthesis_result.content,
        )

    rules_result = apply_rules(report)
    report = rules_result.report
    rule_overrides = rules_result.overrides_as_strings()
    validation_ms = int(time.monotonic() * 1000 - validation_start_ms)

    # ── Pass 4: Enrichment ────────────────────────────────────────────────
    report = enrich_report(
        report=report,
        reasoning=reasoning_data,
        modality=modality,
        used_vision_fallback=used_vision_fallback,
        has_audio_transcript=bool(extras.audioTranscript),
        video_frame_count=extras.videoFrameCount,
        current_time=request.currentTime,
    )

    total_latency_ms = int(time.monotonic() * 1000 - start_ms)

    # ── Detect non-incident response from synthesis ──────────────────────
    is_invalid = (
        report.confidence == 0
        and report.requiresHumanReview
        and report.narrativeAnalysis.startswith("INVALID INPUT:")
    )
    if is_invalid:
        reason = report.narrativeAnalysis.replace("INVALID INPUT:", "").strip()
        return AssessmentResponse(
            success=False,
            data=None,
            error=ErrorDetail(code="INVALID_INPUT", message=reason),
            executionInfo=ExecutionInfo(
                agentVersion=settings.agent_version,
                modelUsed=synthesis_result.model,
                latencyMs=total_latency_ms,
                tokenUsage=TokenUsage(
                    prompt=totals.prompt, completion=totals.completion, total=totals.total,
                ),
                attemptCount=totals.attempts,
                reasoningPassMs=reasoning_ms,
                synthesisPassMs=synthesis_ms,
                validationPassMs=validation_ms,
                totalPasses=4,
                contextEnrichmentApplied=True,
            ),
            agentUpgrades=["multi-pass reasoning", "chain-of-thought", "temporal context"],
            analysisId=analysis_id,
        )

    # ── Success ────────────────────────────────────────────────────────────
    upgrades = [
        "chain-of-thought reasoning",
        f"{modality.value}-aware analysis",
        "multi-pass LLM synthesis",
        "deterministic rules engine",
        "temporal context enrichment",
        "cascade risk modeling",
        "resource requirement planning",
        "passenger vulnerability assessment",
    ]
    if used_vision_fallback:
        upgrades.append("vision fallback applied")

    logger.info(
        "Assessment complete | id=%s latency=%dms tokens=%d passes=4 "
        "severity=%d risk=%s urgency=%s modality=%s",
        analysis_id, total_latency_ms, totals.total,
        report.severity, report.riskCategory.value,
        report.urgency.value, modality.value,
    )

    return AssessmentResponse(
        success=True,
        data=report,
        executionInfo=ExecutionInfo(
            agentVersion=settings.agent_version,
            modelUsed=synthesis_result.model,
            latencyMs=total_latency_ms,
            tokenUsage=TokenUsage(
                prompt=totals.prompt, completion=totals.completion, total=totals.total,
            ),
            attemptCount=totals.attempts,
            reasoningPassMs=reasoning_ms,
            synthesisPassMs=synthesis_ms,
            validationPassMs=validation_ms,
            totalPasses=4,
            contextEnrichmentApplied=True,
        ),
        ruleOverridesApplied=rule_overrides if rule_overrides else None,
        agentUpgrades=upgrades,
        analysisId=analysis_id,
    )
