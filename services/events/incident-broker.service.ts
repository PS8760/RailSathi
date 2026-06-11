/**
 * IncidentBrokerService
 *
 * The communication bridge between the Response Agent and all connected clients.
 *
 * Architecture:
 *   - Maintains two RxJS Subject<SseMessage> per incident (PASSENGER + AUTHORITY)
 *   - Listens for domain events via @OnEvent()
 *   - Pushes typed, role-separated messages to each subject
 *   - SSE controller subscribes to these subjects and streams to clients
 *   - Subjects are cleaned up when incident resolves or after 4 hours
 *
 * Why RxJS Subjects instead of direct SSE writes:
 *   - Decoupled: the broker doesn't know about HTTP connections
 *   - Multiple subscribers: one analysis event fans out to N connected clients
 *   - Backpressure-safe: clients connect/disconnect without affecting the broker
 *   - Replayable: ReplaySubject(1) gives late joiners the last known state
 */

import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { ReplaySubject, Observable } from "rxjs";
import {
  INCIDENT_CREATED,
  INCIDENT_ANALYSIS_READY,
  INCIDENT_UPDATED,
  INCIDENT_RESOLVED,
  type SseMessage,
  type SseChannel,
  IncidentCreatedEvent,
  IncidentAnalysisReadyEvent,
  IncidentUpdatedEvent,
  IncidentResolvedEvent,
} from "./incident.events";
import type { PassengerView } from "../../agents/response/types/passenger-view.types";
import type { AuthorityView }  from "../../agents/response/types/authority-view.types";

interface ChannelPair {
  passenger: ReplaySubject<SseMessage>;
  authority:  ReplaySubject<SseMessage>;
  createdAt:  number;
  ttlTimer:   ReturnType<typeof setTimeout>;
}

/** TTL for incident channels — clean up 4 hours after creation */
const CHANNEL_TTL_MS = 4 * 60 * 60 * 1000;

@Injectable()
export class IncidentBrokerService implements OnModuleDestroy {
  private readonly logger   = new Logger(IncidentBrokerService.name);
  private readonly channels = new Map<string, ChannelPair>();

  // ─── Channel management ────────────────────────────────────────────────────

  private ensureChannels(incidentId: string): ChannelPair {
    if (this.channels.has(incidentId)) {
      return this.channels.get(incidentId)!;
    }

    const pair: ChannelPair = {
      // ReplaySubject(1) — late-joining clients immediately get the last message
      passenger: new ReplaySubject<SseMessage>(1),
      authority:  new ReplaySubject<SseMessage>(1),
      createdAt:  Date.now(),
      ttlTimer:   setTimeout(() => this.cleanupChannels(incidentId), CHANNEL_TTL_MS),
    };

    this.channels.set(incidentId, pair);
    this.logger.log(`Channels created for incident ${incidentId}`);
    return pair;
  }

  private cleanupChannels(incidentId: string): void {
    const pair = this.channels.get(incidentId);
    if (!pair) return;
    pair.passenger.complete();
    pair.authority.complete();
    clearTimeout(pair.ttlTimer);
    this.channels.delete(incidentId);
    this.logger.log(`Channels cleaned up for incident ${incidentId}`);
  }

  /** Get an Observable for a specific channel — used by SSE controller. */
  getStream(incidentId: string, channel: SseChannel): Observable<SseMessage> {
    const pair = this.ensureChannels(incidentId);
    return channel === "PASSENGER" ? pair.passenger.asObservable() : pair.authority.asObservable();
  }

  /** Get all currently open incident IDs. */
  getActiveIncidentIds(): string[] {
    return Array.from(this.channels.keys());
  }

  // ─── Push helpers ──────────────────────────────────────────────────────────

  private push<T>(
    incidentId: string,
    channel: SseChannel,
    event: SseMessage["event"],
    data: T,
  ): void {
    const pair = this.ensureChannels(incidentId);
    const message: SseMessage<T> = {
      channel,
      event,
      data,
      timestamp: new Date().toISOString(),
      incidentId,
    };
    if (channel === "PASSENGER") {
      pair.passenger.next(message as SseMessage);
    } else {
      pair.authority.next(message as SseMessage);
    }
  }

  private pushToAll<T>(incidentId: string, event: SseMessage["event"], passengerData: T, authorityData: T): void {
    this.push(incidentId, "PASSENGER", event, passengerData);
    this.push(incidentId, "AUTHORITY", event, authorityData);
  }

  // ─── Send a heartbeat to keep SSE connections alive ────────────────────────

  sendHeartbeat(incidentId: string): void {
    const pair = this.channels.get(incidentId);
    if (!pair) return;
    const beat: SseMessage = { channel: "PASSENGER", event: "HEARTBEAT", data: null, timestamp: new Date().toISOString(), incidentId };
    pair.passenger.next(beat);
    pair.authority.next({ ...beat, channel: "AUTHORITY" });
  }

