import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { GoogleGenAI } from "@google/genai";
import { AppConfigService } from "../../../lib/config/config.service";
import type {
  SafetyAgentOutput,
  CrowdAgentOutput,
  RouteAgentOutput,
  ResourceAgentOutput,
} from "../types/agent-outputs.types";
import {
  GeminiApiError,
  GeminiParseError,
  GeminiValidationError,
  type GeminiIncidentAnalysis,
  type GeminiRawResponse,
  type IncidentDashboardMetadata,
  type ResourceRecommendation,
  type EscalationDecision,
  type TimelineEvent,
} from "./gemini-response.types";
import type { PassengerView, AffectedServiceInfo, PlatformGuidance, PassengerSeverity } from "../types/passenger-view.types";
import type { AuthorityView } from "../types/authority-view.types";
import {
  computeConfidenceBreakdown,
  computeConfidenceScore,
  computeEscalation,
  computeEstimatedResolutionMinutes,
  computeResolutionBreakdown,
  computeIncidentStatus,
  computePriorityLevel,
  normaliseSafetyRisk,
  normaliseCrowdRisk,
  normaliseRouteImpact,
  normaliseResourceStress,
} from "../incident-metrics";

// ─── Configuration constants ─────────────────────────────────────────────────

const MODEL_ID     = "gemini-2.0-flash";
const TIMEOUT_MS   = 30_000;
const MAX_RETRIES  = 2;
const RETRY_DELAY  = 1_500; // ms between retry attempts

// ─── Prompt schema (kept in sync with GeminiRawResponse) ─────────────────────

const RESPONSE_SCHEMA_DESCRIPTION = `
{
  "incidentHeadline": "string — one-line incident headline",
  "priorityLevel": "LOW | MEDIUM | HIGH | CRITICAL",
  "situationNarrative": "string — 2–4 sentence incident narrative",
  "passengerAdvisory": "string — six-section Indian Railways passenger notification",
  "authorityAdvisory": "string — five-section railway control room briefing",
  "actionPlan": [
    {
      "actionCode": "string",
      "description": "string",
      "assignedTo": "string",
      "urgency": "IMMEDIATE | WITHIN_5_MIN | WITHIN_15_MIN | WITHIN_30_MIN | AS_NEEDED"
    }
  ],
  "resourceRecommendations": [
    {
      "resourceType": "string",
      "unitCount": "number",
      "deployTo": "string",
      "urgency": "IMMEDIATE | WITHIN_5_MIN | WITHIN_15_MIN | WITHIN_30_MIN | AS_NEEDED",
      "reason": "string"
    }
  ],
  "escalationDecision": {
    "required": "boolean",
    "level": "NONE | STATION | DIVISION | EMERGENCY_SERVICES",
    "reason": "string",
    "notifyParties": ["string"]
  },
  "estimatedResolutionMinutes": "number — integer",
  "confidenceScore": "number — float 0 to 1, model self-assessment of analysis quality",
  "incidentTimeline": [
    {
      "time": "string — ISO-8601",
      "event": "string — human-readable description",
      "source": "SAFETY_AGENT | CROWD_AGENT | ROUTE_AGENT | RESOURCE_AGENT | COMMAND_AI"
    }
  ]
}`.trim();

// ─── Service ──────────────────────────────────────────────────────────────────

@Injectable()
export class GeminiService {
  private readonly logger = new Logger(GeminiService.name);
  private readonly ai: GoogleGenAI;

