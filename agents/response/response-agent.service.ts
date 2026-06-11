import { Injectable, BadRequestException } from "@nestjs/common";

import { PriorityEngine } from "./priority-engine";
import {
  normaliseSafetyRisk,
  normaliseCrowdRisk,
  normaliseRouteImpact,
  normaliseResourceStress,
} from "./incident-metrics";
import {
  ActionRecommendationEngine,
  type ActionRecommendationInput,
  type ActionRecommendationResult,
} from "./action-recommendation/action-recommendation-engine";
import {
  PassengerCommunicationGenerator,
  type PassengerCommunicationInput,
  type PassengerCommunicationOutput,
} from "./passenger-communication/passenger-communication-generator";
import {
  AuthorityCommunicationGenerator,
} from "./authority-communication/authority-communication-generator";
import { GeminiService } from "./gemini/gemini.service";
import type { GeminiIncidentAnalysis } from "./gemini/gemini-response.types";
import type { EmergencyResponseReport } from "./authority-communication/authority-report.types";
import type { ResponseAgentRequestSchema } from "./dto/response-agent.dto";
import type {
  SafetyAgentOutput,
  CrowdAgentOutput,
  RouteAgentOutput,
  ResourceAgentOutput,
  ResourceType,
} from "./types/agent-outputs.types";
import type {
  IncidentContext,
  PriorityScoreBreakdown,
} from "./types/incident-context.types";
import type {
  AuthorityAction,
  AuthorityActionPlan,
  ActionUrgency,
  PassengerCommunicationPlan,
  PassengerMessage,
  ResourceDeploymentPlan,
  ResourceDeploymentOrder,
  ResponsePlan,
} from "./types/response-plan.types";

@Injectable()
export class ResponseAgentService {
  constructor(
    private readonly priorityEngine: PriorityEngine,
    private readonly actionRecommendationEngine: ActionRecommendationEngine,
    private readonly passengerCommunicationGenerator: PassengerCommunicationGenerator,
    private readonly authorityCommunicationGenerator: AuthorityCommunicationGenerator,
    private readonly geminiService: GeminiService,
  ) {}

  // ─── Public entry point ─────────────────────────────────────────────────────

  process(input: ResponseAgentRequestSchema): ResponsePlan {
    this.assertIncidentIdsMatch(input);

    const context = this.buildIncidentContext(input);
    const priorityScore = this.calculatePriorityScore(context);
    const authorityActionPlan = this.buildAuthorityActionPlan(context, priorityScore);
    const passengerCommunication = this.buildPassengerCommunication(context, priorityScore);
    const resourceDeployment = this.buildResourceDeploymentPlan(context, priorityScore);

    return {
      incidentId: context.incidentId,
      generatedAt: new Date().toISOString(),
      priorityScore,
      authorityActionPlan,
      passengerCommunication,
      resourceDeployment,
    };
  }

  // ─── 1. Merge agent outputs → IncidentContext ────────────────────────────────

  // ─── Standalone: Action Recommendation ──────────────────────────────────────

  /**
   * Runs the Action Recommendation Engine independently of the full process flow.
   * Useful when callers already know the priority level and incident type and
   * only need a recommended actions list.
   */
  recommend(input: ActionRecommendationInput): ActionRecommendationResult {
    return this.actionRecommendationEngine.recommend(input);
  }

  // ─── Standalone: Passenger Communication ────────────────────────────────────

  /**
   * Generates a single broadcast-ready passenger message from incident
   * context without requiring the full agent output pipeline.
   */
  generateMessage(input: PassengerCommunicationInput): PassengerCommunicationOutput {
    return this.passengerCommunicationGenerator.generate(input);
  }

  // ─── Standalone: Authority Communication Report ──────────────────────────────