  // ─── Public push API (called by IncidentAnalysisListener) ─────────────────

  pushPassengerView(incidentId: string, view: PassengerView): void {
    this.push(incidentId, "PASSENGER", INCIDENT_ANALYSIS_READY, {
      headline:                  view.headline,
      severity:                  view.severity,
      currentSituation:          view.currentSituation,
      affectedServices:          view.affectedServices,
      affectedServiceCount:      view.affectedServiceCount,
      estimatedResolutionMinutes: view.estimatedResolutionMinutes,
      estimatedNormalServiceAt:  view.estimatedNormalServiceAt,
      instructions:              view.instructions,
      safetyAlert:               view.safetyAlert,
      platformGuidance:          view.platformGuidance,
      reroutingAdvice:           view.reroutingAdvice,
      supportAvailable:          view.supportAvailable,
      contactPoints:             view.contactPoints,
      nextUpdateExpectedAt:      view.nextUpdateExpectedAt,
      broadcastMessage:          view.broadcastMessage,
    });
  }

  pushAuthorityView(incidentId: string, view: AuthorityView): void {
    this.push(incidentId, "AUTHORITY", INCIDENT_ANALYSIS_READY, {
      incidentHeadline:          view.incidentHeadline,
      priorityLevel:             view.priorityLevel,
      responseLevel:             view.responseLevel,
      incidentStatus:            view.incidentStatus,
      situationNarrative:        view.situationNarrative,
      riskSummary:               view.riskSummary,
      crowdIntelligence:         view.crowdIntelligence,
      routeIntelligence:         view.routeIntelligence,
      actionPlan:                view.actionPlan,
      resourceRecommendations:   view.resourceRecommendations,
      escalationDecision:        view.escalationDecision,
      estimatedResolutionMinutes: view.estimatedResolutionMinutes,
      resolutionBreakdown:       view.resolutionBreakdown,
      confidenceScore:           view.confidenceScore,
      confidenceBreakdown:       view.confidenceBreakdown,
      incidentTimeline:          view.incidentTimeline,
      affectedZones:             view.affectedZones,
      nextReviewTime:            view.nextReviewTime,
      authorityAdvisory:         view.authorityAdvisory,
    });
  }

  // ─── Domain event listeners ────────────────────────────────────────────────

  @OnEvent(INCIDENT_CREATED)
  handleIncidentCreated(event: IncidentCreatedEvent): void {
    this.logger.log(`Incident created: ${event.incidentId} (${event.incidentType})`);
    // Notify authority clients that a new incident has been opened
    this.push(event.incidentId, "AUTHORITY", INCIDENT_CREATED, {
      incidentId:   event.incidentId,
      incidentType: event.incidentType,
      location:     event.location,
      createdAt:    event.createdAt,
      message:      `New incident opened: ${event.incidentType} at ${event.location}`,
    });
    // Passenger notification: generic holding message while analysis runs
    this.push(event.incidentId, "PASSENGER", INCIDENT_CREATED, {
      message: "A service disruption has been detected. We are assessing the situation and will provide an update shortly.",
    });
  }

  @OnEvent(INCIDENT_ANALYSIS_READY)
  handleAnalysisReady(event: IncidentAnalysisReadyEvent): void {
    this.logger.log(
      `Analysis ready for incident ${event.incidentId}` +
      (event.isMockResponse ? " [MOCK]" : ""),
    );
    this.pushPassengerView(event.incidentId, event.passengerView);
    this.pushAuthorityView(event.incidentId, event.authorityView);
  }

  @OnEvent(INCIDENT_UPDATED)
  handleIncidentUpdated(event: IncidentUpdatedEvent): void {
    this.push(event.incidentId, "AUTHORITY", INCIDENT_UPDATED, {
      status:    event.status,
      updatedAt: event.updatedAt,
    });
  }

  @OnEvent(INCIDENT_RESOLVED)
  handleIncidentResolved(event: IncidentResolvedEvent): void {
    this.logger.log(`Incident resolved: ${event.incidentId}`);

    this.push(event.incidentId, "PASSENGER", INCIDENT_RESOLVED, {
      message:    "Services are returning to normal. Thank you for your patience. — Indian Railways",
      resolvedAt: event.resolvedAt,
    });
    this.push(event.incidentId, "AUTHORITY", INCIDENT_RESOLVED, {
      message:    `Incident ${event.incidentId} resolved.`,
      resolvedAt: event.resolvedAt,
    });

    // Clean up channels after 30 seconds to let final messages drain
    setTimeout(() => this.cleanupChannels(event.incidentId), 30_000);
  }

  // ─── Lifecycle ────────────────────────────────────────────────────────────

  onModuleDestroy(): void {
    for (const [id] of this.channels) {
      this.cleanupChannels(id);
    }
  }
}
