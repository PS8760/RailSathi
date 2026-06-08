import { describe, it, expect } from "vitest";
import {
  INCIDENT_TYPES,
  RISK_CATEGORIES,
  IMPACTS,
  URGENCY_LEVELS,
  SEVERITY_LABELS,
  PROCESSING_STATUSES,
} from "../types";

describe("INCIDENT_TYPES", () => {
  it("has exactly 9 approved incident types", () => {
    expect(INCIDENT_TYPES).toHaveLength(9);
  });

  it("includes all required types", () => {
    expect(INCIDENT_TYPES).toContain("TRAIN_DELAY");
    expect(INCIDENT_TYPES).toContain("PLATFORM_CONGESTION");
    expect(INCIDENT_TYPES).toContain("SIGNAL_FAILURE");
    expect(INCIDENT_TYPES).toContain("TRACK_DAMAGE");
    expect(INCIDENT_TYPES).toContain("FIRE_INCIDENT");
    expect(INCIDENT_TYPES).toContain("MEDICAL_EMERGENCY");
    expect(INCIDENT_TYPES).toContain("SECURITY_THREAT");
    expect(INCIDENT_TYPES).toContain("POWER_FAILURE");
    expect(INCIDENT_TYPES).toContain("UNAUTHORIZED_ACCESS");
  });

  it("is a const assertion (compile-time readonly)", () => {
    const types: readonly string[] = INCIDENT_TYPES;
    expect(types.length).toBe(9);
  });
});

describe("RISK_CATEGORIES", () => {
  it("has 4 categories", () => {
    expect(RISK_CATEGORIES).toHaveLength(4);
  });

  it("contains expected values", () => {
    expect(RISK_CATEGORIES).toEqual(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
  });
});

describe("IMPACTS", () => {
  it("has 4 impact domains", () => {
    expect(IMPACTS).toHaveLength(4);
  });

  it("contains expected values", () => {
    expect(IMPACTS).toEqual(["PASSENGERS", "OPERATIONS", "INFRASTRUCTURE", "MULTIPLE"]);
  });
});

describe("URGENCY_LEVELS", () => {
  it("has 4 urgency levels", () => {
    expect(URGENCY_LEVELS).toHaveLength(4);
  });

  it("contains expected values", () => {
    expect(URGENCY_LEVELS).toEqual(["LOW", "MODERATE", "HIGH", "IMMEDIATE"]);
  });
});

describe("SEVERITY_LABELS", () => {
  it("has 4 labels", () => {
    expect(SEVERITY_LABELS).toHaveLength(4);
  });

  it("contains expected values", () => {
    expect(SEVERITY_LABELS).toEqual(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
  });
});

describe("PROCESSING_STATUSES", () => {
  it("has 4 statuses", () => {
    expect(PROCESSING_STATUSES).toHaveLength(4);
  });

  it("contains expected values", () => {
    expect(PROCESSING_STATUSES).toEqual(["PENDING", "PROCESSING", "COMPLETED", "FAILED"]);
  });
});
