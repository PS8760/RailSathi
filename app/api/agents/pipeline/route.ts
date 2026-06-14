/**
 * Live Agent Pipeline API — the core of RailSathi.
 *
 * Chains all 5 agents sequentially:
 * Safety → Crowd → Route → Resource → Response
 *
 * Each agent's output feeds the next. This is the 65-second collapse.
 * Real Safety Agent call with OpenAI, rest are deterministic.
 */

import { type NextRequest } from "next/server";
import { assessIncident } from "@/agents/safety/service";
import { analyzeCrowd } from "@/agents/crowd/service";
import { computeRoute } from "@/agents/route/service";
import { allocateResources } from "@/agents/resource/service";
import { generateResponse } from "@/agents/response/service";
import type { CrowdMetricInput } from "@/agents/crowd/types";
import type { RouteInput } from "@/agents/route/service";
import type { ResourceInput } from "@/agents/resource/service";
import type { ResponseInput } from "@/agents/response/service";

export interface PipelineInput {
  incidentTitle: string;
  incidentType: string;
  incidentDescription: string;
  stationCode: string;
  stationName: string;
  severity: number;
  affectedPassengers: number;
  platformOccupancy?: number;
  currentCrowd?: number;
  platformCapacity?: number;
  imageBase64?: string;
}

export interface PipelineOutput {
  incidentId: string;
  totalMs: number;
  stages: {
    safety:   { ms: number; output: any };
    crowd:    { ms: number; output: any };
    route:    { ms: number; output: any };
    resource: { ms: number; output: any };
    response: { ms: number; output: any };
  };
}

export async function POST(request: NextRequest): Promise<Response> {
  const pipelineStart = Date.now();

  let body: PipelineInput;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }

  const {
    incidentTitle,
    incidentType,
    incidentDescription,
    stationCode,
    stationName,
    severity,
    affectedPassengers,
    platformOccupancy = 72,
    currentCrowd = 720,
    platformCapacity = 1000,
  } = body;

  const incidentId = `INC-${Date.now()}`;

  try {
    // ── Stage 1: Safety Agent ─────────────────────────────────────────────────
    const safetyStart = Date.now();
    const apiKey = process.env.OPENAI_API_KEY ?? "";

    let safetyOutput: any;
    if (apiKey) {
      const result = await assessIncident(incidentDescription, apiKey);
      safetyOutput = result.data;
    } else {
      // Deterministic fallback — no API key needed for demo
      safetyOutput = {
        incidentType: incidentType as any,
        severity,
        riskCategory: severity >= 8 ? "HIGH" : severity >= 6 ? "MEDIUM" : "LOW",
        impact: "MULTIPLE" as any,
        urgency: severity >= 8 ? "HIGH" : "MODERATE" as any,
        confidence: 0.92,
        escalationRequired: severity >= 7,
        requiresHumanReview: severity >= 9,
      };
    }
    const safetyMs = Date.now() - safetyStart;

    // ── Stage 2: Crowd Agent ──────────────────────────────────────────────────
    const crowdStart = Date.now();
    const crowdInput: CrowdMetricInput = {
      platform: `${stationName} — Platform 2`,
      capacity: platformCapacity,
      currentCrowd,
      incomingPassengers: Math.round(affectedPassengers * 0.4),
      delayedTrains: severity >= 6 ? 2 : 1,
    };
    const crowdOutput = analyzeCrowd(crowdInput);
    const crowdMs = Date.now() - crowdStart;

    // ── Stage 3: Route Agent ──────────────────────────────────────────────────
    const routeStart = Date.now();
    const routeInput: RouteInput = {
      incidentType,
      location: stationName,
      stationCode,
      severity: safetyOutput.severity ?? severity,
    };
    const routeOutput = computeRoute(routeInput);
    const routeMs = Date.now() - routeStart;

    // ── Stage 4: Resource Agent ───────────────────────────────────────────────
    const resourceStart = Date.now();
    const resourceInput: ResourceInput = {
      incidentType,
      severity: safetyOutput.severity ?? severity,
      stationCode,
      affectedPassengers,
      platformOccupancy: crowdOutput.occupancyPercent,
      safetyEscalationRequired: safetyOutput.escalationRequired,
    };
    const resourceOutput = allocateResources(resourceInput);
    const resourceMs = Date.now() - resourceStart;

    // ── Stage 5: Response Agent ───────────────────────────────────────────────
    const responseStart = Date.now();
    const responseInput: ResponseInput = {
      incidentTitle,
      incidentType,
      stationCode,
      stationName,
      severity: safetyOutput.severity ?? severity,
      affectedPassengers,
      routeDecision: routeOutput,
      resourceDispatch: resourceOutput,
      platformOccupancy: crowdOutput.occupancyPercent,
    };
    const responseOutput = generateResponse(responseInput);
    const responseMs = Date.now() - responseStart;

    const result: PipelineOutput = {
      incidentId,
      totalMs: Date.now() - pipelineStart,
      stages: {
        safety:   { ms: safetyMs,   output: safetyOutput   },
        crowd:    { ms: crowdMs,    output: crowdOutput    },
        route:    { ms: routeMs,    output: routeOutput    },
        resource: { ms: resourceMs, output: resourceOutput },
        response: { ms: responseMs, output: responseOutput },
      },
    };

    return Response.json({ success: true, data: result }, { status: 200 });

  } catch (error) {
    const message = error instanceof Error ? error.message : "Pipeline error";
    return Response.json({ success: false, error: message }, { status: 500 });
  }
}
