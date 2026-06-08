import type { SafetyReport, SafetyAssessmentResult } from "./types";
import { safetyReportSchema } from "./schemas";
import { applyRulesToReport } from "./rules";
import { SAFE_FALLBACK_REPORT, RETRY_CONFIG, AGENT_NAME } from "./constants";
import { createLlmClient, buildSafetyMessages } from "./llm-client";

interface LlmServiceConfig {
  apiKey: string;
  model?: string;
  maxRetries?: number;
}

interface ParsedLlmResponse {
  report: SafetyReport;
  rawResponse: string;
}

async function callLlm(
  incidentText: string,
  imageBase64: string | undefined,
  config: LlmServiceConfig
): Promise<string> {
  const { apiKey } = config;

  if (!apiKey) {
    throw new Error("OpenAI API key is required");
  }

  const client = createLlmClient(apiKey);
  const messages = buildSafetyMessages(incidentText, imageBase64);

  return client.complete(messages);
}

function parseLlmResponse(rawResponse: string): ParsedLlmResponse {
  let cleaned = rawResponse;

  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    cleaned = jsonMatch[0];
  }

  const parsed = JSON.parse(cleaned);
  const validationResult = safetyReportSchema.safeParse(parsed);

  if (!validationResult.success) {
    throw new Error(
      `Validation failed: ${validationResult.error.errors
        .map((e) => `${e.path.join(".")}: ${e.message}`)
        .join("; ")}`
    );
  }

  return {
    report: validationResult.data,
    rawResponse,
  };
}

function buildAssessmentResult(
  report: SafetyReport,
  rawLlmResponse?: string,
  ruleOverrides?: string[],
  validationErrors?: string[]
): SafetyAssessmentResult {
  return {
    success: true,
    data: report,
    rawLlmResponse,
    ruleOverridesApplied: ruleOverrides,
    validationErrors,
  };
}

function buildFailedResult(errorMessage: string): SafetyAssessmentResult {
  return {
    success: true,
    data: { ...SAFE_FALLBACK_REPORT },
    rawLlmResponse: undefined,
    validationErrors: [errorMessage],
    ruleOverridesApplied: ["fallback:safe_fallback_report"],
  };
}

export async function assessIncident(
  incidentText: string,
  apiKey: string,
  options?: {
    imageBase64?: string;
    model?: string;
  }
): Promise<SafetyAssessmentResult> {
  const config: LlmServiceConfig = {
    apiKey,
    model: options?.model ?? "gpt-4o",
    maxRetries: RETRY_CONFIG.MAX_RETRIES,
  };

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= (config.maxRetries ?? 0); attempt++) {
    try {
      const rawResponse = await callLlm(
        incidentText,
        options?.imageBase64,
        config
      );
      const { report } = parseLlmResponse(rawResponse);

      const { report: finalReport, ruleOverrides } =
        applyRulesToReport(report);

      return buildAssessmentResult(
        finalReport,
        rawResponse,
        ruleOverrides
      );
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt < (config.maxRetries ?? 0)) {
        continue;
      }
    }
  }

  return buildFailedResult(
    lastError?.message ?? "Unknown error during incident assessment"
  );
}

export async function assessIncidentWithRetry(
  incidentText: string,
  apiKey: string,
  options?: {
    imageBase64?: string;
    model?: string;
  }
): Promise<SafetyAssessmentResult> {
  return assessIncident(incidentText, apiKey, options);
}

export function getAgentName(): string {
  return AGENT_NAME;
}