  constructor(private readonly config: AppConfigService) {
    const apiKey = this.config.geminiApiKey;
    if (!apiKey) {
      this.logger.warn(
        "GEMINI_API_KEY is not set. GeminiService will throw on every call.",
      );
    } else {
      // Log a masked version so you can confirm which key is loaded without exposing it
      const masked = `${apiKey.slice(0, 6)}${"*".repeat(Math.max(0, apiKey.length - 10))}${apiKey.slice(-4)}`;
      this.logger.log(`GEMINI_API_KEY loaded: ${masked} (length=${apiKey.length})`);
    }
    this.logger.log(`Gemini model: ${MODEL_ID}`);
    this.ai = new GoogleGenAI({ apiKey: apiKey ?? "" });
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  /**
   * Send all four agent outputs to Gemini and return a structured
   * incident analysis.
   *
   * Throws:
   *   GeminiApiError       — network / quota / auth error from the API
   *   GeminiParseError     — model returned non-JSON or malformed text
   *   GeminiValidationError — JSON parses but fails shape validation
   *   ServiceUnavailableException — all retries exhausted
   */
  async analyzeIncident(input: {
    incidentId: string;
    safety: SafetyAgentOutput;
    crowd: CrowdAgentOutput;
    route: RouteAgentOutput;
    resources: ResourceAgentOutput;
  }): Promise<GeminiIncidentAnalysis> {
    // No API key — skip retries entirely and go straight to mock
    if (!this.config.geminiApiKey) {
      this.logger.warn(
        `[MOCK FALLBACK] GEMINI_API_KEY not set for incident ${input.incidentId}. Returning mock analysis.`,
      );
      return this.buildMockResponse(input, 0);
    }

    const prompt  = this.buildPrompt(input);
    const startMs = Date.now();

    let lastError: unknown;

    for (let attempt = 1; attempt <= MAX_RETRIES + 1; attempt++) {
      try {
        this.logger.debug(
          `Gemini request attempt ${attempt}/${MAX_RETRIES + 1} for incident ${input.incidentId}`,
        );

        const raw = await this.callWithTimeout(prompt);
        const parsed  = this.extractJson(raw);
        const validated = this.validateShape(parsed);

        const latencyMs = Date.now() - startMs;
        this.logger.log(
          `Gemini analysis complete for incident ${input.incidentId} in ${latencyMs}ms`,
        );

        return {
          analysis:      validated,
          model:         MODEL_ID,
          tokensUsed:    0, // token usage not exposed in the new SDK's basic response
          latencyMs,
          generatedAt:   new Date().toISOString(),
          passengerView: buildPassengerView(validated, input),
          authorityView: buildAuthorityView(validated, input, MODEL_ID, false),
        };
      } catch (err) {
        lastError = err;

        // Don't retry on validation/parse errors — model output won't change
        if (err instanceof GeminiParseError || err instanceof GeminiValidationError) {
          this.logger.error(
            `Non-retryable Gemini error on attempt ${attempt}: ${(err as Error).message}`,
          );
          break;
        }

        this.logger.warn(
          `Gemini attempt ${attempt} failed: ${(err as Error).message}` +
          (attempt <= MAX_RETRIES ? ` — retrying in ${RETRY_DELAY}ms` : ""),
        );

        if (attempt <= MAX_RETRIES) {
          await sleep(RETRY_DELAY * attempt); // linear back-off
        }
      }
    }

    // ── All attempts exhausted ────────────────────────────────────────────────
    // GeminiApiError = 429 / quota / timeout / network — return a realistic mock
    // so local development and hackathon demos keep working without the API.
    // Parse/validation errors fall through to 503 — those mean the API is
    // reachable but returning bad output, which is a different problem.
    if (lastError instanceof GeminiApiError) {
      this.logger.warn(
        `[MOCK FALLBACK] Gemini unreachable for incident ${input.incidentId} ` +
        `(reason: ${(lastError as Error).message}). Returning mock analysis.`,
      );
      return this.buildMockResponse(input, Date.now() - startMs);
    }

    this.logger.error(
      `Gemini analysis failed for incident ${input.incidentId} after ${MAX_RETRIES + 1} attempts`,
      lastError,
    );
    throw new ServiceUnavailableException(
      `Gemini analysis unavailable: ${(lastError as Error)?.message ?? "unknown error"}`,
    );
  }

  // ─── Mock fallback response ───────────────────────────────────────────────────

  /**
   * Returns a realistic mock analysis derived from the actual input data.
   * Used when Gemini is unavailable (429, quota, timeout, network error).
   * The mock echoes real field values so the response looks plausible in demos.
   */
  private buildMockResponse(
    input: {
      incidentId: string;
      safety: SafetyAgentOutput;
      crowd: CrowdAgentOutput;
      route: RouteAgentOutput;
      resources: ResourceAgentOutput;
    },
    latencyMs: number,
  ): GeminiIncidentAnalysis {
    const { safety, crowd, route, resources } = input;

    const hazardSummary = safety.hazards.length > 0
      ? safety.hazards.map((h) => h.code).join(", ")
      : "unspecified hazard";

    const trainSummary = route.affectedTrains.length > 0
      ? `${route.impactedTrainCount} train(s) affected including ${route.affectedTrains[0].trainNumber}`
      : "no trains currently affected";

    const resourceGapSummary = resources.resourceGaps.length > 0
      ? `Resource gaps identified: ${resources.resourceGaps.join(", ")}.`
      : "All required resources are available.";

    const mockAnalysis: GeminiRawResponse = {
      incidentHeadline: `${safety.riskLevel} Risk Incident — ${hazardSummary} (${trainSummary})`,

      priorityLevel: computePriorityLevel(safety, crowd, route, resources),

      situationNarrative:
        `A ${safety.riskLevel.toLowerCase()} risk incident has been detected involving ${hazardSummary}. ` +
        `The station is currently at ${crowd.stationDensityLevel.toLowerCase()} density with ` +
        `approximately ${crowd.totalPassengersOnsite.toLocaleString()} passengers on site. ` +
        `${route.impactedTrainCount} train service(s) are affected with a combined delay of ` +
        `${route.totalDelayMinutes} minutes. ${resourceGapSummary}`,

      passengerAdvisory: buildPassengerAdvisory({ safety, crowd, route }),

      authorityAdvisory: buildAuthorityAdvisory({
        incidentId: input.incidentId,
        safety,
        crowd,
        route,
        resources,
        escalationRequired: safety.riskLevel === "CRITICAL" || safety.evacuationRequired,
      }),

      actionPlan: buildMockActionPlan({ safety, crowd, route, resources }),

      resourceRecommendations: buildMockResourceRecommendations({ safety, crowd, route, resources }),

      escalationDecision: buildMockEscalationDecision({ safety, route, resources }),

      estimatedResolutionMinutes: computeEstimatedResolutionMinutes(safety, route, resources),

      confidenceScore: computeConfidenceScore(safety, crowd, route, resources),

      incidentTimeline: buildMockTimeline({ safety, crowd, route, resources }),
    };

    return {
      analysis:      mockAnalysis,
      model:         `${MODEL_ID}-mock`,
      tokensUsed:    0,
      latencyMs,
      generatedAt:   new Date().toISOString(),
      passengerView: buildPassengerView(mockAnalysis, input),
      authorityView: buildAuthorityView(mockAnalysis, input, `${MODEL_ID}-mock`, true),
      isMockResponse: true,
    };
  }

  // ─── Prompt construction ─────────────────────────────────────────────────────

  private buildPrompt(input: {
    incidentId: string;
    safety: SafetyAgentOutput;
    crowd: CrowdAgentOutput;
    route: RouteAgentOutput;
    resources: ResourceAgentOutput;
  }): string {
    return `
You are RailSathi AI, an intelligent railway incident response system.
Analyse the following real-time incident data from four specialist agents
and produce a structured emergency response.

════════════════════════════════════════
INCIDENT ID: ${input.incidentId}
════════════════════════════════════════

──── SAFETY AGENT OUTPUT ────
Risk Level       : ${input.safety.riskLevel}
Evacuation Needed: ${input.safety.evacuationRequired}
Passengers at Risk: ${input.safety.affectedPassengerCount}
Active Hazards   : ${
  input.safety.hazards.length > 0
    ? input.safety.hazards
        .map((h) => `${h.code} (confidence: ${(h.confidence * 100).toFixed(0)}%)`)
        .join(", ")
    : "None"
}
Assessed At      : ${input.safety.assessedAt}

──── CROWD AGENT OUTPUT ────
Station Density  : ${input.crowd.stationDensityLevel}
Total Onsite     : ${input.crowd.totalPassengersOnsite.toLocaleString()} passengers
Bottleneck Platforms: ${input.crowd.bottleneckPlatformIds.join(", ") || "None"}
Platform Details :
${input.crowd.platforms
  .map(
    (p) =>
      `  • ${p.platformName}: ${p.occupancyPercent}% occupancy, ` +
      `density=${p.densityLevel}, flow=${p.flowRate}`,
  )
  .join("\n")}
Assessed At      : ${input.crowd.assessedAt}

──── ROUTE AGENT OUTPUT ────
Impacted Trains  : ${input.route.impactedTrainCount}
Total Delay Load : ${input.route.totalDelayMinutes} minutes
Suggested Reroute: ${input.route.suggestedReroute ?? "None identified"}
Affected Services:
${
  input.route.affectedTrains.length > 0
    ? input.route.affectedTrains
        .map(
          (t) =>
            `  • Train ${t.trainNumber}: ${t.impact}, ` +
            `delay=${t.estimatedDelay} min, ` +
            `alt_route=${t.alternativeRouteAvailable}`,
        )
        .join("\n")
    : "  • None"
}
Assessed At      : ${input.route.assessedAt}

──── RESOURCE AGENT OUTPUT ────
Resource Gaps    : ${input.resources.resourceGaps.join(", ") || "None"}
Nearby Stations  : ${input.resources.nearbyStations.join(", ") || "None"}
Available Resources:
${input.resources.availableResources
  .map(
    (r) =>
      `  • ${r.resourceType}: ${r.availableUnits - r.deployedUnits} free ` +
      `(${r.availableUnits} total, ${r.deployedUnits} deployed, ` +
      `ETA ${r.responseTimeMinutes} min)`,
  )
  .join("\n")}
Assessed At      : ${input.resources.assessedAt}

════════════════════════════════════════
INSTRUCTIONS
════════════════════════════════════════
Based on this data, generate:

1. ACTION PLAN — an ordered list of 8–12 concrete operational actions for station authorities.
   Scale the number of actions to incident severity:
     - CRITICAL / HIGH risk: generate 10–12 actions
     - MODERATE risk:        generate 7–9 actions
     - LOW risk:             generate 5–7 actions
   Use these action codes where applicable (add others as needed):
     ACTIVATE_INCIDENT_PROTOCOL, DISPATCH_SIGNAL_ENGINEERS,
     ALERT_STATION_MASTER, UPDATE_PASSENGER_DISPLAYS,
     DEPLOY_CROWD_MANAGEMENT, NOTIFY_RPF,
     PREPARE_MEDICAL_RESPONSE, REROUTE_AFFECTED_TRAINS,
     ENABLE_EMERGENCY_ANNOUNCEMENTS, ESCALATE_TO_DIVISION_CONTROL
   Each action must have: actionCode, description, assignedTo, urgency.
   Urgency values: IMMEDIATE | WITHIN_5_MIN | WITHIN_15_MIN | WITHIN_30_MIN | AS_NEEDED
   Sort by urgency (IMMEDIATE first). Make descriptions specific to the incident data above.

2. PASSENGER ADVISORY — an official Indian Railways style notification for passengers.
   Structure it with these six sections on separate lines:
     📢 ATTENTION PASSENGERS
     CURRENT SITUATION: [brief description of what is happening, no technical terms]
     AFFECTED SERVICES: [list affected train numbers and delay durations]
     PASSENGER INSTRUCTIONS: [clear steps for passengers to follow]
     ALTERNATIVE ARRANGEMENTS: [reroutes, replacement buses, or "being arranged" if none]
     We regret the inconvenience caused. Thank you for your patience. — Indian Railways
   Requirements:
   - Maximum 200 words total
   - No jargon (do not use terms like riskLevel, hazard codes, or agent outputs)
   - Delay durations must use minutes (e.g. "approximately 45 minutes")
   - Tone: calm, official, reassuring
   - Suitable for mobile app push notification

3. AUTHORITY ADVISORY — a professional operational incident briefing for railway control room officials.
   Structure it with these five sections on separate lines (use the exact labels):
     INCIDENT SUMMARY: [incident ID, risk level, priority, incident status, timestamp]
     OPERATIONAL IMPACT: [affected train numbers, total delay, cancellations, reroutes]
     RESOURCE STATUS: [available resources deployed, gaps, nearby support stations]
     IMMEDIATE RECOMMENDATIONS: [3–5 numbered operational actions for duty officer]
     ESCALATION REQUIREMENTS: [whether escalation to division/emergency services is required and why]
   End with a one-line metadata footer:
     Confidence: [HIGH/MEDIUM/LOW] | Priority: [CRITICAL/HIGH/MODERATE/LOW] | Status: ACTIVE | Generated: [ISO timestamp]
   Requirements:
   - Maximum 300 words
   - Formal tone — suitable for railway control room briefing
   - Reference actual train numbers, passenger counts, hazard types from the data above
   - No passenger-facing language

4. RESOURCE RECOMMENDATIONS — a list of specific resource deployments needed.
   For each recommendation include: resourceType, unitCount, deployTo, urgency, reason.
   Base these on the resource gaps and crowd/safety data above.

5. ESCALATION DECISION — a structured decision on whether to escalate.
   Set level to one of: NONE | STATION | DIVISION | EMERGENCY_SERVICES
   Include reason and a list of parties to notify.

6. INCIDENT TIMELINE — a chronological list of 4–8 events reconstructed from the agent data.
   Use the actual assessedAt timestamps from the input data.
   Each event: time (ISO-8601), event (description), source (which agent).
   Start with incident detection, end with current status.

7. CONFIDENCE SCORE — a float 0–1 representing your confidence in this analysis.
   Consider: hazard confidence levels, data completeness, cross-agent consistency.

Return ONLY a valid JSON object matching this exact schema — no markdown,
no explanation, no code fences:

${RESPONSE_SCHEMA_DESCRIPTION}
`.trim();
  }

  // ─── API call with timeout ────────────────────────────────────────────────────

  private async callWithTimeout(prompt: string): Promise<string> {
    const apiCall = this.ai.models.generateContent({
      model:    MODEL_ID,
      contents: prompt,
      config: {
        temperature:     0.2,   // low temperature for deterministic structured output
        maxOutputTokens: 2048,
      },
    });

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new GeminiApiError(`Gemini API timed out after ${TIMEOUT_MS}ms`)),
        TIMEOUT_MS,
      ),
    );

    let response: Awaited<typeof apiCall>;
    try {
      response = await Promise.race([apiCall, timeoutPromise]);
    } catch (err) {
      if (err instanceof GeminiApiError) throw err;
      throw new GeminiApiError(
        `Gemini API call failed: ${(err as Error)?.message ?? String(err)}`,
        err,
      );
    }

    const text = response.text ?? "";
    if (!text.trim()) {
      throw new GeminiApiError("Gemini returned an empty response.");
    }
    return text;
  }

  // ─── JSON extraction ──────────────────────────────────────────────────────────

  /**
   * Strip markdown fences if present and parse to a plain object.
   * Gemini sometimes wraps JSON in ```json … ``` despite being told not to.
   */
  private extractJson(raw: string): unknown {
    // Remove ```json ... ``` or ``` ... ``` wrappers
    const stripped = raw
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    // Find the first { to handle any preamble text
    const jsonStart = stripped.indexOf("{");
    const jsonEnd   = stripped.lastIndexOf("}");

    if (jsonStart === -1 || jsonEnd === -1) {
      throw new GeminiParseError(
        "Gemini response does not contain a JSON object.",
        raw,
      );
    }

    const jsonText = stripped.slice(jsonStart, jsonEnd + 1);

    try {
      return JSON.parse(jsonText);
    } catch (err) {
      throw new GeminiParseError(
        `Failed to parse Gemini JSON: ${(err as Error).message}`,
        raw,
        err,
      );
    }
  }

  // ─── Shape validation ─────────────────────────────────────────────────────────

  /**
   * Validate the parsed object against the GeminiRawResponse contract.
   * We do this manually (not with Zod) to keep the gemini module dependency-free.
   */
  private validateShape(parsed: unknown): GeminiRawResponse {
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      throw new GeminiValidationError("Gemini response is not a JSON object.", parsed);
    }

    const obj = parsed as Record<string, unknown>;

    // ── Required string fields ───────────────────────────────────────────────
    const requiredStrings: Array<keyof GeminiRawResponse> = [
      "incidentHeadline",
      "situationNarrative",
      "passengerAdvisory",
      "authorityAdvisory",
    ];
    for (const key of requiredStrings) {
      if (typeof obj[key] !== "string" || !(obj[key] as string).trim()) {
        throw new GeminiValidationError(
          `Gemini response missing or empty required string field: "${key}".`,
          parsed,
        );
      }
    }

    // ── priorityLevel ────────────────────────────────────────────────────────
    const validPriorityLevels = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
    if (!validPriorityLevels.includes(obj["priorityLevel"] as string)) {
      throw new GeminiValidationError(
        `Gemini returned invalid priorityLevel: "${obj["priorityLevel"]}".`,
        parsed,
      );
    }

    // ── actionPlan ───────────────────────────────────────────────────────────
    if (!Array.isArray(obj["actionPlan"])) {
      throw new GeminiValidationError('Gemini response "actionPlan" must be an array.', parsed);
    }
    const validUrgencies = ["IMMEDIATE", "WITHIN_5_MIN", "WITHIN_15_MIN", "WITHIN_30_MIN", "AS_NEEDED"];
    for (const [i, action] of (obj["actionPlan"] as unknown[]).entries()) {
      const a = action as Record<string, unknown>;
      if (
        typeof a["actionCode"]  !== "string" ||
        typeof a["description"] !== "string" ||
        typeof a["assignedTo"]  !== "string" ||
        !validUrgencies.includes(a["urgency"] as string)
      ) {
        throw new GeminiValidationError(
          `actionPlan[${i}] is malformed — requires actionCode, description, assignedTo, urgency.`,
          parsed,
        );
      }
    }

    // ── resourceRecommendations ──────────────────────────────────────────────
    if (!Array.isArray(obj["resourceRecommendations"])) {
      obj["resourceRecommendations"] = [];
    }
    for (const [i, rec] of (obj["resourceRecommendations"] as unknown[]).entries()) {
      const r = rec as Record<string, unknown>;
      if (
        typeof r["resourceType"] !== "string" ||
        typeof r["deployTo"]     !== "string" ||
        typeof r["reason"]       !== "string"
      ) {
        throw new GeminiValidationError(
          `resourceRecommendations[${i}] is malformed — requires resourceType, unitCount, deployTo, urgency, reason.`,
          parsed,
        );
      }
      if (typeof r["unitCount"] !== "number") r["unitCount"] = 1;
      if (!validUrgencies.includes(r["urgency"] as string)) r["urgency"] = "WITHIN_15_MIN";
    }

    // ── escalationDecision ───────────────────────────────────────────────────
    if (typeof obj["escalationDecision"] !== "object" || obj["escalationDecision"] === null) {
      obj["escalationDecision"] = {
        required: false,
        level: "NONE",
        reason: "No escalation required.",
        notifyParties: [],
      };
    } else {
      const esc = obj["escalationDecision"] as Record<string, unknown>;
      const validLevels = ["NONE", "STATION", "DIVISION", "EMERGENCY_SERVICES"];
      if (!validLevels.includes(esc["level"] as string)) esc["level"] = "NONE";
      if (typeof esc["required"] !== "boolean")
        esc["required"] = String(esc["required"]).toLowerCase() === "true";
      if (typeof esc["reason"] !== "string") esc["reason"] = "";
      if (!Array.isArray(esc["notifyParties"])) esc["notifyParties"] = [];
    }

    // ── estimatedResolutionMinutes ───────────────────────────────────────────
    const resolution = Number(obj["estimatedResolutionMinutes"]);
    if (!Number.isFinite(resolution) || resolution < 0) {
      obj["estimatedResolutionMinutes"] = 30;
    }

    // ── confidenceScore ──────────────────────────────────────────────────────
    const confidence = Number(obj["confidenceScore"]);
    if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
      obj["confidenceScore"] = 0.7;
    }

    // ── incidentTimeline ─────────────────────────────────────────────────────
    if (!Array.isArray(obj["incidentTimeline"])) {
      obj["incidentTimeline"] = [];
    }
    const validSources = ["SAFETY_AGENT", "CROWD_AGENT", "ROUTE_AGENT", "RESOURCE_AGENT", "COMMAND_AI"];
    for (const event of obj["incidentTimeline"] as unknown[]) {
      const e = event as Record<string, unknown>;
      if (typeof e["event"] !== "string") e["event"] = "";
      if (!validSources.includes(e["source"] as string)) e["source"] = "COMMAND_AI";
      if (typeof e["time"] !== "string") e["time"] = new Date().toISOString();
    }

    return obj as unknown as GeminiRawResponse;
  }
}

