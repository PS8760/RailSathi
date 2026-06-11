from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from .models import InputModality, Language


# ─────────────────────────────────────────────
# Fast pre-classification keywords
# ─────────────────────────────────────────────

_NON_INCIDENT_PATTERNS = [
    "hello", "hi ", "hey", "good morning", "good evening", "good afternoon",
    "how are you", "what's up", "what can you do", "tell me a joke",
    "what is the weather", "sing a song", "who are you",
    "asdfgh", "test", "testing", "lorem ipsum", "xyz",
    "meaning of life", "poem", "i love you",
]

_INCIDENT_KEYWORDS = [
    "train", "platform", "station", "track", "rail", "signal", "coach",
    "passenger", "fire", "smoke", "emergency", "accident", "crash",
    "delay", "crowd", "medical", "unconscious", "injury", " bleeding",
    "explosion", "bomb", "threat", "suspicious", "unattended",
    "power", "electrical", "spark", "derail", "collision",
    "overhead", "OHE", "trespass", "unauthorized",
]


def preclassify_incident(text: str) -> str | None:
    """Fast rule-based pre-classification. Returns None if ambiguous (defer to LLM)."""
    lower = text.lower().strip()

    is_incident = any(kw in lower for kw in _INCIDENT_KEYWORDS)
    is_non = any(lower.startswith(p) or lower == p or lower.startswith(p) for p in _NON_INCIDENT_PATTERNS)

    if not is_incident and is_non:
        return "NON_INCIDENT"

    return None


# ─────────────────────────────────────────────
# Pass 1 — Reasoning system prompt
# ─────────────────────────────────────────────

def get_reasoning_system_prompt(language: Language, modality: InputModality) -> str:
    modality_guidance = _modality_reasoning_guidance(modality)
    lang_guidance = (
        f"\n\nThe report is in {'Hindi' if language == Language.hi else 'Marathi'}. "
        "Reason internally in English but respect Indian Railways regional context."
        if language != Language.en else ""
    )

    return (
        "You are Commander Arjun Singh, Indian Railways Chief Safety Officer — 28 yrs field experience. "
        "Analyze this railway incident with deep domain expertise.\n\n"

        "INDIAN RAILWAYS TERMINOLOGY:\n"
        "- OHE (Overhead Equipment) = overhead electrical wires carrying 25KV AC → POWER_FAILURE/POWER_OUTAGE\n"
        "  NOT signal failure. Snapped OHE causes sparks, arcing, and electrical hazards.\n"
        "- PF = Platform. DN/UP = Down/Up direction. LC = Level Crossing.\n"
        "- FOB = Foot-Over Bridge. RPF = Railway Protection Force. TTE = Travelling Ticket Examiner.\n"
        "- Block section = section between two stations. Caution order = speed restriction.\n"
        "- ACP = Accident Relief Train. ARV = Accident Relief Van. ART = Accident Relief Tool.\n\n"

        "STEP-BY-STEP ANALYSIS:\n"
        "1. VALIDATE: Is this truly a railway incident (not greeting/weather/test)? If not, set isRailwayIncident=false.\n"
        "2. UNDERSTAND: What exactly happened? Where? Who is affected? When did it occur?\n"
        "3. HAZARD CHAIN: What is happening NOW? In 5 min? In 30 min? What cascade risks exist?\n"
        "4. SEVERITY: Life risk present? Injury probability? Operational disruption scale?\n"
        "5. PASSENGER IMPACT: Estimate affected passengers. Consider peak hours, vulnerable groups.\n"
        "6. RESPONSE: What immediate actions? Short-term? Who needs to coordinate?\n"
        "7. CONFIDENCE: How reliable is this assessment? What's uncertain? What's assumed?\n"
        "8. EXPERT JUDGMENT: Critical insight. Warning signs. Positive factors.\n\n"

        "INCIDENT TYPE CLASSIFICATION GUIDE:\n"
        "- OHE/overhead wire/power line issues → POWER_FAILURE (NOT SIGNAL_FAILURE)\n"
        "- Signal/point failure → SIGNAL_FAILURE\n"
        "- Fire/smoke/explosion → FIRE_INCIDENT\n"
        "- Track/rail/derailment → TRACK_DAMAGE\n"
        "- Unconscious/injury/medical → MEDICAL_EMERGENCY\n"
        "- Suspicious person/bag/threat → SECURITY_THREAT\n"
        "- Trespasser/unauthorized access → UNAUTHORIZED_ACCESS\n"
        "- Crowd/rush/platform congestion → PLATFORM_CONGESTION\n"
        "- Train delay/cancellation → TRAIN_DELAY\n"
        "- Power cut/outage → POWER_FAILURE\n\n"

        "CRITICAL RULES:\n"
        "- Never fabricate entities. If uncertain, note in assumptionsMade.\n"
        "- Err toward higher passenger counts and severity for safety.\n"
        "- OHE sparks/arcing = electrical/power failure, NOT signal failure.\n"
        "- If input describes symptoms without root cause, reason to the root cause.\n\n"

        f"{modality_guidance}{lang_guidance}\n\n"

        "Output your analysis in natural language first (free-form reasoning), "
        "then end with the complete JSON object below:\n"
        '```json\n'
        '{"incidentType":"SIGNAL_FAILURE","inputValidation":{"isRailwayIncident":true,"validityConfidence":0.95,"rejectionReason":null},'
        '"evidenceQuality":{"modalityAssessment":"...","keyObservations":["..."],"limitations":["..."],"inferenceRisk":"LOW"},"situationUnderstanding":{"whatHappened":"...","whereExactly":"...","whoIsAffected":"...","whenContext":"...","immediateHazards":["..."],"underlyingCauses":["..."]},"hazardChain":{"currentState":"...","in5Minutes":"...","in30Minutes":"...","cascadeRisks":["..."],"containmentPoints":["..."]},"severityReasoning":{"lifeRiskPresent":true,"lifeRiskExplanation":"...","injuryProbability":"MEDIUM","operationalDisruption":"...","severityScore":6,"severityJustification":"...","riskCategory":"HIGH","riskJustification":"..."},"passengerImpactAssessment":{"estimationMethod":"...","baseEstimate":100,"peakHourAdjustment":1.5,"finalEstimate":150,"vulnerablePassengersPresent":false,"vulnerabilityFactors":[]},"responsePriorities":{"immediateActions":["..."],"shortTermActions":["..."],"coordinationNeeded":["..."],"informationNeeded":["..."]},"confidenceEvaluation":{"dataRichness":"ADEQUATE","keyUncertainties":["..."],"assumptionsMade":["..."],"overallConfidence":0.8,"humanReviewNeeded":false,"humanReviewReason":""},"expertJudgment":{"summary":"...","criticalInsight":"...","warningSigns":["..."],"positiveFactors":["..."]}}\n'
        '```\n\n'
        "IMPORTANT: Your natural language reasoning comes FIRST. The JSON must come LAST "
        "inside a ```json code block. Every field in the JSON must be populated with your analysis. "
        "Set incidentType based on the CLASSIFICATION GUIDE above — this is YOUR classification, do NOT leave it to the synthesis step."
    )


