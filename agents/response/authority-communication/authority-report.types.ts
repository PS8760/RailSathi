/**
 * authority-report.types.ts
 *
 * Type definitions for the structured emergency response report returned
 * by the Authority Communication Generator.
 *
 * The report is the single authoritative JSON document shared with:
 *   - Duty officers / station managers
 *   - Regional operations command
 *   - External emergency services on arrival
 */

import type { PriorityLevel } from "../priority-engine";
import type { ResourceType } from "../types/agent-outputs.types";

// ─── Section 1: Incident Summary ─────────────────────────────────────────────

export interface IncidentSummary {
  /** The incident UUID, consistent with all agent outputs. */
  incidentId: string;
  /** Human-readable headline, e.g. "Signal Failure — High Risk, Evacuation Required". */
  headline: string;
  /** Two-to-three sentence narrative description of what is happening. */
  description: string;
  /** Safety risk level from the Safety Agent. */
  safetyRiskLevel: string;
  /** Whether an evacuation order is in effect. */
  evacuationRequired: boolean;
  /** Estimated number of passengers directly at risk. */
  affectedPassengerCount: number;
  /** Station-level crowd density at time of assessment. */
  crowdDensityLevel: string;
  /** Total passengers currently on site. */
  totalPassengersOnsite: number;
  /** Number of trains whose service is impacted. */
  impactedTrainCount: number;
  /** Cumulative delay across all affected trains, in minutes. */
  totalDelayMinutes: number;
  /** Active hazard codes reported by the Safety Agent. */
  activeHazardCodes: string[];
  /** ISO-8601 timestamp when the report was generated. */
  reportGeneratedAt: string;
}

// ─── Section 2: Priority Level ────────────────────────────────────────────────

export interface PriorityAssessment {
  /** Categorical urgency level. */
  level: PriorityLevel;
  /** Composite weighted score (0–100). */
  score: number;
  /** Per-dimension weighted contributions. */
  scoreBreakdown: {
    safetyContribution: number;
    crowdContribution: number;
    routeContribution: number;
    resourceContribution: number;
  };
  /** Normalised 0–100 inputs fed into the Priority Engine. */
  normalisedInputs: {
    safetyRisk: number;
    crowdRisk: number;
    routeImpact: number;
    resourceStress: number;
  };
  /** One-sentence rationale for the score. */
  rationale: string;
  /** Whether immediate escalation to emergency services is warranted. */
  requiresEmergencyEscalation: boolean;
}

// ─── Section 3: Recommended Actions ─────────────────────────────────────────

export type ReportActionUrgency =
  | "IMMEDIATE"
  | "WITHIN_5_MIN"
  | "WITHIN_15_MIN"
  | "WHEN_AVAILABLE";

export type ReportActionCategory =
  | "EVACUATION"
  | "ROUTE_MANAGEMENT"
  | "CROWD_CONTROL"
  | "SECURITY"
  | "MEDICAL"
  | "INFRASTRUCTURE"
  | "COMMUNICATION"
  | "COORDINATION";

export interface ReportAction {
  /** Stable machine-readable code, e.g. "EVACUATE_PLATFORM_3". */
  actionCode: string;
  /** Plain-English instruction for the authority. */
  instruction: string;
  category: ReportActionCategory;
  urgency: ReportActionUrgency;
  /** Who is responsible for executing this action. */
  assignedTo: string;
  /** True if this action can proceed with currently available resources. */
  feasible: boolean;
  /** Resource types currently insufficient for this action (empty if feasible). */
  resourceBlockers: ResourceType[];
}

export interface RecommendedActionsSection {
  /** Total number of actions generated. */
  totalActions: number;
  /** Actions sorted by urgency — IMMEDIATE first. */
  actions: ReportAction[];
  /** Subset of actions that are immediately executable. */
  immediateActions: ReportAction[];
  /** Subset constrained by resource availability. */
  deferredActions: ReportAction[];
}

// ─── Section 4: Resource Requirements ────────────────────────────────────────

export interface ResourceRequirement {
  resourceType: ResourceType;
  /** Units currently available and not deployed elsewhere. */
  currentlyAvailable: number;
  /** Units needed to fully address the incident. */
  unitsRequired: number;
  /** Gap between required and available (0 if fully covered). */
  deficit: number;
  /** True if this gap can be covered from a nearby station. */
  canRequestFromNearby: boolean;
  /** ETA for this resource type in minutes. */
  estimatedResponseTimeMinutes: number;
  /** Status summary. */
  status: "SUFFICIENT" | "PARTIALLY_AVAILABLE" | "UNAVAILABLE" | "EXTERNAL_REQUIRED";
}

export interface ResourceRequirementsSection {
  /** Snapshot of all resource types and their status. */
  resources: ResourceRequirement[];
  /** Resource types with zero local availability AND no nearby fallback. */
  criticalGaps: ResourceType[];
  /** Names of nearby stations that could supply resources. */
  nearbyStationSupport: string[];
  /** True when at least one critical gap cannot be resolved. */
  hasUnresolvableGaps: boolean;
}

// ─── Section 5: Expected Impact ──────────────────────────────────────────────

export type ServiceImpactSeverity = "NONE" | "MINOR" | "MODERATE" | "SEVERE" | "CATASTROPHIC";

export interface TrainImpactDetail {
  trainNumber: string;
  impact: string;
  estimatedDelayMinutes: number;
  alternativeAvailable: boolean;
}

export interface ExpectedImpactSection {
  /** Overall severity classification. */
  overallSeverity: ServiceImpactSeverity;
  /** Estimated number of passengers affected by the disruption. */
  estimatedPassengersAffected: number;
  /** Platforms that are congested or at capacity. */
  bottleneckPlatforms: string[];
  /** Per-train impact breakdown. */
  trainImpacts: TrainImpactDetail[];
  /** Suggested alternate route, if available. */
  suggestedReroute: string | null;
  /**
   * Estimated time to normalise operations in minutes.
   * Derived heuristically from delay data and resource availability.
   */
  estimatedResolutionMinutes: number;
  /** Narrative summary of the operational impact. */
  impactNarrative: string;
}

// ─── Envelope: Full Emergency Response Report ────────────────────────────────

/**
 * The complete structured emergency response report.
 * Returned as a single JSON object from the Authority Communication Generator.
 */
export interface EmergencyResponseReport {
  /** Report schema version — increment on breaking changes. */
  schemaVersion: "1.0";
  /** Unique report identifier (UUID). */
  reportId: string;
  /** The incident this report covers. */
  incidentId: string;
  /** ISO-8601 generation timestamp. */
  generatedAt: string;

  // ── Five required sections ─────────────────────────────────────────────────
  incidentSummary: IncidentSummary;
  priorityAssessment: PriorityAssessment;
  recommendedActions: RecommendedActionsSection;
  resourceRequirements: ResourceRequirementsSection;
  expectedImpact: ExpectedImpactSection;
}
