import { describe, it, expect } from "vitest";
import { INCIDENT_TYPES } from "../types";
import {
  getSeverityLabel,
  SEVERITY_THRESHOLDS,
  ALWAYS_ESCALATE,
  ESCALATION_SEVERITY_THRESHOLD,
  CONFIDENCE_THRESHOLD,
  INCIDENT_TYPE_LABELS,
} from "../constants";

describe("getSeverityLabel", () => {
  it("returns LOW for severity 1-3", () => {
    expect(getSeverityLabel(1)).toBe("LOW");
    expect(getSeverityLabel(2)).toBe("LOW");
    expect(getSeverityLabel(3)).toBe("LOW");
  });

  it("returns MEDIUM for severity 4-6", () => {
    expect(getSeverityLabel(4)).toBe("MEDIUM");
    expect(getSeverityLabel(5)).toBe("MEDIUM");
    expect(getSeverityLabel(6)).toBe("MEDIUM");
  });

  it("returns HIGH for severity 7-8", () => {
    expect(getSeverityLabel(7)).toBe("HIGH");
    expect(getSeverityLabel(8)).toBe("HIGH");
  });

  it("returns CRITICAL for severity 9-10", () => {
    expect(getSeverityLabel(9)).toBe("CRITICAL");
    expect(getSeverityLabel(10)).toBe("CRITICAL");
  });

  it("returns UNKNOWN for out of range", () => {
    expect(getSeverityLabel(0)).toBe("UNKNOWN");
    expect(getSeverityLabel(11)).toBe("UNKNOWN");
  });
});

describe("SEVERITY_THRESHOLDS", () => {
  it("defines correct LOW range", () => {
    expect(SEVERITY_THRESHOLDS.LOW.min).toBe(1);
    expect(SEVERITY_THRESHOLDS.LOW.max).toBe(3);
  });

  it("defines correct MEDIUM range", () => {
    expect(SEVERITY_THRESHOLDS.MEDIUM.min).toBe(4);
    expect(SEVERITY_THRESHOLDS.MEDIUM.max).toBe(6);
  });

  it("defines correct HIGH range", () => {
    expect(SEVERITY_THRESHOLDS.HIGH.min).toBe(7);
    expect(SEVERITY_THRESHOLDS.HIGH.max).toBe(8);
  });

  it("defines correct CRITICAL range", () => {
    expect(SEVERITY_THRESHOLDS.CRITICAL.min).toBe(9);
    expect(SEVERITY_THRESHOLDS.CRITICAL.max).toBe(10);
  });
});

describe("ALWAYS_ESCALATE", () => {
  it("includes FIRE_INCIDENT", () => {
    expect(ALWAYS_ESCALATE.has("FIRE_INCIDENT")).toBe(true);
  });

  it("includes TRACK_DAMAGE", () => {
    expect(ALWAYS_ESCALATE.has("TRACK_DAMAGE")).toBe(true);
  });

  it("includes SECURITY_THREAT", () => {
    expect(ALWAYS_ESCALATE.has("SECURITY_THREAT")).toBe(true);
  });

  it("includes MEDICAL_EMERGENCY", () => {
    expect(ALWAYS_ESCALATE.has("MEDICAL_EMERGENCY")).toBe(true);
  });

  it("does not include TRAIN_DELAY", () => {
    expect(ALWAYS_ESCALATE.has("TRAIN_DELAY")).toBe(false);
  });

  it("does not include SIGNAL_FAILURE", () => {
    expect(ALWAYS_ESCALATE.has("SIGNAL_FAILURE")).toBe(false);
  });

  it("has exactly 4 always-escalate types", () => {
    expect(ALWAYS_ESCALATE.size).toBe(4);
  });
});

describe("ESCALATION_SEVERITY_THRESHOLD", () => {
  it("has threshold for SIGNAL_FAILURE", () => {
    expect(ESCALATION_SEVERITY_THRESHOLD.SIGNAL_FAILURE).toBe(7);
  });

  it("has threshold for POWER_FAILURE", () => {
    expect(ESCALATION_SEVERITY_THRESHOLD.POWER_FAILURE).toBe(8);
  });

  it("has threshold for UNAUTHORIZED_ACCESS", () => {
    expect(ESCALATION_SEVERITY_THRESHOLD.UNAUTHORIZED_ACCESS).toBe(7);
  });

  it("has null for types that always escalate", () => {
    expect(ESCALATION_SEVERITY_THRESHOLD.FIRE_INCIDENT).toBeNull();
    expect(ESCALATION_SEVERITY_THRESHOLD.TRACK_DAMAGE).toBeNull();
    expect(ESCALATION_SEVERITY_THRESHOLD.SECURITY_THREAT).toBeNull();
    expect(ESCALATION_SEVERITY_THRESHOLD.MEDICAL_EMERGENCY).toBeNull();
  });

  it("has null for TRAIN_DELAY", () => {
    expect(ESCALATION_SEVERITY_THRESHOLD.TRAIN_DELAY).toBeNull();
  });
});

describe("CONFIDENCE_THRESHOLD", () => {
  it("sets HUMAN_REVIEW at 0.6", () => {
    expect(CONFIDENCE_THRESHOLD.HUMAN_REVIEW).toBe(0.6);
  });

  it("sets MINIMUM_ACCEPTABLE at 0.3", () => {
    expect(CONFIDENCE_THRESHOLD.MINIMUM_ACCEPTABLE).toBe(0.3);
  });
});

describe("INCIDENT_TYPE_LABELS", () => {
  it("has labels for all 9 incident types", () => {
    expect(Object.keys(INCIDENT_TYPE_LABELS)).toHaveLength(9);
  });

  it("has readable labels", () => {
    expect(INCIDENT_TYPE_LABELS.TRAIN_DELAY).toBe("Train Delay");
    expect(INCIDENT_TYPE_LABELS.FIRE_INCIDENT).toBe("Fire Incident");
    expect(INCIDENT_TYPE_LABELS.MEDICAL_EMERGENCY).toBe("Medical Emergency");
  });
});
