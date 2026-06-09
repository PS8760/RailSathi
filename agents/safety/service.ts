import type { SafetyAssessmentResult, SafetyAgentInput } from "./types";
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

export async function assessSafetyIncident(
  input: SafetyAgentInput
): Promise<SafetyAssessmentResult> {
  const startTime = performance.now();
  const { incident, image, language = "en" } = input;

  const validated = validateSafetyInput({ incident, image, language });
  if (!validated.success) {
    return {
      success: false,
      data: { ...SAFE_FALLBACK_REPORT, narrativeAnalysis: "", affectedPassengers: 0, locationDetails: "", alertChannels: [], specificActions: [] },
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
      data: { ...SAFE_FALLBACK_REPORT, narrativeAnalysis: "", affectedPassengers: 0, locationDetails: "", alertChannels: [], specificActions: [] },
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

  const llmClient = createLlmClient({
    apiKey,
    language,
    model: image ? LLM_CONFIG.VISION_MODEL : undefined,
  });

  let lastError: Error | null = null;
  let attemptCount = 0;

  for (let attempt = 0; attempt <= RETRY_CONFIG.MAX_RETRIES; attempt++) {
    attemptCount++;
    try {
      const messages = buildSafetyMessages(incident, language, image);

      const result = await llmClient.complete(messages);

      let rawResponse = result.content;

      let parsed: any;
      try {
        parsed = JSON.parse(rawResponse);
      } catch {
        const jsonMatch = rawResponse.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          try {
            parsed = JSON.parse(jsonMatch[0]);
          } catch {
            throw new SafetyAgentError(
              "Failed to parse LLM response as JSON",
              "INVALID_JSON",
              true
            );
          }
        } else {
          throw new SafetyAgentError(
            "No JSON found in LLM response",
            "INVALID_JSON",
            true
          );
        }
      }

      if (parsed.incidentType === "ACCIDENT") {
        parsed.incidentType = "TRACK_DAMAGE";
      }

      const validIncidentTypes = ["TRAIN_DELAY", "PLATFORM_CONGESTION", "SIGNAL_FAILURE", "TRACK_DAMAGE", "FIRE_INCIDENT", "MEDICAL_EMERGENCY", "SECURITY_THREAT", "POWER_FAILURE", "UNAUTHORIZED_ACCESS"];
      if (!validIncidentTypes.includes(parsed.incidentType)) {
        parsed.incidentType = "TRAIN_DELAY";
        parsed.requiresHumanReview = true;
        parsed.confidence = Math.min(parsed.confidence ?? 0, 0.3);
      }

      const validRiskCategories = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
      if (!validRiskCategories.includes(parsed.riskCategory)) {
        parsed.riskCategory = "MEDIUM";
      }

      const validImpacts = ["PASSENGERS", "OPERATIONS", "INFRASTRUCTURE", "MULTIPLE"];
      if (!validImpacts.includes(parsed.impact)) {
        parsed.impact = "PASSENGERS";
      }

      const validUrgencies = ["LOW", "MODERATE", "HIGH", "IMMEDIATE"];
      if (!validUrgencies.includes(parsed.urgency)) {
        parsed.urgency = "MODERATE";
      }

      if (!parsed.narrativeAnalysis || typeof parsed.narrativeAnalysis !== "string" || parsed.narrativeAnalysis.trim().length < 1) {
        parsed.narrativeAnalysis = language === "hi"
          ? "रेलवे घटना का विश्लेषण किया गया है। सुरक्षा एजेंट मूल्यांकन पूरा कर रहा है।"
          : language === "mr"
            ? "रेल्वे घटनेचे विश्लेषण केले गेले आहे. सुरक्षा एजंट मूल्यांकन पूर्ण करत आहे."
            : "Railway incident analysis has been completed. The safety agent is evaluating the situation.";
      }

      if (!parsed.affectedPassengers && parsed.affectedPassengers !== 0) {
        parsed.affectedPassengers = 0;
      }
      if (!parsed.locationDetails || typeof parsed.locationDetails !== "string") {
        parsed.locationDetails = "";
      }
      if (!Array.isArray(parsed.alertChannels)) {
        parsed.alertChannels = [];
      }
      if (!Array.isArray(parsed.specificActions)) {
        parsed.specificActions = [];
      }

      const validationResult = validateSafetyReport(parsed);
      if (!validationResult.success) {
        throw new SafetyAgentError(
          `Validation failed: ${validationResult.error.errors.map((e) => e.message).join("; ")}`,
          "VALIDATION_ERROR",
          true
        );
      }

      const report = validationResult.data;

      const ruleOverrides: string[] = [];

      if (
        ALWAYS_ESCALATE.has(report.incidentType as any) &&
        !report.escalationRequired
      ) {
        report.escalationRequired = true;
        ruleOverrides.push(
          `Auto-escalated: ${report.incidentType} always requires escalation`
        );
      }

      if (
        report.confidence < CONFIDENCE_THRESHOLD.HUMAN_REVIEW &&
        !report.requiresHumanReview
      ) {
        report.requiresHumanReview = true;
        ruleOverrides.push(
          `Human review required: confidence ${report.confidence} below threshold`
        );
      }

      const endTime = performance.now();
      const latencyMs = endTime - startTime;

      return {
        success: true,
        data: { ...report },
        rawLlmResponse: rawResponse,
        ruleOverridesApplied: ruleOverrides.length > 0 ? ruleOverrides : undefined,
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
