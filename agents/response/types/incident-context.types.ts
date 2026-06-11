import type {
  SafetyAgentOutput,
  CrowdAgentOutput,
  RouteAgentOutput,
  ResourceAgentOutput,
} from "./agent-outputs.types";
import type { PriorityEngineResult, PriorityLevel } from "../priority-engine";

/**
 * Unified view of an incident assembled from all four specialist agents.
 */
export interface IncidentContext {
  incidentId: string;
  mergedAt: string; // ISO-8601

  safety: SafetyAgentOutput;
  crowd: CrowdAgentOutput;
  route: RouteAgentOutput;
  resources: ResourceAgentOutput;
}

// ─── Priority Score ───────────────────────────────────────────────────────────

/**
 * Re-export PriorityLevel so consumers only need one import path.
 */
export type { PriorityLevel };

/**
 * Full priority assessment stored on the ResponsePlan.
 * Extends PriorityEngineResult with contextual metadata.
 */
export interface PriorityScoreBreakdown extends PriorityEngineResult {
  /** Raw normalised inputs that were fed into the engine. */
  inputs: {
    safetyRisk: number;
    crowdRisk: number;
    routeImpact: number;
    resourceStress: number;
  };
}
