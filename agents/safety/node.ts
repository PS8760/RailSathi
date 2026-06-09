import type { RailSathiState, ProcessingStatus } from "./types";
import { assessIncident } from "./service";
import { AGENT_NAME } from "./constants";

export interface SafetyNodeConfig {
  apiKey: string;
  model?: string;
}

const DEFAULT_CONFIG: SafetyNodeConfig = {
  apiKey: process.env.GROQ_API_KEY ?? "",
  model: "llama-3.3-70b-versatile",
};

function createProcessingState(status: ProcessingStatus): { processingStatus: ProcessingStatus } {
  return { processingStatus: status };
}

export async function safetyNode(
  state: RailSathiState,
  config?: SafetyNodeConfig
): Promise<Partial<RailSathiState>> {
  const activeConfig = config ?? DEFAULT_CONFIG;

  if (!activeConfig.apiKey) {
    return {
      ...createProcessingState("FAILED"),
      incidentType: undefined,
      severity: undefined,
      riskCategory: undefined,
      impact: undefined,
      urgency: undefined,
      confidence: undefined,
      escalationRequired: undefined,
      requiresHumanReview: undefined,
      llmRawResponse: undefined,
      validationErrors: ["Groq API key not configured"],
    };
  }

  try {
    const result = await assessIncident(state.incidentText, activeConfig.apiKey, {
      model: activeConfig.model,
    });

    const update: Partial<RailSathiState> = {
      ...createProcessingState("COMPLETED"),
      incidentType: result.data.incidentType,
      severity: result.data.severity,
      riskCategory: result.data.riskCategory,
      impact: result.data.impact,
      urgency: result.data.urgency,
      confidence: result.data.confidence,
      escalationRequired: result.data.escalationRequired,
      requiresHumanReview: result.data.requiresHumanReview,
      llmRawResponse: result.rawLlmResponse,
      validationErrors: result.validationErrors,
    };

    return update;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    return {
      ...createProcessingState("FAILED"),
      incidentType: "TRAIN_DELAY",
      severity: 5,
      riskCategory: "MEDIUM",
      impact: "OPERATIONS",
      urgency: "MODERATE",
      confidence: 0.1,
      escalationRequired: false,
      requiresHumanReview: true,
      llmRawResponse: undefined,
      validationErrors: [errorMessage],
    };
  }
}

export function createSafetyNode(config?: SafetyNodeConfig) {
  const nodeConfig = config ?? DEFAULT_CONFIG;

  return async (state: RailSathiState): Promise<Partial<RailSathiState>> => {
    return safetyNode(state, nodeConfig);
  };
}