// ─── Utility ─────────────────────────────────────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ─── Resource recommendations builder ────────────────────────────────────────

function buildMockResourceRecommendations(input: {
  safety: SafetyAgentOutput;
  crowd: CrowdAgentOutput;
  route: RouteAgentOutput;
  resources: ResourceAgentOutput;
}): ResourceRecommendation[] {
  const { safety, crowd, route, resources } = input;
  const recs: ResourceRecommendation[] = [];

  // Fill known gaps first
  for (const gap of resources.resourceGaps) {
    recs.push({
      resourceType: gap,
      unitCount: gap === "SECURITY_PERSONNEL" ? 4 : gap === "MEDICAL_TEAM" ? 2 : 1,
      deployTo: crowd.bottleneckPlatformIds.length > 0
        ? `Platform(s): ${crowd.bottleneckPlatformIds.join(", ")}`
        : "Main station concourse",
      urgency: safety.riskLevel === "CRITICAL" || safety.riskLevel === "HIGH"
        ? "IMMEDIATE"
        : "WITHIN_15_MIN",
      reason: `Identified as a resource gap. Required to manage ${safety.riskLevel.toLowerCase()} risk incident.`,
    });
  }

  // Crowd management if overcrowded
  if (
    (crowd.stationDensityLevel === "OVERCROWDED" || crowd.stationDensityLevel === "DENSE") &&
    !resources.resourceGaps.includes("CROWD_MANAGEMENT")
  ) {
    recs.push({
      resourceType: "CROWD_MANAGEMENT",
      unitCount: crowd.bottleneckPlatformIds.length * 2 || 2,
      deployTo: crowd.bottleneckPlatformIds.join(", ") || "All platforms",
      urgency: crowd.stationDensityLevel === "OVERCROWDED" ? "IMMEDIATE" : "WITHIN_5_MIN",
      reason: `Station density is ${crowd.stationDensityLevel}. ${crowd.totalPassengersOnsite.toLocaleString()} passengers onsite.`,
    });
  }

  // Announcement system if trains affected
  if (route.impactedTrainCount > 0 && !resources.resourceGaps.includes("ANNOUNCEMENT_SYSTEM")) {
    recs.push({
      resourceType: "ANNOUNCEMENT_SYSTEM",
      unitCount: 1,
      deployTo: "Station PA control room",
      urgency: "WITHIN_5_MIN",
      reason: `${route.impactedTrainCount} train service(s) affected. Passenger communications required.`,
    });
  }

  // Maintenance for signal/track hazards
  const hasTrackHazard = safety.hazards.some(
    (h) => h.code.toUpperCase().includes("SIGNAL") || h.code.toUpperCase().includes("TRACK"),
  );
  if (hasTrackHazard && !resources.resourceGaps.includes("MAINTENANCE_CREW")) {
    recs.push({
      resourceType: "MAINTENANCE_CREW",
      unitCount: 3,
      deployTo: "Incident track / signal box",
      urgency: "WITHIN_5_MIN",
      reason: `Track/signal hazard detected: ${safety.hazards.map((h) => h.code).join(", ")}.`,
    });
  }

  return recs;
}

// ─── Escalation decision builder ─────────────────────────────────────────────

function buildMockEscalationDecision(input: {
  safety: SafetyAgentOutput;
  route: RouteAgentOutput;
  resources: ResourceAgentOutput;
}): EscalationDecision {
  const { safety, route, resources } = input;
  const { required, level } = computeEscalation(safety, route, resources);

  if (level === "EMERGENCY_SERVICES") {
    return {
      required,
      level,
      reason:
        `Risk level is ${safety.riskLevel}${safety.evacuationRequired ? " with evacuation required" : ""}. ` +
        `${safety.affectedPassengerCount.toLocaleString()} passengers at risk.`,
      notifyParties: [
        "Division Control Centre",
        "Railway Protection Force",
        "Local Police",
        "Emergency Medical Services",
        "Fire Brigade",
      ],
    };
  }

  if (level === "DIVISION") {
    return {
      required,
      level,
      reason:
        `HIGH risk incident with ${route.impactedTrainCount} trains affected` +
        (resources.resourceGaps.length > 0
          ? ` and resource gaps: ${resources.resourceGaps.join(", ")}.`
          : "."),
      notifyParties: ["Division Control Centre", "Railway Protection Force"],
    };
  }

  if (level === "STATION") {
    return {
      required,
      level,
      reason: "MODERATE risk — station-level response is sufficient. Monitor for escalation triggers.",
      notifyParties: ["Station Master", "Duty Officer"],
    };
  }

  return {
    required,
    level,
    reason: "LOW risk incident. No escalation beyond on-duty staff required.",
    notifyParties: ["Duty Officer"],
  };
}

// ─── Incident timeline builder ────────────────────────────────────────────────

function buildMockTimeline(input: {
  safety: SafetyAgentOutput;
  crowd: CrowdAgentOutput;
  route: RouteAgentOutput;
  resources: ResourceAgentOutput;
}): TimelineEvent[] {
  const { safety, crowd, route, resources } = input;
  const events: TimelineEvent[] = [];

  // Use earliest assessedAt as incident detection time
  const allTimestamps = [safety.assessedAt, crowd.assessedAt, route.assessedAt, resources.assessedAt]
    .map((t) => new Date(t).getTime())
    .filter((t) => !isNaN(t));
  const earliest = allTimestamps.length > 0 ? new Date(Math.min(...allTimestamps)).toISOString() : new Date().toISOString();
  const latest   = allTimestamps.length > 0 ? new Date(Math.max(...allTimestamps)).toISOString() : new Date().toISOString();

  events.push({
    time:   earliest,
    event:  `Incident detected. Risk level assessed as ${safety.riskLevel}. ` +
            `Hazards: ${safety.hazards.map((h) => h.code).join(", ") || "none reported"}.`,
    source: "SAFETY_AGENT",
  });

  events.push({
    time:   safety.assessedAt,
    event:  `Safety assessment completed. ${safety.affectedPassengerCount.toLocaleString()} passengers at risk. ` +
            `Evacuation ${safety.evacuationRequired ? "REQUIRED" : "not required"}.`,
    source: "SAFETY_AGENT",
  });

  events.push({
    time:   crowd.assessedAt,
    event:  `Crowd assessment completed. Station density: ${crowd.stationDensityLevel}. ` +
            `${crowd.totalPassengersOnsite.toLocaleString()} passengers onsite. ` +
            (crowd.bottleneckPlatformIds.length > 0
              ? `Bottlenecks at: ${crowd.bottleneckPlatformIds.join(", ")}.`
              : "No platform bottlenecks."),
    source: "CROWD_AGENT",
  });

  if (route.affectedTrains.length > 0) {
    events.push({
      time:   route.assessedAt,
      event:  `Route impact assessed. ${route.impactedTrainCount} service(s) affected. ` +
              `Total delay load: ${route.totalDelayMinutes} minutes. ` +
              (route.suggestedReroute ? `Reroute identified: ${route.suggestedReroute}.` : "No reroute available."),
      source: "ROUTE_AGENT",
    });
  }

  events.push({
    time:   resources.assessedAt,
    event:  `Resource assessment completed. ` +
            (resources.resourceGaps.length > 0
              ? `Resource gaps identified: ${resources.resourceGaps.join(", ")}.`
              : "All required resources available.") +
            (resources.nearbyStations.length > 0
              ? ` Nearby support stations: ${resources.nearbyStations.join(", ")}.`
              : ""),
    source: "RESOURCE_AGENT",
  });

  events.push({
    time:   latest,
    event:  `Incident command report generated. All four agent assessments merged. ` +
            `Response level: ${safety.riskLevel === "CRITICAL" ? "L4" : safety.riskLevel === "HIGH" ? "L3" : safety.riskLevel === "MODERATE" ? "L2" : "L1"}.`,
    source: "COMMAND_AI",
  });

  // Sort chronologically
  return events.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
}