  /**
   * Compiles a complete structured emergency response report from all four
   * agent outputs. Returns the five-section JSON object intended for
   * duty officers, station managers, and external emergency services.
   */
  generateAuthorityReport(input: ResponseAgentRequestSchema): EmergencyResponseReport {
    this.assertIncidentIdsMatch(input);
    return this.authorityCommunicationGenerator.generate(input);
  }

  // ─── Standalone: Gemini AI Analysis ─────────────────────────────────────────

  /**
   * Send all four agent outputs to Gemini and return an AI-generated
   * incident analysis containing:
   *   - action plan
   *   - passenger advisory
   *   - authority advisory
   *   + metadata (model, latency, tokens)
   *
   * Propagates GeminiApiError / GeminiParseError / GeminiValidationError
   * as ServiceUnavailableException after retries are exhausted.
   */
  async analyzeWithGemini(input: ResponseAgentRequestSchema): Promise<GeminiIncidentAnalysis> {
    this.assertIncidentIdsMatch(input);
    return this.geminiService.analyzeIncident(input);
  }

  private buildIncidentContext(input: ResponseAgentRequestSchema): IncidentContext {
    return {
      incidentId: input.incidentId,
      mergedAt: new Date().toISOString(),
      safety: input.safety as SafetyAgentOutput,
      crowd: input.crowd as CrowdAgentOutput,
      route: input.route as RouteAgentOutput,
      resources: input.resources as ResourceAgentOutput,
    };
  }

  // ─── 2. Priority Score ───────────────────────────────────────────────────────

  /**
   * Converts raw agent outputs to normalised 0–100 risk signals, then delegates
   * all scoring and classification to PriorityEngine.
   *
   * Normalisation rules:
   *   safetyRisk     — riskLevel enum mapped to [0, 100]; evacuation forces 100
   *   crowdRisk      — stationDensityLevel mapped to [0, 100] + bottleneck bonus
   *   routeImpact    — blend of impacted train ratio and cumulative delay
   *   resourceStress — gap count relative to total resource types (max 6)
   */
  private calculatePriorityScore(ctx: IncidentContext): PriorityScoreBreakdown {
    const inputs = {
      safetyRisk:     this.normaliseSafetyRisk(ctx.safety),
      crowdRisk:      this.normaliseCrowdRisk(ctx.crowd),
      routeImpact:    this.normaliseRouteImpact(ctx.route),
      resourceStress: this.normaliseResourceStress(ctx.resources),
    };

    const engineResult = this.priorityEngine.evaluate(inputs);

    return { ...engineResult, inputs };
  }

  // Normalisation helpers — delegate to shared incident-metrics module

  private normaliseSafetyRisk(safety: SafetyAgentOutput): number {
    return normaliseSafetyRisk(safety);
  }

  private normaliseCrowdRisk(crowd: CrowdAgentOutput): number {
    return normaliseCrowdRisk(crowd);
  }

  private normaliseRouteImpact(route: RouteAgentOutput): number {
    return normaliseRouteImpact(route);
  }

  private normaliseResourceStress(resources: ResourceAgentOutput): number {
    return normaliseResourceStress(resources);
  }

  // ─── 3. Authority Action Plan ────────────────────────────────────────────────

