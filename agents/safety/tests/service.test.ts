import { describe, it, expect, vi, beforeEach } from "vitest";
import { assessIncident } from "../service";
import { SAFE_FALLBACK_REPORT } from "../constants";

const mockComplete = vi.hoisted(() => vi.fn());

vi.mock("../llm-client", () => ({
  createLlmClient: vi.fn(() => ({
    complete: mockComplete,
    apiKey: "test-key",
  })),
  buildSafetyMessages: vi.fn(() => [
    { role: "system" as const, content: "test" },
  ]),
}));

describe("assessIncident", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("processes a valid incident and returns assessment", async () => {
    mockComplete.mockResolvedValueOnce(
      JSON.stringify({
        incidentType: "TRAIN_DELAY",
        severity: 7,
        riskCategory: "HIGH",
        impact: "OPERATIONS",
        urgency: "HIGH",
        confidence: 0.85,
        escalationRequired: false,
        requiresHumanReview: false,
      })
    );

    const result = await assessIncident("Train delayed by 90 minutes", "test-api-key");
    expect(result.success).toBe(true);
    expect(result.data.incidentType).toBe("TRAIN_DELAY");
    expect(result.data.severity).toBe(7);
    expect(result.data.riskCategory).toBe("HIGH");
    expect(result.rawLlmResponse).toBeDefined();
  });

  it("calls LLM with correct messages", async () => {
    mockComplete.mockResolvedValueOnce(
      JSON.stringify({
        incidentType: "TRAIN_DELAY",
        severity: 5,
        riskCategory: "MEDIUM",
        impact: "OPERATIONS",
        urgency: "MODERATE",
        confidence: 0.75,
        escalationRequired: false,
        requiresHumanReview: false,
      })
    );

    await assessIncident("Test incident", "test-api-key");
    expect(mockComplete).toHaveBeenCalledTimes(1);
  });

  it("returns safe fallback after retries when LLM fails", async () => {
    mockComplete.mockRejectedValue(new Error("API error"));

    const result = await assessIncident("Test incident", "test-api-key");
    expect(result.success).toBe(true);
    expect(result.data.incidentType).toBe(SAFE_FALLBACK_REPORT.incidentType);
    expect(result.data.severity).toBe(SAFE_FALLBACK_REPORT.severity);
    expect(result.validationErrors).toBeDefined();
    expect(result.validationErrors!.length).toBeGreaterThan(0);
  });

  it("returns safe fallback when LLM returns invalid structure", async () => {
    mockComplete.mockResolvedValueOnce(JSON.stringify({ invalid: true }));

    const result = await assessIncident("Test incident", "test-api-key");
    expect(result.success).toBe(true);
    expect(result.data.incidentType).toBe(SAFE_FALLBACK_REPORT.incidentType);
  });

  it("applies rule engine to LLM output", async () => {
    mockComplete.mockResolvedValueOnce(
      JSON.stringify({
        incidentType: "FIRE_INCIDENT",
        severity: 9,
        riskCategory: "CRITICAL",
        impact: "MULTIPLE",
        urgency: "IMMEDIATE",
        confidence: 0.9,
        escalationRequired: false,
        requiresHumanReview: false,
      })
    );

    const result = await assessIncident("Smoke near Coach B3", "test-api-key");
    expect(result.success).toBe(true);
    expect(result.data.escalationRequired).toBe(true);
    expect(result.ruleOverridesApplied).toBeDefined();
    expect(result.ruleOverridesApplied!.length).toBeGreaterThan(0);
  });

  it("handles FIRE_INCIDENT correctly", async () => {
    mockComplete.mockResolvedValueOnce(
      JSON.stringify({
        incidentType: "FIRE_INCIDENT",
        severity: 9,
        riskCategory: "CRITICAL",
        impact: "MULTIPLE",
        urgency: "IMMEDIATE",
        confidence: 0.95,
        escalationRequired: false,
        requiresHumanReview: false,
      })
    );

    const result = await assessIncident("Smoke near Coach B3", "test-api-key");
    expect(result.data.incidentType).toBe("FIRE_INCIDENT");
    expect(result.data.escalationRequired).toBe(true);
    expect(result.data.severity).toBeGreaterThanOrEqual(8);
    expect(result.data.severity).toBeLessThanOrEqual(10);
  });

  it("handles MEDICAL_EMERGENCY correctly", async () => {
    mockComplete.mockResolvedValueOnce(
      JSON.stringify({
        incidentType: "MEDICAL_EMERGENCY",
        severity: 8,
        riskCategory: "HIGH",
        impact: "PASSENGERS",
        urgency: "IMMEDIATE",
        confidence: 0.9,
        escalationRequired: false,
        requiresHumanReview: false,
      })
    );

    const result = await assessIncident("Passenger fainted on platform", "test-api-key");
    expect(result.data.incidentType).toBe("MEDICAL_EMERGENCY");
    expect(result.data.escalationRequired).toBe(true);
  });

  it("returns safe fallback on empty API key", async () => {
    mockComplete.mockRejectedValue(new Error("OpenAI API key is required"));

    const result = await assessIncident("Test", "");
    expect(result.success).toBe(true);
    expect(result.data.incidentType).toBe(SAFE_FALLBACK_REPORT.incidentType);
    expect(result.validationErrors).toBeDefined();
  });
});
