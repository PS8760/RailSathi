import { describe, it, expect } from "vitest";
import { safetyReportSchema, safetyInputSchema, validateSafetyReport, validateSafetyInput } from "../schemas";

describe("safetyReportSchema", () => {
  it("validates a correct safety report", () => {
    const report = {
      incidentType: "TRAIN_DELAY",
      severity: 5,
      riskCategory: "MEDIUM",
      impact: "OPERATIONS",
      urgency: "MODERATE",
      confidence: 0.75,
      escalationRequired: false,
      requiresHumanReview: false,
      narrativeAnalysis: "Test analysis of railway incident.",
      affectedPassengers: 100,
      locationDetails: "Platform 1",
      alertChannels: [],
      specificActions: [],
    };
    const result = safetyReportSchema.safeParse(report);
    expect(result.success).toBe(true);
  });

  it("rejects invalid incident type", () => {
    const report = {
      incidentType: "INVALID_TYPE",
      severity: 5,
      riskCategory: "MEDIUM",
      impact: "OPERATIONS",
      urgency: "MODERATE",
      confidence: 0.75,
      escalationRequired: false,
      requiresHumanReview: false,
      narrativeAnalysis: "Test analysis of railway incident.",
      affectedPassengers: 100,
      locationDetails: "Platform 1",
      alertChannels: [],
      specificActions: [],
    };
    const result = safetyReportSchema.safeParse(report);
    expect(result.success).toBe(false);
  });

  it("rejects severity outside 1-10", () => {
    const report = {
      incidentType: "TRAIN_DELAY",
      severity: 15,
      riskCategory: "MEDIUM",
      impact: "OPERATIONS",
      urgency: "MODERATE",
      confidence: 0.75,
      escalationRequired: false,
      requiresHumanReview: false,
      narrativeAnalysis: "Test analysis of railway incident.",
      affectedPassengers: 100,
      locationDetails: "Platform 1",
      alertChannels: [],
      specificActions: [],
    };
    const result = safetyReportSchema.safeParse(report);
    expect(result.success).toBe(false);
  });

  it("rejects severity below 1", () => {
    const report = {
      incidentType: "TRAIN_DELAY",
      severity: 0,
      riskCategory: "MEDIUM",
      impact: "OPERATIONS",
      urgency: "MODERATE",
      confidence: 0.75,
      escalationRequired: false,
      requiresHumanReview: false,
      narrativeAnalysis: "Test analysis of railway incident.",
      affectedPassengers: 100,
      locationDetails: "Platform 1",
      alertChannels: [],
      specificActions: [],
    };
    const result = safetyReportSchema.safeParse(report);
    expect(result.success).toBe(false);
  });

  it("rejects confidence outside 0-1", () => {
    const report = {
      incidentType: "TRAIN_DELAY",
      severity: 5,
      riskCategory: "MEDIUM",
      impact: "OPERATIONS",
      urgency: "MODERATE",
      confidence: 1.5,
      escalationRequired: false,
      requiresHumanReview: false,
      narrativeAnalysis: "Test analysis of railway incident.",
      affectedPassengers: 100,
      locationDetails: "Platform 1",
      alertChannels: [],
      specificActions: [],
    };
    const result = safetyReportSchema.safeParse(report);
    expect(result.success).toBe(false);
  });

  it("rejects invalid risk category", () => {
    const report = {
      incidentType: "TRAIN_DELAY",
      severity: 5,
      riskCategory: "VERY_HIGH",
      impact: "OPERATIONS",
      urgency: "MODERATE",
      confidence: 0.75,
      escalationRequired: false,
      requiresHumanReview: false,
      narrativeAnalysis: "Test analysis of railway incident.",
      affectedPassengers: 100,
      locationDetails: "Platform 1",
      alertChannels: [],
      specificActions: [],
    };
    const result = safetyReportSchema.safeParse(report);
    expect(result.success).toBe(false);
  });

  it("rejects invalid impact", () => {
    const report = {
      incidentType: "TRAIN_DELAY",
      severity: 5,
      riskCategory: "MEDIUM",
      impact: "ENVIRONMENT",
      urgency: "MODERATE",
      confidence: 0.75,
      escalationRequired: false,
      requiresHumanReview: false,
      narrativeAnalysis: "Test analysis of railway incident.",
      affectedPassengers: 100,
      locationDetails: "Platform 1",
      alertChannels: [],
      specificActions: [],
    };
    const result = safetyReportSchema.safeParse(report);
    expect(result.success).toBe(false);
  });

  it("rejects invalid urgency", () => {
    const report = {
      incidentType: "TRAIN_DELAY",
      severity: 5,
      riskCategory: "MEDIUM",
      impact: "OPERATIONS",
      urgency: "ASAP",
      confidence: 0.75,
      escalationRequired: false,
      requiresHumanReview: false,
      narrativeAnalysis: "Test analysis of railway incident.",
      affectedPassengers: 100,
      locationDetails: "Platform 1",
      alertChannels: [],
      specificActions: [],
    };
    const result = safetyReportSchema.safeParse(report);
    expect(result.success).toBe(false);
  });

  it("rejects missing required fields", () => {
    const report = {
      incidentType: "TRAIN_DELAY",
      severity: 5,
    };
    const result = safetyReportSchema.safeParse(report);
    expect(result.success).toBe(false);
  });

  it("rejects empty narrativeAnalysis", () => {
    const report = {
      incidentType: "TRAIN_DELAY",
      severity: 5,
      riskCategory: "MEDIUM",
      impact: "OPERATIONS",
      urgency: "MODERATE",
      confidence: 0.75,
      escalationRequired: false,
      requiresHumanReview: false,
      narrativeAnalysis: "",
      affectedPassengers: 100,
      locationDetails: "Platform 1",
      alertChannels: [],
      specificActions: [],
    };
    const result = safetyReportSchema.safeParse(report);
    expect(result.success).toBe(false);
  });

  it("rejects negative affectedPassengers", () => {
    const report = {
      incidentType: "TRAIN_DELAY",
      severity: 5,
      riskCategory: "MEDIUM",
      impact: "OPERATIONS",
      urgency: "MODERATE",
      confidence: 0.75,
      escalationRequired: false,
      requiresHumanReview: false,
      narrativeAnalysis: "Test analysis of railway incident.",
      affectedPassengers: -1,
      locationDetails: "Platform 1",
      alertChannels: [],
      specificActions: [],
    };
    const result = safetyReportSchema.safeParse(report);
    expect(result.success).toBe(false);
  });

  it("accepts all 9 incident types", () => {
    const types = [
      "TRAIN_DELAY",
      "PLATFORM_CONGESTION",
      "SIGNAL_FAILURE",
      "TRACK_DAMAGE",
      "FIRE_INCIDENT",
      "MEDICAL_EMERGENCY",
      "SECURITY_THREAT",
      "POWER_FAILURE",
      "UNAUTHORIZED_ACCESS",
    ];
    for (const incidentType of types) {
      const result = safetyReportSchema.safeParse({
        incidentType,
        severity: 5,
        riskCategory: "MEDIUM",
        impact: "OPERATIONS",
        urgency: "MODERATE",
        confidence: 0.75,
        escalationRequired: false,
        requiresHumanReview: false,
        narrativeAnalysis: "Test analysis of railway incident.",
        affectedPassengers: 100,
        locationDetails: "Platform 1",
        alertChannels: [],
        specificActions: [],
      });
      expect(result.success).toBe(true);
    }
  });

  it("accepts boundary severity values", () => {
    for (const severity of [1, 10]) {
      const result = safetyReportSchema.safeParse({
        incidentType: "TRAIN_DELAY",
        severity,
        riskCategory: "MEDIUM",
        impact: "OPERATIONS",
        urgency: "MODERATE",
        confidence: 0.75,
        escalationRequired: false,
        requiresHumanReview: false,
        narrativeAnalysis: "Test analysis of railway incident.",
        affectedPassengers: 100,
        locationDetails: "Platform 1",
        alertChannels: [],
        specificActions: [],
      });
      expect(result.success).toBe(true);
    }
  });

  it("accepts boundary confidence values", () => {
    for (const confidence of [0, 1]) {
      const result = safetyReportSchema.safeParse({
        incidentType: "TRAIN_DELAY",
        severity: 5,
        riskCategory: "MEDIUM",
        impact: "OPERATIONS",
        urgency: "MODERATE",
        confidence,
        escalationRequired: false,
        requiresHumanReview: false,
        narrativeAnalysis: "Test analysis of railway incident.",
        affectedPassengers: 100,
        locationDetails: "Platform 1",
        alertChannels: [],
        specificActions: [],
      });
      expect(result.success).toBe(true);
    }
  });
});

