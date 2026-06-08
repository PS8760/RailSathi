import { describe, it, expect, vi, beforeEach } from "vitest";
import { safetyNode, createSafetyNode } from "../node";
import type { RailSathiState } from "../types";
import { SAFE_FALLBACK_REPORT } from "../constants";

vi.mock("../service", () => ({
  assessIncident: vi.fn(),
}));

describe("safetyNode", () => {
  const mockState: RailSathiState = {
    incidentText: "Train delayed by 90 minutes",
    rawInput: "Train delayed by 90 minutes",
    processingStatus: "PENDING",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("processes state and returns updated fields", async () => {
    const { assessIncident } = await import("../service");
    (assessIncident as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      success: true,
      data: {
        incidentType: "TRAIN_DELAY",
        severity: 7,
        riskCategory: "HIGH",
        impact: "OPERATIONS",
        urgency: "HIGH",
        confidence: 0.85,
        escalationRequired: false,
        requiresHumanReview: false,
      },
      rawLlmResponse: '{"incidentType":"TRAIN_DELAY"}',
      validationErrors: undefined,
    });

    const result = await safetyNode(mockState, {
      apiKey: "test-key",
      model: "gpt-4o",
    });

    expect(result.processingStatus).toBe("COMPLETED");
    expect(result.incidentType).toBe("TRAIN_DELAY");
    expect(result.severity).toBe(7);
    expect(result.riskCategory).toBe("HIGH");
    expect(result.llmRawResponse).toBeDefined();
  });

  it("returns FAILED state when no API key provided", async () => {
    const result = await safetyNode(mockState, { apiKey: "" });
    expect(result.processingStatus).toBe("FAILED");
    expect(result.validationErrors).toBeDefined();
    expect(result.validationErrors![0]).toContain("API key");
  });

  it("returns FAILED state on service error", async () => {
    const { assessIncident } = await import("../service");
    (assessIncident as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error("Service failure")
    );

    const result = await safetyNode(mockState, { apiKey: "test-key" });
    expect(result.processingStatus).toBe("FAILED");
    expect(result.confidence).toBe(SAFE_FALLBACK_REPORT.confidence);
    expect(result.requiresHumanReview).toBe(true);
  });

  it("includes fallback values on failure", async () => {
    const { assessIncident } = await import("../service");
    (assessIncident as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error("Service failure")
    );

    const result = await safetyNode(mockState, { apiKey: "test-key" });
    expect(result.incidentType).toBe(SAFE_FALLBACK_REPORT.incidentType);
    expect(result.severity).toBe(SAFE_FALLBACK_REPORT.severity);
    expect(result.requiresHumanReview).toBe(true);
  });
});

describe("createSafetyNode", () => {
  it("returns a function that calls safetyNode", async () => {
    const { assessIncident } = await import("../service");
    (assessIncident as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      success: true,
      data: {
        incidentType: "TRAIN_DELAY",
        severity: 5,
        riskCategory: "MEDIUM",
        impact: "OPERATIONS",
        urgency: "MODERATE",
        confidence: 0.75,
        escalationRequired: false,
        requiresHumanReview: false,
      },
    });

    const node = createSafetyNode({ apiKey: "test-key" });
    const state: RailSathiState = {
      incidentText: "Test",
      rawInput: "Test",
      processingStatus: "PENDING",
    };

    const result = await node(state);
    expect(result.processingStatus).toBe("COMPLETED");
  });
});
