import type { SafetyAssessmentResult, SafetyAgentInput, SafetyReport } from "./types";
import type { Language } from "./types";
import { createLlmClient, buildSafetyMessages } from "./llm-client";
import { validateSafetyReport, validateSafetyInput } from "./schemas";
import {
  AGENT_VERSION,
  LLM_CONFIG,
  RETRY_CONFIG,
  SAFE_FALLBACK_REPORT,
  ALWAYS_ESCALATE,
  CONFIDENCE_THRESHOLD,
} from "./constants";
import { SafetyAgentError } from "./types";

const INVALID_INPUT_PREFIX = "INVALID INPUT:";

const VALID_INCIDENT_TYPES = ["TRAIN_DELAY", "PLATFORM_CONGESTION", "SIGNAL_FAILURE", "TRACK_DAMAGE", "FIRE_INCIDENT", "MEDICAL_EMERGENCY", "SECURITY_THREAT", "POWER_FAILURE", "UNAUTHORIZED_ACCESS"];
const VALID_RISK_CATEGORIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const VALID_IMPACTS = ["PASSENGERS", "OPERATIONS", "INFRASTRUCTURE", "MULTIPLE"];
const VALID_URGENCIES = ["LOW", "MODERATE", "HIGH", "IMMEDIATE"];
const NONE_VARIANTS = [/^none$/i, /^n\/a$/i, /^unknown$/i, /^null$/i];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function exponentialBackoff(attempt: number): number {
  const delay = Math.min(
    RETRY_CONFIG.BASE_DELAY_MS * Math.pow(2, attempt),
    RETRY_CONFIG.MAX_DELAY_MS
  );
  const jitter = delay * (0.5 + Math.random() * 0.5);
  return jitter;
}

let analysisCounter = 0;

function generateAnalysisId(): string {
  analysisCounter++;
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 6);
  return `SA-${timestamp}-${random}-${analysisCounter}`;
}

function sanitizeEnum<T extends string>(value: unknown, validValues: readonly T[], fallback: T): T {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (NONE_VARIANTS.some((re) => re.test(trimmed))) return fallback;
  const match = validValues.find((v) => v === trimmed);
  if (match) return match;
  const upperMatch = validValues.find((v) => v === trimmed.toUpperCase());
  if (upperMatch) return upperMatch;
  return fallback;
}

function isNoneValue(value: unknown): boolean {
  if (typeof value !== "string") return false;
  return NONE_VARIANTS.some((re) => re.test(value.trim()));
}

function parseLlmResponse(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  let parsed: any;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      parsed = JSON.parse(jsonMatch[0]);
    } else {
      throw new SafetyAgentError("Failed to parse LLM response as JSON", "INVALID_JSON", true);
    }
  }
  if (parsed.incidentType === "ACCIDENT") {
    parsed.incidentType = "TRACK_DAMAGE";
  }
  return parsed;
}

function sanitizeParsedResponse(parsed: Record<string, unknown>): Record<string, unknown> {
  const originalType = parsed.incidentType;
  parsed.incidentType = sanitizeEnum(parsed.incidentType, VALID_INCIDENT_TYPES, "TRAIN_DELAY");
  if (originalType !== parsed.incidentType && !parsed.requiresHumanReview) {
    parsed.requiresHumanReview = true;
  }
  parsed.riskCategory = sanitizeEnum(parsed.riskCategory, VALID_RISK_CATEGORIES, "MEDIUM");
  parsed.impact = sanitizeEnum(parsed.impact, VALID_IMPACTS, "PASSENGERS");
  parsed.urgency = sanitizeEnum(parsed.urgency, VALID_URGENCIES, "MODERATE");

  if (parsed.confidence === undefined || parsed.confidence === null) {
    parsed.confidence = 0.5;
  }
  if (isNoneValue(parsed.narrativeAnalysis)) {
    parsed.narrativeAnalysis = "";
  }
  if (isNoneValue(parsed.locationDetails)) {
    parsed.locationDetails = "";
  }
  if (isNoneValue(parsed.affectedPassengers) || parsed.affectedPassengers === undefined || parsed.affectedPassengers === null) {
    parsed.affectedPassengers = 0;
  }
  if (parsed.alertChannels === undefined || parsed.alertChannels === null) {
    parsed.alertChannels = [];
  }
  if (parsed.specificActions === undefined || parsed.specificActions === null) {
    parsed.specificActions = [];
  }
  if (parsed.escalationRequired === undefined || parsed.escalationRequired === null) {
    parsed.escalationRequired = false;
  }
  if (parsed.requiresHumanReview === undefined || parsed.requiresHumanReview === null) {
    parsed.requiresHumanReview = false;
  }
  if (parsed.severity === undefined || parsed.severity === null) {
    parsed.severity = 5;
  }

  return parsed;
}

function applyRulesToReport(
  report: SafetyReport,
  usedVisionFallback: boolean
): { report: SafetyReport; overrides: string[] } {
  const overrides: string[] = [];

  if (
    ALWAYS_ESCALATE.has(report.incidentType as any) &&
    !report.escalationRequired
  ) {
    report.escalationRequired = true;
    overrides.push(
      `Auto-escalated: ${report.incidentType} always requires escalation`
    );
  }

  if (
    report.confidence < CONFIDENCE_THRESHOLD.HUMAN_REVIEW &&
    !report.requiresHumanReview
  ) {
    report.requiresHumanReview = true;
    overrides.push(
      `Human review required: confidence ${report.confidence} below threshold`
    );
  }

  if (usedVisionFallback) {
    overrides.push("Vision model rate limited — fell back to text-only analysis");
  }

  return { report, overrides };
}

