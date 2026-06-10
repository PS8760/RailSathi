import type { IncidentType, RiskCategory, Language } from "./types";

export const INCIDENT_TYPE_LABELS: Record<IncidentType, string> = {
  TRAIN_DELAY: "Train Delay",
  PLATFORM_CONGESTION: "Platform Congestion",
  SIGNAL_FAILURE: "Signal Failure",
  TRACK_DAMAGE: "Track Damage",
  FIRE_INCIDENT: "Fire Incident",
  MEDICAL_EMERGENCY: "Medical Emergency",
  SECURITY_THREAT: "Security Threat",
  POWER_FAILURE: "Power Failure",
  UNAUTHORIZED_ACCESS: "Unauthorized Access",
};

export const LANGUAGE_LABELS: Record<Language, string> = {
  en: "English",
  hi: "हिन्दी",
  mr: "मराठी",
};

export const LANGUAGE_NAMES: Record<Language, string> = {
  en: "English",
  hi: "Hindi",
  mr: "Marathi",
};

export const SEVERITY_THRESHOLDS = {
  LOW: { min: 1, max: 3 },
  MEDIUM: { min: 4, max: 6 },
  HIGH: { min: 7, max: 8 },
  CRITICAL: { min: 9, max: 10 },
} as const;

export function getSeverityLabel(severity: number): string {
  if (severity >= 1 && severity <= 3) return "LOW";
  if (severity >= 4 && severity <= 6) return "MEDIUM";
  if (severity >= 7 && severity <= 8) return "HIGH";
  if (severity >= 9 && severity <= 10) return "CRITICAL";
  return "UNKNOWN";
}

export const ALWAYS_ESCALATE: ReadonlySet<IncidentType> = new Set([
  "FIRE_INCIDENT",
  "TRACK_DAMAGE",
  "SECURITY_THREAT",
  "MEDICAL_EMERGENCY",
]);

export const ESCALATION_SEVERITY_THRESHOLD: Record<IncidentType, number | null> = {
  TRAIN_DELAY: null,
  PLATFORM_CONGESTION: null,
  SIGNAL_FAILURE: 7,
  TRACK_DAMAGE: null,
  FIRE_INCIDENT: null,
  MEDICAL_EMERGENCY: null,
  SECURITY_THREAT: null,
  POWER_FAILURE: 8,
  UNAUTHORIZED_ACCESS: 7,
};

export const CONFIDENCE_THRESHOLD = {
  HUMAN_REVIEW: 0.6,
  MINIMUM_ACCEPTABLE: 0.3,
} as const;

export const RETRY_CONFIG = {
  MAX_RETRIES: 2,
  BASE_DELAY_MS: 500,
  MAX_DELAY_MS: 5000,
} as const;

export const LLM_CONFIG = {
  DEFAULT_MODEL: "llama-3.1-8b-instant",
  VISION_MODEL: "llama-3.2-11b-vision-preview",
  DEFAULT_TEMPERATURE: 0.2,
  DEFAULT_MAX_TOKENS: 1500,
  TIMEOUT_MS: 30000,
} as const;

export const RATE_LIMIT_CONFIG = {
  WINDOW_MS: Number(process.env.SAFETY_AGENT_RATE_LIMIT_WINDOW_MS) || 60000,
  MAX_REQUESTS: Number(process.env.SAFETY_AGENT_RATE_LIMIT_MAX) || 200,
} as const;

export const CACHE_CONFIG = {
  TTL_MS: 5000,
} as const;

export const MAX_INCIDENT_LENGTH = 10000;

export const SAFE_FALLBACK_REPORT = {
  incidentType: "TRAIN_DELAY" as IncidentType,
  severity: 5,
  riskCategory: "MEDIUM" as RiskCategory,
  impact: "OPERATIONS" as const,
  urgency: "MODERATE" as const,
  confidence: 0.1,
  escalationRequired: false,
  requiresHumanReview: true,
} as const;

export const AGENT_NAME = "SafetyAgent";
export const AGENT_VERSION = "2.0.0";

export const URGENCY_ACTION_MAP: Record<string, string[]> = {
  FIRE_INCIDENT: [
    "Evacuate affected area immediately",
    "Alert fire safety team",
    "Initiate emergency protocols",
  ],
  MEDICAL_EMERGENCY: [
    "Dispatch medical team to location",
    "Clear pathway for ambulance access",
    "Announce medical assistance on PA system",
  ],
  SECURITY_THREAT: [
    "Alert security personnel",
    "Lock down affected area",
    "Notify law enforcement",
  ],
  TRACK_DAMAGE: [
    "Halt train movement on affected track",
    "Dispatch track inspection team",
    "Arrange alternative routing",
  ],
  POWER_FAILURE: [
    "Activate backup power systems",
    "Switch to manual signaling",
    "Deploy portable lighting",
  ],
  SIGNAL_FAILURE: [
    "Implement manual train control",
    "Dispatch signal repair team",
    "Notify train operators",
  ],
  TRAIN_DELAY: [
    "Update passenger information displays",
    "Arrange alternate transport if needed",
    "Provide refreshments for extended delays",
  ],
  PLATFORM_CONGESTION: [
    "Increase platform staff presence",
    "Make crowd control announcements",
    "Consider platform closures if unsafe",
  ],
  UNAUTHORIZED_ACCESS: [
    "Dispatch security to location",
    "Review CCTV footage",
    "Issue station-wide alert",
  ],
};
