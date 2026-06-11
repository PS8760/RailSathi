import type { ResourceType } from "./agent-outputs.types";
import type { PriorityScoreBreakdown } from "./incident-context.types";

// ─── Authority Action Plan ────────────────────────────────────────────────────

export type ActionOwner =
  | "STATION_MANAGER"
  | "OPERATIONS_OFFICER"
  | "SECURITY_TEAM"
  | "MEDICAL_TEAM"
  | "MAINTENANCE_CREW"
  | "CONTROL_ROOM";

export type ActionUrgency = "IMMEDIATE" | "WITHIN_5_MIN" | "WITHIN_15_MIN" | "WHEN_AVAILABLE";

export interface AuthorityAction {
  /** Stable short code for the action, e.g. "EVACUATE_PLATFORM_3" */
  actionCode: string;
  description: string;
  owner: ActionOwner;
  urgency: ActionUrgency;
  /** Additional context or preconditions the authority should be aware of */
  notes: string | null;
}

export interface AuthorityActionPlan {
  incidentId: string;
  generatedAt: string; // ISO-8601
  actions: AuthorityAction[];
  /** If true, the situation warrants escalation to emergency services */
  escalateToEmergencyServices: boolean;
  /** Free-text summary for the duty officer */
  briefingSummary: string;
}

// ─── Passenger Communication ──────────────────────────────────────────────────

export type CommunicationChannel =
  | "PA_ANNOUNCEMENT"
  | "DISPLAY_BOARD"
  | "MOBILE_APP_PUSH"
  | "SMS_ALERT";

export interface PassengerMessage {
  channel: CommunicationChannel;
  /** Target audience — null means station-wide */
  targetPlatformId: string | null;
  /** The exact text to broadcast */
  messageText: string;
  /** Suggested languages (ISO 639-1 codes) */
  languages: string[];
}

export interface PassengerCommunicationPlan {
  incidentId: string;
  generatedAt: string;
  messages: PassengerMessage[];
  /** True if PA silence/hold is recommended (e.g. to avoid panic) */
  suppressPanicProtocol: boolean;
}

// ─── Resource Deployment ─────────────────────────────────────────────────────

export interface ResourceDeploymentOrder {
  resourceType: ResourceType;
  /** Number of units to deploy */
  unitsRequired: number;
  /** Whether to pull from a nearby station if local supply is insufficient */
  requestFromNearbyStation: boolean;
  /** Platform or zone to deploy to */
  deploymentLocation: string;
  /** Deployment urgency */
  urgency: ActionUrgency;
  /** Any special instructions */
  instructions: string | null;
}

export interface ResourceDeploymentPlan {
  incidentId: string;
  generatedAt: string;
  deployments: ResourceDeploymentOrder[];
  /** Resource types that cannot be fulfilled from local + nearby stock */
  unresolvableGaps: ResourceType[];
}

// ─── Final Response Plan (top-level aggregate) ───────────────────────────────

export interface ResponsePlan {
  incidentId: string;
  generatedAt: string;
  priorityScore: PriorityScoreBreakdown;
  authorityActionPlan: AuthorityActionPlan;
  passengerCommunication: PassengerCommunicationPlan;
  resourceDeployment: ResourceDeploymentPlan;
}
