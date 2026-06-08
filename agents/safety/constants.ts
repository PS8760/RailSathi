import type { IncidentType, RiskCategory } from "./types";
import { INCIDENT_TYPES } from "./types";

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
  MAX_RETRIES: 1,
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
