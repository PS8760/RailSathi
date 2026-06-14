/**
 * Response Agent — passenger communication service.
 *
 * Generates:
 * 1. PA script — spoken announcement at stations
 * 2. Ticker message — displayed on boards and passenger app
 * 3. Station-specific directives — what each station needs to do
 * 4. Severity-appropriate tone (calm for low, urgent for critical)
 */

import type { RouteAgentOutput } from "../route/service";
import type { ResourceAgentOutput } from "../resource/service";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ResponseInput {
  incidentTitle: string;
  incidentType: string;
  stationCode: string;
  stationName: string;
  severity: number;
  affectedPassengers: number;
  routeDecision: RouteAgentOutput;
  resourceDispatch: ResourceAgentOutput;
  platformOccupancy?: number;
}

export interface StationDirective {
  stationCode: string;
  stationName: string;
  priority: "IMMEDIATE" | "URGENT" | "STANDARD";
  actions: string[];
}

export interface ResponseAgentOutput {
  paScript: string;
  tickerMessage: string;
  appNotification: string;
  stationDirectives: StationDirective[];
  toneLevel: "CALM" | "ALERT" | "URGENT" | "EMERGENCY";
  broadcastChannels: string[];
  processingMs: number;
}

// ─── Tone selection ───────────────────────────────────────────────────────────

function selectTone(severity: number): "CALM" | "ALERT" | "URGENT" | "EMERGENCY" {
  if (severity >= 9) return "EMERGENCY";
  if (severity >= 7) return "URGENT";
  if (severity >= 5) return "ALERT";
  return "CALM";
}

// ─── PA script templates ──────────────────────────────────────────────────────

const PA_TEMPLATES: Record<string, (ctx: ResponseInput) => string> = {
  EMERGENCY: (ctx) =>
    `Attention all passengers. This is an emergency announcement. ` +
    `${ctx.incidentTitle} has been detected at ${ctx.stationName}. ` +
    `Please follow instructions from Railway Protection Force staff immediately. ` +
    `${ctx.routeDecision.shutdownRequired
      ? "All train services through this station are temporarily suspended."
      : `Train services are being diverted. ${ctx.routeDecision.strategy}.`
    } ` +
    `Do not panic. Move calmly to designated exit areas. ` +
    `Medical assistance is available at Platform ${ctx.resourceDispatch.medicalRequired ? "2" : "1"}. ` +
    `Repeat: This is an emergency. Follow staff instructions.`,

  URGENT: (ctx) =>
    `Attention passengers at ${ctx.stationName}. ` +
    `Due to a ${ctx.incidentType.replace(/_/g, " ").toLowerCase()} incident, ` +
    `${ctx.routeDecision.singleLineWorking
      ? "single-line working is in effect. Expect delays of approximately 30 to 60 minutes."
      : `train services have been modified. ${ctx.routeDecision.strategy}.`
    } ` +
    `Please follow directions from platform staff. ` +
    `${ctx.resourceDispatch.evacuationRequired ? "Platform evacuation is in progress. Please move to the concourse area." : ""}` +
    `We regret the inconvenience.`,

  ALERT: (ctx) =>
    `Attention passengers. ` +
    `Due to an operational disruption at ${ctx.stationName}, ` +
    `train ${ctx.routeDecision.affectedTrains[0]?.trainNo ?? "services"} has been delayed. ` +
    `${ctx.routeDecision.delaySavedMins > 0
      ? `Alternate routing is in effect, saving approximately ${ctx.routeDecision.delaySavedMins} minutes.`
      : "We are working to restore services."
    } ` +
    `Please check the departure board for updated platform assignments. We apologise for the inconvenience.`,

  CALM: (ctx) =>
    `Attention passengers. Train ${ctx.routeDecision.affectedTrains[0]?.trainNo ?? "service"} ` +
    `is running approximately ${ctx.routeDecision.delaySavedMins} minutes behind schedule ` +
    `due to a technical issue at ${ctx.stationName}. ` +
    `Updated arrival times are displayed on the departure board. Thank you for your patience.`,
};

// ─── Ticker message templates ─────────────────────────────────────────────────