// ─── Passenger view builder ───────────────────────────────────────────────────

/**
 * Extracts a passenger-safe view from the Gemini analysis + raw agent inputs.
 * Contains ONLY what passengers need: delay info, platform guidance, instructions.
 * No risk scores, no action plans, no escalation details.
 */
function buildPassengerView(
  analysis: GeminiRawResponse,
  input: {
    incidentId: string;
    safety: SafetyAgentOutput;
    crowd: CrowdAgentOutput;
    route: RouteAgentOutput;
    resources: ResourceAgentOutput;
  },
): PassengerView {
  const { safety, crowd, route } = input;
  const now = new Date();

  // ── Severity mapping (internal → passenger-safe) ──────────────────────────
  const severity: PassengerSeverity =
    safety.evacuationRequired             ? "EMERGENCY"
    : safety.riskLevel === "CRITICAL"     ? "EMERGENCY"
    : safety.riskLevel === "HIGH"         ? "MAJOR_DISRUPTION"
    : safety.riskLevel === "MODERATE"     ? "DISRUPTION"
    : route.impactedTrainCount > 0        ? "DISRUPTION"
    : "NORMAL";

  // ── Headline — strip internal codes ───────────────────────────────────────
  const headline = analysis.incidentHeadline
    .replace(/\bCRITICAL\b/gi, "Major")
    .replace(/\bHIGH\b/gi, "Significant")
    .replace(/\bMODERATE\b/gi, "Moderate");

  // ── Affected services ──────────────────────────────────────────────────────
  const affectedServices: AffectedServiceInfo[] = route.affectedTrains.map((t) => ({
    trainNumber: t.trainNumber,
    impact:
      t.impact === "CANCELLED"     ? "CANCELLED"
      : t.impact === "REROUTED"    ? "REROUTED"
      : t.impact === "MAJOR_DELAY" || t.impact === "MINOR_DELAY" ? "DELAYED"
      : "ON_TIME",
    delayMinutes: t.estimatedDelay,
    alternativeAvailable: t.alternativeRouteAvailable,
    alternativeDetails: t.alternativeRouteAvailable
      ? (route.suggestedReroute ?? "Please check display boards for alternate platform")
      : null,
  }));

  // ── Platform guidance ──────────────────────────────────────────────────────
  const platformGuidance: PlatformGuidance[] = crowd.platforms.map((p) => ({
    platformId:   p.platformId,
    platformName: p.platformName,
    status:
      crowd.bottleneckPlatformIds.includes(p.platformId) ? "CONGESTED"
      : p.densityLevel === "OVERCROWDED"                  ? "AVOID"
      : p.densityLevel === "DENSE"                        ? "CONGESTED"
      : "OPEN",
    advice:
      crowd.bottleneckPlatformIds.includes(p.platformId)
        ? `${p.platformName} is congested. Please use alternate exits and allow extra time.`
        : p.densityLevel === "OVERCROWDED"
        ? `${p.platformName} is at full capacity. Do not proceed to this platform.`
        : `${p.platformName} is open. Current occupancy: ${p.occupancyPercent}%.`,
  }));

  // ── Instructions (passenger-safe, ordered) ─────────────────────────────────
  const instructions: string[] = [
    "Please remain calm and follow instructions from station staff.",
  ];
  if (safety.evacuationRequired) {
    instructions.push("Proceed to the designated assembly area as directed by staff. Do not use lifts.");
  }
  if (crowd.bottleneckPlatformIds.length > 0) {
    instructions.push(
      `Avoid ${crowd.bottleneckPlatformIds.join(" and ")}. Use all available exits and alternate platforms.`,
    );
  }
  if (route.impactedTrainCount > 0) {
    instructions.push("Monitor departure boards and station PA announcements for live service updates.");
  }
  instructions.push("Keep your ticket and identity proof ready for staff assistance.");
  if (route.affectedTrains.some((t) => t.alternativeRouteAvailable)) {
    instructions.push(
      `Alternative routes are available for some services. Approach the enquiry counter or station staff for details.`,
    );
  }

  // ── Support available ──────────────────────────────────────────────────────
  const supportAvailable: string[] = [
    "Station staff are available on all platforms to assist you.",
  ];
  const hasMedical = input.resources.availableResources.some(
    (r) => r.resourceType === "MEDICAL_TEAM" && r.availableUnits > r.deployedUnits,
  );
  if (hasMedical) supportAvailable.push("A medical team is on site if you need assistance.");
  const hasSecurity = input.resources.availableResources.some(
    (r) => r.resourceType === "SECURITY_PERSONNEL" && r.availableUnits > r.deployedUnits,
  );
  if (hasSecurity) supportAvailable.push("Security personnel are present throughout the station.");
  if (route.suggestedReroute) {
    supportAvailable.push("Alternative routing is available — check display boards for details.");
  }

  // ── Resolution estimate ────────────────────────────────────────────────────
  const estimatedResolutionMinutes  = analysis.estimatedResolutionMinutes;
  const estimatedNormalServiceAt    = new Date(
    now.getTime() + estimatedResolutionMinutes * 60 * 1000,
  ).toISOString();

  // ── Next update cadence ────────────────────────────────────────────────────
  const updateOffsetMinutes =
    severity === "EMERGENCY"          ? 5
    : severity === "MAJOR_DISRUPTION" ? 10
    : 15;
  const nextUpdateExpectedAt = new Date(now.getTime() + updateOffsetMinutes * 60 * 1000).toISOString();

  // ── Current situation — first sentence only for brevity ───────────────────
  const firstSentence = analysis.situationNarrative.split(/[.!?]/)[0] ?? "";
  const currentSituation = firstSentence.trim()
    ? firstSentence.trim() + "."
    : "An operational disruption is currently being managed by our teams.";

  return {
    incidentId:                input.incidentId,
    generatedAt:               now.toISOString(),
    headline,
    currentSituation,
    severity,
    affectedServices,
    affectedServiceCount:      affectedServices.length,
    estimatedResolutionMinutes,
    estimatedNormalServiceAt,
    instructions,
    safetyAlert: safety.evacuationRequired
      ? "⚠️ SAFETY ALERT: Please follow evacuation instructions and proceed to the designated assembly area immediately."
      : null,
    platformGuidance,
    reroutingAdvice: route.suggestedReroute
      ? `Alternative routing is available: ${route.suggestedReroute}. Please check with station staff for platform details.`
      : route.affectedTrains.some((t) => t.alternativeRouteAvailable)
      ? `Alternative routes are available for ${route.affectedTrains.filter((t) => t.alternativeRouteAvailable).length} service(s). Please approach the enquiry counter.`
      : null,
    supportAvailable,
    contactPoints: [
      { label: "Station Enquiry Counter", detail: "Main Concourse" },
      { label: "Platform Staff",          detail: "All platforms" },
      ...(safety.evacuationRequired
        ? [{ label: "Emergency Services", detail: "On site" }]
        : []),
    ],
    nextUpdateExpectedAt,
    broadcastMessage: analysis.passengerAdvisory,
  };
}

// ─── Authority view builder ───────────────────────────────────────────────────

/**
 * Builds the authority operational intelligence view from the Gemini analysis
 * and raw agent inputs. RESTRICTED — never expose to passengers or public endpoints.
 */
function buildAuthorityView(
  analysis: GeminiRawResponse,
  input: {
    incidentId: string;
    safety: SafetyAgentOutput;
    crowd: CrowdAgentOutput;
    route: RouteAgentOutput;
    resources: ResourceAgentOutput;
  },
  model: string,
  isMock: boolean,
): AuthorityView {
  const { safety, crowd, route } = input;

  const confidenceResult = computeConfidenceBreakdown(safety, crowd, input.route, input.resources);
  const resolutionResult = computeResolutionBreakdown(safety, route, input.resources);
  const incidentStatus   = computeIncidentStatus(safety, route, input.resources);

  const responseLevel: AuthorityView["responseLevel"] =
    safety.riskLevel === "CRITICAL" ? "L4"
    : safety.riskLevel === "HIGH"   ? "L3"
    : safety.riskLevel === "MODERATE" ? "L2"
    : "L1";

  const zones = new Set<string>([
    ...crowd.bottleneckPlatformIds,
    ...crowd.platforms
      .filter((p) => p.densityLevel === "OVERCROWDED" || p.densityLevel === "DENSE")
      .map((p) => p.platformId),
  ]);
  route.affectedTrains
    .filter((t) => !t.alternativeRouteAvailable)
    .forEach((t) => zones.add(`Train-${t.trainNumber}`));

  const reviewOffsetMinutes =
    safety.riskLevel === "CRITICAL" ? 5
    : safety.riskLevel === "HIGH"   ? 10
    : safety.riskLevel === "MODERATE" ? 20
    : 30;

  const view: AuthorityView = {
    incidentId:         input.incidentId,
    generatedAt:        new Date().toISOString(),
    incidentHeadline:   analysis.incidentHeadline,
    priorityLevel:      analysis.priorityLevel,
    responseLevel,
    incidentStatus,
    situationNarrative: analysis.situationNarrative,

    riskSummary: {
      safetyRiskLevel:        safety.riskLevel,
      evacuationRequired:     safety.evacuationRequired,
      affectedPassengerCount: safety.affectedPassengerCount,
      activeHazardCodes:      safety.hazards.map((h) => h.code),
      avgHazardConfidence:    safety.hazards.length > 0
        ? parseFloat(
            (safety.hazards.reduce((s, h) => s + h.confidence, 0) / safety.hazards.length).toFixed(2),
          )
        : 0,
    },

    crowdIntelligence: {
      stationDensityLevel:   crowd.stationDensityLevel,
      totalPassengersOnsite: crowd.totalPassengersOnsite,
      bottleneckPlatformIds: crowd.bottleneckPlatformIds,
    },

    routeIntelligence: {
      impactedTrainCount:            route.impactedTrainCount,
      totalDelayMinutes:             route.totalDelayMinutes,
      suggestedReroute:              route.suggestedReroute,
      trainServicesWithAlternatives: route.affectedTrains.filter((t) => t.alternativeRouteAvailable).length,
      cancelledServices:             route.affectedTrains.filter((t) => t.impact === "CANCELLED").length,
    },

    actionPlan:              analysis.actionPlan,
    resourceRecommendations: analysis.resourceRecommendations,
    escalationDecision:      analysis.escalationDecision,

    estimatedResolutionMinutes: resolutionResult.total,
    resolutionBreakdown: {
      incidentTypeBase:       resolutionResult.incidentTypeBase,
      riskLevelAdder:         resolutionResult.riskLevelAdder,
      trainDelayContribution: resolutionResult.trainDelayContribution,
      resourceGapPenalty:     resolutionResult.resourceGapPenalty,
      passengerCountPenalty:  resolutionResult.passengerCountPenalty,
      evacuationPenalty:      resolutionResult.evacuationPenalty,
    },

    nextReviewTime: new Date(Date.now() + reviewOffsetMinutes * 60 * 1000).toISOString(),
    affectedZones:  Array.from(zones),

    confidenceScore: confidenceResult.score,
    confidenceBreakdown: {
      hazardConfidence:         confidenceResult.hazardConfidence,
      resourceCompleteness:     confidenceResult.resourceCompleteness,
      agentConsistency:         confidenceResult.agentConsistency,
      rerouteCertainty:         confidenceResult.rerouteCertainty,
      passengerEstimateQuality: confidenceResult.passengerEstimateQuality,
    },

    incidentTimeline:  analysis.incidentTimeline,
    authorityAdvisory: analysis.authorityAdvisory,
    model,
    ...(isMock ? { isMockResponse: true as const } : {}),
  };

  return view;
}