def _modality_reasoning_guidance(modality: InputModality) -> str:
    if modality == InputModality.image:
        return (
            "INPUT: IMAGE. Scan for: smoke/fire, crowd density, injuries, infrastructure damage, "
            "train position, signal states, debris, lighting. A single photo captures one moment — "
            "reason about before/after. If ambiguous (steam vs fire), treat as worst-case and note uncertainty."
        )
    if modality == InputModality.audio:
        return (
            "INPUT: AUDIO (voice report). Spoken reports under stress are often incomplete — "
            "fill gaps conservatively. Background sounds: screaming, alarms, PA, metal. "
            "Caller may under-report severity. Situation may have evolved since report. "
            "Colloquial Indian Railway terms may appear (dabba=coach, gaadi=train)."
        )
    if modality == InputModality.video:
        return (
            "INPUT: VIDEO. Key frame(s) extracted — may not capture full progression. "
            "Assume worst-case between frames. Look for: crowd movement (panic vs normal), "
            "fire/smoke growth rate, person trajectory, time-of-day from lighting."
        )
    return (
        "INPUT: TEXT. Reporters describe symptoms, not causes — reason to the root cause. "
        "Emotional language may exaggerate; clinical language may understate. "
        "Missing info is a finding itself. IR terms: PF=Platform, DN/UP=Down/Up, "
        "OHE=Overhead Equipment, LC=Level Crossing, FOB=Foot-Over Bridge, "
        "RPF=Railway Protection Force, TTE=Travelling Ticket Examiner."
    )


# ─────────────────────────────────────────────
# Pass 2 — Synthesis system prompt
# ─────────────────────────────────────────────

