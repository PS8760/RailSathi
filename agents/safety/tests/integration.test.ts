import { describe, it, expect, vi, beforeEach } from "vitest";
import { assessSafetyIncident } from "../service";
import { SAFE_FALLBACK_REPORT } from "../constants";

const mockComplete = vi.hoisted(() => vi.fn());

vi.mock("../llm-client", () => ({
  createLlmClient: vi.fn(() => ({
    apiKey: "test-key",
    config: { model: "llama-3.3-70b-versatile", temperature: 0.1, maxTokens: 800, timeoutMs: 20000, language: "en" },
    complete: mockComplete,
  })),
  buildSafetyMessages: vi.fn(() => [
    { role: "system" as const, content: "test system prompt" },
    { role: "user" as const, content: "test user message" },
  ]),
}));

function mockLlmResponse(data: Record<string, unknown>) {
  return {
    content: JSON.stringify(data),
    tokenUsage: { prompt: 100, completion: 150, total: 250 },
    model: "llama-3.3-70b-versatile",
  };
}

describe("Safety agent integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GROQ_API_KEY = "test-api-key";
  });

  it("produces complete assessment for train delay", async () => {
    mockComplete.mockResolvedValueOnce(
      mockLlmResponse({
        incidentType: "TRAIN_DELAY",
        severity: 6,
        riskCategory: "MEDIUM",
        impact: "PASSENGERS",
        urgency: "MODERATE",
        confidence: 0.82,
        escalationRequired: false,
        requiresHumanReview: false,
        narrativeAnalysis: "Train delay affecting passenger schedules at peak hours.",
        affectedPassengers: 350,
        locationDetails: "Platform 3, Central Station",
        alertChannels: [],
        specificActions: [],
      })
    );

    const result = await assessSafetyIncident({ incident: "Train delayed by 90 minutes at Platform 3" });
    expect(result.success).toBe(true);
    expect(result.data.incidentType).toBe("TRAIN_DELAY");
    expect(result.data.severity).toBeGreaterThanOrEqual(1);
    expect(result.data.riskCategory).toBeDefined();
    expect(result.data.impact).toBeDefined();
    expect(result.data.urgency).toBeDefined();
    expect(result.data.confidence).toBeGreaterThanOrEqual(0);
    expect(result.data.escalationRequired).toBeDefined();
    expect(result.data.requiresHumanReview).toBeDefined();
    expect(result.data.narrativeAnalysis).toBeDefined();
    expect(result.data.specificActions).toBeDefined();
    expect(result.data.alertChannels).toBeDefined();
    expect(result.executionInfo).toBeDefined();
    expect(result.analysisId).toBeDefined();
  });

  it("produces complete assessment for fire incident", async () => {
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
        narrativeAnalysis: "Critical fire detected near passenger coach. Immediate evacuation required.",
        affectedPassengers: 500,
        locationDetails: "Coach B3, Shatabdi Express, Platform 2 – Western concourse area",
        alertChannels: [
          { role: "STATION_MANAGER", reason: "Fire on platform requires on-site authority", priority: "IMMEDIATE" },
          { role: "EMERGENCY_SERVICES", reason: "Fire brigade and ambulance needed", priority: "IMMEDIATE" },
          { role: "OPERATIONS_OFFICER", reason: "Train movements affected by fire response", priority: "HIGH" },
        ],
        specificActions: ["Evacuate platform 2 immediately", "Dispatch fire brigade to Coach B3", "Hold all trains approaching platform 2"],
      })
    );

    const result = await assessSafetyIncident({ incident: "Smoke detected near Coach B3 of the Shatabdi Express" });
    expect(result.data.incidentType).toBe("FIRE_INCIDENT");
    expect(result.data.severity).toBeGreaterThanOrEqual(7);
    expect(["HIGH", "CRITICAL"]).toContain(result.data.riskCategory);
    expect(result.data.escalationRequired).toBe(true);
    expect(result.data.alertChannels.length).toBeGreaterThan(0);
  });

  it("produces complete assessment for medical emergency", async () => {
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
        narrativeAnalysis: "Passenger medical emergency requiring immediate first aid and ambulance dispatch.",
        affectedPassengers: 1,
        locationDetails: "Platform 2, near the main ticket counter",
        alertChannels: [
          { role: "STATION_MANAGER", reason: "Medical emergency on platform needs coordination", priority: "HIGH" },
          { role: "EMERGENCY_SERVICES", reason: "Ambulance required for passenger transport", priority: "IMMEDIATE" },
        ],
        specificActions: ["Dispatch first aid team to Platform 2 ticket counter", "Clear pathway for ambulance access", "Announce medical assistance on PA system"],
      })
    );

    const result = await assessSafetyIncident({ incident: "Passenger fainted on Platform 2 near the ticket counter" });
    expect(result.data.incidentType).toBe("MEDICAL_EMERGENCY");
    expect(result.data.alertChannels.length).toBeGreaterThan(0);
    expect(result.data.specificActions.length).toBeGreaterThan(0);
    expect(result.data.locationDetails).toContain("Platform 2");
  });

  it("handles signal failure correctly", async () => {
    mockComplete.mockResolvedValueOnce(
      mockLlmResponse({
        incidentType: "SIGNAL_FAILURE",
        severity: 8,
        riskCategory: "HIGH",
        impact: "OPERATIONS",
        urgency: "HIGH",
        confidence: 0.85,
        escalationRequired: true,
        requiresHumanReview: false,
        narrativeAnalysis: "Signal failure causing cascading delays on Western line. Network-wide impact expected.",
        affectedPassengers: 2000,
        locationDetails: "Andheri station – Western line signals",
        alertChannels: [
          { role: "OPERATIONS_OFFICER", reason: "Signal failure requires network-level coordination", priority: "IMMEDIATE" },
          { role: "STATION_MANAGER", reason: "Andheri station affected, passenger management needed", priority: "HIGH" },
        ],
        specificActions: ["Implement manual train control on Western line", "Dispatch signal repair team to Andheri", "Update passenger information displays at all affected stations"],
      })
    );

    const result = await assessSafetyIncident({ incident: "Signal failure at Andheri station — all trains held" });
    expect(result.data.incidentType).toBe("SIGNAL_FAILURE");
    expect(result.data.impact).toBe("OPERATIONS");
    expect(result.data.alertChannels.some(c => c.role === "OPERATIONS_OFFICER")).toBe(true);
  });
});
