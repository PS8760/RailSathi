/**
 * action-rules.ts
 *
 * Pure data module — no logic, no classes, no side-effects.
 * Contains every rule the Action Recommendation Engine evaluates.
 *
 * Rule anatomy:
 *   condition  — evaluated against the engine input; returns true when the rule fires
 *   actions    — one or more RecommendedAction objects added to the output when the rule fires
 *
 * Adding a new rule: append an entry to ACTION_RULES and re-run the engine.
 * No changes to engine logic are required.
 */

import type { PriorityLevel } from "../priority-engine";
import type { ResourceType } from "../types/agent-outputs.types";

// ─── Domain types ─────────────────────────────────────────────────────────────

/**
 * Extended incident type set.
 * Covers Prisma's IncidentType enum plus additional real-world categories
 * the engine needs for comprehensive rule coverage.
 */
export type IncidentCategory =
  // Prisma IncidentType values (kept identical for easy mapping)
  | "DELAY"
  | "SIGNAL_FAILURE"
  | "DERAILMENT"
  | "WEATHER"
  | "OTHER"
  // Extended types
  | "FLOOD"
  | "FIRE"
  | "SECURITY_THREAT"
  | "MEDICAL_EMERGENCY"
  | "STAMPEDE"
  | "POWER_FAILURE"
  | "TRACK_OBSTRUCTION";

export type ActionCategory =
  | "EVACUATION"
  | "ROUTE_MANAGEMENT"
  | "RESOURCE_DEPLOYMENT"
  | "COMMUNICATION"
  | "SECURITY"
  | "MEDICAL"
  | "INFRASTRUCTURE"
  | "COORDINATION";

export type ActionUrgency = "IMMEDIATE" | "WITHIN_5_MIN" | "WITHIN_15_MIN" | "WHEN_AVAILABLE";

export interface RecommendedAction {
  /** Stable, machine-readable identifier — safe to use as a key in downstream systems. */
  code: string;
  /** Clear, human-readable instruction for the duty officer. */
  description: string;
  category: ActionCategory;
  urgency: ActionUrgency;
  /** Resource types this action will consume. Used for feasibility checks. */
  requiredResources: ResourceType[];
  /**
   * True when this action should still be attempted even if the required
   * resources are reported as unavailable (e.g. emergency escalation).
   */
  executeEvenIfResourcesUnavailable: boolean;
}

// ─── Rule condition context ───────────────────────────────────────────────────

export interface RuleContext {
  priorityLevel: PriorityLevel;
  incidentType: IncidentCategory;
  /** Normalised 0–100 crowd risk score. */
  crowdScore: number;
  /** Available (not yet deployed) units per resource type. */
  availableResources: Partial<Record<ResourceType, number>>;
}

export interface ActionRule {
  /** Short identifier for debugging / logging. */
  id: string;
  /** Human-readable description of when this rule fires. */
  description: string;
  condition: (ctx: RuleContext) => boolean;
  actions: RecommendedAction[];
}

// ─── Helper predicates ────────────────────────────────────────────────────────

const isType =
  (...types: IncidentCategory[]) =>
  (ctx: RuleContext) =>
    types.includes(ctx.incidentType);