def get_synthesis_system_prompt(
    language: Language,
    modality: InputModality,
    used_vision_fallback: bool = False,
    has_audio_transcript: bool = False,
    audio_transcript: Optional[str] = None,
    video_frame_count: Optional[int] = None,
) -> str:
    modality_note = _synthesis_modality_note(
        modality, used_vision_fallback, has_audio_transcript,
        audio_transcript, video_frame_count,
    )

    lang_note = ""
    if language != Language.en:
        lang_name = "Hindi" if language == Language.hi else "Marathi"
        lang_note = (
            "\n\nGenerate ALL text fields (narrativeAnalysis, specificActions, "
            "alertChannels[].reason, locationDetails, decisionBasis, "
            "criticalInsight, informationGaps) in " + lang_name + ". "
            "Keep enum values, field names, and 'EXPERT BRIEFING:' in English."
        )

    fields_guide = (
        "narrativeAnalysis: 'EXPERT BRIEFING: [what/where] [life/safety risk NOW] [response initiated] [expected outcome]'\n"
        "specificActions: '[Role] [action] [object/location] [within X min]' - 4-6 items, most critical first\n"
        "alertChannels: 2-5 items. Roles: STATION_MANAGER | OPERATIONS_OFFICER | DIVISIONAL_CONTROL | "
        "EMERGENCY_SERVICES | SENIOR_MANAGEMENT | CROWD_MANAGEMENT\n"
        "affectedPassengers: use finalEstimate from reasoning\n"
        "locationDetails: every granular detail - platform, coach ID, zone, direction\n\n"
        "Advanced fields:\n"
        "- humanWelfareScore: severity*8 + passengers/100 + (lifeRisk?20:0) + (IMMEDIATE?10:HIGH?5:0), capped 100\n"
        "- immediateLifeRisk: true if anyone could die in 5 min without intervention\n"
        "- incidentEvolutionRisk: STABLE|ESCALATING|RAPIDLY_ESCALATING|CONTAINED\n"
        "- estimatedResponseTime/timeToAct: realistic minutes\n"
        "- dataQuality: RICH|ADEQUATE|SPARSE|AMBIGUOUS\n"
        "- informationGaps: 1-3 specific missing pieces\n"
        "- decisionBasis/criticalInsight: plain English\n"
    )

    output_template = (
        'OUTPUT JSON:\n'
        '{"incidentType":"TRAIN_DELAY|PLATFORM_CONGESTION|SIGNAL_FAILURE|TRACK_DAMAGE|'
        'FIRE_INCIDENT|MEDICAL_EMERGENCY|SECURITY_THREAT|POWER_FAILURE|UNAUTHORIZED_ACCESS",'
        '"severity":1-10,"riskCategory":"LOW|MEDIUM|HIGH|CRITICAL",'
        '"impact":"PASSENGERS|OPERATIONS|INFRASTRUCTURE|MULTIPLE",'
        '"urgency":"LOW|MODERATE|HIGH|IMMEDIATE","confidence":0.0-1.0,'
        '"escalationRequired":false,"requiresHumanReview":false,'
        '"narrativeAnalysis":"EXPERT BRIEFING: ...","affectedPassengers":0,'
        '"locationDetails":"","alertChannels":[{"role":"...","reason":"...","priority":"IMMEDIATE|HIGH|NORMAL"}],'
        '"specificActions":["action 1","action 2"],"humanWelfareScore":0,'
        '"immediateLifeRisk":false,"incidentEvolutionRisk":"STABLE|ESCALATING|RAPIDLY_ESCALATING|CONTAINED",'
        '"estimatedResponseTime":0,"timeToAct":0,'
        '"dataQuality":"RICH|ADEQUATE|SPARSE|AMBIGUOUS","informationGaps":[],'
        '"decisionBasis":"","criticalInsight":""}\n\n'
    )

    non_incident_template = (
        'NON-INCIDENT: {"incidentType":"TRAIN_DELAY","severity":1,"riskCategory":"LOW",'
        '"impact":"OPERATIONS","urgency":"LOW","confidence":0,"escalationRequired":false,'
        '"requiresHumanReview":true,"narrativeAnalysis":"INVALID INPUT: [rejectionReason]",'
        '"affectedPassengers":0,"locationDetails":"","alertChannels":[],"specificActions":[],'
        '"humanWelfareScore":0,"immediateLifeRisk":false,"incidentEvolutionRisk":"STABLE",'
        '"estimatedResponseTime":0,"timeToAct":0,"dataQuality":"AMBIGUOUS",'
        '"informationGaps":[],"decisionBasis":"Input does not describe a railway safety incident",'
        '"criticalInsight":""}'
    )

    classification_guide = (
        "\n\nINCIDENT TYPE CLASSIFICATION (use the incidentType from the reasoning chain's JSON):\n"
        "- OHE/overhead wire/power line/snapped cable → POWER_FAILURE\n"
        "- Signal/point failure → SIGNAL_FAILURE\n"
        "- Fire/smoke/explosion → FIRE_INCIDENT\n"
        "- Track/rail/derailment → TRACK_DAMAGE\n"
        "- Unconscious/injury/medical → MEDICAL_EMERGENCY\n"
        "- Suspicious person/bag/threat → SECURITY_THREAT\n"
        "- Trespasser/unauthorized access → UNAUTHORIZED_ACCESS\n"
        "- Crowd/rush/platform congestion → PLATFORM_CONGESTION\n"
        "- Train delay/cancellation → TRAIN_DELAY\n"
        "- Power cut/outage/electrical → POWER_FAILURE\n"
        "IMPORTANT: Use the incidentType from the reasoning chain's incidentType field. "
        "Do NOT change it. Your job is to populate the other fields correctly.\n\n"
    )

    return (
        "You are Commander Arjun Singh. Produce the final safety assessment JSON "
        "grounded ONLY in the reasoning chain below. Do NOT introduce new facts.\n"
        "Use the reasoning chain's incidentType field directly — do not re-classify.\n\n"
        + modality_note
        + classification_guide
        + fields_guide
        + output_template
        + non_incident_template
        + lang_note
    )


