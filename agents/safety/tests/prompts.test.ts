import { describe, it, expect } from "vitest";
import { SAFETY_AGENT_SYSTEM_PROMPT } from "../prompts";
import { INCIDENT_TYPES } from "../types";

describe("SAFETY_AGENT_SYSTEM_PROMPT", () => {
  it("contains the correct role definition", () => {
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("Safety Agent");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("railway incident intelligence engine");
  });

  it("contains all 9 approved incident types", () => {
    for (const incidentType of INCIDENT_TYPES) {
      expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain(incidentType);
    }
  });

  it("contains severity scale definition", () => {
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("1-10");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("LOW");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("MEDIUM");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("HIGH");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("CRITICAL");
  });

  it("contains all risk categories", () => {
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("LOW: Minimal risk");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("MEDIUM: Moderate risk");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("HIGH: Significant risk");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("CRITICAL: Extreme risk");
  });

  it("contains all impact domains", () => {
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("PASSENGERS");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("OPERATIONS");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("INFRASTRUCTURE");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("MULTIPLE");
  });

  it("contains all urgency levels", () => {
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("LOW: Can be addressed");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("MODERATE: Should be addressed");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("HIGH: Requires attention");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("IMMEDIATE: Requires instant response");
  });

  it("contains JSON-only output requirement", () => {
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("JSON");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("valid JSON");
  });

  it("contains hallucination prevention instructions", () => {
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("HALLUCINATION");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("taxonomy");
  });

  it("contains the output schema with all fields", () => {
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("incidentType");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("severity");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("riskCategory");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("impact");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("urgency");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("confidence");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("escalationRequired");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("requiresHumanReview");
  });

  it("contains confidence scoring guidelines", () => {
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("0.0");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("1.0");
  });

  it("defines the seven questions the agent must answer", () => {
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("What happened");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("How severe");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("How risky");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("How confident");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("escalated");
  });

  it("forbids code fences and markdown in responses", () => {
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("code fences");
    expect(SAFETY_AGENT_SYSTEM_PROMPT).toContain("markdown");
  });
});
