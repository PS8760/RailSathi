"use client";

/**
 * AgentSimulationPanel — the ultimate piece.
 *
 * Shows the full 5-agent pipeline executing in real-time via SSE.
 * Each agent fires sequentially. Their outputs cascade into each other.
 * When complete, the Ops officer sees the full picture and can act.
 *
 * This is what RailSathi IS — not a dashboard, not a form.
 * It's 65 seconds of autonomous AI making decisions.
 */

import { useState, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useIncidentStore } from "../context/IncidentStore";
import { RAILWAY_SCENARIOS } from "../context/simulationData";

// ─── Types ────────────────────────────────────────────────────────────────────

type AgentStep = "safety" | "crowd" | "route" | "resource" | "response";
type StepStatus = "idle" | "running" | "done" | "error";

interface StepState {
  status: StepStatus;
  elapsedMs: number;
  data: Record<string, unknown> | null;
}

interface PipelineState {
  safety:   StepState;
  crowd:    StepState;
  route:    StepState;
  resource: StepState;
  response: StepState;
}

interface CompleteSummary {
  incidentType: string;
  severity: number;
  riskCategory: string;
  occupancy: number;
  delaySaved: string;
  totalPersonnel: number;
  toneLevel: string;
  paScript: string;
  tickerMessage: string;
  totalElapsedMs: number;
}

const INIT_PIPELINE: PipelineState = {
  safety:   { status: "idle", elapsedMs: 0, data: null },
  crowd:    { status: "idle", elapsedMs: 0, data: null },
  route:    { status: "idle", elapsedMs: 0, data: null },
  resource: { status: "idle", elapsedMs: 0, data: null },
  response: { status: "idle", elapsedMs: 0, data: null },
};

const AGENT_META: Record<AgentStep, { label: string; fullLabel: string; color: string; icon: string; desc: string }> = {
  safety:   { label: "Safety",   fullLabel: "Safety Agent",   color: "#F59E0B", icon: "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z", desc: "Classifies incident, scores severity, flags escalation" },
  crowd:    { label: "Crowd",    fullLabel: "Crowd Agent",    color: "#8B5CF6", icon: "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 7a4 4 0 108 0 4 4 0 00-8 0M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75", desc: "Computes platform density, predicts T+15/30/60" },
  route:    { label: "Route",    fullLabel: "Route Agent",    color: "#0EA5E9", icon: "M3 12h18M3 6h18M3 18h18", desc: "Determines rerouting strategy, calculates delay savings" },
  resource: { label: "Resource", fullLabel: "Resource Agent", color: "#22C55E", icon: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z", desc: "Allocates RPF, engineers, medical per 3 laws" },
  response: { label: "Response", fullLabel: "Response Agent", color: "#EF4444", icon: "M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z", desc: "Generates PA script, ticker, station directives" },
};

const STEP