// ─── Dashboard metadata builder ──────────────────────────────────────────────

/**
 * Derives Incident Command Dashboard metadata from the four agent inputs.
 *
 * confidenceScore — weighted average of:
 *   - hazard confidence values (40%)
 *   - data completeness: all four agents have non-empty outputs (30%)
 *   - cross-agent consistency: incidentIds match, timestamps close (30%)
 *
 * responseLevel — mapped directly from safety.riskLevel:
 *   CRITICAL → L4 | HIGH → L3 | MODERATE → L2 | LOW → L1
 *
 * incidentStatus — heuristic:
 *   - ACTIVE if risk is HIGH/CRITICAL or any trains are cancelled/majorly delayed
 *   - CONTAINED if moderate risk with no resource gaps
 *   - RESOLVED if LOW risk and no trains affected
 *
 * affectedZones — union of bottleneck platform IDs and affected train platforms.
 *
 * nextReviewTime — relative to now:
 *   CRITICAL → 5 min | HIGH → 10 min | MODERATE → 20 min | LOW → 30 min
 */
function buildDashboardMetadata(input: {
  incidentId: string;
  safety: SafetyAgentOutput;
  crowd: CrowdAgentOutput;
  route: RouteAgentOutput;
  resources: ResourceAgentOutput;
}): IncidentDashboardMetadata {
  const { safety, crowd, route, resources } = input;

  const confidenceResult = computeConfidenceBreakdown(safety, crowd, route, resources);

  const responseLevel: IncidentDashboardMetadata["responseLevel"] =
    safety.riskLevel === "CRITICAL" ? "L4"
    : safety.riskLevel === "HIGH"   ? "L3"
    : safety.riskLevel === "MODERATE" ? "L2"
    : "L1";

  const incidentStatus = computeIncidentStatus(safety, route, resources);
  const resolutionResult = computeResolutionBreakdown(safety, route, resources);

  const zones = new Set<string>([
    ...crowd.bottleneckPlatformIds,
    ...crowd.platforms
      .filter((p) => p.densityLevel === "OVERCROWDED" || p.densityLevel === "DENSE")
      .map((p) => p.platformId),
  ]);
  route.affectedTrains
    .filter((t) => !t.alternativeRouteAvailable)
    .forEach((t) => zones.add(`Train-${t.trainNumber}`));
  const affectedZones = Array.from(zones);

  const reviewOffsetMinutes =
    safety.riskLevel === "CRITICAL" ? 5
    : safety.riskLevel === "HIGH"   ? 10
    : safety.riskLevel === "MODERATE" ? 20
    : 30;
  const nextReviewTime = new Date(Date.now() + reviewOffsetMinutes * 60 * 1000).toISOString();

  return {
    confidenceScore: confidenceResult.score,
    confidenceBreakdown: {
      hazardConfidence:        confidenceResult.hazardConfidence,
      resourceCompleteness:    confidenceResult.resourceCompleteness,
      agentConsistency:        confidenceResult.agentConsistency,
      rerouteCertainty:        confidenceResult.rerouteCertainty,
      passengerEstimateQuality: confidenceResult.passengerEstimateQuality,
    },
    incidentStatus,
    responseLevel,
    estimatedResolutionMinutes: resolutionResult.total,
    resolutionBreakdown: {
      incidentTypeBase:        resolutionResult.incidentTypeBase,
      riskLevelAdder:          resolutionResult.riskLevelAdder,
      trainDelayContribution:  resolutionResult.trainDelayContribution,
      resourceGapPenalty:      resolutionResult.resourceGapPenalty,
      passengerCountPenalty:   resolutionResult.passengerCountPenalty,
      evacuationPenalty:       resolutionResult.evacuationPenalty,
    },
    affectedZones,
    nextReviewTime,
  };
}

// ─── Authority advisory builder ──────────────────────────────────────────────

/**
 * Generates a professional operational incident briefing for railway officials.
 * Five structured sections + metadata footer, max ~300 words.
 * Used by the mock fallback; mirrors what the Gemini prompt produces.
 */
function buildAuthorityAdvisory(input: {
  incidentId: string;
  safety: SafetyAgentOutput;
  crowd: CrowdAgentOutput;
  route: RouteAgentOutput;
  resources: ResourceAgentOutput;
  escalationRequired: boolean;
}): string {
  const { incidentId, safety, crowd, route, resources, escalationRequired } = input;
  const now = new Date().toISOString();

  // ── Confidence score based on hazard confidence values ────────────────────
  const avgConfidence = safety.hazards.length > 0
    ? safety.hazards.reduce((sum, h) => sum + h.confidence, 0) / safety.hazards.length
    : 0.7;
  const confidenceLabel =
    avgConfidence >= 0.85 ? "HIGH"
    : avgConfidence >= 0.6 ? "MEDIUM"
    : "LOW";

  // ── Priority derived from riskLevel ───────────────────────────────────────
  const priority =
    safety.riskLevel === "CRITICAL" ? "CRITICAL"
    : safety.riskLevel === "HIGH"   ? "HIGH"
    : safety.riskLevel === "MODERATE" ? "MODERATE"
    : "LOW";

  // ── Incident Summary ──────────────────────────────────────────────────────
  const hazardList = safety.hazards.length > 0
    ? safety.hazards.map((h) => `${h.code} (${(h.confidence * 100).toFixed(0)}% confidence)`).join(", ")
    : "No specific hazards reported";

  const incidentSummary =
    `Ref: ${incidentId}. Risk Level: ${safety.riskLevel}. ` +
    `Hazards: ${hazardList}. ` +
    `Evacuation: ${safety.evacuationRequired ? "REQUIRED" : "Not required"}. ` +
    `Passengers at risk: ${safety.affectedPassengerCount.toLocaleString()}.`;

  // ── Operational Impact ────────────────────────────────────────────────────
  let operationalImpact: string;
  if (route.affectedTrains.length === 0) {
    operationalImpact = "No train services currently affected. Situation under active monitoring.";
  } else {
    const trainDetails = route.affectedTrains
      .map((t) => `Train ${t.trainNumber} — ${t.impact.replace(/_/g, " ")} (${t.estimatedDelay} min delay)`)
      .join("; ");
    operationalImpact =
      `${route.impactedTrainCount} service(s) affected. ` +
      `Total cumulative delay: ${route.totalDelayMinutes} min. ` +
      `${trainDetails}. ` +
      (route.suggestedReroute ? `Suggested reroute: ${route.suggestedReroute}.` : "No reroute identified.");
  }

  // ── Resource Status ───────────────────────────────────────────────────────
  const deployedSummary = resources.availableResources
    .filter((r) => r.deployedUnits > 0)
    .map((r) => `${r.resourceType.replace(/_/g, " ")}: ${r.deployedUnits}/${r.availableUnits} deployed`)
    .join(", ") || "No resources currently deployed";

  const gapText = resources.resourceGaps.length > 0
    ? `GAPS: ${resources.resourceGaps.map((g) => g.replace(/_/g, " ")).join(", ")}. ` +
      `Reinforcement available from: ${resources.nearbyStations.join(", ") || "none identified"}.`
    : "All required resources available.";

  const resourceStatus = `${deployedSummary}. ${gapText}`;

  // ── Immediate Recommendations ─────────────────────────────────────────────
  const recommendations: string[] = [];
  let idx = 1;
  recommendations.push(`${idx++}. Confirm incident protocol activation and station master acknowledgement.`);
  if (safety.evacuationRequired) {
    recommendations.push(`${idx++}. Initiate controlled platform evacuation immediately.`);
  }
  if (route.impactedTrainCount > 0) {
    recommendations.push(`${idx++}. Issue train control orders for ${route.impactedTrainCount} affected service(s).`);
  }
  if (resources.resourceGaps.length > 0) {
    recommendations.push(`${idx++}. Mobilise reinforcement from ${resources.nearbyStations.join(", ") || "nearest station"} to address resource gaps.`);
  }
  if (crowd.stationDensityLevel === "OVERCROWDED" || crowd.bottleneckPlatformIds.length > 0) {
    recommendations.push(`${idx++}. Deploy crowd control to platform(s): ${crowd.bottleneckPlatformIds.join(", ") || "all affected platforms"}.`);
  }
  recommendations.push(`${idx++}. Maintain incident log and report status every 15 minutes to division control.`);

  // ── Escalation Requirements ───────────────────────────────────────────────
  const escalation = escalationRequired
    ? `ESCALATION REQUIRED. Risk level ${safety.riskLevel} with ${safety.evacuationRequired ? "evacuation in progress and " : ""}` +
      `${safety.affectedPassengerCount.toLocaleString()} passengers at risk. ` +
      `Notify Division Control Centre and Railway Protection Force immediately.`
    : `No escalation required at this time. Continue monitoring. ` +
      `Escalate if risk level increases or passenger count exceeds 2,000.`;

  // ── Assemble ───────────────────────────────────────────────────────────────
  return [
    `INCIDENT SUMMARY: ${incidentSummary}`,
    `OPERATIONAL IMPACT: ${operationalImpact}`,
    `RESOURCE STATUS: ${resourceStatus}`,
    `IMMEDIATE RECOMMENDATIONS: ${recommendations.join(" ")}`,
    `ESCALATION REQUIREMENTS: ${escalation}`,
    `Confidence: ${confidenceLabel} | Priority: ${priority} | Status: ACTIVE | Generated: ${now}`,
  ].join("\n");
}

// ─── Passenger advisory builder ──────────────────────────────────────────────

/**
 * Generates an official Indian Railways style passenger advisory.
 * Six structured sections, max ~200 words, no technical jargon.
 * Used by the mock fallback; mirrors what the Gemini prompt produces.
 */