  private buildAuthorityActionPlan(
    ctx: IncidentContext,
    priority: PriorityScoreBreakdown,
  ): AuthorityActionPlan {
    const actions: AuthorityAction[] = [];

    // Safety-driven actions
    if (ctx.safety.evacuationRequired) {
      actions.push({
        actionCode: "EVACUATE_AFFECTED_PLATFORMS",
        description: "Initiate controlled evacuation of affected platforms immediately.",
        owner: "STATION_MANAGER",
        urgency: "IMMEDIATE",
        notes: `Risk level: ${ctx.safety.riskLevel}. ${ctx.safety.affectedPassengerCount} passengers at risk.`,
      });
    }

    if (ctx.safety.riskLevel === "HIGH" || ctx.safety.riskLevel === "CRITICAL") {
      actions.push({
        actionCode: "DEPLOY_SECURITY_CORDON",
        description: "Establish security cordon around the incident zone.",
        owner: "SECURITY_TEAM",
        urgency: "IMMEDIATE",
        notes: `Hazards identified: ${ctx.safety.hazards.map((h) => h.code).join(", ") || "none"}.`,
      });
    }

    if (ctx.safety.hazards.some((h) => h.confidence >= 0.7)) {
      actions.push({
        actionCode: "NOTIFY_CONTROL_ROOM",
        description: "Escalate high-confidence hazard detections to the central control room.",
        owner: "OPERATIONS_OFFICER",
        urgency: "IMMEDIATE",
        notes: null,
      });
    }

    // Crowd-driven actions
    if (
      ctx.crowd.stationDensityLevel === "OVERCROWDED" ||
      ctx.crowd.bottleneckPlatformIds.length > 0
    ) {
      actions.push({
        actionCode: "ACTIVATE_CROWD_MANAGEMENT",
        description: `Deploy crowd management personnel to bottleneck platforms: ${
          ctx.crowd.bottleneckPlatformIds.join(", ") || "station-wide"
        }.`,
        owner: "STATION_MANAGER",
        urgency: this.crowdUrgency(ctx.crowd.stationDensityLevel),
        notes: `Station occupancy: ${ctx.crowd.totalPassengersOnsite} passengers onsite.`,
      });
    }

    // Route-driven actions
    if (ctx.route.suggestedReroute) {
      actions.push({
        actionCode: "IMPLEMENT_REROUTE",
        description: `Implement suggested reroute: ${ctx.route.suggestedReroute}`,
        owner: "CONTROL_ROOM",
        urgency: "WITHIN_5_MIN",
        notes: `${ctx.route.impactedTrainCount} train(s) affected.`,
      });
    }

    if (ctx.route.affectedTrains.some((t) => t.impact === "CANCELLED")) {
      actions.push({
        actionCode: "MANAGE_CANCELLED_TRAINS",
        description: "Coordinate passenger rebooking and platform clearance for cancelled trains.",
        owner: "OPERATIONS_OFFICER",
        urgency: "WITHIN_15_MIN",
        notes: null,
      });
    }

    // Resource gap escalation
    if (ctx.resources.resourceGaps.length > 0) {
      actions.push({
        actionCode: "REQUEST_RESOURCE_REINFORCEMENT",
        description: `Request additional resources for gaps: ${ctx.resources.resourceGaps.join(", ")}.`,
        owner: "OPERATIONS_OFFICER",
        urgency: "WITHIN_5_MIN",
        notes:
          ctx.resources.nearbyStations.length > 0
            ? `Nearby stations that may assist: ${ctx.resources.nearbyStations.join(", ")}.`
            : "No nearby stations identified — escalate to regional command.",
      });
    }

    // Always: log the incident
    actions.push({
      actionCode: "LOG_INCIDENT_RECORD",
      description:
        "Ensure incident is formally logged in the RailSathi system with all agent outputs.",
      owner: "OPERATIONS_OFFICER",
      urgency: "WITHIN_15_MIN",
      notes: null,
    });

    const escalate =
      ctx.safety.evacuationRequired ||
      priority.level === "CRITICAL" ||
      ctx.resources.resourceGaps.includes("EMERGENCY_SERVICES");

    return {
      incidentId: ctx.incidentId,
      generatedAt: new Date().toISOString(),
      actions: this.sortActionsByUrgency(actions),
      escalateToEmergencyServices: escalate,
      briefingSummary: this.buildBriefingSummary(ctx, priority, actions, escalate),
    };
  }

  private crowdUrgency(density: CrowdAgentOutput["stationDensityLevel"]): ActionUrgency {
    const map: Record<CrowdAgentOutput["stationDensityLevel"], ActionUrgency> = {
      SPARSE:      "WHEN_AVAILABLE",
      NORMAL:      "WHEN_AVAILABLE",
      DENSE:       "WITHIN_15_MIN",
      OVERCROWDED: "IMMEDIATE",
    };
    return map[density];
  }

