import type { SafetyReport, IncidentType } from "./types";
import {
  ALWAYS_ESCALATE,
  ESCALATION_SEVERITY_THRESHOLD,
  SEVERITY_THRESHOLDS,
  CONFIDENCE_THRESHOLD,
} from "./constants";

export interface RuleResult {
  overrides: Partial<SafetyReport>;
  appliedRules: string[];
  confidenceAdjustment: number;
}

function matchesSeverityRange(severity: number, label: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"): boolean {
  const range = SEVERITY_THRESHOLDS[label];
  return severity >= range.min && severity <= range.max;
}

function enforceSeverityConsistency(report: SafetyReport): Partial<SafetyReport> {
  const overrides: Partial<SafetyReport> = {};
  const { severity, riskCategory } = report;

  if (severity >= 7 && riskCategory === "LOW") {
    overrides.riskCategory = "HIGH";
  } else if (severity >= 9 && riskCategory === "MEDIUM") {
    overrides.riskCategory = "CRITICAL";
  } else if (severity <= 3 && riskCategory === "CRITICAL") {
    overrides.riskCategory = "LOW";
  } else if (severity >= 4 && severity <= 6 && riskCategory === "LOW") {
    overrides.riskCategory = "MEDIUM";
  }

  if (severity >= 9 && report.urgency !== "IMMEDIATE") {
    overrides.urgency = "IMMEDIATE";
  } else if (severity >= 7 && severity <= 8 && report.urgency === "LOW") {
    overrides.urgency = "HIGH";
  }

  return overrides;
}

function enforceEscalationRules(
  incidentType: IncidentType,
  severity: number
): { escalationRequired: boolean; ruleName: string } | null {
  if (ALWAYS_ESCALATE.has(incidentType)) {
    return { escalationRequired: true, ruleName: "escalation:always_escalate_type" };
  }

  const threshold = ESCALATION_SEVERITY_THRESHOLD[incidentType];
  if (threshold !== null && severity >= threshold) {
    return {
      escalationRequired: true,
      ruleName: `escalation:severity_threshold_${threshold}_for_${incidentType}`,
    };
  }

  return null;
}

function enforceConfidenceRules(
  confidence: number,
  requiresHumanReview: boolean
): Partial<SafetyReport> {
  const overrides: Partial<SafetyReport> = {};

  if (confidence < CONFIDENCE_THRESHOLD.HUMAN_REVIEW && !requiresHumanReview) {
    overrides.requiresHumanReview = true;
  }

  return overrides;
}

function buildAppliedRulesList(
  report: SafetyReport,
  escalationResult: { escalationRequired: boolean; ruleName: string } | null,
  severityOverrides: Partial<SafetyReport>,
  confidenceOverrides: Partial<SafetyReport>
): string[] {
  const rules: string[] = [];

  if (Object.keys(severityOverrides).length > 0) {
    rules.push("rule:severity_consistency");
  }
  if (escalationResult !== null) {
    rules.push(escalationResult.ruleName);
  }
  if (Object.keys(confidenceOverrides).length > 0) {
    rules.push("rule:confidence_human_review");
  }
  if (
    ALWAYS_ESCALATE.has(report.incidentType) &&
    !report.escalationRequired
  ) {
    rules.push("rule:force_escalation");
  }

  return rules;
}

export function applyRules(report: SafetyReport): RuleResult {
  const appliedRules: string[] = [];
  const overrides: Partial<SafetyReport> = {};
  let confidenceAdjustment = 0;

  const severityOverrides = enforceSeverityConsistency(report);
  Object.assign(overrides, severityOverrides);

  if (Object.keys(severityOverrides).length > 0) {
    confidenceAdjustment -= 0.05;
  }

  const escalationResult = enforceEscalationRules(
    report.incidentType,
    (overrides.severity ?? report.severity)
  );
  if (escalationResult !== null) {
    overrides.escalationRequired = escalationResult.escalationRequired;
  }

  const confidenceOverrides = enforceConfidenceRules(
    overrides.confidence ?? report.confidence,
    overrides.requiresHumanReview ?? report.requiresHumanReview
  );
  Object.assign(overrides, confidenceOverrides);

  const rules = buildAppliedRulesList(
    report,
    escalationResult,
    severityOverrides,
    confidenceOverrides
  );
  appliedRules.push(...rules);

  return { overrides, appliedRules, confidenceAdjustment };
}

export function applyRulesToReport(
  report: SafetyReport
): { report: SafetyReport; ruleOverrides: string[] } {
  const { overrides, appliedRules, confidenceAdjustment } = applyRules(report);

  const finalReport: SafetyReport = {
    ...report,
    ...overrides,
  };

  if (confidenceAdjustment !== 0) {
    finalReport.confidence = Math.max(
      0,
      Math.min(1, finalReport.confidence + confidenceAdjustment)
    );
  }

  if (
    finalReport.confidence < CONFIDENCE_THRESHOLD.HUMAN_REVIEW &&
    !finalReport.requiresHumanReview
  ) {
    finalReport.requiresHumanReview = true;
    appliedRules.push("rule:confidence_human_review_final");
  }

  return { report: finalReport, ruleOverrides: appliedRules };
}
