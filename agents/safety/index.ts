export { assessSafetyIncident } from "./service";

export { createLlmClient, buildSafetyMessages } from "./llm-client";
export type { LlmClient, LlmClientConfig, LlmCompletionResult } from "./llm-client";

export { getSafetySystemPrompt, SAFETY_AGENT_SYSTEM_PROMPT } from "./prompts";

export {
  INCIDENT_TYPE_LABELS,
  LANGUAGE_LABELS,
  LANGUAGE_NAMES,
  SEVERITY_THRESHOLDS,
  getSeverityLabel,
  ALWAYS_ESCALATE,
  ESCALATION_SEVERITY_THRESHOLD,
  CONFIDENCE_THRESHOLD,
  RETRY_CONFIG,
  LLM_CONFIG,
  RATE_LIMIT_CONFIG,
  CACHE_CONFIG,
  MAX_INCIDENT_LENGTH,
  SAFE_FALLBACK_REPORT,
  AGENT_NAME,
  AGENT_VERSION,
  URGENCY_ACTION_MAP,
} from "./constants";

export {
  validateSafetyReport,
  validateSafetyInput,
  safetyInputSchema,
  safetyReportSchema,
  safetyApiResponseSchema,
  incidentTypeSchema,
  riskCategorySchema,
  impactSchema,
  urgencyLevelSchema,
  languageSchema,
} from "./schemas";
export type {
  SafetyReportValidated,
  SafetyInputValidated,
  LanguageValidated,
} from "./schemas";

export type {
  IncidentType,
  RiskCategory,
  Impact,
  UrgencyLevel,
  Language,
  AlertChannel,
  SafetyReport,
  AgentExecutionInfo,
  SafetyAssessmentResult,
  RailSathiState,
  SafetyAgentInput,
  SafetyApiResponse,
  AssessmentErrorCode,
  SeverityLabel,
  ProcessingStatus,
} from "./types";

export {
  INCIDENT_TYPES,
  RISK_CATEGORIES,
  IMPACTS,
  URGENCY_LEVELS,
  LANGUAGES,
  SafetyAgentError,
} from "./types";
