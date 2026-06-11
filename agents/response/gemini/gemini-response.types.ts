/**
 * gemini-response.types.ts
 *
 * Defines the exact JSON contract that the GeminiService asks the model to
 * return, and the enriched output type that ResponseAgentService exposes
 * to callers.
 */

// ─── Action plan ──────────────────────────────────────────────────────────────

export interface GeminiAction {
  actionCode: string;
  description: string;
  assignedTo: string;
  urgency: "IMMEDIATE" | "WITHIN_5_MIN" | "WITHIN_15_MIN" | "WITHIN_30_MIN" | "AS_NEEDED";
}

// ─── Resource recommendation ──────────────────────────────────────────────────

export interface ResourceRecommendation {
  /** Resource type, e.g. "SECURITY_PERSONNEL" */
  resourceType: string;
  /** Number of units to deploy */
  unitCount: number;
  /** Platform or zone to deploy to */
  deployTo: string;
  /** Deployment urgency */
  urgency: "IMMEDIATE" | "WITHIN_5_MIN" | "WITHIN_15_MIN" | "WITHIN_30_MIN" | "AS_NEEDED";
  /** Why this resource is needed */
  reason: string;
}

// ─── Escalation decision ──────────────────────────────────────────────────────

export interface EscalationDecision {
  /** Whether escalation beyond station level is required */
  required: boolean;
  /** Escalation level */
  level: "NONE" | "STATION" | "DIVISION" | "EMERGENCY_SERVICES";
  /** Plain-English justification */
  reason: string;
  /** Roles or organisations to notify */
  notifyParties: string[];
}

// ─── Incident timeline ────────────────────────────────────────────────────────

export interface TimelineEvent {
  /** ISO-8601 timestamp (use assessedAt values from agent outputs) */
  time: string;
  /** Human-readable description of what happened */
  event: string;
  /** Which agent or system reported this event */
  source: "SAFETY_AGENT" | "CROWD_AGENT" | "ROUTE_AGENT" | "RESOURCE_AGENT" | "COMMAND_AI";
}

// ─── Full Incident Commander Report (what Gemini returns) ────────────────────

/**
 * The complete AI-generated incident command report.
 * Every field is required — the service validates the shape before returning.
 */
export interface GeminiRawResponse {
  /** One-line incident summary headline. */
  incidentHeadline: string;

  /** Composite priority level derived by Gemini. */
  priorityLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

  /** 2–4 sentence narrative of what is happening and why it matters. */
  situationNarrative: string;

  /** Official Indian Railways style passenger notification (six-section format). */
  passengerAdvisory: string;

  /** Professional operational briefing for railway control room officials (five-section format). */
  authorityAdvisory: string;

  /** Ordered operational action plan (8–12 actions, sorted by urgency). */
  actionPlan: GeminiAction[];

  /** Specific resource deployment recommendations with deployment targets. */
  resourceRecommendations: ResourceRecommendation[];

  /** Structured escalation decision with level and notification parties. */
  escalationDecision: EscalationDecision;

  /** Estimated time in minutes until normal operations resume. */
  estimatedResolutionMinutes: number;

  /**
   * Model's self-assessed confidence score for this analysis (0–1).
   * Based on data quality, consistency, and hazard confidence levels.
   */
  confidenceScore: number;

  /** Chronological timeline of incident events reconstructed from agent data. */
  incidentTimeline: TimelineEvent[];
}

// ─── Enriched output returned by GeminiService ───────────────────────────────

/**
 * @deprecated Use AuthorityView.confidenceBreakdown instead.
 * Kept temporarily for internal use by buildDashboardMetadata during migration.
 */
export interface IncidentDashboardMetadata {
  /** Weighted composite confidence score (0–1). */
  confidenceScore: number;
  /** Per-factor breakdown — use for logging and debugging. */
  confidenceBreakdown: {
    hazardConfidence: number;
    resourceCompleteness: number;
    agentConsistency: number;
    rerouteCertainty: number;
    passengerEstimateQuality: number;
  };
  incidentStatus: "ACTIVE" | "CONTAINED" | "RESOLVED";
  responseLevel: "L1" | "L2" | "L3" | "L4";
  estimatedResolutionMinutes: number;
  /** Per-component breakdown of how estimatedResolutionMinutes was computed. */
  resolutionBreakdown: {
    incidentTypeBase: number;
    riskLevelAdder: number;
    trainDelayContribution: number;
    resourceGapPenalty: number;
    passengerCountPenalty: number;
    evacuationPenalty: number;
  };
  affectedZones: string[];
  nextReviewTime: string;
}

export interface GeminiIncidentAnalysis {
  /** Raw Gemini output — internal use, not sent to clients directly. */
  analysis: GeminiRawResponse;
  /**
   * Passenger-safe view — suitable for PA, display boards, mobile push.
   * Contains ONLY delay info, platform guidance, instructions, and support.
   * Safe to expose to STATION_MANAGER and above.
   */
  passengerView: import("../types/passenger-view.types").PassengerView;
  /**
   * Authority operational intelligence view.
   * Contains action plans, escalation, risk analysis, resource recommendations.
   * RESTRICTED to ADMIN and OPERATIONS_OFFICER.
   */
  authorityView: import("../types/authority-view.types").AuthorityView;
  model: string;
  tokensUsed: number;
  latencyMs: number;
  generatedAt: string;
  isMockResponse?: true;
}

// ─── Error types ─────────────────────────────────────────────────────────────

export class GeminiApiError extends Error {
  constructor(message: string, public readonly cause?: unknown) {
    super(message);
    this.name = "GeminiApiError";
  }
}

export class GeminiParseError extends Error {
  constructor(message: string, public readonly rawText: string, public readonly cause?: unknown) {
    super(message);
    this.name = "GeminiParseError";
  }
}

export class GeminiValidationError extends Error {
  constructor(message: string, public readonly parsed: unknown) {
    super(message);
    this.name = "GeminiValidationError";
  }
}
