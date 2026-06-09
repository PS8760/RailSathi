import { describe, it, expect, vi, beforeEach } from "vitest";
import type { LlmCompletionResult } from "../llm-client";

const mockComplete = vi.hoisted(() => vi.fn());

vi.mock("../llm-client", () => ({
  createLlmClient: vi.fn(() => ({
    apiKey: "test-key",
    config: { model: "llama-3.3-70b-versatile", temperature: 0.1, maxTokens: 800, timeoutMs: 20000, language: "en" },
    complete: mockComplete,
  })),
  buildSafetyMessages: vi.fn(() => [
    { role: "system" as const, content: "test system prompt" },
    { role: "user" as const, content: "test user message" },
  ]),
}));

function mockLlmResponse(data: Record<string, unknown>): LlmCompletionResult {
  return {
    content: JSON.stringify(data),
    tokenUsage: { prompt: 50, completion: 100, total: 150 },
    model: "llama-3.3-70b-versatile",
  };
}

describe("Safety agent error handling (node)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GROQ_API_KEY = "test-api-key";
  });

  it("returns success: false and validationErrors on invalid LLM JSON", async () => {
    mockComplete.mockResolvedValueOnce({
      content: "not json at all",
      tokenUsage: { prompt: 10, completion: 5, total: 15 },
      model: "llama-3.3-70b-versatile",
    });

    const { assessSafetyIncident } = await import("../service");
    const result = await assessSafetyIncident({ incident: "Test incident" });
    expect(result.success).toBe(false);
    expect(result.validationErrors).toBeDefined();
    expect(result.validationErrors!.length).toBeGreaterThan(0);
  });

  it("handles internal errors gracefully", async () => {
    mockComplete.mockRejectedValue(new Error("Network error"));

    const { assessSafetyIncident } = await import("../service");
    const result = await assessSafetyIncident({ incident: "Test incident" });
    expect(result.success).toBe(false);
    expect(result.validationErrors).toBeDefined();
  });

  it("retries on transient LLM failures", async () => {
    mockComplete
      .mockRejectedValueOnce(new Error("Rate limited"))
      .mockResolvedValueOnce(
        mockLlmResponse({
          incidentType: "TRAIN_DELAY",
          severity: 5,
          riskCategory: "MEDIUM",
          impact: "PASSENGERS",
          urgency: "MODERATE",
          confidence: 0.7,
          escalationRequired: false,
          requiresHumanReview: false,
          narrativeAnalysis: "Test analysis",
          affectedPassengers: 100,
          locationDetails: "Platform 1",
          alertChannels: [],
          specificActions: [],
        })
      );

    const { assessSafetyIncident } = await import("../service");
    const result = await assessSafetyIncident({ incident: "Test incident" });
    expect(result.success).toBe(true);
    expect(mockComplete).toHaveBeenCalledTimes(2);
  });

  it("provides execution info with attempt count", async () => {
    mockComplete
      .mockRejectedValueOnce(new Error("First attempt failed"))
      .mockResolvedValueOnce(
        mockLlmResponse({
          incidentType: "TRAIN_DELAY",
          severity: 5,
          riskCategory: "MEDIUM",
          impact: "PASSENGERS",
          urgency: "MODERATE",
          confidence: 0.7,
          escalationRequired: false,
          requiresHumanReview: false,
          narrativeAnalysis: "After retry analysis",
          affectedPassengers: 100,
          locationDetails: "Platform 1",
          alertChannels: [],
          specificActions: [],
        })
      );

    const { assessSafetyIncident } = await import("../service");
    const result = await assessSafetyIncident({ incident: "Test incident" });
    expect(result.success).toBe(true);
    expect(result.executionInfo).toBeDefined();
    expect(result.executionInfo!.attemptCount).toBe(2);
  });
});