export async function assessSafetyIncident(
  input: SafetyAgentInput
): Promise<SafetyAssessmentResult> {
  const startTime = performance.now();
  const { incident, image, language = "en" } = input;

  const validated = validateSafetyInput({ incident, image, language });
  if (!validated.success) {
    return {
      success: false,
      data: {
        ...SAFE_FALLBACK_REPORT,
        narrativeAnalysis: "",
        affectedPassengers: 0,
        locationDetails: "",
        alertChannels: [],
        specificActions: [],
      },
      validationErrors: validated.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`),
      executionInfo: {
        agentVersion: AGENT_VERSION,
        modelUsed: LLM_CONFIG.DEFAULT_MODEL,
        latencyMs: performance.now() - startTime,
        tokenUsage: { prompt: 0, completion: 0, total: 0 },
        attemptCount: 0,
      },
      analysisId: generateAnalysisId(),
    };
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return {
      success: false,
      data: {
        ...SAFE_FALLBACK_REPORT,
        narrativeAnalysis: "",
        affectedPassengers: 0,
        locationDetails: "",
        alertChannels: [],
        specificActions: [],
      },
      validationErrors: ["OpenAI API key not configured"],
      executionInfo: {
        agentVersion: AGENT_VERSION,
        modelUsed: LLM_CONFIG.DEFAULT_MODEL,
        latencyMs: performance.now() - startTime,
        tokenUsage: { prompt: 0, completion: 0, total: 0 },
        attemptCount: 0,
      },
      analysisId: generateAnalysisId(),
    };
  }

  let lastError: Error | null = null;
  let attemptCount = 0;
  let useImage = !!image;
  let currentModel = useImage
    ? LLM_CONFIG.VISION_MODEL
    : (process.env.GROQ_MODEL ?? LLM_CONFIG.DEFAULT_MODEL);
  let usedVisionFallback = false;

  const MAX_ATTEMPTS = RETRY_CONFIG.MAX_RETRIES + 1;
  for (let attempt = 0; attempt <= MAX_ATTEMPTS; attempt++) {
    attemptCount++;

    const llmClient = createLlmClient({
      apiKey,
      language: language as Language,
      model: currentModel,
    });

    try {
      const currentImage = useImage ? image : undefined;
      const messages = buildSafetyMessages(incident, language as Language, currentImage);

      const result = await llmClient.complete(messages);

      const parsed = parseLlmResponse(result.content);
      const sanitized = sanitizeParsedResponse(parsed);

      const validationResult = validateSafetyReport(sanitized);
      if (!validationResult.success) {
        throw new SafetyAgentError(
          `Validation failed: ${validationResult.error.errors.map((e) => e.message).join("; ")}`,
          "VALIDATION_ERROR",
          true
        );
      }

      const report = validationResult.data;
      const { report: finalReport, overrides } = applyRulesToReport(report, usedVisionFallback);

      const isInvalidInput =
        finalReport.confidence === 0 &&
        finalReport.requiresHumanReview &&
        finalReport.narrativeAnalysis.startsWith(INVALID_INPUT_PREFIX);

      if (isInvalidInput) {
        const reason = finalReport.narrativeAnalysis.replace(INVALID_INPUT_PREFIX, "").trim();
        const endTime = performance.now();
        return {
          success: false,
          data: {
            ...SAFE_FALLBACK_REPORT,
            narrativeAnalysis: "",
            affectedPassengers: 0,
            locationDetails: "",
            alertChannels: [],
            specificActions: [],
          },
          rawLlmResponse: result.content,
          validationErrors: [reason || "Input does not describe a valid railway safety incident"],
          executionInfo: {
            agentVersion: AGENT_VERSION,
            modelUsed: result.model,
            latencyMs: Math.round(endTime - startTime),
            tokenUsage: result.tokenUsage,
            attemptCount,
          },
          analysisId: generateAnalysisId(),
        };
      }

      const endTime = performance.now();
      const latencyMs = endTime - startTime;

      return {
        success: true,
        data: { ...finalReport },
        rawLlmResponse: result.content,
        ruleOverridesApplied: overrides.length > 0 ? overrides : undefined,
        executionInfo: {
          agentVersion: AGENT_VERSION,
          modelUsed: result.model,
          latencyMs: Math.round(latencyMs),
          tokenUsage: result.tokenUsage,
          attemptCount,
        },
        analysisId: generateAnalysisId(),
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));

      const isRateLimit = err instanceof Error && (
        err.message.includes("rate_limit_exceeded") ||
        err.message.includes("Rate limit") ||
        (err as any)?.status === 429
      );

      if (isRateLimit && useImage) {
        useImage = false;
        usedVisionFallback = true;
        currentModel = process.env.GROQ_MODEL ?? LLM_CONFIG.DEFAULT_MODEL;
        continue;
      }

      if (err instanceof SafetyAgentError && !err.recoverable) {
        break;
      }

      if (attempt < RETRY_CONFIG.MAX_RETRIES) {
        const delay = exponentialBackoff(attempt);
        await sleep(delay);
      }
    }
  }

  const endTime = performance.now();

  return {
    success: false,
    data: {
      ...SAFE_FALLBACK_REPORT,
      narrativeAnalysis: "",
      affectedPassengers: 0,
      locationDetails: "",
      alertChannels: [],
      specificActions: [],
    },
    rawLlmResponse: lastError?.message,
    validationErrors: [lastError?.message ?? "Assessment failed after retries"],
    executionInfo: {
      agentVersion: AGENT_VERSION,
      modelUsed: LLM_CONFIG.DEFAULT_MODEL,
      latencyMs: Math.round(endTime - startTime),
      tokenUsage: { prompt: 0, completion: 0, total: 0 },
      attemptCount,
    },
    analysisId: generateAnalysisId(),
  };
}