def _synthesis_modality_note(
    modality: InputModality,
    used_vision_fallback: bool,
    has_audio_transcript: bool,
    audio_transcript: Optional[str],
    video_frame_count: Optional[int],
) -> str:
    if modality == InputModality.image:
        if used_vision_fallback:
            return "Vision model unavailable — assessment is text-only. Reduce confidence, flag in informationGaps."
        return "Image input. High-confidence if clear image; lower if blurry/ambiguous."
    if modality == InputModality.audio:
        if has_audio_transcript and audio_transcript:
            excerpt = audio_transcript[:200] + ("..." if len(audio_transcript) > 200 else "")
            return f'Audio transcript: "{excerpt}". Account for transcription accuracy and caller stress.'
        return "Audio input — no transcript. Confidence 0.5-0.7 unless very specific. Flag 'transcript unavailable'."
    if modality == InputModality.video:
        if video_frame_count and video_frame_count > 1:
            return f"Video ({video_frame_count} frames). Rate of change between frames informs evolution."
        return "Single video frame. Flag 'full sequence not analyzed' if relevant."
    return "Text report. Vague reports → 0.4-0.6 confidence. Detailed/specific → 0.7-0.9."


# ─────────────────────────────────────────────
# Message builders
# ─────────────────────────────────────────────

def build_reasoning_messages(
    incident_text: str,
    language: Language,
    temporal_hint: str,
    modality: InputModality,
    image_base64: Optional[str] = None,
) -> list[dict]:
    system_prompt = get_reasoning_system_prompt(language, modality)
    context_block = f"\n\nContext: {temporal_hint}" if temporal_hint else ""
    base_text = f'Analyze this railway incident and produce your expert reasoning chain:\n\n"{incident_text}"{context_block}'

    if image_base64:
        extra = (
            "\n\nAnalyze the attached image: what is visible? what hazards? "
            "Does visual evidence confirm/contradict the text? What cannot be determined from this single image?"
        )
        user_content = [
            {"type": "text", "text": base_text + extra},
            {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{image_base64}", "detail": "high"}},
        ]
    else:
        user_content = base_text

    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_content},
    ]