  private buildBriefingSummary(
    ctx: IncidentContext,
    priority: PriorityScoreBreakdown,
    actions: AuthorityAction[],
    escalate: boolean,
  ): string {
    return (
      `[${priority.level}] Incident ${ctx.incidentId} — score ${priority.score}/100. ` +
      `Safety risk: ${ctx.safety.riskLevel}. ` +
      `${ctx.crowd.totalPassengersOnsite} passengers onsite (${ctx.crowd.stationDensityLevel}). ` +
      `${ctx.route.impactedTrainCount} train(s) affected. ` +
      `${actions.length} authority actions generated. ` +
      (escalate
        ? "EMERGENCY SERVICES ESCALATION REQUIRED."
        : "No emergency escalation needed.")
    );
  }

  private sortActionsByUrgency(actions: AuthorityAction[]): AuthorityAction[] {
    const order: Record<ActionUrgency, number> = {
      IMMEDIATE:       0,
      WITHIN_5_MIN:    1,
      WITHIN_15_MIN:   2,
      WHEN_AVAILABLE:  3,
    };
    return [...actions].sort((a, b) => order[a.urgency] - order[b.urgency]);
  }

  // ─── 4. Passenger Communication ─────────────────────────────────────────────

  private buildPassengerCommunication(
    ctx: IncidentContext,
    priority: PriorityScoreBreakdown,
  ): PassengerCommunicationPlan {
    const messages: PassengerMessage[] = [];
    const languages = ["en", "hi"]; // Hindi + English for Indian railways

    // Derive available support from context for the generator
    const availableSupport: import("./passenger-communication/message-templates").AvailableSupport[] = [
      "STAFF_ON_PLATFORM",
    ];
    if (ctx.resources.availableResources.some((r) => r.resourceType === "MEDICAL_TEAM" && r.availableUnits > r.deployedUnits))
      availableSupport.push("MEDICAL_TEAM_PRESENT");
    if (ctx.resources.availableResources.some((r) => r.resourceType === "SECURITY_PERSONNEL" && r.availableUnits > r.deployedUnits))
      availableSupport.push("SECURITY_DEPLOYED");
    if (ctx.route.suggestedReroute)
      availableSupport.push("ALTERNATE_ROUTE_AVAILABLE");

    // Map IncidentType from Prisma enum to IncidentCategory
    const incidentType = ctx.safety.riskLevel === "CRITICAL"
      ? "OTHER" as const
      : (ctx.route.affectedTrains.some((t) => t.impact === "CANCELLED") ? "DERAILMENT" as const : "DELAY" as const);

    const totalDelay = ctx.route.totalDelayMinutes > 0 ? ctx.route.totalDelayMinutes : null;

    // Station-wide PA for high-priority incidents
    if (priority.level === "CRITICAL" || priority.level === "HIGH") {
      const { message } = this.passengerCommunicationGenerator.generate({
        incidentType,
        location: ctx.safety.assessedAt ? "the station" : "the station",
        expectedDelayMinutes: totalDelay,
        availableSupport,
      });
      messages.push({
        channel: "PA_ANNOUNCEMENT",
        targetPlatformId: null,
        messageText: message,
        languages,
      });
    }

    // Display board update — always
    messages.push({
      channel: "DISPLAY_BOARD",
      targetPlatformId: null,
      messageText: this.buildDisplayBoardText(ctx),
      languages,
    });

    // Platform-specific PA for bottleneck platforms
    for (const platformId of ctx.crowd.bottleneckPlatformIds) {
      const { message } = this.passengerCommunicationGenerator.generate({
        incidentType: "DELAY",
        location: platformId,
        expectedDelayMinutes: null,
        availableSupport: ["STAFF_ON_PLATFORM"],
      });
      messages.push({
        channel: "PA_ANNOUNCEMENT",
        targetPlatformId: platformId,
        messageText: message,
        languages,
      });
    }

    // Mobile push if delay is significant (> 30 min)
    if (ctx.route.totalDelayMinutes > 30) {
      const maxDelay = Math.max(...ctx.route.affectedTrains.map((t) => t.estimatedDelay), 0);
      const { message } = this.passengerCommunicationGenerator.generate({
        incidentType,
        location: "your station",
        expectedDelayMinutes: maxDelay,
        availableSupport: ctx.route.suggestedReroute ? ["ALTERNATE_ROUTE_AVAILABLE"] : [],
      });
      messages.push({
        channel: "MOBILE_APP_PUSH",
        targetPlatformId: null,
        messageText: `⚠️ ${message}`,
        languages: ["en"],
      });
    }

    // SMS only for CRITICAL incidents
    if (priority.level === "CRITICAL") {
      const { message } = this.passengerCommunicationGenerator.generate({
        incidentType,
        location: "your station",
        expectedDelayMinutes: totalDelay,
        availableSupport,
      });
      messages.push({
        channel: "SMS_ALERT",
        targetPlatformId: null,
        messageText: `RailSathi Alert: ${message}`,
        languages: ["en"],
      });
    }

    return {
      incidentId: ctx.incidentId,
      generatedAt: new Date().toISOString(),
      messages,
      suppressPanicProtocol: ctx.safety.evacuationRequired,
    };
  }

