import { describe, it, expect, vi, beforeEach } from "vitest";
import { assessSafetyIncident } from "../service";
import { SAFE_FALLBACK_REPORT } from "../constants";
import type { LlmCompletionResult } from "../llm-client";

const mockComplete = vi.hoisted(() => vi.fn());

vi.mock("../llm-client", () => ({
  createLlmClient: vi.fn(() => ({
    apiKey: "test-key",
    config: { model: "llama-3.3-70b-versatile", temperature: 0.1, maxTokens: 800, timeoutMs: 20000, language: "en" },
    complete: mockComplete,
  })),
  buildSafetyMessages: vi.fn(() => [
    { role: "system" as const, content: "test" },
  ]),
}));

function mockLlmResponse(data: Record<string, unknown>): LlmCompletionResult {
  return {
    content: JSON.stringify(data),
    tokenUsage: { prompt: 50, completion: 100, total: 150 },
    model: "llama-3.3-70b-versatile",
  };
}

describe("assessSafetyIncident", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GROQ_API_KEY = "test-api-key";
  });

  it("processes a valid incident and returns assessment", async () => {
    mockComplete.mockResolvedValueOnce(
      mockLlmResponse({
        incidentType: "TRAIN_DELAY",
        severity: 7,
        riskCategory: "HIGH",
        impact: "OPERATIONS",
        urgency: "HIGH",
        confidence: 0.85,
        escalationRequired: false,
        requiresHumanReview: false,
        narrativeAnalysis: "Expert analysis: This is a significant delay affecting operations.",
        affectedPassengers: 200,
        locationDetails: "Platform 3, Central Station",
        alertChannels: [],
        specificActions: [],
      })
    );

    const result = await assessSafetyIncident({ incident: "Train delayed by 90 minutes" });
    expect(result.success).toBe(true);
    expect(result.data.incidentType).toBe("TRAIN_DELAY");
    expect(result.data.severity).toBe(7);
    expect(result.data.riskCategory).toBe("HIGH");
    expect(result.rawLlmResponse).toBeDefined();
    expect(result.executionInfo).toBeDefined();
    expect(result.executionInfo!.tokenUsage.total).toBe(150);
    expect(result.executionInfo!.agentVersion).toBe("2.0.0");
  });

  it("calls LLM with correct messages", async () => {
    mockComplete.mockResolvedValueOnce(
      mockLlmResponse({
        incidentType: "TRAIN_DELAY",
        severity: 5,
        riskCategory: "MEDIUM",
        impact: "OPERATIONS",
        urgency: "MODERATE",
        confidence: 0.75,
        escalationRequired: false,
        requiresHumanReview: false,
        narrativeAnalysis: "Analysis text for LLM call test.",
        affectedPassengers: 100,
        locationDetails: "Platform 1",
        alertChannels: [],
        specificActions: [],
      })
    );

    await assessSafetyIncident({ incident: "Test incident" });
    expect(mockComplete).toHaveBeenCalledTimes(1);
  });

  it("returns safe fallback after retries when LLM fails", async () => {
    mockComplete.mockRejectedValue(new Error("API error"));

    const result = await assessSafetyIncident({ incident: "Test incident" });
    expect(result.success).toBe(false);
    expect(result.data.incidentType).toBe(SAFE_FALLBACK_REPORT.incidentType);
    expect(result.data.severity).toBe(SAFE_FALLBACK_REPORT.severity);
    expect(result.validationErrors).toBeDefined();
    expect(result.validationErrors!.length).toBeGreaterThan(0);
  });

  it("returns safe fallback when LLM returns invalid structure", async () => {
    mockComplete.mockResolvedValueOnce(mockLlmResponse({ invalid: true }));

    const result = await assessSafetyIncident({ incident: "Test incident" });
    expect(result.success).toBe(false);
    expect(result.data.incidentType).toBe(SAFE_FALLBACK_REPORT.incidentType);
  });

  it("applies rule engine to LLM output", async () => {
    mockComplete.mockResolvedValueOnce(
      mockLlmResponse({
        incidentType: "FIRE_INCIDENT",
        severity: 9,
        riskCategory: "CRITICAL",
        impact: "MULTIPLE",
        urgency: "IMMEDIATE",
        confidence: 0.9,
        escalationRequired: false,
        requiresHumanReview: false,
        narrativeAnalysis: "Fire incident detected at railway premises requiring immediate response.",
        affectedPassengers: 500,
        locationDetails: "Coach B3, Shatabdi Express, Platform 2",
        alertChannels: [],
        specificActions: [],
      })
    );

    const result = await assessSafetyIncident({ incident: "Smoke near Coach B3" });
    expect(result.success).toBe(true);
    expect(result.data.escalationRequired).toBe(true);
    expect(result.ruleOverridesApplied).toBeDefined();
    expect(result.ruleOverridesApplied!.length).toBeGreaterThan(0);
  });

  it("handles FIRE_INCIDENT correctly", async () => {
    mockComplete.mockResolvedValueOnce(
      mockLlmResponse({
        incidentType: "FIRE_INCIDENT",
        severity: 9,
        riskCategory: "CRITICAL",
        impact: "MULTIPLE",
        urgency: "IMMEDIATE",
        confidence: 0.95,
        escalationRequired: false,
        requiresHumanReview: false,
        narrativeAnalysis: "Severe fire incident requiring immediate evacuation of all passengers.",
        affectedPassengers: 800,
        locationDetails: "Coach B3, Shatabdi Express",
        alertChannels: [],
        specificActions: [],
      })
    );

    const result = await assessSafetyIncident({ incident: "Smoke near Coach B3" });
    expect(result.data.incidentType).toBe("FIRE_INCIDENT");
    expect(result.data.escalationRequired).toBe(true);
    expect(result.data.severity).toBeGreaterThanOrEqual(8);
    expect(result.data.severity).toBeLessThanOrEqual(10);
  });

  it("handles MEDICAL_EMERGENCY correctly", async () => {
    mockComplete.mockResolvedValueOnce(
      mockLlmResponse({
        incidentType: "MEDICAL_EMERGENCY",
        severity: 8,
        riskCategory: "HIGH",
        impact: "PASSENGERS",
        urgency: "IMMEDIATE",
        confidence: 0.9,
        escalationRequired: false,
        requiresHumanReview: false,
        narrativeAnalysis: "Passenger medical emergency on platform. First aid and ambulance needed.",
        affectedPassengers: 1,
        locationDetails: "Platform 2, near ticket counter",
        alertChannels: [],
        specificActions: [],
      })
    );

    const result = await assessSafetyIncident({ incident: "Passenger fainted on platform" });
    expect(result.data.incidentType).toBe("MEDICAL_EMERGENCY");
    expect(result.data.escalationRequired).toBe(true);
  });

  it("returns safe fallback on empty API key", async () => {
    delete process.env.GROQ_API_KEY;
    const result = await assessSafetyIncident({ incident: "Test" });
    expect(result.success).toBe(false);
    expect(result.data.incidentType).toBe(SAFE_FALLBACK_REPORT.incidentType);
    expect(result.validationErrors).toBeDefined();
  });

  it("includes execution info in successful results", async () => {
    mockComplete.mockResolvedValueOnce(
      mockLlmResponse({
        incidentType: "TRAIN_DELAY",
        severity: 4,
        riskCategory: "MEDIUM",
        impact: "OPERATIONS",
        urgency: "MODERATE",
        confidence: 0.8,
        escalationRequired: false,
        requiresHumanReview: false,
        narrativeAnalysis: "Moderate delay with manageable impact on operations.",
        affectedPassengers: 50,
        locationDetails: "Main line, Sector 3",
        alertChannels: [],
        specificActions: [],
      })
    );

    const result = await assessSafetyIncident({ incident: "Train delay" });
    expect(result.executionInfo).toBeDefined();
    expect(result.executionInfo!.attemptCount).toBe(1);
    expect(result.executionInfo!.modelUsed).toBeTruthy();
    expect(result.executionInfo!.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it("supports Hindi language input", async () => {
    mockComplete.mockResolvedValueOnce(
      mockLlmResponse({
        incidentType: "TRAIN_DELAY",
        severity: 6,
        riskCategory: "MEDIUM",
        impact: "PASSENGERS",
        urgency: "HIGH",
        confidence: 0.8,
        escalationRequired: false,
        requiresHumanReview: false,
        narrativeAnalysis: "रेलगाड़ी विलंब की सूचना प्राप्त हुई। प्लेटफार्म 2 पर यात्री प्रभावित हुए हैं।",
        affectedPassengers: 300,
        locationDetails: "प्लेटफार्म 2, मुंबई सेंट्रल",
        alertChannels: [{ role: "STATION_MANAGER", reason: "स्टेशन पर घटना प्रबंधन के लिए", priority: "HIGH" }],
        specificActions: ["यात्रियों को सूचित करें", "वैकल्पिक व्यवस्था करें"],
      })
    );

    const result = await assessSafetyIncident({ incident: "ट्रेन 2 घंटे लेट है", language: "hi" });
    expect(result.success).toBe(true);
    expect(result.data.narrativeAnalysis).toContain("रेलगाड़ी");
  });

  it("sanitizes None/NONE enum values from LLM", async () => {
    mockComplete.mockResolvedValueOnce(
      mockLlmResponse({
        incidentType: "None",
        severity: 5,
        riskCategory: "None",
        impact: "NONE",
        urgency: "None",
        confidence: 0.5,
        escalationRequired: false,
        requiresHumanReview: false,
        narrativeAnalysis: "Enum sanitization test: all enum values normalized correctly.",
        affectedPassengers: 0,
        locationDetails: "",
        alertChannels: [],
        specificActions: [],
      })
    );

    const result = await assessSafetyIncident({ incident: "Some incident" });
    expect(result.success).toBe(true);
    expect(result.data.incidentType).toBe("TRAIN_DELAY");
    expect(result.data.impact).toBe("PASSENGERS");
    expect(result.data.riskCategory).toBe("MEDIUM");
    expect(result.data.urgency).toBe("MODERATE");
  });
});
