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

export const LANGUAGES = ["en", "hi", "mr"] as const;

export type Language = (typeof LANGUAGES)[number];

export interface AlertChannel {
  role: string;
  reason: string;
  priority: "IMMEDIATE" | "HIGH" | "NORMAL";
}

export interface SafetyReport {
  incidentType: IncidentType;
  severity: number;
  riskCategory: RiskCategory;
  impact: Impact;
  urgency: UrgencyLevel;
  confidence: number;
  escalationRequired: boolean;
  requiresHumanReview: boolean;
  narrativeAnalysis: string;
  affectedPassengers: number;
  locationDetails: string;
  alertChannels: AlertChannel[];
  specificActions: string[];
}

export interface AgentExecutionInfo {
  agentVersion: string;
  modelUsed: string;
  latencyMs: number;
  tokenUsage: {
    prompt: number;
    completion: number;
    total: number;
  };
  attemptCount: number;
}

export interface SafetyAssessmentResult {
  success: boolean;
  data: SafetyReport;
  rawLlmResponse?: string;
  validationErrors?: string[];
  ruleOverridesApplied?: string[];
  executionInfo?: AgentExecutionInfo;
  analysisId?: string;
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
  language?: Language;
}

export interface SafetyApiResponse {
  success: boolean;
  data?: SafetyReport;
  error?: {
    code: string;
    message: string;
  };
  executionInfo?: AgentExecutionInfo;
  ruleOverridesApplied?: string[];
}

export type AssessmentErrorCode =
  | "INVALID_JSON"
  | "VALIDATION_ERROR"
  | "CONFIG_ERROR"
  | "ASSESSMENT_FAILED"
  | "INTERNAL_ERROR"
  | "RATE_LIMITED"
  | "TIMEOUT_ERROR"
  | "INVALID_INPUT";

export class SafetyAgentError extends Error {
  constructor(
    message: string,
    public readonly code: AssessmentErrorCode,
    public readonly recoverable: boolean = false
  ) {
    super(message);
    this.name = "SafetyAgentError";
  }
}
