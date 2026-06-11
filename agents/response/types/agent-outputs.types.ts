/**
 * Canonical output shapes produced by each upstream specialist agent.
 * These are the payloads the Response Agent consumes.
 */

// ─── Safety Agent ────────────────────────────────────────────────────────────

export type SafetyRiskLevel = "LOW" | "MODERATE" | "HIGH" | "CRITICAL";

export interface SafetyHazard {
  /** Short identifier, e.g. "FIRE_RISK", "TRACK_OBSTRUCTION" */
  code: string;
  description: string;
  /** 0–1 confidence that the hazard is real */
  confidence: number;
}

export interface SafetyAgentOutput {
  incidentId: string;
  riskLevel: SafetyRiskLevel;
  hazards: SafetyHazard[];
  evacuationRequired: boolean;
  /** Estimated number of passengers at immediate risk */
  affectedPassengerCount: number;
  /** ISO-8601 timestamp of the assessment */
  assessedAt: string;
}

// ─── Crowd Agent ─────────────────────────────────────────────────────────────

export type CrowdDensityLevel = "SPARSE" | "NORMAL" | "DENSE" | "OVERCROWDED";

export interface PlatformCrowdStatus {
  platformId: string;
  platformName: string;
  /** 0–100 occupancy percentage */
  occupancyPercent: number;
  densityLevel: CrowdDensityLevel;
  flowRate: "SMOOTH" | "SLOW" | "BLOCKED";
}

export interface CrowdAgentOutput {
  incidentId: string;
  platforms: PlatformCrowdStatus[];
  /** Overall station-level density */
  stationDensityLevel: CrowdDensityLevel;
  /** Estimated total passengers in the station right now */
  totalPassengersOnsite: number;
  bottleneckPlatformIds: string[];
  assessedAt: string;
}

// ─── Route Agent ─────────────────────────────────────────────────────────────

export type RouteImpact = "NONE" | "MINOR_DELAY" | "MAJOR_DELAY" | "CANCELLED" | "REROUTED";

export interface AffectedTrain {
  trainNumber: string;
  scheduledDeparture: string;
  estimatedDelay: number; // minutes
  impact: RouteImpact;
  alternativeRouteAvailable: boolean;
}

export interface RouteAgentOutput {
  incidentId: string;
  affectedTrains: AffectedTrain[];
  /** Suggested diversion or alternate route description */
  suggestedReroute: string | null;
  /** How many trains are impacted */
  impactedTrainCount: number;
  /** Total estimated passenger-minutes of delay */
  totalDelayMinutes: number;
  assessedAt: string;
}

// ─── Resource Agent ──────────────────────────────────────────────────────────

export type ResourceType =
  | "SECURITY_PERSONNEL"
  | "MEDICAL_TEAM"
  | "MAINTENANCE_CREW"
  | "CROWD_MANAGEMENT"
  | "EMERGENCY_SERVICES"
  | "ANNOUNCEMENT_SYSTEM";

export interface AvailableResource {
  resourceType: ResourceType;
  /** How many units are currently available */
  availableUnits: number;
  /** How many are already deployed on other incidents */
  deployedUnits: number;
  /** Typical response time from depot in minutes */
  responseTimeMinutes: number;
}

export interface ResourceAgentOutput {
  incidentId: string;
  availableResources: AvailableResource[];
  /** Resources currently insufficient to meet demand */
  resourceGaps: ResourceType[];
  nearbyStations: string[];
  assessedAt: string;
}