const atLeastPriority =
  (threshold: PriorityLevel) =>
  (ctx: RuleContext): boolean => {
    const order: PriorityLevel[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
    return order.indexOf(ctx.priorityLevel) >= order.indexOf(threshold);
  };

const crowdAbove =
  (score: number) =>
  (ctx: RuleContext): boolean =>
    ctx.crowdScore > score;

const hasResource =
  (type: ResourceType, minUnits = 1) =>
  (ctx: RuleContext): boolean =>
    (ctx.availableResources[type] ?? 0) >= minUnits;

const and =
  (...fns: Array<(ctx: RuleContext) => boolean>) =>
  (ctx: RuleContext): boolean =>
    fns.every((fn) => fn(ctx));

const or =
  (...fns: Array<(ctx: RuleContext) => boolean>) =>
  (ctx: RuleContext): boolean =>
    fns.some((fn) => fn(ctx));

// ─── Rule table ───────────────────────────────────────────────────────────────

export const ACTION_RULES: readonly ActionRule[] = [

  // ── FLOOD ──────────────────────────────────────────────────────────────────

  {
    id: "FLOOD_DIVERT_TRAINS",
    description: "Flood incident — divert trains away from affected routes.",
    condition: isType("FLOOD", "WEATHER"),
    actions: [
      {
        code: "DIVERT_TRAINS",
        description: "Divert all trains away from flood-affected lines and platforms. Coordinate alternate routing with the control room.",
        category: "ROUTE_MANAGEMENT",
        urgency: "IMMEDIATE",
        requiredResources: [],
        executeEvenIfResourcesUnavailable: true,
      },
    ],
  },

  {
    id: "FLOOD_DEPLOY_EMERGENCY_TEAMS",
    description: "Flood incident — deploy emergency and medical teams.",
    condition: and(isType("FLOOD", "WEATHER"), atLeastPriority("HIGH")),
    actions: [
      {
        code: "DEPLOY_EMERGENCY_SERVICES",
        description: "Dispatch emergency services to the flood-affected zone for passenger safety and station drainage.",
        category: "RESOURCE_DEPLOYMENT",
        urgency: "IMMEDIATE",
        requiredResources: ["EMERGENCY_SERVICES"],
        executeEvenIfResourcesUnavailable: true,
      },
      {
        code: "DEPLOY_MEDICAL_TEAM",
        description: "Station medical team at affected platforms to treat passengers at risk of exposure or injury.",
        category: "MEDICAL",
        urgency: "IMMEDIATE",
        requiredResources: ["MEDICAL_TEAM"],
        executeEvenIfResourcesUnavailable: false,
      },
    ],
  },

  {
    id: "FLOOD_NOTIFY_PASSENGERS",
    description: "Flood incident — issue passenger notifications.",
    condition: isType("FLOOD", "WEATHER"),
    actions: [
      {
        code: "NOTIFY_PASSENGERS_FLOOD",
        description: "Broadcast PA and display board alerts about flood disruption. Advise passengers not to travel and to follow staff instructions.",
        category: "COMMUNICATION",
        urgency: "IMMEDIATE",
        requiredResources: ["ANNOUNCEMENT_SYSTEM"],
        executeEvenIfResourcesUnavailable: true,
      },
    ],
  },

  // ── DERAILMENT ─────────────────────────────────────────────────────────────

  {
    id: "DERAILMENT_ACTIVATE_RESCUE",
    description: "Derailment — activate rescue and medical teams immediately.",
    condition: isType("DERAILMENT"),
    actions: [
      {
        code: "ACTIVATE_RESCUE_TEAMS",
        description: "Activate rescue teams and emergency services for the derailed train. Establish incident command post at site.",
        category: "RESOURCE_DEPLOYMENT",
        urgency: "IMMEDIATE",
        requiredResources: ["EMERGENCY_SERVICES", "MEDICAL_TEAM"],
        executeEvenIfResourcesUnavailable: true,
      },
      {
        code: "DEPLOY_MEDICAL_TRIAGE",
        description: "Set up medical triage point adjacent to derailment zone for passenger assessment and first aid.",
        category: "MEDICAL",
        urgency: "IMMEDIATE",
        requiredResources: ["MEDICAL_TEAM"],
        executeEvenIfResourcesUnavailable: true,
      },
    ],
  },

  {
    id: "DERAILMENT_CLOSE_ROUTE",
    description: "Derailment — close affected route and halt conflicting services.",
    condition: isType("DERAILMENT"),
    actions: [
      {
        code: "CLOSE_AFFECTED_ROUTE",
        description: "Immediately halt all train movement on the affected line. Issue line-block authority to control room and signal staff.",
        category: "ROUTE_MANAGEMENT",
        urgency: "IMMEDIATE",
        requiredResources: [],
        executeEvenIfResourcesUnavailable: true,
      },
      {
        code: "DEPLOY_MAINTENANCE_TO_DERAILMENT",
        description: "Dispatch maintenance crew to the derailment site for initial assessment and track clearance preparation.",
        category: "INFRASTRUCTURE",
        urgency: "WITHIN_5_MIN",
        requiredResources: ["MAINTENANCE_CREW"],
        executeEvenIfResourcesUnavailable: false,
      },
    ],
  },

  {
    id: "DERAILMENT_NOTIFY_PASSENGERS",
    description: "Derailment — notify passengers of service cancellations.",
    condition: isType("DERAILMENT"),
    actions: [
      {
        code: "NOTIFY_PASSENGERS_DERAILMENT",
        description: "Announce service cancellations and alternative travel options. Do not broadcast casualty information over PA.",
        category: "COMMUNICATION",
        urgency: "WITHIN_5_MIN",
        requiredResources: ["ANNOUNCEMENT_SYSTEM"],
        executeEvenIfResourcesUnavailable: true,
      },
    ],
  },

  // ── SECURITY THREAT ────────────────────────────────────────────────────────

  {
    id: "SECURITY_INCREASE_DEPLOYMENT",
    description: "Security threat — increase security presence.",
    condition: isType("SECURITY_THREAT"),
    actions: [
      {
        code: "INCREASE_SECURITY_DEPLOYMENT",
        description: "Deploy all available security personnel to the threat zone and entry/exit points. Establish visible deterrent presence.",
        category: "SECURITY",
        urgency: "IMMEDIATE",
        requiredResources: ["SECURITY_PERSONNEL"],
        executeEvenIfResourcesUnavailable: true,
      },
      {
        code: "ALERT_POLICE_AUTHORITIES",
        description: "Contact local law enforcement and railway police immediately. Provide threat description and location.",
        category: "COORDINATION",
        urgency: "IMMEDIATE",
        requiredResources: [],
        executeEvenIfResourcesUnavailable: true,
      },
    ],
  },

  {
    id: "SECURITY_RESTRICT_ACCESS",
    description: "Security threat — restrict access to affected areas.",
    condition: isType("SECURITY_THREAT"),
    actions: [
      {
        code: "RESTRICT_ACCESS",
        description: "Immediately restrict passenger access to the threat area. Deploy barriers and security cordon. Redirect foot traffic to alternate exits.",
        category: "SECURITY",
        urgency: "IMMEDIATE",
        requiredResources: ["SECURITY_PERSONNEL", "CROWD_MANAGEMENT"],
        executeEvenIfResourcesUnavailable: true,
      },
    ],
  },

  {
    id: "SECURITY_MANAGED_COMMUNICATION",
    description: "Security threat — issue controlled communication to avoid panic.",
    condition: isType("SECURITY_THREAT"),
    actions: [
      {
        code: "ISSUE_MANAGED_SECURITY_COMMS",
        description: "Broadcast a calm, factual PA message directing passengers to follow staff instructions. Avoid revealing threat specifics. Suppress non-essential announcements.",
        category: "COMMUNICATION",
        urgency: "WITHIN_5_MIN",
        requiredResources: ["ANNOUNCEMENT_SYSTEM"],
        executeEvenIfResourcesUnavailable: true,
      },
    ],
  },

  // ── FIRE ───────────────────────────────────────────────────────────────────

  {
    id: "FIRE_EVACUATE",
    description: "Fire — initiate station evacuation.",
    condition: isType("FIRE"),
    actions: [
      {
        code: "INITIATE_FIRE_EVACUATION",
        description: "Activate fire evacuation protocol. Announce evacuation on all PA channels. Guide all passengers to designated assembly points.",
        category: "EVACUATION",
        urgency: "IMMEDIATE",
        requiredResources: ["SECURITY_PERSONNEL", "CROWD_MANAGEMENT"],
        executeEvenIfResourcesUnavailable: true,
      },
      {
        code: "SUMMON_FIRE_BRIGADE",
        description: "Contact fire services immediately. Provide station address, fire location, and estimated persons on site.",
        category: "COORDINATION",
        urgency: "IMMEDIATE",
        requiredResources: ["EMERGENCY_SERVICES"],
        executeEvenIfResourcesUnavailable: true,
      },
    ],
  },

  {
    id: "FIRE_HALT_TRAINS",
    description: "Fire — halt all trains entering the station.",
    condition: isType("FIRE"),
    actions: [
      {
        code: "HALT_ALL_TRAINS_FIRE",
        description: "Issue immediate stop signal for all inbound and outbound trains. Do not allow trains to enter the station until fire services confirm safety.",
        category: "ROUTE_MANAGEMENT",
        urgency: "IMMEDIATE",
        requiredResources: [],
        executeEvenIfResourcesUnavailable: true,
      },
    ],
  },

  // ── SIGNAL FAILURE ─────────────────────────────────────────────────────────

  {
    id: "SIGNAL_FAILURE_MAINTENANCE",
    description: "Signal failure — dispatch maintenance crew.",
    condition: isType("SIGNAL_FAILURE"),
    actions: [
      {
        code: "DISPATCH_MAINTENANCE_SIGNAL",
        description: "Dispatch maintenance crew to the affected signal box or trackside equipment immediately.",
        category: "INFRASTRUCTURE",
        urgency: "IMMEDIATE",
        requiredResources: ["MAINTENANCE_CREW"],
        executeEvenIfResourcesUnavailable: false,
      },
    ],
  },

  {
    id: "SIGNAL_FAILURE_MANUAL_WORKING",
    description: "Signal failure — implement manual train working procedures.",
    condition: and(isType("SIGNAL_FAILURE"), atLeastPriority("MEDIUM")),
    actions: [
      {
        code: "IMPLEMENT_MANUAL_TRAIN_WORKING",
        description: "Switch affected section to manual working authority. Station master to issue line-clear tokens. Reduce line speed as per manual working rules.",
        category: "ROUTE_MANAGEMENT",
        urgency: "WITHIN_5_MIN",
        requiredResources: [],
        executeEvenIfResourcesUnavailable: true,
      },
    ],
  },

  {
    id: "SIGNAL_FAILURE_NOTIFY",
    description: "Signal failure — notify passengers of delays.",
    condition: isType("SIGNAL_FAILURE"),
    actions: [
      {
        code: "NOTIFY_PASSENGERS_SIGNAL_FAILURE",
        description: "Announce signal failure and expected delay on PA and display boards. Provide regular 5-minute update cadence.",
        category: "COMMUNICATION",
        urgency: "WITHIN_5_MIN",
        requiredResources: ["ANNOUNCEMENT_SYSTEM"],
        executeEvenIfResourcesUnavailable: true,
      },
    ],
  },

  // ── DELAY ──────────────────────────────────────────────────────────────────

  {
    id: "DELAY_PASSENGER_COMMS",
    description: "Train delay — communicate status to passengers.",
    condition: isType("DELAY"),
    actions: [
      {
        code: "ANNOUNCE_DELAY_STATUS",
        description: "Announce delay information, revised ETA, and apology on all PA channels and display boards. Update every 10 minutes.",
        category: "COMMUNICATION",
        urgency: "WITHIN_5_MIN",
        requiredResources: ["ANNOUNCEMENT_SYSTEM"],
        executeEvenIfResourcesUnavailable: true,
      },
    ],
  },

  {
    id: "DELAY_CROWD_MANAGEMENT",
    description: "Train delay with high crowd score — manage platform congestion.",
    condition: and(isType("DELAY"), crowdAbove(50)),
    actions: [
      {
        code: "MANAGE_DELAY_PLATFORM_CROWDS",
        description: "Deploy crowd management personnel to delayed-train platforms to manage waiting passengers and prevent platform edge crowding.",
        category: "RESOURCE_DEPLOYMENT",
        urgency: "WITHIN_5_MIN",
        requiredResources: ["CROWD_MANAGEMENT"],
        executeEvenIfResourcesUnavailable: false,
      },
    ],
  },

  // ── MEDICAL EMERGENCY ──────────────────────────────────────────────────────

  {
    id: "MEDICAL_DEPLOY_TEAM",
    description: "Medical emergency — deploy medical team and clear area.",
    condition: isType("MEDICAL_EMERGENCY"),
    actions: [
      {
        code: "DEPLOY_MEDICAL_RESPONDERS",
        description: "Dispatch medical team to the reported location immediately. Clear a 5-metre radius for responder access.",
        category: "MEDICAL",
        urgency: "IMMEDIATE",
        requiredResources: ["MEDICAL_TEAM"],
        executeEvenIfResourcesUnavailable: true,
      },
      {
        code: "SUMMON_AMBULANCE",
        description: "Call for ambulance if condition requires hospital transfer. Keep station entrance access lane clear.",
        category: "COORDINATION",
        urgency: "IMMEDIATE",
        requiredResources: ["EMERGENCY_SERVICES"],
        executeEvenIfResourcesUnavailable: true,
      },
    ],
  },

  // ── STAMPEDE ───────────────────────────────────────────────────────────────

  {
    id: "STAMPEDE_RESPONSE",
    description: "Stampede or crowd crush — immediate crowd control and medical response.",
    condition: isType("STAMPEDE"),
    actions: [
      {
        code: "HALT_CROWD_FLOW",
        description: "Immediately halt crowd movement at affected area. Close entry gates to prevent additional ingress.",
        category: "EVACUATION",
        urgency: "IMMEDIATE",
        requiredResources: ["SECURITY_PERSONNEL", "CROWD_MANAGEMENT"],
        executeEvenIfResourcesUnavailable: true,
      },
      {
        code: "DEPLOY_MEDICAL_STAMPEDE",
        description: "Deploy medical team to treat crush victims. Establish clear corridors for stretcher access.",
        category: "MEDICAL",
        urgency: "IMMEDIATE",
        requiredResources: ["MEDICAL_TEAM"],
        executeEvenIfResourcesUnavailable: true,
      },
      {
        code: "HALT_PLATFORM_TRAINS",
        description: "Hold all trains at platform — do not open doors until crowd situation is controlled.",
        category: "ROUTE_MANAGEMENT",
        urgency: "IMMEDIATE",
        requiredResources: [],
        executeEvenIfResourcesUnavailable: true,
      },
    ],
  },

  // ── POWER FAILURE ──────────────────────────────────────────────────────────

  {
    id: "POWER_FAILURE_RESPONSE",
    description: "Power failure — switch to emergency lighting and halt traction.",
    condition: isType("POWER_FAILURE"),
    actions: [
      {
        code: "ACTIVATE_EMERGENCY_LIGHTING",
        description: "Ensure emergency lighting is active across all platforms and concourses. Deploy torch-carrying staff to unlit areas.",
        category: "INFRASTRUCTURE",
        urgency: "IMMEDIATE",
        requiredResources: ["MAINTENANCE_CREW"],
        executeEvenIfResourcesUnavailable: true,
      },
      {
        code: "HALT_ELECTRIC_TRACTION",
        description: "Issue traction current off to affected sections. Hold trains at nearest safe location.",
        category: "ROUTE_MANAGEMENT",
        urgency: "IMMEDIATE",
        requiredResources: [],
        executeEvenIfResourcesUnavailable: true,
      },
      {
        code: "NOTIFY_PASSENGERS_POWER",
        description: "Broadcast power failure notice and expected restoration time on battery-backed PA. Reassure passengers and provide guidance.",
        category: "COMMUNICATION",
        urgency: "WITHIN_5_MIN",
        requiredResources: ["ANNOUNCEMENT_SYSTEM"],
        executeEvenIfResourcesUnavailable: true,
      },
    ],
  },

  // ── TRACK OBSTRUCTION ──────────────────────────────────────────────────────

  {
    id: "TRACK_OBSTRUCTION_RESPONSE",
    description: "Track obstruction — halt trains and dispatch inspection team.",
    condition: isType("TRACK_OBSTRUCTION"),
    actions: [
      {
        code: "HALT_TRAINS_OBSTRUCTION",
        description: "Immediately halt all trains approaching the obstruction. Issue stop-and-examine authority.",
        category: "ROUTE_MANAGEMENT",
        urgency: "IMMEDIATE",
        requiredResources: [],
        executeEvenIfResourcesUnavailable: true,
      },
      {
        code: "DISPATCH_TRACK_INSPECTION",
        description: "Send maintenance crew to identify and remove obstruction under protection. Report clearance time to control room.",
        category: "INFRASTRUCTURE",
        urgency: "IMMEDIATE",
        requiredResources: ["MAINTENANCE_CREW"],
        executeEvenIfResourcesUnavailable: false,
      },
    ],
  },

  // ── CROSS-CUTTING: HIGH CROWD + ANY INCIDENT ───────────────────────────────

  {
    id: "HIGH_CROWD_GENERIC",
    description: "Any incident with crowd score above 70 — activate crowd management.",
    condition: crowdAbove(70),
    actions: [
      {
        code: "ACTIVATE_CROWD_CONTROL",
        description: "Immediately deploy crowd management personnel to all congested platforms. Implement one-way passenger flow where possible.",
        category: "RESOURCE_DEPLOYMENT",
        urgency: "IMMEDIATE",
        requiredResources: ["CROWD_MANAGEMENT"],
        executeEvenIfResourcesUnavailable: false,
      },
    ],
  },

  // ── CROSS-CUTTING: CRITICAL PRIORITY ──────────────────────────────────────

  {
    id: "CRITICAL_PRIORITY_ESCALATION",
    description: "Any CRITICAL priority incident — escalate to regional command.",
    condition: atLeastPriority("CRITICAL"),
    actions: [
      {
        code: "ESCALATE_TO_REGIONAL_COMMAND",
        description: "Notify regional operations command of the CRITICAL incident. Provide live status updates every 5 minutes until resolved.",
        category: "COORDINATION",
        urgency: "IMMEDIATE",
        requiredResources: [],
        executeEvenIfResourcesUnavailable: true,
      },
    ],
  },

  // ── CROSS-CUTTING: RESOURCE SCARCITY ─────────────────────────────────────

  {
    id: "RESOURCE_SCARCITY_NEARBY_REQUEST",
    description: "Any HIGH/CRITICAL incident where security personnel are unavailable.",
    condition: and(
      atLeastPriority("HIGH"),
      (ctx) => !hasResource("SECURITY_PERSONNEL", 2)(ctx),
    ),
    actions: [
      {
        code: "REQUEST_SECURITY_FROM_NEARBY_STATION",
        description: "Local security resources are insufficient. Request immediate security reinforcement from the nearest available station or RPF post.",
        category: "COORDINATION",
        urgency: "WITHIN_5_MIN",
        requiredResources: [],
        executeEvenIfResourcesUnavailable: true,
      },
    ],
  },

] as const;
