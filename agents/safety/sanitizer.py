"""
sanitizer.py — Clean up raw LLM output before Pydantic validation.

The LLM sometimes returns edge-case values:
  - "none", "n/a", "null" strings instead of empty strings
  - Out-of-range numbers
  - Unrecognised enum aliases (e.g. "ACCIDENT" instead of "TRACK_DAMAGE")
  - Missing required fields

This module normalises all of that before we pass the dict to SafetyReport.
"""

from __future__ import annotations

import re

# ─────────────────────────────────────────────
# Constants
# ─────────────────────────────────────────────

VALID_INCIDENT_TYPES = {
    "TRAIN_DELAY", "PLATFORM_CONGESTION", "SIGNAL_FAILURE", "TRACK_DAMAGE",
    "FIRE_INCIDENT", "MEDICAL_EMERGENCY", "SECURITY_THREAT",
    "POWER_FAILURE", "UNAUTHORIZED_ACCESS",
}

INCIDENT_ALIASES: dict[str, str] = {
    "ACCIDENT": "TRACK_DAMAGE",
    "CRASH": "TRACK_DAMAGE",
    "COLLISION": "TRACK_DAMAGE",
    "DERAILMENT": "TRACK_DAMAGE",
    "FIRE": "FIRE_INCIDENT",
    "SMOKE": "FIRE_INCIDENT",
    "FLAMES": "FIRE_INCIDENT",
    "BLAZE": "FIRE_INCIDENT",
    "BURNING": "FIRE_INCIDENT",
    "MEDICAL": "MEDICAL_EMERGENCY",
    "EMERGENCY": "MEDICAL_EMERGENCY",
    "HEART": "MEDICAL_EMERGENCY",
    "UNCONSCIOUS": "MEDICAL_EMERGENCY",
    "INJURY": "MEDICAL_EMERGENCY",
    "BLEEDING": "MEDICAL_EMERGENCY",
    "SECURITY": "SECURITY_THREAT",
    "THREAT": "SECURITY_THREAT",
    "BOMB": "SECURITY_THREAT",
    "SUSPICIOUS": "SECURITY_THREAT",
    "TRESPASS": "UNAUTHORIZED_ACCESS",
    "TRESPASSING": "UNAUTHORIZED_ACCESS",
    "INTRUSION": "UNAUTHORIZED_ACCESS",
    "INTRUDER": "UNAUTHORIZED_ACCESS",
    "DELAY": "TRAIN_DELAY",
    "LATE": "TRAIN_DELAY",
    "STOPPED": "TRAIN_DELAY",
    "CROWD": "PLATFORM_CONGESTION",
    "CONGESTION": "PLATFORM_CONGESTION",
    "OVERCROWDING": "PLATFORM_CONGESTION",
    "RUSH": "PLATFORM_CONGESTION",
    "SIGNAL": "SIGNAL_FAILURE",
    "POWER": "POWER_FAILURE",
    "ELECTRICAL": "POWER_FAILURE",
    "OHE": "POWER_FAILURE",
    "OUTAGE": "POWER_FAILURE",
    "BLACKOUT": "POWER_FAILURE",
}

VALID_RISK_CATEGORIES = {"LOW", "MEDIUM", "HIGH", "CRITICAL"}
VALID_IMPACTS = {"PASSENGERS", "OPERATIONS", "INFRASTRUCTURE", "MULTIPLE"}
VALID_URGENCIES = {"LOW", "MODERATE", "HIGH", "IMMEDIATE"}
VALID_EVOLUTION_RISKS = {"STABLE", "ESCALATING", "RAPIDLY_ESCALATING", "CONTAINED"}
VALID_DATA_QUALITIES = {"RICH", "ADEQUATE", "SPARSE", "AMBIGUOUS"}
VALID_ALERT_PRIORITIES = {"IMMEDIATE", "HIGH", "NORMAL"}

_NONE_RE = re.compile(r"^(none|n/a|null|unknown|not\s+specified|-)$", re.IGNORECASE)


def _is_none_value(v: object) -> bool:
    return isinstance(v, str) and bool(_NONE_RE.match(v.strip()))


def _safe_float(v: object, default: float, lo: float = -1e18, hi: float = 1e18) -> float:
    try:
        f = float(v)  # type: ignore[arg-type]
        return max(lo, min(hi, f))
    except (TypeError, ValueError):
        return default