  private buildDisplayBoardText(ctx: IncidentContext): string {
    if (ctx.route.affectedTrains.length === 0) {
      return "Service running normally. Thank you for your patience.";
    }
    return (
      `SERVICE DISRUPTION: ${ctx.route.impactedTrainCount} train(s) affected. ` +
      (ctx.route.suggestedReroute ? `Alternative: ${ctx.route.suggestedReroute}. ` : "") +
      `Follow staff instructions.`
    );
  }

  // ─── 5. Resource Deployment Plan ─────────────────────────────────────────────

  private buildResourceDeploymentPlan(
    ctx: IncidentContext,
    priority: PriorityScoreBreakdown,
  ): ResourceDeploymentPlan {
    const deployments: ResourceDeploymentOrder[] = [];
    const unresolvableGaps: ResourceType[] = [];
    const resourceMap = this.buildResourceMap(ctx.resources.availableResources);

    // Evacuation → prioritise security + medical
    if (ctx.safety.evacuationRequired) {
      deployments.push(
        this.buildDeployment({
          resourceType: "SECURITY_PERSONNEL",
          unitsRequired: 6,
          resourceMap,
          nearbyStations: ctx.resources.nearbyStations,
          location: "Incident zone + platform exits",
          urgency: "IMMEDIATE",
          instructions: "Form cordon, guide passenger flow to exits, prevent re-entry.",
        }),
      );
      deployments.push(
        this.buildDeployment({
          resourceType: "MEDICAL_TEAM",
          unitsRequired: 2,
          resourceMap,
          nearbyStations: ctx.resources.nearbyStations,
          location: "Assembly point / platform entrance",
          urgency: "IMMEDIATE",
          instructions: "Provide first-aid screening at assembly point.",
        }),
      );
    }

    // High crowd density → crowd management
    if (
      ctx.crowd.stationDensityLevel === "OVERCROWDED" ||
      ctx.crowd.stationDensityLevel === "DENSE"
    ) {
      deployments.push(
        this.buildDeployment({
          resourceType: "CROWD_MANAGEMENT",
          unitsRequired: ctx.crowd.bottleneckPlatformIds.length * 2 || 2,
          resourceMap,
          nearbyStations: ctx.resources.nearbyStations,
          location:
            ctx.crowd.bottleneckPlatformIds.length > 0
              ? ctx.crowd.bottleneckPlatformIds.join(", ")
              : "All platforms",
          urgency:
            ctx.crowd.stationDensityLevel === "OVERCROWDED" ? "IMMEDIATE" : "WITHIN_5_MIN",
          instructions: "Manage queues, prevent platform-edge crowding.",
        }),
      );
    }

    // Route disruption → ensure PA system is active
    if (ctx.route.impactedTrainCount > 0) {
      deployments.push(
        this.buildDeployment({
          resourceType: "ANNOUNCEMENT_SYSTEM",
          unitsRequired: 1,
          resourceMap,
          nearbyStations: ctx.resources.nearbyStations,
          location: "Station-wide PA control room",
          urgency: "WITHIN_5_MIN",
          instructions: "Broadcast approved passenger communication messages on loop.",
        }),
      );
    }

    // CRITICAL/HIGH → maintenance for track/signal hazards
    if (
      (priority.level === "CRITICAL" || priority.level === "HIGH") &&
      ctx.safety.hazards.some((h) => h.code.includes("SIGNAL") || h.code.includes("TRACK"))
    ) {
      deployments.push(
        this.buildDeployment({
          resourceType: "MAINTENANCE_CREW",
          unitsRequired: 3,
          resourceMap,
          nearbyStations: ctx.resources.nearbyStations,
          location: "Incident track / signal box",
          urgency: "WITHIN_5_MIN",
          instructions: "Assess and resolve track or signal fault. Report ETA to control room.",
        }),
      );
    }

    // Emergency services for CRITICAL or evacuation scenarios
    if (ctx.safety.evacuationRequired || priority.level === "CRITICAL") {
      deployments.push(
        this.buildDeployment({
          resourceType: "EMERGENCY_SERVICES",
          unitsRequired: 1,
          resourceMap,
          nearbyStations: ctx.resources.nearbyStations,
          location: "Station main entrance / designated access lane",
          urgency: "IMMEDIATE",
          instructions:
            "Coordinate with station manager on arrival. Access lane must be kept clear.",
        }),
      );
    }

    // Identify resource types that cannot be fulfilled anywhere
    for (const deployment of deployments) {
      if (
        deployment.requestFromNearbyStation &&
        ctx.resources.nearbyStations.length === 0
      ) {
        unresolvableGaps.push(deployment.resourceType as ResourceType);
      }
    }

    return {
      incidentId: ctx.incidentId,
      generatedAt: new Date().toISOString(),
      deployments,
      unresolvableGaps: [...new Set(unresolvableGaps)],
    };
  }

