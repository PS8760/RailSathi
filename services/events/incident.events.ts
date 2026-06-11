/**
 * incident.events.ts
 *
 * All in-process domain events for the incident communication pipeline.
 * Published via NestJS EventEmitter. Consumed by IncidentBrokerService
 * which fans them out to SSE streams.
 *
 * Flow:
 *   1. POST /api/incidents            → emits IncidentCreatedEvent
 *   2. IncidentAnalysisListener       → calls Gemini, emits IncidentAnalysisReadyEvent
 *   3. IncidentBrokerService          → pushes passengerView + authorityView to SSE streams
 */

import type { PassengerView } from "../../agents/response/types/passenger-view.types";
import type { AuthorityView }  from "../../agents/response/types/authority-view.types";

// ─── Event names (typed constants prevent typos) ──────────────────────────────

export const INCIDENT_CREATED       = "incident.created"       as const;
export const INCIDENT_UPDATED       = "incident.updated"       as const;
export const INCIDENT_ANALYSIS_READY = "incident.analysis.ready" as const;
export const INCIDENT_RESOLVED      = "incident.resolved"      as const;

// ─── Event payloads ───────────────────────────────────────────────────────────

/** Fired when a new incident record is created in the database. */
export class IncidentCreatedEvent {
  readonly name = INCIDENT_CREATED;
  constructor(
    public readonly incidentId: string,
    public readonly incidentType: string,
    public readonly location: string,
    public readonly createdAt: string,
  ) {}
}

/** Fired when an existing incident's status or severity changes. */
export class IncidentUpdatedEvent {
  readonly name = INCIDENT_UPDATED;
  constructor(
    public readonly incidentId: string,
    public readonly status: string,
    public readonly updatedAt: string,
  ) {}
}

/**
 * Fired when GeminiService.analyzeIncident() completes successfully.
 * This is the core event that drives all communication to passengers and authorities.
 */
export class IncidentAnalysisReadyEvent {
  readonly name = INCIDENT_ANALYSIS_READY;
  constructor(
    public readonly incidentId: string,
    public readonly passengerView: PassengerView,
    public readonly authorityView: AuthorityView,
    public readonly generatedAt: string,
    public readonly isMockResponse: boolean,
  ) {}
}

/** Fired when an incident is marked as RESOLVED. */
export class IncidentResolvedEvent {
  readonly name = INCIDENT_RESOLVED;
  constructor(
    public readonly incidentId: string,
    public readonly resolvedAt: string,
  ) {}
}

// ─── SSE message envelope ─────────────────────────────────────────────────────

/** Channel discriminator — determines who receives each message. */
export type SseChannel = "PASSENGER" | "AUTHORITY";

/** The envelope sent over the SSE stream to connected clients. */
export interface SseMessage<T = unknown> {
  /** Which channel this message belongs to */
  channel: SseChannel;
  /** The event type */
  event: typeof INCIDENT_CREATED | typeof INCIDENT_ANALYSIS_READY | typeof INCIDENT_RESOLVED | typeof INCIDENT_UPDATED | "HEARTBEAT";
  /** The actual payload */
  data: T;
  /** ISO-8601 server timestamp */
  timestamp: string;
  /** Incident this message relates to (null for system-wide events) */
  incidentId: string | null;
}
