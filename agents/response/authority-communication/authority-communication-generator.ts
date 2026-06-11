import { Injectable } from "@nestjs/common";
import { v4 as uuidv4 } from "uuid";

import { PriorityEngine } from "../priority-engine";
import {
  normaliseSafetyRisk,
  normaliseCrowdRisk,
  normaliseRouteImpact,
  normaliseResourceStress,
  computeEstimatedResolutionMinutes,
  computeEscalation,
} from "../incident-metrics";
import type {
  SafetyAgentOutput,
  CrowdAgentOutput,
  RouteAgentOutput,
  ResourceAgentOutput,
  ResourceType,
  AvailableResource,
} from "../types/agent-outputs.types";
import type {
  EmergencyResponseReport,
  IncidentSummary,
  PriorityAssessment,
  RecommendedActionsSection,
  ReportAction,
  ReportActionCategory,
  ReportActionUrgency,
  ResourceRequirement,
  ResourceRequirementsSection,
  ExpectedImpactSection,
  ServiceImpactSeverity,
  TrainImpactDetail,
} from "./authority-report.types";

// ─── Input type ───────────────────────────────────────────────────────────────

/**
 * All four specialist agent outputs are required.
 * The incidentId on every output must match the top-level incidentId.
 */
export interface AuthorityCommunicationInput {
  incidentId: string;
  safety: SafetyAgentOutput;
  crowd: CrowdAgentOutput;
  route: RouteAgentOutput;
  resources: ResourceAgentOutput;
}

// ─── Resource demand table ────────────────────────────────────────────────────

/**
 * Baseline units required per resource type for a fully-staffed response.
 * Scaled up dynamically based on crowd density and safety risk.
 */
const BASE_RESOURCE_DEMAND: Record<ResourceType, number> = {
  SECURITY_PERSONNEL: 4,
  MEDICAL_TEAM:       2,
  MAINTENANCE_CREW:   2,
  CROWD_MANAGEMENT:   2,
  EMERGENCY_SERVICES: 1,
  ANNOUNCEMENT_SYSTEM:1,
};

// ─── Generator ────────────────────────────────────────────────────────────────

@Injectable()
export class AuthorityCommunicationGenerator {
  constructor(private readonly priorityEngine: PriorityEngine) {}