def _safe_int(v: object, default: int, lo: int = 0, hi: int = 10_000_000) -> int:
    try:
        return max(lo, min(hi, round(float(v))))  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return default


def sanitize(raw: dict) -> dict:
    """
    Normalise a raw LLM output dict into a clean dict suitable for SafetyReport.
    Returns a new dict — does not mutate the input.
    """
    out = dict(raw)

    # ── incidentType ──────────────────────────
    type_str = str(out.get("incidentType", "")).strip().upper()
    if type_str not in VALID_INCIDENT_TYPES:
        type_str = INCIDENT_ALIASES.get(type_str, "TRAIN_DELAY")
    out["incidentType"] = type_str

    # ── riskCategory ─────────────────────────
    rc = str(out.get("riskCategory", "")).strip().upper()
    out["riskCategory"] = rc if rc in VALID_RISK_CATEGORIES else "MEDIUM"

    # ── impact ────────────────────────────────
    imp = str(out.get("impact", "")).strip().upper()
    out["impact"] = imp if imp in VALID_IMPACTS else "PASSENGERS"

    # ── urgency ───────────────────────────────
    urg = str(out.get("urgency", "")).strip().upper()
    out["urgency"] = urg if urg in VALID_URGENCIES else "MODERATE"

    # ── incidentEvolutionRisk ─────────────────
    evo = str(out.get("incidentEvolutionRisk", "")).strip().upper()
    out["incidentEvolutionRisk"] = evo if evo in VALID_EVOLUTION_RISKS else "STABLE"

    # ── dataQuality ───────────────────────────
    dq = str(out.get("dataQuality", "")).strip().upper()
    out["dataQuality"] = dq if dq in VALID_DATA_QUALITIES else "ADEQUATE"

    # ── Numeric fields ────────────────────────
    out["severity"] = _safe_int(out.get("severity"), 5, 1, 10)
    out["confidence"] = _safe_float(out.get("confidence"), 0.5, 0.0, 1.0)
    out["affectedPassengers"] = _safe_int(out.get("affectedPassengers"), 0, 0)
    out["humanWelfareScore"] = _safe_float(out.get("humanWelfareScore"), 0.0, 0.0, 100.0)
    out["estimatedResponseTime"] = _safe_float(out.get("estimatedResponseTime"), 5.0, 0.0)
    out["timeToAct"] = _safe_float(out.get("timeToAct"), 10.0, 0.0)

    # ── Booleans ──────────────────────────────
    for bool_field in ("escalationRequired", "requiresHumanReview", "immediateLifeRisk"):
        v = out.get(bool_field)
        if not isinstance(v, bool):
            out[bool_field] = str(v).lower() in ("true", "1", "yes")

    # ── String fields ─────────────────────────
    for str_field, default in (
        ("narrativeAnalysis", "Assessment in progress — manual review required"),
        ("locationDetails", ""),
        ("decisionBasis", "Assessment based on available incident data"),
        ("criticalInsight", ""),
    ):
        v = out.get(str_field)
        out[str_field] = default if (not v or _is_none_value(v)) else str(v).strip()

    # ── Arrays ────────────────────────────────
    for arr_field in ("alertChannels", "specificActions", "informationGaps"):
        v = out.get(arr_field)
        out[arr_field] = v if isinstance(v, list) else []

    # ── sanitize alertChannels ────────────────
    clean_channels = []
    for ch in out["alertChannels"]:
        if not isinstance(ch, dict):
            continue
        role = str(ch.get("role", "")).strip()
        reason = str(ch.get("reason", "")).strip()
        if not role or not reason:
            continue
        priority = str(ch.get("priority", "")).strip().upper()
        clean_channels.append({
            "role": role,
            "reason": reason,
            "priority": priority if priority in VALID_ALERT_PRIORITIES else "NORMAL",
        })
    out["alertChannels"] = clean_channels

    # ── sanitize specificActions ──────────────
    out["specificActions"] = [
        str(a).strip()
        for a in out["specificActions"]
        if a and str(a).strip() and len(str(a).strip()) > 3
    ]

    # ── sanitize informationGaps ──────────────
    out["informationGaps"] = [
        str(g).strip()
        for g in out["informationGaps"]
        if g and str(g).strip()
    ]

    return out
