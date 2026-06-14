/**
 * GroqService — AI incident analysis using Groq (llama-3.1-8b-instant)
 * Drop-in replacement for Gemini. Same interface, same output shape.
 * Uses the OpenAI-compatible Groq API endpoint.
 */

import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { AppConfigService } from "../../../lib/config/config.service";
import type { SafetyAgentOutput, CrowdAgentOutput, RouteAgentOutput, ResourceAgentOutput } from "../types/agent-outputs.types";
import type { PassengerView } from "../types/passenger-view.types";
import type { AuthorityView } from "../types/authority-view.types";

const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "llama-3.1-8b-instant";

export interface GroqIncidentAnalysis {
  analysis: any;
  model: string;
  latencyMs: number;
  generatedAt: string;
  passengerView: PassengerView;
  authorityView: AuthorityView;
  isMockResponse?: true;
}

@Injectable()
export class GroqService {
  private readonly logger = new Logger(GroqService.name);

  constructor(private readonly config: AppConfigService) {}

  async analyzeIncident(input: {
    incidentId: string;
    safety: SafetyAgentOutput;
    crowd: CrowdAgentOutput;
    route: RouteAgentOutput;
    resources: ResourceAgentOutput;
  }): Promise<GroqIncidentAnalysis> {
    const apiKey = this.config.groqApiKey;
    const start = Date.now();

    if (!apiKey) {
      this.logger.warn("GROQ_API_KEY not set — returning mock analysis");
      return this.buildMock(input, 0);
    }

    const prompt = this.buildPrompt(input);

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(GROQ_ENDPOINT, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: MODEL,
            messages: [{ role: "user", content: prompt }],
            temperature: 0.2,
            max_tokens: 2048,
            response_format: { type: "json_object" },
          }),
          signal: AbortSignal.timeout(30000),
        });

        if (!res.ok) {
          const err = await res.text();
          throw new Error(`Groq API ${res.status}: ${err}`);
        }

        const body = await res.json();
        const text = body.choices?.[0]?.message?.content ?? "";
        const parsed = JSON.parse(text);
        const latencyMs = Date.now() - start;

        this.logger.log(`Groq analysis complete in ${latencyMs}ms`);

        const passengerView = this.buildPassengerView(parsed, input);
        const authorityView = this.buildAuthorityView(parsed, input, MODEL, false);

        return { analysis: parsed, model: MODEL, latencyMs, generatedAt: new Date().toISOString(), passengerView, authorityView };

      } catch (err) {
        this.logger.warn(`Groq attempt ${attempt} failed: ${(err as Error).message}`);
        if (attempt < 3) await new Promise(r => setTimeout(r, 1500 * attempt));
      }
    }

    this.logger.warn("Groq unreachable — returning mock analysis");
    return this.buildMock(input, Date.now() - start);
  }

  private buildPrompt(input: {
    incidentId: string;
    safety: SafetyAgentOutput;
    crowd: CrowdAgentOutput;
    route: RouteAgentOutput;
    resources: ResourceAgentOutput;
  }): string {
    const { safety, crowd, route, resources } = input;
    return `You are RailSathi AI, an intelligent Indian railway incident response system.

Analyse this real-time incident data and return a JSON object.

INCIDENT: ${input.incidentId}
SAFETY: Risk=${safety.riskLevel}, Evacuation=${safety.evacuationRequired}, Passengers at risk=${safety.affectedPassengerCount}, Hazards=${safety.hazards.map(h => h.code).join(",")}
CROWD: Density=${crowd.stationDensityLevel}, Onsite=${crowd.totalPassengersOnsite}, Bottlenecks=${crowd.bottleneckPlatformIds.join(",")}
ROUTE: Trains affected=${route.impactedTrainCount}, Total delay=${route.totalDelayMinutes}min, Reroute=${route.suggestedReroute ?? "none"}
RESOURCES: Gaps=${resources.resourceGaps.join(",") || "none"}, Nearby=${resources.nearbyStations.join(",")}

Return ONLY this JSON (no markdown, no explanation):
{
  "incidentHeadline": "one-line headline",
  "priorityLevel": "LOW|MEDIUM|HIGH|CRITICAL",
  "situationNarrative": "2-3 sentence narrative for authority",
  "passengerAdvisory": "official Indian Railways passenger notification under 200 words with sections: ATTENTION PASSENGERS / CURRENT SITUATION / AFFECTED SERVICES / PASSENGER INSTRUCTIONS / ALTERNATIVE ARRANGEMENTS / closing line",
  "authorityAdvisory": "professional control room briefing under 300 words with sections: INCIDENT SUMMARY / OPERATIONAL IMPACT / RESOURCE STATUS / IMMEDIATE RECOMMENDATIONS / ESCALATION REQUIREMENTS",
  "actionPlan": [{"actionCode":"string","description":"string","assignedTo":"string","urgency":"IMMEDIATE|WITHIN_5_MIN|WITHIN_15_MIN|WITHIN_30_MIN|AS_NEEDED"}],
  "resourceRecommendations": [{"resourceType":"string","unitCount":1,"deployTo":"string","urgency":"IMMEDIATE|WITHIN_5_MIN|WITHIN_15_MIN|WITHIN_30_MIN|AS_NEEDED","reason":"string"}],
  "escalationDecision": {"required":false,"level":"NONE|STATION|DIVISION|EMERGENCY_SERVICES","reason":"string","notifyParties":[]},
  "estimatedResolutionMinutes": 60,
  "confidenceScore": 0.88,
  "incidentTimeline": [{"time":"ISO-8601","event":"string","source":"SAFETY_AGENT|CROWD_AGENT|ROUTE_AGENT|RESOURCE_AGENT|COMMAND_AI"}]
}`;
  }

  private buildMock(input: { incidentId: string; safety: SafetyAgentOutput; crowd: CrowdAgentOutput; route: RouteAgentOutput; resources: ResourceAgentOutput }, latencyMs: number): GroqIncidentAnalysis {
    const { safety, crowd, route, resources } = input;
    const priority = safety.riskLevel === "CRITICAL" ? "CRITICAL" : safety.riskLevel === "HIGH" ? "HIGH" : safety.riskLevel === "MODERATE" ? "MEDIUM" : "LOW";

    const analysis = {
      incidentHeadline: `${safety.riskLevel} Risk — ${safety.hazards[0]?.code ?? "Incident"} at station`,
      priorityLevel: priority,
      situationNarrative: `A ${safety.riskLevel.toLowerCase()} risk incident has been detected. Station density is ${crowd.stationDensityLevel.toLowerCase()} with ${crowd.totalPassengersOnsite.toLocaleString()} passengers onsite. ${route.impactedTrainCount} train service(s) are affected with ${route.totalDelayMinutes} minutes total delay.`,
      passengerAdvisory: `📢 ATTENTION PASSENGERS\n\nCURRENT SITUATION: There is a service disruption at the station. Please remain calm.\n\nAFFECTED SERVICES: ${route.affectedTrains.length > 0 ? route.affectedTrains.map(t => `Train ${t.trainNumber} (${t.estimatedDelay} min delay)`).join(", ") : "Service updates in progress"}\n\nPASSENGER INSTRUCTIONS: Please follow staff instructions. Avoid congested platforms.\n\nALTERNATIVE ARRANGEMENTS: ${route.suggestedReroute ?? "Alternative arrangements are being organised."}\n\nWe regret the inconvenience caused. Thank you for your patience. — Indian Railways`,
      authorityAdvisory: `INCIDENT SUMMARY: ${input.incidentId} | Risk: ${safety.riskLevel} | Priority: ${priority} | Status: ACTIVE\n\nOPERATIONAL IMPACT: ${route.impactedTrainCount} trains affected, ${route.totalDelayMinutes} min total delay\n\nRESOURCE STATUS: Gaps: ${resources.resourceGaps.join(", ") || "none"}\n\nIMMEDIATE RECOMMENDATIONS:\n1. Deploy staff to platform entry gates\n2. Activate PA announcement system\n3. Monitor crowd density continuously\n\nESCALATION REQUIREMENTS: ${safety.riskLevel === "CRITICAL" ? "Emergency services required" : "Station-level response sufficient"}\n\nConfidence: HIGH | Priority: ${priority} | Status: ACTIVE`,
      actionPlan: [
        { actionCode: "ACTIVATE_INCIDENT_PROTOCOL", description: "Activate station incident response protocol immediately", assignedTo: "STATION_MANAGER", urgency: "IMMEDIATE" },
        { actionCode: "DEPLOY_CROWD_MANAGEMENT", description: `Deploy staff to ${crowd.bottleneckPlatformIds.join(", ") || "all platforms"}`, assignedTo: "SECURITY_TEAM", urgency: safety.riskLevel === "CRITICAL" ? "IMMEDIATE" : "WITHIN_5_MIN" },
        { actionCode: "NOTIFY_CONTROL_ROOM", description: "Escalate to divisional control room", assignedTo: "OPERATIONS_OFFICER", urgency: "WITHIN_5_MIN" },
        { actionCode: "UPDATE_PASSENGER_DISPLAYS", description: "Update all display boards with service disruption notice", assignedTo: "STATION_MANAGER", urgency: "WITHIN_5_MIN" },
        { actionCode: "ENABLE_EMERGENCY_ANNOUNCEMENTS", description: "Broadcast PA announcements on all platforms", assignedTo: "STATION_MANAGER", urgency: "WITHIN_15_MIN" },
        { actionCode: "LOG_INCIDENT_RECORD", description: "Log incident in RailSathi system with all agent outputs", assignedTo: "OPERATIONS_OFFICER", urgency: "WITHIN_15_MIN" },
      ],
      resourceRecommendations: [
        { resourceType: "SECURITY_PERSONNEL", unitCount: 4, deployTo: crowd.bottleneckPlatformIds[0] ?? "Platform 1", urgency: "IMMEDIATE", reason: `Station at ${crowd.stationDensityLevel} density` },
        ...(resources.resourceGaps.includes("MEDICAL_TEAM") ? [{ resourceType: "MEDICAL_TEAM", unitCount: 2, deployTo: "Station concourse", urgency: "WITHIN_5_MIN" as const, reason: "Medical team gap identified" }] : []),
      ],
      escalationDecision: {
        required: safety.riskLevel === "CRITICAL" || safety.evacuationRequired,
        level: safety.riskLevel === "CRITICAL" ? "EMERGENCY_SERVICES" : safety.riskLevel === "HIGH" ? "DIVISION" : "STATION",
        reason: safety.evacuationRequired ? "Evacuation required" : `${safety.riskLevel} risk incident`,
        notifyParties: safety.riskLevel === "CRITICAL" ? ["Division Control Centre", "RPF", "Emergency Services"] : ["Station Master", "Duty Officer"],
      },
      estimatedResolutionMinutes: safety.riskLevel === "CRITICAL" ? 180 : safety.riskLevel === "HIGH" ? 90 : 45,
      confidenceScore: 0.82,
      incidentTimeline: [
        { time: safety.assessedAt, event: `Safety Agent: ${safety.riskLevel} risk detected`, source: "SAFETY_AGENT" },
        { time: crowd.assessedAt, event: `Crowd Agent: ${crowd.stationDensityLevel} density at station`, source: "CROWD_AGENT" },
        { time: route.assessedAt, event: `Route Agent: ${route.impactedTrainCount} trains affected`, source: "ROUTE_AGENT" },
        { time: new Date().toISOString(), event: "Response Agent: Action plan generated", source: "COMMAND_AI" },
      ],
    };

    return {
      analysis,
      model: `${MODEL}-mock`,
      latencyMs,
      generatedAt: new Date().toISOString(),
      passengerView: this.buildPassengerView(analysis, input),
      authorityView: this.buildAuthorityView(analysis, input, `${MODEL}-mock`, true),
      isMockResponse: true,
    };
  }

  private buildPassengerView(analysis: any, input: { incidentId: string; safety: SafetyAgentOutput; crowd: CrowdAgentOutput; route: RouteAgentOutput; resources: ResourceAgentOutput }): PassengerView {
    const { route, safety, resources } = input;
    const now = new Date();
    const resolutionMins = analysis.estimatedResolutionMinutes ?? 60;

    const severity: PassengerView["severity"] =
      safety.evacuationRequired ? "EMERGENCY" :
      analysis.priorityLevel === "CRITICAL" ? "MAJOR_DISRUPTION" :
      analysis.priorityLevel === "HIGH" ? "DISRUPTION" : "NORMAL";

    const affectedServices = route.affectedTrains.map(t => ({
      trainNumber: t.trainNumber,
      impact: t.impact === "CANCELLED" ? "CANCELLED" as const : t.estimatedDelay > 0 ? "DELAYED" as const : "ON_TIME" as const,
      delayMinutes: t.estimatedDelay,
      alternativeAvailable: t.alternativeRouteAvailable,
      alternativeDetails: t.alternativeRouteAvailable ? (route.suggestedReroute ?? "Alternative platform available") : null,
    }));

    return {
      incidentId: input.incidentId,
      generatedAt: new Date().toISOString(),
      headline: analysis.incidentHeadline,
      currentSituation: analysis.situationNarrative.split(".")[0] + ".",
      severity,
      affectedServices,
      affectedServiceCount: affectedServices.length,
      estimatedResolutionMinutes: resolutionMins,
      estimatedNormalServiceAt: new Date(now.getTime() + resolutionMins * 60000).toISOString(),
      instructions: [
        "Please remain calm and follow staff instructions.",
        ...(safety.evacuationRequired ? ["Move to the nearest exit immediately. Do not use platform lifts."] : []),
        ...(input.crowd.bottleneckPlatformIds.length > 0 ? [`Avoid platform(s): ${input.crowd.bottleneckPlatformIds.join(", ")}.`] : []),
        ...(route.suggestedReroute ? [`Alternative route: ${route.suggestedReroute}`] : []),
        "Monitor display boards for live updates.",
      ],
      safetyAlert: safety.evacuationRequired ? "⚠️ EVACUATION IN PROGRESS — Please follow staff instructions and move to designated exits immediately." : null,
      platformGuidance: input.crowd.platforms.map(p => ({
        platformId: p.platformId,
        platformName: p.platformName,
        status: p.occupancyPercent >= 90 ? "AVOID" as const : p.occupancyPercent >= 70 ? "CONGESTED" as const : "OPEN" as const,
        advice: p.occupancyPercent >= 90 ? "Extremely congested — please use an alternative platform." : p.occupancyPercent >= 70 ? "Moderately busy — follow staff directions." : "Platform is clear.",
      })),
      reroutingAdvice: route.suggestedReroute ?? null,
      supportAvailable: [
        "Station staff are available on all platforms.",
        ...(resources.availableResources.some(r => r.resourceType === "MEDICAL_TEAM" && r.availableUnits > 0) ? ["A medical team is on site."] : []),
        "The help desk is open for assistance.",
      ],
      contactPoints: [{ label: "Help Desk", detail: "Platform 1 — Concourse" }, { label: "Station Master", detail: "Control Room" }],
      nextUpdateExpectedAt: new Date(now.getTime() + 15 * 60000).toISOString(),
      broadcastMessage: analysis.passengerAdvisory,
    };
  }

  private buildAuthorityView(analysis: any, input: { incidentId: string; safety: SafetyAgentOutput; crowd: CrowdAgentOutput; route: RouteAgentOutput; resources: ResourceAgentOutput }, model: string, isMock: boolean): AuthorityView {
    const { safety, crowd, route, resources } = input;
    const now = new Date();
    const resolutionMins = analysis.estimatedResolutionMinutes ?? 60;
    const priority: AuthorityView["priorityLevel"] = analysis.priorityLevel ?? "MEDIUM";
    const responseLevel: AuthorityView["responseLevel"] = priority === "CRITICAL" ? "L4" : priority === "HIGH" ? "L3" : priority === "MEDIUM" ? "L2" : "L1";

    return {
      incidentId: input.incidentId,
      generatedAt: new Date().toISOString(),
      incidentHeadline: analysis.incidentHeadline,
      priorityLevel: priority,
      responseLevel,
      incidentStatus: "ACTIVE",
      situationNarrative: analysis.situationNarrative,
      riskSummary: {
        safetyRiskLevel: safety.riskLevel === "MODERATE" ? "MODERATE" : safety.riskLevel as any,
        evacuationRequired: safety.evacuationRequired,
        affectedPassengerCount: safety.affectedPassengerCount,
        activeHazardCodes: safety.hazards.map(h => h.code),
        avgHazardConfidence: safety.hazards.length > 0 ? safety.hazards.reduce((s, h) => s + h.confidence, 0) / safety.hazards.length : 0,
      },
      crowdIntelligence: {
        stationDensityLevel: crowd.stationDensityLevel as any,
        totalPassengersOnsite: crowd.totalPassengersOnsite,
        bottleneckPlatformIds: crowd.bottleneckPlatformIds,
      },
      routeIntelligence: {
        impactedTrainCount: route.impactedTrainCount,
        totalDelayMinutes: route.totalDelayMinutes,
        suggestedReroute: route.suggestedReroute,
        trainServicesWithAlternatives: route.affectedTrains.filter(t => t.alternativeRouteAvailable).length,
        cancelledServices: route.affectedTrains.filter(t => t.impact === "CANCELLED").length,
      },
      actionPlan: analysis.actionPlan ?? [],
      resourceRecommendations: analysis.resourceRecommendations ?? [],
      escalationDecision: analysis.escalationDecision ?? { required: false, level: "NONE", reason: "", notifyParties: [] },
      estimatedResolutionMinutes: resolutionMins,
      resolutionBreakdown: {
        incidentTypeBase: 30,
        riskLevelAdder: priority === "CRITICAL" ? 60 : priority === "HIGH" ? 30 : 10,
        trainDelayContribution: Math.min(route.totalDelayMinutes, 60),
        resourceGapPenalty: resources.resourceGaps.length * 10,
        passengerCountPenalty: safety.affectedPassengerCount > 1000 ? 15 : 0,
        evacuationPenalty: safety.evacuationRequired ? 30 : 0,
      },
      nextReviewTime: new Date(now.getTime() + 15 * 60000).toISOString(),
      affectedZones: [...crowd.bottleneckPlatformIds, ...route.affectedTrains.map(t => `Train ${t.trainNumber}`)],
      confidenceScore: analysis.confidenceScore ?? 0.8,
      confidenceBreakdown: {
        hazardConfidence: safety.hazards.length > 0 ? safety.hazards[0].confidence : 0.7,
        resourceCompleteness: Math.max(0, 1 - resources.resourceGaps.length * 0.2),
        agentConsistency: 0.85,
        rerouteCertainty: route.suggestedReroute ? 0.9 : 0.6,
        passengerEstimateQuality: 0.8,
      },
      incidentTimeline: analysis.incidentTimeline ?? [],
      authorityAdvisory: analysis.authorityAdvisory,
      model,
      ...(isMock ? { isMockResponse: true as const } : {}),
    };
  }
}
