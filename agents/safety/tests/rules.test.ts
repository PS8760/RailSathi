import { describe, it, expect } from "vitest";
import { applyRules, applyRulesToReport } from "../rules";
import type { SafetyReport } from "../types";

function createReport(overrides: Partial<SafetyReport> = {}): SafetyReport {
  return {
    incidentType: "TRAIN_DELAY",
    severity: 5,
    riskCategory: "MEDIUM",
    impact: "OPERATIONS",
    urgency: "MODERATE",
    confidence: 0.75,
    escalationRequired: false,
    requiresHumanReview: false,
    ...overrides,
  };
}

describe("applyRules", () => {
  describe("severity consistency rules", () => {
    it("escalates risk to HIGH when severity >= 7 and risk is LOW", () => {
      const report = createReport({ severity: 7, riskCategory: "LOW" });
      const result = applyRules(report);
      expect(result.overrides.riskCategory).toBe("HIGH");
    });

    it("escalates risk to CRITICAL when severity >= 9 and risk is MEDIUM", () => {
      const report = createReport({ severity: 9, riskCategory: "MEDIUM" });
      const result = applyRules(report);
      expect(result.overrides.riskCategory).toBe("CRITICAL");
    });

    it("de-escalates risk to LOW when severity <= 3 and risk is CRITICAL", () => {
      const report = createReport({ severity: 2, riskCategory: "CRITICAL" });
      const result = applyRules(report);
      expect(result.overrides.riskCategory).toBe("LOW");
    });

    it("escalates risk to MEDIUM when severity 4-6 and risk is LOW", () => {
      const report = createReport({ severity: 5, riskCategory: "LOW" });
      const result = applyRules(report);
      expect(result.overrides.riskCategory).toBe("MEDIUM");
    });

    it("does not override when severity and risk are consistent", () => {
      const report = createReport({ severity: 5, riskCategory: "MEDIUM" });
      const result = applyRules(report);
      expect(result.overrides.riskCategory).toBeUndefined();
    });

    it("escalates urgency to IMMEDIATE when severity >= 9", () => {
      const report = createReport({ severity: 9, urgency: "MODERATE" });
      const result = applyRules(report);
      expect(result.overrides.urgency).toBe("IMMEDIATE");
    });

    it("escalates urgency to HIGH when severity 7-8 and urgency is LOW", () => {
      const report = createReport({ severity: 7, urgency: "LOW" });
      const result = applyRules(report);
      expect(result.overrides.urgency).toBe("HIGH");
    });

    it("does not override urgency when severity 7-8 and urgency is already appropriate", () => {
      const report = createReport({ severity: 7, urgency: "HIGH" });
      const result = applyRules(report);
      expect(result.overrides.urgency).toBeUndefined();
    });
  });

  describe("escalation rules", () => {
    it("always escalates FIRE_INCIDENT", () => {
      const report = createReport({ incidentType: "FIRE_INCIDENT", escalationRequired: false });
      const result = applyRules(report);
      expect(result.overrides.escalationRequired).toBe(true);
    });

    it("always escalates TRACK_DAMAGE", () => {
      const report = createReport({ incidentType: "TRACK_DAMAGE", escalationRequired: false });
      const result = applyRules(report);
      expect(result.overrides.escalationRequired).toBe(true);
    });

    it("always escalates SECURITY_THREAT", () => {
      const report = createReport({ incidentType: "SECURITY_THREAT", escalationRequired: false });
      const result = applyRules(report);
      expect(result.overrides.escalationRequired).toBe(true);
    });

    it("always escalates MEDICAL_EMERGENCY", () => {
      const report = createReport({ incidentType: "MEDICAL_EMERGENCY", escalationRequired: false });
      const result = applyRules(report);
      expect(result.overrides.escalationRequired).toBe(true);
    });

    it("escalates SIGNAL_FAILURE when severity >= 7", () => {
      const report = createReport({ incidentType: "SIGNAL_FAILURE", severity: 7, escalationRequired: false });
      const result = applyRules(report);
      expect(result.overrides.escalationRequired).toBe(true);
    });

    it("does not override escalation for SIGNAL_FAILURE when severity < 7", () => {
      const report = createReport({ incidentType: "SIGNAL_FAILURE", severity: 5, escalationRequired: false });
      const result = applyRules(report);
      expect(result.overrides.escalationRequired).toBeUndefined();
    });

    it("escalates POWER_FAILURE when severity >= 8", () => {
      const report = createReport({ incidentType: "POWER_FAILURE", severity: 8, escalationRequired: false });
      const result = applyRules(report);
      expect(result.overrides.escalationRequired).toBe(true);
    });

    it("escalates UNAUTHORIZED_ACCESS when severity >= 7", () => {
      const report = createReport({ incidentType: "UNAUTHORIZED_ACCESS", severity: 8, escalationRequired: false });
      const result = applyRules(report);
      expect(result.overrides.escalationRequired).toBe(true);
    });

    it("does not escalate TRAIN_DELAY", () => {
      const report = createReport({ incidentType: "TRAIN_DELAY", escalationRequired: false });
      const result = applyRules(report);
      expect(result.overrides.escalationRequired).toBeUndefined();
    });
  });

  describe("confidence rules", () => {
    it("sets requiresHumanReview when confidence < 0.6", () => {
      const report = createReport({ confidence: 0.4, requiresHumanReview: false });
      const result = applyRules(report);
      expect(result.overrides.requiresHumanReview).toBe(true);
    });

    it("does not override requiresHumanReview when confidence >= 0.6", () => {
      const report = createReport({ confidence: 0.8, requiresHumanReview: false });
      const result = applyRules(report);
      expect(result.overrides.requiresHumanReview).toBeUndefined();
    });
  });

  describe("applied rules tracking", () => {
    it("tracks severity consistency rule", () => {
      const report = createReport({ severity: 7, riskCategory: "LOW" });
      const result = applyRules(report);
      expect(result.appliedRules).toContain("rule:severity_consistency");
    });

    it("tracks escalation rule", () => {
      const report = createReport({ incidentType: "FIRE_INCIDENT" });
      const result = applyRules(report);
      expect(result.appliedRules).toContain("escalation:always_escalate_type");
    });

    it("tracks confidence rule", () => {
      const report = createReport({ confidence: 0.4, requiresHumanReview: false });
      const result = applyRules(report);
      expect(result.appliedRules).toContain("rule:confidence_human_review");
    });
  });
});