describe("safetyInputSchema", () => {
  it("validates correct input", () => {
    const result = safetyInputSchema.safeParse({ incident: "Train delayed by 90 minutes" });
    expect(result.success).toBe(true);
  });

  it("rejects empty incident string", () => {
    const result = safetyInputSchema.safeParse({ incident: "" });
    expect(result.success).toBe(false);
  });

  it("accepts incident with image", () => {
    const result = safetyInputSchema.safeParse({
      incident: "Smoke detected near platform",
      image: "base64encodedimagestring",
    });
    expect(result.success).toBe(true);
  });

  it("rejects incident exceeding max length", () => {
    const longString = "a".repeat(10001);
    const result = safetyInputSchema.safeParse({ incident: longString });
    expect(result.success).toBe(false);
  });

  it("rejects non-string incident", () => {
    const result = safetyInputSchema.safeParse({ incident: 123 });
    expect(result.success).toBe(false);
  });
});

describe("validateSafetyReport", () => {
  it("returns success for valid report", () => {
    const result = validateSafetyReport({
      incidentType: "TRAIN_DELAY",
      severity: 5,
      riskCategory: "MEDIUM",
      impact: "OPERATIONS",
      urgency: "MODERATE",
      confidence: 0.75,
      escalationRequired: false,
      requiresHumanReview: false,
      narrativeAnalysis: "Test analysis of railway incident.",
      affectedPassengers: 100,
      locationDetails: "Platform 1",
      alertChannels: [],
      specificActions: [],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.incidentType).toBe("TRAIN_DELAY");
    }
  });

  it("returns error for invalid report", () => {
    const result = validateSafetyReport({ invalid: true });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBeDefined();
    }
  });
});

describe("validateSafetyInput", () => {
  it("returns success for valid input", () => {
    const result = validateSafetyInput({ incident: "Test incident" });
    expect(result.success).toBe(true);
  });

  it("returns error for empty input", () => {
    const result = validateSafetyInput({ incident: "" });
    expect(result.success).toBe(false);
  });
});
