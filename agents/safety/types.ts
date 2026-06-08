export const INCIDENT_TYPES = [
  "TRAIN_DELAY",
  "PLATFORM_CONGESTION",
  "SIGNAL_FAILURE",
  "TRACK_DAMAGE",
  "FIRE_INCIDENT",
  "MEDICAL_EMERGENCY",
  "SECURITY_THREAT",
  "POWER_FAILURE",
  "UNAUTHORIZED_ACCESS",
] as const;

export type IncidentType = (typeof INCIDENT_TYPES)[number];

export const RISK_CATEGORIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;

export type RiskCategory = (typeof RISK_CATEGORIES)[number];

export const IMPACTS = ["PASSENGERS", "OPERATIONS", "INFRASTRUCTURE", "MULTIPLE"] as const;

export type Impact = (typeof IMPACTS)[number];

export const URGENCY_LEVELS = ["LOW", "MODERATE", "HIGH", "IMMEDIATE"] as const;

export type UrgencyLevel = (typeof URGENCY_LEVELS)[number];

export const SEVERITY_LABELS = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;

export type SeverityLabel = (typeof SEVERITY_LABELS)[number];

export const PROCESSING_STATUSES = ["PENDING", "PROCESSING", "COMPLETED", "FAILED"] as const;

export type ProcessingStatus = (typeof PROCESSING_STATUSES)[number];

export interface SafetyReport {
  incidentType: IncidentType;
  severity: number;
  riskCategory: RiskCategory;
  impact: Impact;
  urgency: UrgencyLevel;
  confidence: number;
  escalationRequired: boolean;
  requiresHumanReview: boolean;
}

export interface SafetyAssessmentResult {
  success: boolean;
  data: SafetyReport;
  rawLlmResponse?: string;
  validationErrors?: string[];
  ruleOverridesApplied?: string[];
}

export interface RailSathiState {
  incidentId?: string;
  incidentText: string;
  rawInput: string;
  incidentType?: IncidentType;
  severity?: number;
  riskCategory?: RiskCategory;
  impact?: Impact;
  urgency?: UrgencyLevel;
  confidence?: number;
  escalationRequired?: boolean;
  requiresHumanReview?: boolean;
  llmRawResponse?: string;
  validationErrors?: string[];
  processingStatus: ProcessingStatus;
}

export interface SafetyAgentInput {
  incident: string;
  image?: string;
}

export interface SafetyApiResponse {
  success: boolean;
  data?: SafetyReport;
  error?: {
    code: string;
    message: string;
  };
}