describe("applyRulesToReport", () => {
  it("returns modified report with overrides applied", () => {
    const report = createReport({ severity: 7, riskCategory: "LOW" });
    const { report: final } = applyRulesToReport(report);
    expect(final.riskCategory).toBe("HIGH");
  });

  it("preserves fields not affected by rules", () => {
    const report = createReport({ severity: 5, riskCategory: "MEDIUM" });
    const { report: final } = applyRulesToReport(report);
    expect(final.incidentType).toBe("TRAIN_DELAY");
    expect(final.severity).toBe(5);
    expect(final.impact).toBe("OPERATIONS");
  });

  it("applies confidence adjustment", () => {
    const report = createReport({
      severity: 7,
      riskCategory: "LOW",
      confidence: 0.8,
    });
    const { report: final } = applyRulesToReport(report);
    expect(final.confidence).toBeLessThan(0.8);
  });

  it("forces human review when final confidence is below 0.6", () => {
    const report = createReport({
      severity: 9,
      riskCategory: "MEDIUM",
      confidence: 0.5,
      requiresHumanReview: false,
    });
    const { report: final } = applyRulesToReport(report);
    expect(final.requiresHumanReview).toBe(true);
  });

  it("returns rule overrides list", () => {
    const report = createReport({ incidentType: "FIRE_INCIDENT", confidence: 0.4 });
    const { ruleOverrides } = applyRulesToReport(report);
    expect(ruleOverrides.length).toBeGreaterThan(0);
  });
});
