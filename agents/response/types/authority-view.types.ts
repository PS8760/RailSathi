/**
 * authority-view.types.ts
 *
 * Authority-only operational intelligence view.
 *
 * This object is RESTRICTED to ADMIN and OPERATIONS_OFFICER roles.
 * It contains the full operational picture:
 *   - Risk assessment and priority classification
 *   - Action plans with ownership and urgency
 *   - Resource deployment recommendations
 *   - Escalation decisions with notification parties
 *   - Incident timeline reconstructed from agent data
 *   - Confidence and resolution analytics
 *
 * This object must NEVER be exposed to passengers or public endpoints.
 */

import type { GeminiAction, ResourceRecommendation, EscalationDecision, TimelineEvent } from "../gemini/gemini-response.types";

// ─── Confidence breakdown ─────────────────────────────────────────────────────

export interface AuthorityConfidenceBreakdown {
  /** Average of safety.hazards[].confidence (0–1) */
  hazardConfidence: number;
  /** Inverse of resource gap ratio (0–1) */
  resourceCompleteness: number;
  /** Cross-agent timestamp alignment (0–1) */
  agentConsistency: number;
  /** Route outcome clarity (0–1) */
  rerouteCertainty: number;
  /** Passenger count plausibility (0–1) */
  passengerEstimateQuality: number;
}

// ─── Resolution breakdown ─────────────────────────────────────────────────────

export interface AuthorityResolutionBreakdown {
  /** Base minutes from incident type (signal failure, flooding, etc.) */
  incidentTypeBase: number;
  /** Additional minutes from risk level */
  riskLevelAdder: number;
  /** Additional minutes from train delay data */
  trainDelayContribution: number;
  /** Additional minutes from resource gaps */
  resourceGapPenalty: number;
  /** Additional minutes from passenger volume */
  passengerCountPenalty: number;
  /** Additional minutes if evacuation is in progress */
  evacuationPenalty: number;
}

// ─── Risk summary ─────────────────────────────────────────────────────────────

export interface AuthorityRiskSummary {
  /** Overall risk level from the Safety Agent */
  safetyRiskLevel: "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
  /** Whether evacuation has been ordered */
  evacuationRequired: boolean;
  /** Estimated passengers directly at risk */
  affectedPassengerCount: number;
  /** Active hazard codes reported by the Safety Agent */
  activeHazardCodes: string[];
  /** Average confidence of hazard detections (0–1) */
  avgHazardConfidence: number;
}

// ─── Crowd intelligence ───────────────────────────────────────────────────────

export interface AuthorityCrowdIntelligence {
  /** Overall station density */
  stationDensityLevel: "SPARSE" | "NORMAL" | "DENSE" | "OVERCROWDED";
  /** Total passengers currently on site */
  totalPassengersOnsite: number;
  /** Platform IDs with bottleneck congestion */
  bottleneckPlatformIds: string[];
}

// ─── Route intelligence ───────────────────────────────────────────────────────

export interface AuthorityRouteIntelligence {
  /** Number of impacted train services */
  impactedTrainCount: number;
  /** Total cumulative delay across all affected services (minutes) */
  totalDelayMinutes: number;
  /** Suggested reroute description, if available */
  suggestedReroute: string | null;
  /** Number of services with available alternatives */
  trainServicesWithAlternatives: number;
  /** Number of cancelled services */
  cancelledServices: number;
}

// ─── Authority View ───────────────────────────────────────────────────────────

/**
 * The authority-only operational intelligence view.
 *
 * RESTRICTED: ADMIN and OPERATIONS_OFFICER roles only.
 *
 * Contains everything an authority needs to command an incident response:
 *   - Situation assessment with risk scoring
 *   - Operational action plan with ownership
 *   - Resource deployment recommendations
 *   - Escalation decision with notification parties
 *   - Incident timeline
 *   - Confidence and resolution analytics
 */
export interface AuthorityView {
  /** The incident this view relates to */
  incidentId: string;
  /** ISO-8601 timestamp when this view was generated */
  generatedAt: string;

  // ── Situation classification ────────────────────────────────────────────────

  /** One-line incident headline for authority briefings */
  incidentHeadline: string;

  /** Composite priority level (weighted across all four agents) */
  priorityLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

  /**
   * Response level mapped from priority:
   *   LOW → L1 | MEDIUM → L2 | HIGH → L3 | CRITICAL → L4
   */
  responseLevel: "L1" | "L2" | "L3" | "L4";

  /** Current lifecycle status */
  incidentStatus: "ACTIVE" | "CONTAINED" | "RESOLVED";

  /** 2–4 sentence operational narrative for the duty officer */
  situationNarrative: string;

  // ── Risk intelligence ───────────────────────────────────────────────────────

  /** Safety, evacuation, and hazard data */
  riskSummary: AuthorityRiskSummary;

  /** Crowd intelligence at the station */
  crowdIntelligence: AuthorityCrowdIntelligence;

  /** Route and train service intelligence */
  routeIntelligence: AuthorityRouteIntelligence;

  // ── Action intelligence ─────────────────────────────────────────────────────

  /** Ordered operational action plan (8–12 actions, sorted by urgency) */
  actionPlan: GeminiAction[];

  /** Specific resource deployment recommendations */
  resourceRecommendations: ResourceRecommendation[];

  /** Structured escalation decision */
  escalationDecision: EscalationDecision;

  // ── Operational analytics ───────────────────────────────────────────────────

  /** Estimated minutes until normal operations resume */
  estimatedResolutionMinutes: number;

  /** Per-component breakdown of how the estimate was computed */
  resolutionBreakdown: AuthorityResolutionBreakdown;

  /** ISO-8601 time when the next status review is recommended */
  nextReviewTime: string;

  /** Zones / platforms / trains currently affected */
  affectedZones: string[];

  // ── Confidence analytics ────────────────────────────────────────────────────

  /** Overall data quality score (0–1) */
  confidenceScore: number;

  /** Per-factor confidence breakdown for debugging */
  confidenceBreakdown: AuthorityConfidenceBreakdown;

  // ── Incident timeline ───────────────────────────────────────────────────────

  /** Chronological timeline of incident events from all four agents */
  incidentTimeline: TimelineEvent[];

  // ── Full advisory text ──────────────────────────────────────────────────────

  /**
   * Complete formatted authority advisory (five-section railway control room format).
   * Includes: Incident Summary, Operational Impact, Resource Status,
   * Immediate Recommendations, Escalation Requirements + metadata footer.
   */
  authorityAdvisory: string;

  // ── AI metadata ─────────────────────────────────────────────────────────────

  /** Gemini model used for this analysis */
  model: string;

  /** Whether this is a mock fallback response */
  isMockResponse?: true;
}