function buildPassengerAdvisory(input: {
  safety: SafetyAgentOutput;
  crowd: CrowdAgentOutput;
  route: RouteAgentOutput;
}): string {
  const { safety, crowd, route } = input;

  // ── Current Situation ──────────────────────────────────────────────────────
  const severityWord =
    safety.riskLevel === "CRITICAL" ? "serious"
    : safety.riskLevel === "HIGH"   ? "significant"
    : safety.riskLevel === "MODERATE" ? "moderate"
    : "minor";

  const situation =
    `A ${severityWord} operational disruption is currently in progress at this station. ` +
    `Our teams have been deployed and are working to restore normal services.`;

  // ── Affected Services ──────────────────────────────────────────────────────
  let affectedServices: string;
  if (route.affectedTrains.length === 0) {
    affectedServices = "Train services are being monitored. Updates will follow shortly.";
  } else {
    const trainLines = route.affectedTrains.map((t) => {
      const impact =
        t.impact === "CANCELLED"    ? "has been cancelled"
        : t.impact === "REROUTED"   ? "has been rerouted"
        : t.impact === "MAJOR_DELAY" ? `is delayed by approximately ${t.estimatedDelay} minutes`
        : t.impact === "MINOR_DELAY" ? `is delayed by approximately ${t.estimatedDelay} minutes`
        : "is running on time";
      return `Train No. ${t.trainNumber} ${impact}.`;
    });
    affectedServices = trainLines.join(" ");
  }

  // ── Passenger Instructions ─────────────────────────────────────────────────
  const instructions: string[] = [
    "Please remain calm and follow instructions from station staff.",
  ];
  if (crowd.stationDensityLevel === "OVERCROWDED" || crowd.bottleneckPlatformIds.length > 0) {
    instructions.push("Avoid crowding on platforms. Use all available exits.");
  }
  if (safety.evacuationRequired) {
    instructions.push("Please proceed to the designated assembly area as directed by staff.");
  } else {
    instructions.push("Monitor departure boards and station announcements for live updates.");
  }
  instructions.push("Keep your ticket and identity proof ready for assistance.");

  // ── Alternative Arrangements ───────────────────────────────────────────────
  let alternatives: string;
  const reroutedTrains = route.affectedTrains.filter((t) => t.alternativeRouteAvailable);
  if (route.suggestedReroute) {
    alternatives = `Alternative routing is available: ${route.suggestedReroute}. ` +
                   `Please check with station staff for platform details.`;
  } else if (reroutedTrains.length > 0) {
    alternatives =
      `Alternative routes are available for ${reroutedTrains.length} service(s). ` +
      `Please approach the enquiry counter or station staff for assistance.`;
  } else if (route.impactedTrainCount > 0) {
    alternatives =
      "Alternative travel arrangements are being made. " +
      "Please contact the station enquiry counter for details.";
  } else {
    alternatives = "No alternative arrangements are required at this time.";
  }

  // ── Assemble ───────────────────────────────────────────────────────────────
  return [
    "📢 ATTENTION PASSENGERS",
    `CURRENT SITUATION: ${situation}`,
    `AFFECTED SERVICES: ${affectedServices}`,
    `PASSENGER INSTRUCTIONS: ${instructions.join(" ")}`,
    `ALTERNATIVE ARRANGEMENTS: ${alternatives}`,
    "We regret the inconvenience caused. Thank you for your patience. — Indian Railways",
  ].join("\n");
}

// ─── Mock action plan engine ──────────────────────────────────────────────────

type ActionUrgency = "IMMEDIATE" | "WITHIN_5_MIN" | "WITHIN_15_MIN" | "WITHIN_30_MIN" | "AS_NEEDED";

interface MockAction {
  actionCode: string;
  description: string;
  assignedTo: string;
  urgency: ActionUrgency;
}

// ─── Incident type detection ──────────────────────────────────────────────────

type DetectedIncidentType =
  | "SIGNAL_FAILURE"
  | "TRACK_OBSTRUCTION"
  | "FLOODING"
  | "FIRE"
  | "CROWD_SURGE"
  | "MEDICAL_EMERGENCY"
  | "SECURITY_THREAT"
  | "POWER_FAILURE"
  | "TRAIN_DELAY"
  | "GENERAL";

/**
 * Infers the dominant incident type from hazard codes and agent data.
 * Checks hazard codes first (most reliable), then falls back to crowd/route signals.
 * Returns the first matching type — order of checks reflects operational priority.
 */
function detectIncidentType(
  safety: SafetyAgentOutput,
  crowd: CrowdAgentOutput,
): DetectedIncidentType {
  const codes = safety.hazards.map((h) => h.code.toUpperCase());
  const joined = codes.join(" ");

  if (joined.includes("SIGNAL"))                                    return "SIGNAL_FAILURE";
  if (joined.includes("TRACK") || joined.includes("OBSTRUCTION"))  return "TRACK_OBSTRUCTION";
  if (joined.includes("FLOOD") || joined.includes("WATER"))        return "FLOODING";
  if (joined.includes("FIRE") || joined.includes("SMOKE"))         return "FIRE";
  if (joined.includes("MEDICAL") || joined.includes("INJURY") || joined.includes("HEALTH")) return "MEDICAL_EMERGENCY";
  if (joined.includes("SECURITY") || joined.includes("THREAT") || joined.includes("SUSPICIOUS")) return "SECURITY_THREAT";
  if (joined.includes("POWER") || joined.includes("TRACTION"))     return "POWER_FAILURE";
  if (joined.includes("CROWD") || joined.includes("STAMPEDE") || joined.includes("SURGE"))  return "CROWD_SURGE";

  // No matching hazard code — infer from agent data
  if (crowd.stationDensityLevel === "OVERCROWDED" ||
      (crowd.stationDensityLevel === "DENSE" && crowd.bottleneckPlatformIds.length > 1)) {
    return "CROWD_SURGE";
  }

  return "GENERAL";
}

// ─── Type-specific action block builders ──────────────────────────────────────

function signalFailureActions(
  route: RouteAgentOutput,
  resources: ResourceAgentOutput,
): MockAction[] {
  const actions: MockAction[] = [];

  actions.push({
    actionCode:  "DISPATCH_SIGNAL_ENGINEERS",
    description: "Dispatch signal maintenance engineers to affected signal box immediately. " +
                 "Identify root cause — power supply, relay failure, or communication fault.",
    assignedTo:  "Signal & Telecom Department",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "INSPECT_SIGNAL_EQUIPMENT",
    description: "Conduct visual and diagnostic inspection of signal equipment on affected section. " +
                 "Check signal aspect, track circuits, and interlocking panels.",
    assignedTo:  "Maintenance Crew",
    urgency:     "WITHIN_5_MIN",
  });

  actions.push({
    actionCode:  "IMPLEMENT_MANUAL_WORKING",
    description: "Switch affected signal section to manual working authority. " +
                 "Station master to issue line-clear tokens. Reduce line speed as per manual working rules.",
    assignedTo:  "Station Master",
    urgency:     "WITHIN_5_MIN",
  });

  if (route.impactedTrainCount > 0) {
    actions.push({
      actionCode:  "HOLD_TRAINS_AT_SIGNAL",
      description: `Issue stop signals for all ${route.impactedTrainCount} train(s) approaching affected section. ` +
                   `Trains: ${route.affectedTrains.map((t) => t.trainNumber).join(", ")}. ` +
                   "Do not allow forward movement until signal is restored or manual authority issued.",
      assignedTo:  "Train Control Officer",
      urgency:     "IMMEDIATE",
    });

    if (route.affectedTrains.some((t) => t.alternativeRouteAvailable) || route.suggestedReroute) {
      actions.push({
        actionCode:  "REROUTE_TRAINS_SIGNAL_FAILURE",
        description: route.suggestedReroute
          ? `Reroute affected trains via: ${route.suggestedReroute}. ` +
            "Coordinate platform changes and update display boards accordingly."
          : `Activate alternative routing for ${route.affectedTrains.filter((t) => t.alternativeRouteAvailable).length} ` +
            "train(s) with available alternate routes. Issue revised platform allocations.",
        assignedTo:  "Control Room",
        urgency:     "WITHIN_5_MIN",
      });
    }
  }

  actions.push({
    actionCode:  "NOTIFY_DIVISIONAL_SIGNAL_INSPECTOR",
    description: "Notify Divisional Signal Inspector (DSI) of signal failure. " +
                 "Log fault in signal failure register and issue preliminary fault report.",
    assignedTo:  "Station Master",
    urgency:     "WITHIN_15_MIN",
  });

  const hasMaintGap = resources.resourceGaps.includes("MAINTENANCE_CREW");
  if (hasMaintGap) {
    actions.push({
      actionCode:  "REQUEST_SIGNAL_CREW_REINFORCEMENT",
      description: `Signal maintenance crew gap detected. Request additional crew from ` +
                   `${resources.nearbyStations.join(", ") || "nearest depot"}. ` +
                   "Estimated response time critical — escalate if ETA exceeds 30 minutes.",
      assignedTo:  "Operations Officer",
      urgency:     "WITHIN_15_MIN",
    });
  }

  return actions;
}

function floodingActions(
  safety: SafetyAgentOutput,
  crowd: CrowdAgentOutput,
  route: RouteAgentOutput,
  resources: ResourceAgentOutput,
): MockAction[] {
  const actions: MockAction[] = [];

  actions.push({
    actionCode:  "SUSPEND_PLATFORM_OPERATIONS",
    description: "Immediately suspend all train operations on flood-affected platforms. " +
                 "Do not allow any train to enter or depart until water level is assessed.",
    assignedTo:  "Station Master",
    urgency:     "IMMEDIATE",
  });

  // Evacuation only if flagged
  if (safety.evacuationRequired) {
    actions.push({
      actionCode:  "EVACUATE_FLOOD_AFFECTED_PLATFORMS",
      description: `Initiate controlled evacuation of flood-affected platforms. ` +
                   `Direct ${safety.affectedPassengerCount.toLocaleString()} passengers to upper concourse ` +
                   "or designated dry assembly areas. Do not use underground passages.",
      assignedTo:  "Security Team + Crowd Management",
      urgency:     "IMMEDIATE",
    });
  }

  actions.push({
    actionCode:  "DEPLOY_EMERGENCY_SERVICES_FLOOD",
    description: "Request fire brigade and emergency services for water pumping and passenger rescue. " +
                 "Provide station layout, estimated water depth, and number of persons affected.",
    assignedTo:  "Station Master",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "DIVERT_TRAINS_FLOOD",
    description: route.impactedTrainCount > 0
      ? `Divert all ${route.impactedTrainCount} approaching train(s) away from flood-affected lines. ` +
        (route.suggestedReroute ? `Reroute via: ${route.suggestedReroute}.` : "Identify alternate routing with divisional control.")
      : "Issue advisory to all approaching trains. Prepare diversion orders pending water level assessment.",
    assignedTo:  "Train Control Officer",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "ASSESS_TRACK_WATER_LEVEL",
    description: "Deploy track patrolman to assess water depth on affected sections. " +
                 "Report readings every 15 minutes to control room. " +
                 "Do not resume operations until water is below safety threshold (75mm on tracks).",
    assignedTo:  "Permanent Way Inspector",
    urgency:     "WITHIN_5_MIN",
  });

  actions.push({
    actionCode:  "ACTIVATE_WATER_PUMPING",
    description: "Activate station drainage pumps. Deploy portable submersible pumps if standing water exceeds 100mm. " +
                 "Coordinate with municipal drainage authority for external flood relief.",
    assignedTo:  "Engineering Department",
    urgency:     "WITHIN_5_MIN",
  });

  if (resources.resourceGaps.includes("EMERGENCY_SERVICES")) {
    actions.push({
      actionCode:  "REQUEST_NDRF_ASSISTANCE",
      description: "Emergency services resource gap identified. Contact NDRF (National Disaster Response Force) " +
                   "for flood rescue assistance. Provide GPS coordinates and accessibility details.",
      assignedTo:  "Station Master",
      urgency:     "WITHIN_15_MIN",
    });
  }

  return actions;
}