  private buildResourceMap(
    available: ResourceAgentOutput["availableResources"],
  ): Map<string, number> {
    return new Map(available.map((r) => [r.resourceType, r.availableUnits - r.deployedUnits]));
  }

  private buildDeployment(params: {
    resourceType: ResourceType;
    unitsRequired: number;
    resourceMap: Map<string, number>;
    nearbyStations: string[];
    location: string;
    urgency: ActionUrgency;
    instructions: string | null;
  }): ResourceDeploymentOrder {
    const locallyAvailable = params.resourceMap.get(params.resourceType) ?? 0;
    const needsExternal = locallyAvailable < params.unitsRequired;

    return {
      resourceType: params.resourceType,
      unitsRequired: params.unitsRequired,
      requestFromNearbyStation: needsExternal && params.nearbyStations.length > 0,
      deploymentLocation: params.location,
      urgency: params.urgency,
      instructions: params.instructions,
    };
  }

  // ─── Guard ───────────────────────────────────────────────────────────────────

  private assertIncidentIdsMatch(input: ResponseAgentRequestSchema): void {
    const ids = [
      input.safety.incidentId,
      input.crowd.incidentId,
      input.route.incidentId,
      input.resources.incidentId,
    ];
    const allMatch = ids.every((id) => id === input.incidentId);
    if (!allMatch) {
      throw new BadRequestException(
        `Incident ID mismatch across agent outputs. All agent outputs must reference incidentId "${input.incidentId}".`,
      );
    }
  }
}

// ─── Module-level utility — kept for ActionUrgency sort map ──────────────────