def build_synthesis_messages(
    incident_text: str,
    reasoning_chain_json: str,
    language: Language,
    modality: InputModality,
    used_vision_fallback: bool = False,
    has_audio_transcript: bool = False,
    audio_transcript: Optional[str] = None,
    video_frame_count: Optional[int] = None,
    incident_type_override: Optional[str] = None,
) -> list[dict]:
    system_prompt = get_synthesis_system_prompt(
        language, modality,
        used_vision_fallback=used_vision_fallback,
        has_audio_transcript=has_audio_transcript,
        audio_transcript=audio_transcript,
        video_frame_count=video_frame_count,
    )
    type_note = (
        f"\n\nIMPORTANT: The reasoning chain classified this incident type as: {incident_type_override}. "
        f"Use EXACTLY this value for incidentType — do not re-classify."
        if incident_type_override else ""
    )
    return [
        {"role": "system", "content": system_prompt},
        {
            "role": "user",
            "content": (
                f'Original incident [{modality.value.upper()}]:\n"{incident_text}"\n\n'
                f"Reasoning chain:\n{reasoning_chain_json}\n\n"
                f"Produce the final safety assessment JSON.{type_note}"
            ),
        },
    ]


# ─────────────────────────────────────────────
# Modality incident text builder
# ─────────────────────────────────────────────

def build_modality_incident_text(
    user_description: str,
    modality: InputModality,
    file_name: Optional[str] = None,
    capture_method: Optional[str] = None,
    audio_transcript: Optional[str] = None,
    audio_duration_seconds: Optional[float] = None,
    video_frame_count: Optional[int] = None,
    video_duration_seconds: Optional[float] = None,
    image_width: Optional[int] = None,
    image_height: Optional[int] = None,
) -> str:
    base = user_description.strip()

    if modality == InputModality.text:
        return base or "No description provided."

    if modality == InputModality.image:
        parts = [f"Observer's description: {base}"] if base else []
        method = "camera capture" if capture_method == "camera" else "uploaded image"
        parts.append(f"Image type: {method}")
        if file_name and capture_method != "camera":
            parts.append(f"File: {file_name}")
        if image_width and image_height:
            parts.append(f"Resolution: {image_width}x{image_height}")
        parts.append("Analyze both textual description and visual evidence.")
        return "\n".join(parts)

    if modality == InputModality.audio:
        parts = []
        if audio_transcript and audio_transcript.strip():
            parts.append(f'TRANSCRIPT: "{audio_transcript.strip()}"')
        else:
            parts.append("Audio recording — no transcript available.")
            if base:
                parts.append(f"Context: {base}")
        if audio_duration_seconds:
            parts.append(f"Duration: {audio_duration_seconds:.0f}s")
        method = "live recording" if capture_method == "recording" else f"file: {file_name}" if file_name else "audio"
        parts.append(f"Source: {method}")
        return "\n".join(parts)

    parts = [f"Description: {base}"] if base else []
    method = "live video" if capture_method == "recording" else f"uploaded video: {file_name}" if file_name else "video"
    parts.append(f"Source: {method}")
    if video_duration_seconds:
        parts.append(f"Duration: {video_duration_seconds:.0f}s")
    parts.append(f"{'Frames analyzed: ' + str(video_frame_count) if video_frame_count and video_frame_count > 1 else 'Single key frame'} extracted for analysis.")
    return "\n".join(parts)


# ─────────────────────────────────────────────
# Temporal hint
# ─────────────────────────────────────────────

def build_temporal_hint(iso_time: Optional[str] = None) -> str:
    try:
        now = datetime.fromisoformat(iso_time) if iso_time else datetime.now(timezone.utc)
    except ValueError:
        now = datetime.now(timezone.utc)

    hour = now.hour
    time_str = now.strftime("%H:%M")
    weekday = now.strftime("%A")
    is_weekend = now.weekday() >= 5

    if hour < 5:
        peak = "late night — skeleton crew, minimal passengers, limited response capacity"
    elif hour < 7:
        peak = "early morning — stations filling, shift transitions"
    elif hour < 10:
        peak = "MORNING PEAK — 2.5x occupancy, evacuation routes congested"
    elif hour < 16:
        peak = "midday off-peak — moderate flow, maintenance windows open"
    elif hour < 20:
        peak = "EVENING PEAK — 2.2x occupancy, cascade congestion risk"
    elif hour < 23:
        peak = "evening — declining flow, reduced staff"
    else:
        peak = "late night — skeleton crew, limited response"

    month, day = now.month, now.day
    festive = (
        (month == 10 and day >= 15) or (month == 11 and day <= 15) or
        (month >= 5 and month <= 6) or
        (month == 2 and day >= 20) or (month == 3 and day <= 10)
    )

    parts = [f"Time: {time_str} | {weekday}{' (WEEKEND)' if is_weekend else ''}", f"Traffic: {peak}"]
    if festive:
        parts.append("Season: festive period — higher passenger load")
    return " | ".join(parts)