function crowdSurgeActions(
  safety: SafetyAgentOutput,
  crowd: CrowdAgentOutput,
  route: RouteAgentOutput,
): MockAction[] {
  const actions: MockAction[] = [];

  actions.push({
    actionCode:  "DEPLOY_RPF_CROWD_CONTROL",
    description: `Deploy Railway Protection Force to bottleneck areas immediately. ` +
                 (crowd.bottleneckPlatformIds.length > 0
                   ? `Priority platforms: ${crowd.bottleneckPlatformIds.join(", ")}.`
                   : `Station density is ${crowd.stationDensityLevel} — deploy station-wide.`) +
                 " Establish crowd control cordon at platform entry points.",
    assignedTo:  "Railway Protection Force",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "OPEN_CROWD_DIVERSION_ROUTES",
    description: "Open all available crowd diversion routes and alternate exits immediately. " +
                 "Deploy staff at every entry/exit gate to direct passenger flow. " +
                 "Activate overhead signage indicating open routes.",
    assignedTo:  "Station Manager",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "RESTRICT_PLATFORM_ACCESS",
    description: crowd.bottleneckPlatformIds.length > 0
      ? `Restrict access to overcrowded platform(s): ${crowd.bottleneckPlatformIds.join(", ")}. ` +
        "Close platform entry gates when occupancy exceeds safe capacity. " +
        "Queue management outside platform entry."
      : "Implement platform access restriction on all overcrowded platforms. " +
        "Issue numbered entry tokens for waiting passengers.",
    assignedTo:  "Security Team",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "INCREASE_PA_ANNOUNCEMENTS",
    description: `Increase PA announcement frequency to every 2 minutes for crowd-affected platforms. ` +
                 "Broadcast: platform occupancy status, available alternate routes, waiting time estimates. " +
                 `Current onsite count: ${crowd.totalPassengersOnsite.toLocaleString()} passengers.`,
    assignedTo:  "Control Room",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "HOLD_ARRIVING_TRAINS_CROWD",
    description: route.impactedTrainCount > 0
      ? `Temporarily hold ${route.impactedTrainCount} arriving train(s) outside station until platform crowd disperses. ` +
        `Affected trains: ${route.affectedTrains.map((t) => t.trainNumber).join(", ")}.`
      : "Coordinate with control room to space out train arrivals — avoid simultaneous arrivals on congested platforms.",
    assignedTo:  "Train Control Officer",
    urgency:     "WITHIN_5_MIN",
  });

  actions.push({
    actionCode:  "DEPLOY_ADDITIONAL_CROWD_STAFF",
    description: `Deploy additional crowd management personnel from reserve. ` +
                 "Position staff at: platform edges, stairways, escalators, and ticket barriers. " +
                 "Implement unidirectional flow on all staircases.",
    assignedTo:  "Crowd Management Team",
    urgency:     "WITHIN_5_MIN",
  });

  if (safety.evacuationRequired) {
    actions.push({
      actionCode:  "INITIATE_CONTROLLED_DISPERSAL",
      description: `Initiate controlled dispersal of crowd on affected platform(s). ` +
                   `Guide ${safety.affectedPassengerCount.toLocaleString()} passengers to ` +
                   "designated holding areas. Use RPF and crowd management in tandem.",
      assignedTo:  "Security Team + RPF",
      urgency:     "IMMEDIATE",
    });
  }

  return actions;
}

function medicalEmergencyActions(
  safety: SafetyAgentOutput,
  crowd: CrowdAgentOutput,
): MockAction[] {
  const actions: MockAction[] = [];

  actions.push({
    actionCode:  "DEPLOY_MEDICAL_RESPONDERS",
    description: "Dispatch on-site medical team to reported location immediately. " +
                 "Clear a 5-metre radius for first responder access. " +
                 "Do not move patient until medical staff arrive.",
    assignedTo:  "Medical Team",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "CALL_AMBULANCE",
    description: "Contact ambulance services (108) immediately. Provide: station name, platform number, " +
                 "patient condition (if known), and access route for emergency vehicle. " +
                 "Keep station entrance access lane clear.",
    assignedTo:  "Duty Officer",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "CLEAR_AREA_FOR_MEDICAL_ACCESS",
    description: "Deploy security personnel to clear passenger congestion around medical incident. " +
                 `Station currently has ${crowd.totalPassengersOnsite.toLocaleString()} passengers onsite. ` +
                 "Create a clear corridor from incident point to station entrance for ambulance access.",
    assignedTo:  "Security Team",
    urgency:     "IMMEDIATE",
  });

  if (safety.affectedPassengerCount > 5) {
    actions.push({
      actionCode:  "ESTABLISH_MEDICAL_TRIAGE_POINT",
      description: `Multiple passengers reported affected (${safety.affectedPassengerCount}). ` +
                   "Establish medical triage point at station waiting area. " +
                   "Classify casualties by severity and prioritise treatment.",
      assignedTo:  "Medical Team",
      urgency:     "WITHIN_5_MIN",
    });
  }

  actions.push({
    actionCode:  "NOTIFY_HOSPITAL",
    description: "Notify nearest hospital of incoming patient(s). Provide preliminary condition report. " +
                 "Arrange hospital liaison if mass casualty incident is suspected.",
    assignedTo:  "Duty Officer",
    urgency:     "WITHIN_5_MIN",
  });

  return actions;
}

function securityThreatActions(
  safety: SafetyAgentOutput,
  crowd: CrowdAgentOutput,
): MockAction[] {
  const actions: MockAction[] = [];

  actions.push({
    actionCode:  "ALERT_RPF_SECURITY_THREAT",
    description: "Alert Railway Protection Force of security threat immediately. " +
                 "Do not broadcast threat details on public PA — use internal communication only. " +
                 "RPF to assess threat level and confirm response protocol.",
    assignedTo:  "Station Master → RPF",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "NOTIFY_LOCAL_POLICE",
    description: "Contact local police control room (100) and Railway Police Force. " +
                 "Provide: threat description, last known location, and number of persons at risk. " +
                 "Do not attempt to confront threat — wait for police.",
    assignedTo:  "Duty Officer",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "RESTRICT_THREAT_AREA_ACCESS",
    description: "Immediately restrict passenger access to threatened area. " +
                 "Deploy security cordon — minimum 50-metre exclusion zone. " +
                 "Redirect all passenger flow to designated safe areas.",
    assignedTo:  "Security Team",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "ISSUE_MANAGED_SECURITY_COMMS",
    description: "Broadcast a calm PA message: 'For your safety, please follow instructions from station staff " +
                 "and move to the designated areas as directed.' " +
                 "Do NOT mention threat specifics. Suppress all routine announcements.",
    assignedTo:  "Control Room",
    urgency:     "WITHIN_5_MIN",
  });

  if (safety.evacuationRequired) {
    actions.push({
      actionCode:  "INITIATE_SECURITY_EVACUATION",
      description: `Initiate station evacuation under security protocol. ` +
                   `Guide ${safety.affectedPassengerCount.toLocaleString()} passengers to external assembly point. ` +
                   "Do not use lifts. Keep emergency vehicle access routes clear.",
      assignedTo:  "RPF + Security Team",
      urgency:     "IMMEDIATE",
    });
  }

  actions.push({
    actionCode:  "CONDUCT_THREAT_SEARCH",
    description: "RPF to conduct systematic threat search of reported area following safe search protocols. " +
                 "Do not handle any suspicious object — follow bomb disposal protocol if applicable.",
    assignedTo:  "Railway Protection Force",
    urgency:     "WITHIN_5_MIN",
  });

  return actions;
}

function powerFailureActions(
  route: RouteAgentOutput,
): MockAction[] {
  const actions: MockAction[] = [];

  actions.push({
    actionCode:  "ACTIVATE_EMERGENCY_LIGHTING",
    description: "Switch to emergency lighting immediately across all platforms, concourses, and passages. " +
                 "Deploy torch-carrying staff to areas where emergency lighting is insufficient.",
    assignedTo:  "Engineering Department",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "HALT_ELECTRIC_TRACTION",
    description: "Issue traction current off for affected section. " +
                 "Hold all trains at nearest safe stopping location. " +
                 "Confirm traction off before dispatching any trackside staff.",
    assignedTo:  "Electrical Department",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "CONTACT_POWER_SUPPLY_UNIT",
    description: "Contact Sub-divisional Electrical Engineer (SDEE) and Power Supply Unit immediately. " +
                 "Report failure location, extent of outage, and any visible equipment damage. " +
                 "Request ETA for restoration.",
    assignedTo:  "Station Electrical Officer",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "NOTIFY_PASSENGERS_POWER_FAILURE",
    description: "Broadcast power failure notice on battery-backed PA system. " +
                 "Inform passengers: 'Due to a power interruption, services are temporarily suspended. " +
                 "Emergency lighting is in operation. Please remain calm and await further announcements.'",
    assignedTo:  "Control Room",
    urgency:     "WITHIN_5_MIN",
  });

  if (route.impactedTrainCount > 0) {
    actions.push({
      actionCode:  "MANAGE_STRANDED_TRAINS",
      description: `Coordinate with train crew for ${route.impactedTrainCount} stranded train(s). ` +
                   `Trains: ${route.affectedTrains.map((t) => t.trainNumber).join(", ")}. ` +
                   "Issue instructions on passenger on-board procedures. " +
                   "Do not evacuate passengers from trains unless power outage exceeds 30 minutes.",
      assignedTo:  "Train Control Officer",
      urgency:     "WITHIN_5_MIN",
    });
  }

  return actions;
}

