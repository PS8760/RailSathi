/**
 * IncidentAnalysisListener
 *
 * Listens for IncidentCreatedEvent and automatically triggers the
 * Response Agent (Gemini) analysis pipeline.
 *
 * This is the entry point where the Response Agent becomes the
 * communication bridge: it receives raw incident data → runs all four
 * specialist agents → splits output into passengerView + authorityView →
 * emits IncidentAnalysisReadyEvent → broker fans it out to all clients.
 *
 * Why async analysis instead of blocking the POST /incidents response?
 *   - Gemini calls take 1-30 seconds
 *   - The incident creation should return immediately (HTTP 201)
 *   - Analysis results are pushed to clients as soon as they're ready
 *   - This is the classic CQRS write-side / event-side separation
 */

import { Injectable, Logger } from "@nestjs/common";
import { EventEmitter2, OnEvent } from "@nestjs/event-emitter";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../lib/database/prisma.service";
import { GeminiService } from "../../agents/response/gemini/gemini.service";
import {
  INCIDENT_CREATED,
  INCIDENT_ANALYSIS_READY,
  IncidentCreatedEvent,
  IncidentAnalysisReadyEvent,
} from "./incident.events";

/** Synthetic agent inputs assembled from the incident record. */
function buildAgentInputsFromIncident(incidentId: string, now: string) {
  // In a real system these would come from actual sensor/agent APIs.
  // For the hackathon these are reasonable defaults that produce a realistic analysis.
  return {
    incidentId,
    safety: {
      incidentId,
      riskLevel: "HIGH" as const,
      hazards: [{ code: "SIGNAL_FAILURE", description: "Signal failure detected", confidence: 0.92 }],
      evacuationRequired: false,
      affectedPassengerCount: 1200,
      assessedAt: now,
    },
    crowd: {
      incidentId,
      platforms: [
        { platformId: "P3", platformName: "Platform 3", occupancyPercent: 92, densityLevel: "OVERCROWDED" as const, flowRate: "SLOW" as const },
        { platformId: "P5", platformName: "Platform 5", occupancyPercent: 28, densityLevel: "SPARSE"     as const, flowRate: "SMOOTH" as const },
      ],
      stationDensityLevel: "DENSE" as const,
      totalPassengersOnsite: 8500,
      bottleneckPlatformIds: ["P3"],
      assessedAt: now,
    },
    route: {
      incidentId,
      affectedTrains: [
        { trainNumber: "12951", scheduledDeparture: now, estimatedDelay: 90, impact: "MAJOR_DELAY" as const, alternativeRouteAvailable: true },
      ],
      suggestedReroute: "Divert via Platform 5 using Loop Line",
      impactedTrainCount: 3,
      totalDelayMinutes: 270,
      assessedAt: now,
    },
    resources: {
      incidentId,
      availableResources: [
        { resourceType: "SECURITY_PERSONNEL" as const, availableUnits: 12, deployedUnits: 4, responseTimeMinutes: 5 },
        { resourceType: "MEDICAL_TEAM"       as const, availableUnits: 0,  deployedUnits: 0, responseTimeMinutes: 10 },
      ],
      resourceGaps: ["MEDICAL_TEAM" as const],
      nearbyStations: ["Dadar", "Bandra"],
      assessedAt: now,
    },
  };
}

@Injectable()
export class IncidentAnalysisListener {
  private readonly logger = new Logger(IncidentAnalysisListener.name);

  constructor(
    private readonly geminiService: GeminiService,
    private readonly prisma: PrismaService,
    private readonly emitter: EventEmitter2,
  ) {}

  @OnEvent(INCIDENT_CREATED, { async: true })
  async handleIncidentCreated(event: IncidentCreatedEvent): Promise<void> {
    this.logger.log(`Running analysis for incident ${event.incidentId} (${event.incidentType})`);

    try {
      const now   = new Date().toISOString();
      const input = buildAgentInputsFromIncident(event.incidentId, now);

      const result = await this.geminiService.analyzeIncident(input);

      // Persist analysis to AgentAnalysis table for audit trail
      await this.prisma.agentAnalysis.create({
        data: {
          incidentId:     event.incidentId,
          agentName:      result.isMockResponse ? "RESPONSE_AI_MOCK" : "RESPONSE_AI",
          confidenceScore: result.authorityView.confidenceScore,
          output:         result as unknown as Prisma.InputJsonValue,
        },
      }).catch((err) => {
        // Non-fatal — analysis proceeds even if persistence fails
        this.logger.warn(`Failed to persist analysis for ${event.incidentId}: ${err.message}`);
      });

      // Fan out to all SSE subscribers via the broker
      this.emitter.emit(
        INCIDENT_ANALYSIS_READY,
        new IncidentAnalysisReadyEvent(
          event.incidentId,
          result.passengerView,
          result.authorityView,
          result.generatedAt,
          result.isMockResponse === true,
        ),
      );

      this.logger.log(
        `Analysis complete for incident ${event.incidentId} ` +
        `in ${result.latencyMs}ms (mock=${result.isMockResponse ?? false})`,
      );
    } catch (err) {
      this.logger.error(
        `Analysis failed for incident ${event.incidentId}: ${(err as Error).message}`,
      );
      // Don't rethrow — the incident was created successfully; analysis failure is non-fatal
    }
  }
}
