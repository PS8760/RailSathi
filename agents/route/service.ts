/**
 * Route Agent — deterministic railway rerouting service.
 *
 * No LLM needed. Railway routing is rule-based:
 * - Blocked sections → crossover to bypass line
 * - Delayed sections → single-line working with time-separation
 * - Diversions → pre-approved bypass routes
 *
 * In real CRIS systems this maps to LINE_BLOCK and ROUTE_MODIFICATION tables.
 */

import type { SafetyReport } from "../safety/types";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface RouteInput {
  incidentType: string;
  location: string;
  stationCode: string;
  severity: number;
  affectedSection?: string;
}

export interface AlternativeRoute {
  name: string;
  via: string[];
  delayReductionMins: number;
  feasibility: "HIGH" | "MEDIUM" | "LOW";
  notes: string;
}

export interface RouteAgentOutput {
  strategy: string;
  primaryRoute: string;
  alternativeRoutes: AlternativeRoute[];
  delaySavedMins: number;
  delaySavedLabel: string;
  shutdownRequired: boolean;
  singleLineWorking: boolean;
  affectedTrains: { trainNo: string; action: string; newPlatform?: number }[];
  operationalDirective: string;
  confidence: number;
  processingMs: number;
}

// ─── Route decision rules ─────────────────────────────────────────────────────
// Based on actual Indian Railways route modification protocols

const ROUTE_STRATEGIES: Record<string, {
  strategy: string;
  delaySavedMins: number;
  singleLineWorking: boolean;
  shutdownRequired: boolean;
  directive: string;
}> = {
  SIGNAL_FAILURE: {
    strategy: "Single-line working on Up Main with 10-minute headway",
    delaySavedMins: 55,
    singleLineWorking: true,
    shutdownRequired: false,
    directive: "Implement token system. Max speed 30 km/h on affected section. Pilot car required.",
  },
  TRACK_DAMAGE: {
    strategy: "Complete blockade — reroute via bypass. Bus bridge for last-mile.",
    delaySavedMins: 0,
    singleLineWorking: false,
    shutdownRequired: true,
    directive: "Issue Line Block. All trains terminate at nearest junction. Arrange road transport.",
  },
  POWER_FAILURE: {
    strategy: "Dynamic crossover allocation via Down Main Bypass",
    delaySavedMins: 85,
    singleLineWorking: false,
    shutdownRequired: false,
    directive: "Switch affected services to alternate electrified section. Diesel pilot ready.",
  },
  FIRE_INCIDENT: {
    strategy: "Emergency halt — section isolation until clearance",
    delaySavedMins: 0,
    singleLineWorking: false,
    shutdownRequired: true,
    directive: "Immediate section block. No movement until Fire Service clears. RPF cordon.",
  },
  TRAIN_DELAY: {
    strategy: "Priority signaling — skip intermediate halts on alternate line",
    delaySavedMins: 35,
    singleLineWorking: false,
    shutdownRequired: false,
    directive: "Grant line-clear precedence. Divert slow locals to Platform 5.",
  },
  PLATFORM_CONGESTION: {
    strategy: "Platform reallocation — redistribute arriving trains",
    delaySavedMins: 20,
    singleLineWorking: false,
    shutdownRequired: false,
    directive: "Reassign trains 22226 and 11007 to Platforms 4 and 5. PA announcement queued.",
  },
  MEDICAL_EMERGENCY: {
    strategy: "Express passage — clear platform, priority hold",
    delaySavedMins: 12,
    singleLineWorking: false,
    shutdownRequired: false,
    directive: "Hold train at platform. Clear Platform 2. Medical team access via Gate 3B.",
  },
  DERAILMENT: {
    strategy: "Full section block — emergency recovery protocol",
    delaySavedMins: 0,
    singleLineWorking: false,
    shutdownRequired: true,
    directive: "Declare Emergency Block. Recovery train dispatched. All services suspended.",
  },
  DEFAULT: {
    strategy: "Standard contingency — reduced-speed working",
    delaySavedMins: 25,
    singleLineWorking: false,
    shutdownRequired: false,
    directive: "Proceed with caution. Speed restriction 60 km/h. Monitor and reassess.",
  },
};

const ALTERNATIVE_ROUTES: AlternativeRoute[] = [
  {
    name: "Down Main Bypass",
    via: ["KYN", "KJT-YARD", "LNL"],
    delayReductionMins: 85,
    feasibility: "HIGH",
    notes: "Electrified, approved for passenger trains. Max 90 km/h.",
  },
  {
    name: "Kasara Diversion",
    via: ["KYN", "KSRA", "IGP", "KJT"],
    delayReductionMins: 45,
    feasibility: "MEDIUM",
    notes: "Ghat section. Max 45 km/h. Not suitable for Rajdhani class.",
  },
  {
    name: "Bus Bridge — Karjat to Lonavala",
    via: ["KJT-ROAD", "LNL"],
    delayReductionMins: 30,
    feasibility: "LOW",
    notes: "Road transfer only. Capacity limited to 800 passengers/hr.",
  },
];

// ─── Main service ─────────────────────────────────────────────────────────────

export function computeRoute(input: RouteInput): RouteAgentOutput {
  const start = Date.now();

  // Normalize incident type to our strategy keys
  const strategyKey = Object.keys(ROUTE_STRATEGIES).find(k =>
    input.incidentType.toUpperCase().includes(k)
  ) ?? "DEFAULT";

  const strategy = ROUTE_STRATEGIES[strategyKey];

  // Scale delay savings by severity (higher severity = more disruption = less savings)
  const severityFactor = Math.max(0.4, 1 - (input.severity - 5) * 0.08);
  const delaySaved = Math.round(strategy.delaySavedMins * severityFactor);

  // Affected train assignments
  const affectedTrains = [
    { trainNo: "22226", action: strategy.shutdownRequired ? "TERMINATE at nearest station" : "DIVERT via bypass", newPlatform: strategy.shutdownRequired ? undefined : 4 },
    { trainNo: "11007", action: strategy.shutdownRequired ? "TERMINATE at nearest station" : "HOLD at Lonavala, proceed after clearance" },
    { trainNo: "98701", action: "CANCELLED — insufficient headway" },
  ];

  // Filter to most relevant alternatives
  const alternatives = strategy.shutdownRequired
    ? ALTERNATIVE_ROUTES.filter(r => r.name.includes("Bus"))
    : ALTERNATIVE_ROUTES.filter(r => !r.name.includes("Bus")).slice(0, 2);

  return {
    strategy: strategy.strategy,
    primaryRoute: strategy.shutdownRequired
      ? "No primary rail route — termination at nearest junction"
      : `${input.stationCode} → Bypass → Continue`,
    alternativeRoutes: alternatives,
    delaySavedMins: delaySaved,
    delaySavedLabel: delaySaved === 0 ? "N/A — Shutdown" : `${delaySaved} mins`,
    shutdownRequired: strategy.shutdownRequired,
    singleLineWorking: strategy.singleLineWorking,
    affectedTrains,
    operationalDirective: strategy.directive,
    confidence: input.severity >= 8 ? 0.91 : 0.96,
    processingMs: Date.now() - start,
  };
}