function trackObstructionActions(
  route: RouteAgentOutput,
): MockAction[] {
  const actions: MockAction[] = [];

  actions.push({
    actionCode:  "HALT_TRAINS_OBSTRUCTION",
    description: "Issue immediate stop-and-examine authority for all trains on affected section. " +
                 "No train movement permitted until obstruction is identified and cleared.",
    assignedTo:  "Station Master",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "DISPATCH_TRACK_INSPECTION_TEAM",
    description: "Send track patrolman and Permanent Way Inspector to obstruction location under protection. " +
                 "Identify obstruction type: debris, fallen tree, vehicle, trespasser, or structure failure. " +
                 "Report clearance time estimate to control room within 10 minutes.",
    assignedTo:  "Permanent Way Inspector",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "ISSUE_BLOCK_AUTHORITY",
    description: "Issue block authority to protect affected track section. " +
                 "Place detonators and hand signals as per absolute block working rules. " +
                 "Register block in Train Movement Register.",
    assignedTo:  "Station Master",
    urgency:     "WITHIN_5_MIN",
  });

  if (route.impactedTrainCount > 0 && route.affectedTrains.some((t) => t.alternativeRouteAvailable)) {
    actions.push({
      actionCode:  "REROUTE_TRAINS_OBSTRUCTION",
      description: `Reroute ${route.affectedTrains.filter((t) => t.alternativeRouteAvailable).length} ` +
                   `train(s) via alternate route while obstruction is cleared. ` +
                   (route.suggestedReroute ? `Approved route: ${route.suggestedReroute}.` : "Confirm alternate route with divisional control."),
      assignedTo:  "Control Room",
      urgency:     "WITHIN_5_MIN",
    });
  }

  actions.push({
    actionCode:  "CLEAR_TRACK_OBSTRUCTION",
    description: "Deploy maintenance crew to physically clear obstruction using appropriate equipment. " +
                 "If obstruction requires specialist equipment (crane, heavy machinery), contact Engineering Control Room. " +
                 "Confirm track is clear before resuming operations.",
    assignedTo:  "Maintenance Crew",
    urgency:     "WITHIN_15_MIN",
  });

  return actions;
}

// ─── Common action blocks (shared across incident types) ──────────────────────

function commonImmediateActions(
  safety: SafetyAgentOutput,
  crowd: CrowdAgentOutput,
): MockAction[] {
  const actions: MockAction[] = [];
  const isCritical = safety.riskLevel === "CRITICAL";
  const isHigh     = safety.riskLevel === "HIGH";

  actions.push({
    actionCode:  "ACTIVATE_INCIDENT_PROTOCOL",
    description: `Activate ${safety.riskLevel} risk incident response protocol. ` +
                 (safety.hazards.length > 0
                   ? `Incident type: ${safety.hazards.map((h) => h.code).join(", ")}.`
                   : "Incident type: under assessment."),
    assignedTo:  "Station Master",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "ALERT_STATION_MASTER",
    description: `Notify Station Master immediately. Risk level: ${safety.riskLevel}. ` +
                 `Passengers at risk: ${safety.affectedPassengerCount.toLocaleString()}.`,
    assignedTo:  "Duty Officer",
    urgency:     "IMMEDIATE",
  });

  if (isCritical || isHigh || safety.evacuationRequired) {
    actions.push({
      actionCode:  "NOTIFY_RPF",
      description: `Notify Railway Protection Force of ${safety.riskLevel} risk incident. ` +
                   "Request immediate deployment to station. Provide incident location and nature.",
      assignedTo:  "Station Master",
      urgency:     "IMMEDIATE",
    });
  }

  return actions;
}

function commonCommunicationActions(
  route: RouteAgentOutput,
  crowd: CrowdAgentOutput,
): MockAction[] {
  const actions: MockAction[] = [];

  actions.push({
    actionCode:  "ENABLE_EMERGENCY_ANNOUNCEMENTS",
    description: `Broadcast incident advisory on all PA systems. ` +
                 `Inform ${crowd.totalPassengersOnsite.toLocaleString()} passengers of disruption ` +
                 "and direct them to follow staff instructions.",
    assignedTo:  "Control Room",
    urgency:     "IMMEDIATE",
  });

  actions.push({
    actionCode:  "UPDATE_PASSENGER_DISPLAYS",
    description: route.impactedTrainCount > 0
      ? `Update all platform departure boards. ` +
        `Mark ${route.impactedTrainCount} affected train(s): ${route.affectedTrains.map((t) => t.trainNumber).join(", ")} with current status.`
      : "Update passenger information displays to reflect current incident status.",
    assignedTo:  "Control Room",
    urgency:     "WITHIN_5_MIN",
  });

  return actions;
}

function commonClosingActions(
  safety: SafetyAgentOutput,
  crowd: CrowdAgentOutput,
  route: RouteAgentOutput,
  resources: ResourceAgentOutput,
  incidentType: DetectedIncidentType,
): MockAction[] {
  const actions: MockAction[] = [];
  const isCritical = safety.riskLevel === "CRITICAL";
  const isHigh     = safety.riskLevel === "HIGH";
  const isModerate = safety.riskLevel === "MODERATE";

  // Crowd management — only for crowd-heavy incidents, NOT for signal/power failures
  const crowdIntensive = ["FLOODING", "CROWD_SURGE", "FIRE", "SECURITY_THREAT", "GENERAL"].includes(incidentType);
  if (
    crowdIntensive &&
    (crowd.bottleneckPlatformIds.length > 0 ||
     crowd.stationDensityLevel === "OVERCROWDED" ||
     crowd.stationDensityLevel === "DENSE")
  ) {
    actions.push({
      actionCode:  "DEPLOY_CROWD_MANAGEMENT",
      description: `Deploy crowd management to ` +
                   (crowd.bottleneckPlatformIds.length > 0
                     ? `bottleneck platform(s): ${crowd.bottleneckPlatformIds.join(", ")}.`
                     : `all platforms — station density is ${crowd.stationDensityLevel}.`),
      assignedTo:  "Crowd Management Team",
      urgency:     "WITHIN_5_MIN",
    });
  }

  // Medical response — only when genuinely needed, not for every incident
  const needsMedical =
    (isCritical || isHigh || safety.evacuationRequired || safety.affectedPassengerCount > 300) &&
    incidentType !== "MEDICAL_EMERGENCY"; // avoid duplicate if already added
  if (needsMedical || resources.resourceGaps.includes("MEDICAL_TEAM")) {
    actions.push({
      actionCode:  "PREPARE_MEDICAL_RESPONSE",
      description: resources.resourceGaps.includes("MEDICAL_TEAM")
        ? `Medical team gap. Request support from ${resources.nearbyStations.join(", ") || "nearest station"}. ` +
          "Set up first-aid point at main concourse."
        : `Activate on-site medical team. ${safety.affectedPassengerCount.toLocaleString()} passengers may require assistance.`,
      assignedTo:  "Medical Team",
      urgency:     "WITHIN_15_MIN",
    });
  }

  // Escalation
  if (isCritical || (isHigh && (route.impactedTrainCount > 2 || safety.evacuationRequired))) {
    actions.push({
      actionCode:  "ESCALATE_TO_DIVISION_CONTROL",
      description: `Escalate to Division Control Centre. ` +
                   `Risk: ${safety.riskLevel} | Trains affected: ${route.impactedTrainCount} | ` +
                   `Passengers at risk: ${safety.affectedPassengerCount.toLocaleString()} | ` +
                   `Evacuation: ${safety.evacuationRequired ? "YES" : "NO"}.`,
      assignedTo:  "Station Master",
      urgency:     "WITHIN_15_MIN",
    });
  }

  // Resource gaps
  if (resources.resourceGaps.length > 0) {
    actions.push({
      actionCode:  "REQUEST_RESOURCE_REINFORCEMENT",
      description: `Coordinate resource reinforcement from ` +
                   `${resources.nearbyStations.join(", ") || "nearest available station"}. ` +
                   `Gaps: ${resources.resourceGaps.join(", ")}.`,
      assignedTo:  "Operations Officer",
      urgency:     "WITHIN_30_MIN",
    });
  }

  // Passenger assistance — for moderate and above incidents
  if (isModerate || isHigh || isCritical) {
    actions.push({
      actionCode:  "COORDINATE_PASSENGER_ASSISTANCE",
      description: `Open passenger assistance point at main concourse. ` +
                   `Provide information and onward travel options for ` +
                   `${crowd.totalPassengersOnsite.toLocaleString()} affected passengers.`,
      assignedTo:  "Customer Service Team",
      urgency:     "WITHIN_30_MIN",
    });
  }

  actions.push({
    actionCode:  "CONDUCT_PLATFORM_INSPECTION",
    description: "Full platform safety inspection once immediate incident is contained. " +
                 "Clear all affected areas before resuming normal operations.",
    assignedTo:  "Safety Officer",
    urgency:     "AS_NEEDED",
  });

  actions.push({
    actionCode:  "SUBMIT_INCIDENT_REPORT",
    description: "Complete incident log with timeline, actions taken, and passenger impact. " +
                 "Submit to operations control. Retain all agent output records for post-incident review.",
    assignedTo:  "Duty Officer",
    urgency:     "AS_NEEDED",
  });

  return actions;
}

/**
 * Incident-type-aware action plan generator for mock responses.
 *
 * Flow:
 *   1. Detect dominant incident type from hazard codes and agent data
 *   2. Generate universal opening actions (protocol, alert, RPF, PA)
 *   3. Generate type-specific operational actions (signal engineers ONLY for signal incidents, etc.)
 *   4. Generate universal closing actions (crowd, medical, escalation, report)
 *   5. Deduplicate by actionCode — first occurrence wins
 */
function buildMockActionPlan(input: {
  safety: SafetyAgentOutput;
  crowd: CrowdAgentOutput;
  route: RouteAgentOutput;
  resources: ResourceAgentOutput;
}): MockAction[] {
  const { safety, crowd, route, resources } = input;

  const incidentType = detectIncidentType(safety, crowd);

  const opening = commonImmediateActions(safety, crowd);
  const comms   = commonCommunicationActions(route, crowd);

  let specific: MockAction[] = [];
  switch (incidentType) {
    case "SIGNAL_FAILURE":
      specific = signalFailureActions(route, resources);
      break;
    case "TRACK_OBSTRUCTION":
      specific = trackObstructionActions(route);
      break;
    case "FLOODING":
      specific = floodingActions(safety, crowd, route, resources);
      break;
    case "CROWD_SURGE":
      specific = crowdSurgeActions(safety, crowd, route);
      break;
    case "MEDICAL_EMERGENCY":
      specific = medicalEmergencyActions(safety, crowd);
      break;
    case "SECURITY_THREAT":
      specific = securityThreatActions(safety, crowd);
      break;
    case "POWER_FAILURE":
      specific = powerFailureActions(route);
      break;
    default:
      // GENERAL / TRAIN_DELAY — no specialist block, closing actions carry the weight
      break;
  }

  const closing = commonClosingActions(safety, crowd, route, resources, incidentType);

  // Merge all blocks, deduplicate by actionCode (first occurrence wins)
  const seen  = new Set<string>();
  const final: MockAction[] = [];
  for (const action of [...opening, ...comms, ...specific, ...closing]) {
    if (!seen.has(action.actionCode)) {
      seen.add(action.actionCode);
      final.push(action);
    }
  }

  return final;
}