  /**
   * Compile a complete structured emergency response report from all
   * four specialist agent outputs.
   */
  generate(input: AuthorityCommunicationInput): EmergencyResponseReport {
    const now = new Date().toISOString();

    // ── Normalise inputs for priority engine ──────────────────────────────────
    const normalisedInputs = {
      safetyRisk:     this.normaliseSafety(input.safety),
      crowdRisk:      this.normaliseCrowd(input.crowd),
      routeImpact:    this.normaliseRoute(input.route),
      resourceStress: this.normaliseResourceStress(input.resources),
    };

    const engineResult = this.priorityEngine.evaluate(normalisedInputs);

    // ── Build each section independently ─────────────────────────────────────
    const incidentSummary       = this.buildIncidentSummary(input, now);
    const priorityAssessment    = this.buildPriorityAssessment(input, engineResult, normalisedInputs);
    const recommendedActions    = this.buildRecommendedActions(input, engineResult.level);
    const resourceRequirements  = this.buildResourceRequirements(input, engineResult.level);
    const expectedImpact        = this.buildExpectedImpact(input, engineResult.level, resourceRequirements);

    return {
      schemaVersion: "1.0",
      reportId:      uuidv4(),
      incidentId:    input.incidentId,
      generatedAt:   now,
      incidentSummary,
      priorityAssessment,
      recommendedActions,
      resourceRequirements,
      expectedImpact,
    };
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Section 1 — Incident Summary
  // ══════════════════════════════════════════════════════════════════════════

  private buildIncidentSummary(
    input: AuthorityCommunicationInput,
    now: string,
  ): IncidentSummary {
    const { safety, crowd, route } = input;

    const hazardCodes = safety.hazards.map((h) => h.code);

    const headline = this.buildHeadline(safety, crowd, route);
    const description = this.buildDescription(safety, crowd, route);

    return {
      incidentId:               input.incidentId,
      headline,
      description,
      safetyRiskLevel:          safety.riskLevel,
      evacuationRequired:       safety.evacuationRequired,
      affectedPassengerCount:   safety.affectedPassengerCount,
      crowdDensityLevel:        crowd.stationDensityLevel,
      totalPassengersOnsite:    crowd.totalPassengersOnsite,
      impactedTrainCount:       route.impactedTrainCount,
      totalDelayMinutes:        route.totalDelayMinutes,
      activeHazardCodes:        hazardCodes,
      reportGeneratedAt:        now,
    };
  }

  private buildHeadline(
    safety: SafetyAgentOutput,
    crowd: CrowdAgentOutput,
    route: RouteAgentOutput,
  ): string {
    const parts: string[] = [];

    // Lead with the highest-confidence hazard, or generic safety risk
    if (safety.hazards.length > 0) {
      const top = [...safety.hazards].sort((a, b) => b.confidence - a.confidence)[0];
      parts.push(humaniseHazardCode(top.code));
    } else {
      parts.push(`Safety Risk: ${safety.riskLevel}`);
    }

    if (safety.evacuationRequired) {
      parts.push("Evacuation In Progress");
    }

    if (crowd.stationDensityLevel === "OVERCROWDED") {
      parts.push("Station Overcrowded");
    }

    if (route.impactedTrainCount > 0) {
      parts.push(`${route.impactedTrainCount} Train${route.impactedTrainCount > 1 ? "s" : ""} Affected`);
    }

    return parts.join(" · ");
  }

  private buildDescription(
    safety: SafetyAgentOutput,
    crowd: CrowdAgentOutput,
    route: RouteAgentOutput,
  ): string {
    const sentences: string[] = [];

    // Safety sentence
    sentences.push(
      `Safety assessment reports a ${safety.riskLevel.toLowerCase()} risk level` +
      (safety.hazards.length > 0
        ? ` with ${safety.hazards.length} active hazard${safety.hazards.length > 1 ? "s" : ""}` +
          ` (${safety.hazards.map((h) => h.code).join(", ")})`
        : "") +
      (safety.evacuationRequired
        ? "; evacuation of affected platforms has been ordered"
        : "") +
      `.`,
    );

    // Crowd sentence
    sentences.push(
      `Station crowd density is ${crowd.stationDensityLevel.toLowerCase()} ` +
      `with ${crowd.totalPassengersOnsite.toLocaleString()} passengers on site` +
      (crowd.bottleneckPlatformIds.length > 0
        ? ` and congestion reported on platform${crowd.bottleneckPlatformIds.length > 1 ? "s" : ""} ` +
          crowd.bottleneckPlatformIds.join(", ")
        : "") +
      `.`,
    );

    // Route sentence
    if (route.impactedTrainCount > 0) {
      sentences.push(
        `${route.impactedTrainCount} train service${route.impactedTrainCount > 1 ? "s are" : " is"} ` +
        `affected with a cumulative delay of ${route.totalDelayMinutes} minutes` +
        (route.suggestedReroute ? `; a reroute via ${route.suggestedReroute} has been identified` : "") +
        `.`,
      );
    } else {
      sentences.push(`No train services are currently disrupted.`);
    }

    return sentences.join(" ");
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Section 2 — Priority Assessment
  // ══════════════════════════════════════════════════════════════════════════

  private buildPriorityAssessment(
    input: AuthorityCommunicationInput,
    engineResult: ReturnType<PriorityEngine["evaluate"]>,
    normalisedInputs: { safetyRisk: number; crowdRisk: number; routeImpact: number; resourceStress: number },
  ): PriorityAssessment {
    const { required: requiresEmergencyEscalation } = computeEscalation(
      input.safety,
      input.route,
      input.resources,
    );

    return {
      level:  engineResult.level,
      score:  engineResult.score,
      scoreBreakdown: {
        safetyContribution:   engineResult.breakdown.safetyContribution,
        crowdContribution:    engineResult.breakdown.crowdContribution,
        routeContribution:    engineResult.breakdown.routeContribution,
        resourceContribution: engineResult.breakdown.resourceContribution,
      },
      normalisedInputs,
      rationale:                  engineResult.rationale,
      requiresEmergencyEscalation,
    };
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Section 3 — Recommended Actions
  // ══════════════════════════════════════════════════════════════════════════

  private buildRecommendedActions(
    input: AuthorityCommunicationInput,
    priorityLevel: ReturnType<PriorityEngine["evaluate"]>["level"],
  ): RecommendedActionsSection {
    const actions: ReportAction[] = [];
    const { safety, crowd, route, resources } = input;
    const availableMap = this.buildAvailabilityMap(resources.availableResources);

    // ── Safety actions ────────────────────────────────────────────────────────

    if (safety.evacuationRequired) {
      actions.push(this.makeAction({
        code: "INITIATE_EVACUATION",
        instruction: `Initiate immediate controlled evacuation of all affected platforms. ` +
          `${safety.affectedPassengerCount} passengers are at risk. ` +
          `Direct passengers to designated assembly points calmly.`,
        category: "EVACUATION",
        urgency: "IMMEDIATE",
        assignedTo: "Station Manager + Security Team",
        required: ["SECURITY_PERSONNEL", "CROWD_MANAGEMENT"],
        available: availableMap,
      }));
    }

    if (safety.riskLevel === "HIGH" || safety.riskLevel === "CRITICAL") {
      actions.push(this.makeAction({
        code: "ESTABLISH_SECURITY_CORDON",
        instruction: `Establish a security cordon around the incident zone immediately. ` +
          `Prevent passenger re-entry until the area is declared safe.` +
          (safety.hazards.length > 0
            ? ` Active hazards: ${safety.hazards.map((h) => h.code).join(", ")}.`
            : ""),
        category: "SECURITY",
        urgency: "IMMEDIATE",
        assignedTo: "Security Team",
        required: ["SECURITY_PERSONNEL"],
        available: availableMap,
      }));
    }

    if (safety.hazards.some((h) => h.confidence >= 0.7)) {
      actions.push(this.makeAction({
        code: "ESCALATE_TO_CONTROL_ROOM",
        instruction: `Immediately escalate high-confidence hazard detections to the central control room. ` +
          `Provide hazard codes: ${safety.hazards.filter((h) => h.confidence >= 0.7).map((h) => h.code).join(", ")}.`,
        category: "COORDINATION",
        urgency: "IMMEDIATE",
        assignedTo: "Operations Officer",
        required: [],
        available: availableMap,
      }));
    }

    // ── Crowd actions ─────────────────────────────────────────────────────────

    if (
      crowd.stationDensityLevel === "OVERCROWDED" ||
      crowd.bottleneckPlatformIds.length > 0
    ) {
      actions.push(this.makeAction({
        code: "ACTIVATE_CROWD_CONTROL",
        instruction: `Deploy crowd management to ` +
          (crowd.bottleneckPlatformIds.length > 0
            ? `platforms ${crowd.bottleneckPlatformIds.join(", ")}`
            : "all platforms") +
          `. Implement single-direction passenger flow. Current density: ` +
          `${crowd.stationDensityLevel} (${crowd.totalPassengersOnsite.toLocaleString()} passengers onsite).`,
        category: "CROWD_CONTROL",
        urgency: crowd.stationDensityLevel === "OVERCROWDED" ? "IMMEDIATE" : "WITHIN_5_MIN",
        assignedTo: "Station Manager",
        required: ["CROWD_MANAGEMENT"],
        available: availableMap,
      }));
    }

    // ── Route actions ─────────────────────────────────────────────────────────

    if (route.impactedTrainCount > 0) {
      actions.push(this.makeAction({
        code: "MANAGE_AFFECTED_SERVICES",
        instruction: `Co-ordinate service adjustments for ${route.impactedTrainCount} affected train(s). ` +
          (route.suggestedReroute
            ? `Implement suggested reroute: ${route.suggestedReroute}.`
            : "Issue hold orders and update display boards with revised ETAs."),
        category: "ROUTE_MANAGEMENT",
        urgency: "WITHIN_5_MIN",
        assignedTo: "Control Room",
        required: [],
        available: availableMap,
      }));
    }

    if (route.affectedTrains.some((t) => t.impact === "CANCELLED")) {
      actions.push(this.makeAction({
        code: "COORDINATE_PASSENGER_REBOOKING",
        instruction: `Open rebooking assistance for passengers on cancelled services. ` +
          `Deploy help desk staff to affected platforms.`,
        category: "COMMUNICATION",
        urgency: "WITHIN_15_MIN",
        assignedTo: "Operations Officer",
        required: [],
        available: availableMap,
      }));
    }

    // ── Resource actions ──────────────────────────────────────────────────────

    if (resources.resourceGaps.length > 0) {
      actions.push(this.makeAction({
        code: "REQUEST_RESOURCE_REINFORCEMENT",
        instruction: `Request immediate reinforcement for resource gaps: ` +
          `${resources.resourceGaps.join(", ")}. ` +
          (resources.nearbyStations.length > 0
            ? `Contact nearby stations: ${resources.nearbyStations.join(", ")}.`
            : "Escalate to regional command — no nearby stations identified."),
        category: "COORDINATION",
        urgency: "WITHIN_5_MIN",
        assignedTo: "Operations Officer",
        required: [],
        available: availableMap,
      }));
    }

    // ── Priority escalation ────────────────────────────────────────────────────

    if (priorityLevel === "CRITICAL") {
      actions.push(this.makeAction({
        code: "NOTIFY_REGIONAL_COMMAND",
        instruction: `Notify regional operations command of this CRITICAL incident. ` +
          `Provide a status update every 5 minutes until the incident is resolved.`,
        category: "COORDINATION",
        urgency: "IMMEDIATE",
        assignedTo: "Operations Officer",
        required: [],
        available: availableMap,
      }));
    }

    // ── Always: incident log ───────────────────────────────────────────────────

    actions.push(this.makeAction({
      code: "LOG_INCIDENT",
      instruction: `Ensure this incident and all agent outputs are formally logged in the RailSathi system.`,
      category: "COORDINATION",
      urgency: "WITHIN_15_MIN",
      assignedTo: "Operations Officer",
      required: [],
      available: availableMap,
    }));

    // ── Sort and split ────────────────────────────────────────────────────────

    const urgencyOrder: Record<ReportActionUrgency, number> = {
      IMMEDIATE:      0,
      WITHIN_5_MIN:   1,
      WITHIN_15_MIN:  2,
      WHEN_AVAILABLE: 3,
    };

    const sorted = [...actions].sort(
      (a, b) => urgencyOrder[a.urgency] - urgencyOrder[b.urgency],
    );

    return {
      totalActions:     sorted.length,
      actions:          sorted,
      immediateActions: sorted.filter((a) => a.urgency === "IMMEDIATE"),
      deferredActions:  sorted.filter((a) => a.resourceBlockers.length > 0 && !a.feasible),
    };
  }

  private makeAction(params: {
    code: string;
    instruction: string;
    category: ReportActionCategory;
    urgency: ReportActionUrgency;
    assignedTo: string;
    required: ResourceType[];
    available: Map<ResourceType, number>;
  }): ReportAction {
    const resourceBlockers = params.required.filter(
      (rt) => (params.available.get(rt) ?? 0) < 1,
    );
    return {
      actionCode:       params.code,
      instruction:      params.instruction,
      category:         params.category,
      urgency:          params.urgency,
      assignedTo:       params.assignedTo,
      feasible:         resourceBlockers.length === 0,
      resourceBlockers,
    };
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Section 4 — Resource Requirements
  // ══════════════════════════════════════════════════════════════════════════

  private buildResourceRequirements(
    input: AuthorityCommunicationInput,
    priorityLevel: ReturnType<PriorityEngine["evaluate"]>["level"],
  ): ResourceRequirementsSection {
    const { resources, crowd, safety } = input;
    const availableMap = this.buildAvailabilityMap(resources.availableResources);
    const responseTimeMap = this.buildResponseTimeMap(resources.availableResources);

    // Scale demand based on priority and crowd
    const demandMultiplier =
      priorityLevel === "CRITICAL" ? 2 :
      priorityLevel === "HIGH"     ? 1.5 :
      priorityLevel === "MEDIUM"   ? 1 : 0.5;

    const crowdMultiplier =
      crowd.stationDensityLevel === "OVERCROWDED" ? 1.5 :
      crowd.stationDensityLevel === "DENSE"       ? 1.2 : 1;

    const ALL_RESOURCE_TYPES: ResourceType[] = [
      "SECURITY_PERSONNEL",
      "MEDICAL_TEAM",
      "MAINTENANCE_CREW",
      "CROWD_MANAGEMENT",
      "EMERGENCY_SERVICES",
      "ANNOUNCEMENT_SYSTEM",
    ];

    const requirementsList: ResourceRequirement[] = ALL_RESOURCE_TYPES.map((rt) => {
      const available  = availableMap.get(rt) ?? 0;
      const baseNeeded = BASE_RESOURCE_DEMAND[rt];

      // Scale up security/crowd/medical based on situation; others stay flat
      const scaled = ["SECURITY_PERSONNEL", "CROWD_MANAGEMENT", "MEDICAL_TEAM"].includes(rt)
        ? Math.ceil(baseNeeded * demandMultiplier * crowdMultiplier)
        : baseNeeded;

      // Override: evacuation forces higher minimums
      const required = safety.evacuationRequired && rt === "SECURITY_PERSONNEL"
        ? Math.max(scaled, 6)
        : scaled;

      const deficit     = Math.max(required - available, 0);
      const canExternal = resources.nearbyStations.length > 0;

      const status: ResourceRequirement["status"] =
        deficit === 0             ? "SUFFICIENT" :
        available > 0             ? "PARTIALLY_AVAILABLE" :
        canExternal               ? "EXTERNAL_REQUIRED" :
                                    "UNAVAILABLE";

      return {
        resourceType:                   rt,
        currentlyAvailable:             available,
        unitsRequired:                  required,
        deficit,
        canRequestFromNearby:           deficit > 0 && canExternal,
        estimatedResponseTimeMinutes:   responseTimeMap.get(rt) ?? 10,
        status,
      };
    });

    const criticalGaps = requirementsList
      .filter((r) => r.status === "UNAVAILABLE")
      .map((r) => r.resourceType);

    return {
      resources:              requirementsList,
      criticalGaps,
      nearbyStationSupport:   resources.nearbyStations,
      hasUnresolvableGaps:    criticalGaps.length > 0 && resources.nearbyStations.length === 0,
    };
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Section 5 — Expected Impact
  // ══════════════════════════════════════════════════════════════════════════

  private buildExpectedImpact(
    input: AuthorityCommunicationInput,
    priorityLevel: ReturnType<PriorityEngine["evaluate"]>["level"],
    resourceReqs: ResourceRequirementsSection,
  ): ExpectedImpactSection {
    const { safety, crowd, route } = input;

    const overallSeverity = this.deriveSeverity(priorityLevel, safety.evacuationRequired);

    const trainImpacts: TrainImpactDetail[] = route.affectedTrains.map((t) => ({
      trainNumber:            t.trainNumber,
      impact:                 humaniseImpact(t.impact),
      estimatedDelayMinutes:  t.estimatedDelay,
      alternativeAvailable:   t.alternativeRouteAvailable,
    }));

    const estimatedPassengersAffected =
      safety.affectedPassengerCount > 0
        ? safety.affectedPassengerCount
        : Math.round(crowd.totalPassengersOnsite * this.impactFraction(priorityLevel));

    // Use shared formula — same as dashboard and mock response
    const estimatedResolutionMinutes = computeEstimatedResolutionMinutes(
      safety,
      route,
      input.resources,
    );

    const impactNarrative = this.buildImpactNarrative(
      overallSeverity,
      estimatedPassengersAffected,
      route,
      safety,
      crowd,
      estimatedResolutionMinutes,
    );

    return {
      overallSeverity,
      estimatedPassengersAffected,
      bottleneckPlatforms:          crowd.bottleneckPlatformIds,
      trainImpacts,
      suggestedReroute:             route.suggestedReroute,
      estimatedResolutionMinutes,
      impactNarrative,
    };
  }

  private deriveSeverity(
    level: ReturnType<PriorityEngine["evaluate"]>["level"],
    evacuationRequired: boolean,
  ): ServiceImpactSeverity {
    if (evacuationRequired || level === "CRITICAL") return "CATASTROPHIC";
    if (level === "HIGH")   return "SEVERE";
    if (level === "MEDIUM") return "MODERATE";
    return "MINOR";
  }

  private impactFraction(
    level: ReturnType<PriorityEngine["evaluate"]>["level"],
  ): number {
    return level === "CRITICAL" ? 0.9 : level === "HIGH" ? 0.6 : level === "MEDIUM" ? 0.35 : 0.1;
  }

  private buildImpactNarrative(
    severity: ServiceImpactSeverity,
    affected: number,
    route: RouteAgentOutput,
    safety: SafetyAgentOutput,
    crowd: CrowdAgentOutput,
    resolutionMins: number,
  ): string {
    const parts: string[] = [
      `The incident is assessed as ${severity.toLowerCase()} severity.`,
    ];

    if (affected > 0) {
      parts.push(
        `Approximately ${affected.toLocaleString()} passenger${affected !== 1 ? "s" : ""} ` +
        `are directly or indirectly affected.`,
      );
    }

    if (route.impactedTrainCount > 0) {
      parts.push(
        `${route.impactedTrainCount} train service${route.impactedTrainCount > 1 ? "s are" : " is"} ` +
        `impacted with a total delay load of ${route.totalDelayMinutes} minutes.`,
      );
    }

    if (crowd.stationDensityLevel === "OVERCROWDED" || crowd.stationDensityLevel === "DENSE") {
      parts.push(
        `Station crowd levels are ${crowd.stationDensityLevel.toLowerCase()}, ` +
        `presenting an elevated secondary risk that requires immediate management.`,
      );
    }

    if (safety.evacuationRequired) {
      parts.push(
        `An evacuation order is in effect — ` +
        `passenger flow and emergency access must be actively managed until the area is cleared.`,
      );
    }

    parts.push(
      `Operations are estimated to normalise within ${resolutionMins} minutes, ` +
      `subject to resource availability and incident progression.`,
    );

    return parts.join(" ");
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Normalisation helpers — delegate to shared incident-metrics module
  // ══════════════════════════════════════════════════════════════════════════

  private normaliseSafety(s: SafetyAgentOutput): number {
    return normaliseSafetyRisk(s);
  }

  private normaliseCrowd(c: CrowdAgentOutput): number {
    return normaliseCrowdRisk(c);
  }

  private normaliseRoute(r: RouteAgentOutput): number {
    return normaliseRouteImpact(r);
  }

  private normaliseResourceStress(r: ResourceAgentOutput): number {
    return normaliseResourceStress(r);
  }

  // ══════════════════════════════════════════════════════════════════════════
  // Utility helpers
  // ══════════════════════════════════════════════════════════════════════════

  private buildAvailabilityMap(
    resources: AvailableResource[],
  ): Map<ResourceType, number> {
    return new Map(
      resources.map((r) => [r.resourceType, r.availableUnits - r.deployedUnits]),
    );
  }

  private buildResponseTimeMap(
    resources: AvailableResource[],
  ): Map<ResourceType, number> {
    return new Map(resources.map((r) => [r.resourceType, r.responseTimeMinutes]));
  }
}

// ─── Module-level helpers ─────────────────────────────────────────────────────

function humaniseHazardCode(code: string): string {
  return code
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function humaniseImpact(impact: string): string {
  const map: Record<string, string> = {
    NONE:        "No impact",
    MINOR_DELAY: "Minor delay",
    MAJOR_DELAY: "Major delay",
    CANCELLED:   "Service cancelled",
    REROUTED:    "Service rerouted",
  };
  return map[impact] ?? impact;
}
