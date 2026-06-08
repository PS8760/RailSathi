import { describe, it, expect, vi, beforeEach } from "vitest";
import { assessIncident } from "../service";
import { applyRulesToReport } from "../rules";
import { safetyReportSchema } from "../schemas";
import { SAFE_FALLBACK_REPORT } from "../constants";
import type { SafetyReport } from "../types";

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

describe("Full Pipeline Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("classifies train delay correctly end-to-end", async () => {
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
    expect(result.data.severity).toBeGreaterThanOrEqual(5);
    expect(result.data.severity).toBeLessThanOrEqual(7);
    expect(result.data.riskCategory).toBe("HIGH");
    expect(result.data.escalationRequired).toBe(false);
  });

  it("classifies fire incident correctly end-to-end", async () => {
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
    expect(result.data.severity).toBeGreaterThanOrEqual(8);
    expect(result.data.severity).toBeLessThanOrEqual(10);
    expect(result.data.escalationRequired).toBe(true);
  });

  it("classifies medical emergency correctly end-to-end", async () => {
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
    expect(result.data.severity).toBeGreaterThanOrEqual(7);
  });

  it("validates all output fields conform to schema", async () => {
    mockComplete.mockResolvedValueOnce(
      JSON.stringify({
        incidentType: "SIGNAL_FAILURE",
        severity: 6,
        riskCategory: "MEDIUM",
        impact: "OPERATIONS",
        urgency: "HIGH",
        confidence: 0.8,
        escalationRequired: false,
        requiresHumanReview: false,
      })
    );

    const result = await assessIncident("Signal failure at Platform 2", "test-api-key");
    const validation = safetyReportSchema.safeParse(result.data);
    expect(validation.success).toBe(true);
  });

  it("rule engine overrides are reflected in final output", async () => {
    mockComplete.mockResolvedValueOnce(
      JSON.stringify({
        incidentType: "SIGNAL_FAILURE",
        severity: 8,
        riskCategory: "MEDIUM",
        impact: "OPERATIONS",
        urgency: "HIGH",
        confidence: 0.8,
        escalationRequired: false,
        requiresHumanReview: false,
      })
    );

    const result = await assessIncident("Signal failure with critical impact", "test-api-key");

    expect(result.data.escalationRequired).toBe(true);
    expect(result.ruleOverridesApplied).toContain(
      "escalation:severity_threshold_7_for_SIGNAL_FAILURE"
    );
  });

  it("handles validation failure gracefully with safe fallback", async () => {
    mockComplete.mockResolvedValueOnce("not valid json");

    const result = await assessIncident("Any incident", "test-api-key");
    expect(result.data.incidentType).toBe(SAFE_FALLBACK_REPORT.incidentType);
    expect(result.data.severity).toBe(SAFE_FALLBACK_REPORT.severity);
  });
});

describe("Rule Engine + Validation Integration", () => {
  it("produces valid reports after rule application", () => {
    const base: SafetyReport = {
      incidentType: "FIRE_INCIDENT",
      severity: 9,
      riskCategory: "CRITICAL",
      impact: "MULTIPLE",
      urgency: "IMMEDIATE",
      confidence: 0.9,
      escalationRequired: false,
      requiresHumanReview: false,
    };

    const { report } = applyRulesToReport(base);
    const validation = safetyReportSchema.safeParse(report);
    expect(validation.success).toBe(true);
    expect(report.escalationRequired).toBe(true);
  });

  it("applies all rule types together coherently", () => {
    const base: SafetyReport = {
      incidentType: "SIGNAL_FAILURE",
      severity: 9,
      riskCategory: "MEDIUM",
      impact: "OPERATIONS",
      urgency: "MODERATE",
      confidence: 0.5,
      escalationRequired: false,
      requiresHumanReview: false,
    };

    const { report, ruleOverrides } = applyRulesToReport(base);

    expect(report.riskCategory).toBe("CRITICAL");
    expect(report.urgency).toBe("IMMEDIATE");
    expect(report.escalationRequired).toBe(true);
    expect(report.requiresHumanReview).toBe(true);
    expect(ruleOverrides.length).toBeGreaterThanOrEqual(3);
  });
});