const TICKER_TEMPLATES: Record<string, (ctx: ResponseInput) => string> = {
  EMERGENCY: (ctx) =>
    `⚠ EMERGENCY — ${ctx.incidentTitle} at ${ctx.stationName}. All services suspended. Follow staff. Medical at Platform 2.`,
  URGENT: (ctx) =>
    `⚠ LINE ALERT — ${ctx.incidentTitle} · ${ctx.stationName} · ${ctx.routeDecision.delaySavedMins > 0 ? `Alternate route saving ${ctx.routeDecision.delaySavedMins}m` : "Services modified"} · Follow platform staff`,
  ALERT: (ctx) =>
    `DELAY ALERT — ${ctx.routeDecision.affectedTrains[0]?.trainNo ?? "Train"} delayed · ${ctx.stationName} · ${ctx.routeDecision.strategy} · Check boards`,
  CALM: (ctx) =>
    `Service Update — Minor delay at ${ctx.stationName}. Platform assignments updated. Check departure boards.`,
};

// ─── Station directives ───────────────────────────────────────────────────────

function generateDirectives(input: ResponseInput): StationDirective[] {
  const tone = selectTone(input.severity);
  const priority = tone === "EMERGENCY" || tone === "URGENT" ? "IMMEDIATE" : tone === "ALERT" ? "URGENT" : "STANDARD";

  return [
    {
      stationCode: input.stationCode,
      stationName: input.stationName,
      priority,
      actions: [
        ...(input.resourceDispatch.evacuationRequired ? ["EVACUATE — Platform clearance in progress"] : []),
        ...(input.routeDecision.singleLineWorking ? ["Implement token system for single-line working"] : []),
        ...(input.routeDecision.affectedTrains.some(t => t.newPlatform)
          ? [`Reassign platforms: ${input.routeDecision.affectedTrains.filter(t => t.newPlatform).map(t => `Train ${t.trainNo} → Platform ${t.newPlatform}`).join(", ")}`]
          : []),
        `Deploy ${input.resourceDispatch.units.find(u => u.type === "RPF")?.count ?? 0} RPF to platform entry gates`,
        `Activate PA announcement system — script queued`,
        ...(input.resourceDispatch.medicalRequired ? ["Medical team to Platform 2 — clear passage via Gate 3B"] : []),
        "Update departure boards with revised timings",
      ],
    },
    // Adjacent stations also get directives
    {
      stationCode: input.stationCode === "KYN" ? "KJT" : "KYN",
      stationName: input.stationCode === "KYN" ? "Karjat" : "Kalyan Junction",
      priority: priority === "IMMEDIATE" ? "URGENT" : "STANDARD",
      actions: [
        input.routeDecision.shutdownRequired
          ? "Prepare to receive diverted passengers — open all gates"
          : "Continue normal operations — monitor for cascading delays",
        `Expect ${Math.round(input.affectedPassengers * 0.3).toLocaleString()} passengers diverted from ${input.stationName}`,
      ],
    },
  ];
}

// ─── Main service ─────────────────────────────────────────────────────────────

export function generateResponse(input: ResponseInput): ResponseAgentOutput {
  const start = Date.now();
  const tone = selectTone(input.severity);

  const paScript = (PA_TEMPLATES[tone] ?? PA_TEMPLATES.CALM)(input);
  const tickerMessage = (TICKER_TEMPLATES[tone] ?? TICKER_TEMPLATES.CALM)(input);
  const stationDirectives = generateDirectives(input);

  const appNotification =
    `🚨 ${input.stationName}: ${input.incidentTitle}. ` +
    `${input.routeDecision.delaySavedMins > 0 ? `Delays reduced by ${input.routeDecision.delaySavedMins}m via alternate route.` : "Services affected."}` +
    ` ${input.affectedPassengers.toLocaleString()} passengers impacted. Check app for updates.`;

  return {
    paScript,
    tickerMessage,
    appNotification,
    stationDirectives,
    toneLevel: tone,
    broadcastChannels: [
      "PA System — All platforms",
      "Passenger App — Push notification",
      "Station Display Boards",
      "RailSathi Ops Dashboard",
      ...(tone === "EMERGENCY" || tone === "URGENT" ? ["Railway Board Emergency Line"] : []),
    ],
    processingMs: Date.now() - start,
  };
}
