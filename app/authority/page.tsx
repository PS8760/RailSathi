"use client";

/**
 * Authority Dashboard — Operational Intelligence Screen
 *
 * Shows the authority-only view of an incident:
 *   - Incident headline + priority level + response level badge
 *   - Risk summary (safety, crowd, route intelligence)
 *   - Action plan (urgency-sorted, owner-tagged, expandable)
 *   - Escalation decision with notification parties
 *   - Resource recommendations
 *   - Confidence score with per-factor breakdown
 *   - Resolution breakdown (why 195 min?)
 *   - Incident timeline
 *   - Full authority advisory text
 *
 * Data source: POST /api/agents/response/authority-view
 * Role required: ADMIN, OPERATIONS_OFFICER
 * Refresh: manual + every 5 min when incident is ACTIVE
 *
 * This screen is designed for the Railway Command Center dashboard.
 */

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import { useApiFetch } from "../context/AuthContext";
import { useIncidentAnalysis } from "../hooks/useIncidentAnalysis";
import type { AuthorityView } from "../../agents/response/types/authority-view.types";
import type { GeminiAction, ResourceRecommendation, TimelineEvent } from "../../agents/response/gemini/gemini-response.types";

// ─── Demo input (same as passenger page — replace with real incident data) ────
const DEMO_INPUT = {
  incidentId: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568",
  safety: {
    incidentId: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568",
    riskLevel: "HIGH", hazards: [{ code: "SIGNAL_FAILURE", description: "Signal failure at Platform 3", confidence: 0.95 }],
    evacuationRequired: false, affectedPassengerCount: 1200, assessedAt: new Date().toISOString(),
  },
  crowd: {
    incidentId: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568",
    platforms: [
      { platformId: "P3", platformName: "Platform 3", occupancyPercent: 92, densityLevel: "OVERCROWDED", flowRate: "SLOW" },
      { platformId: "P5", platformName: "Platform 5", occupancyPercent: 28, densityLevel: "SPARSE", flowRate: "SMOOTH" },
    ],
    stationDensityLevel: "DENSE", totalPassengersOnsite: 8500, bottleneckPlatformIds: ["P3"],
    assessedAt: new Date().toISOString(),
  },
  route: {
    incidentId: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568",
    affectedTrains: [
      { trainNumber: "12951", scheduledDeparture: new Date().toISOString(), estimatedDelay: 90, impact: "MAJOR_DELAY", alternativeRouteAvailable: true },
    ],
    suggestedReroute: "Divert via Platform 5 using Loop Line",
    impactedTrainCount: 3, totalDelayMinutes: 270, assessedAt: new Date().toISOString(),
  },
  resources: {
    incidentId: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568",
    availableResources: [
      { resourceType: "SECURITY_PERSONNEL", availableUnits: 12, deployedUnits: 4, responseTimeMinutes: 5 },
      { resourceType: "MEDICAL_TEAM", availableUnits: 0, deployedUnits: 0, responseTimeMinutes: 10 },
    ],
    resourceGaps: ["MEDICAL_TEAM"], nearbyStations: ["Dadar", "Bandra"],
    assessedAt: new Date().toISOString(),
  },
};

// ─── Priority config ──────────────────────────────────────────────────────────
const PRIORITY_CONFIG: Record<string, { color: string; bg: string; border: string; glow: string }> = {
  LOW:      { color: "#15803D", bg: "#F0FDF4", border: "#BBF7D0", glow: "#22C55E" },
  MEDIUM:   { color: "#B45309", bg: "#FFFBEB", border: "#FDE68A", glow: "#F59E0B" },
  HIGH:     { color: "#B91C1C", bg: "#FEF2F2", border: "#FECACA", glow: "#EF4444" },
  CRITICAL: { color: "#450A0A", bg: "#FEE2E2", border: "#FCA5A5", glow: "#EF4444" },
};

const URGENCY_CONFIG: Record<string, { color: string; bg: string; order: number }> = {
  IMMEDIATE:      { color: "#EF4444", bg: "#FEF2F2", order: 0 },
  WITHIN_5_MIN:   { color: "#F59E0B", bg: "#FFFBEB", order: 1 },
  WITHIN_15_MIN:  { color: "#2563EB", bg: "#EFF6FF", order: 2 },
  WITHIN_30_MIN:  { color: "#8B5CF6", bg: "#F5F3FF", order: 3 },
  AS_NEEDED:      { color: "#64748B", bg: "#F8FAFC", order: 4 },
};

// ─── Sub-components ───────────────────────────────────────────────────────────

function PriorityBadge({ level, responseLevel }: { level: string; responseLevel: string }) {
  const cfg = PRIORITY_CONFIG[level] ?? PRIORITY_CONFIG.MEDIUM;
  return (
    <div className="flex items-center gap-2">
      <span className="text-[12px] font-bold px-2.5 py-1 rounded-lg" style={{ color: cfg.color, background: cfg.bg, border: `1px solid ${cfg.border}` }}>
        {level}
      </span>
      <span className="text-[12px] font-bold px-2.5 py-1 rounded-lg bg-[#0F172A] text-white">{responseLevel}</span>
    </div>
  );
}

function RiskSummaryCard({ view }: { view: AuthorityView }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {[
        { label: "Safety Risk",        value: view.riskSummary.safetyRiskLevel,                     sub: view.riskSummary.evacuationRequired ? "⚠ EVACUATION" : "No evacuation", color: PRIORITY_CONFIG[view.riskSummary.safetyRiskLevel === "MODERATE" ? "MEDIUM" : view.riskSummary.safetyRiskLevel]?.color ?? "#64748B" },
        { label: "Passengers At Risk", value: view.riskSummary.affectedPassengerCount.toLocaleString(), sub: `${view.crowdIntelligence.totalPassengersOnsite.toLocaleString()} onsite`, color: "#F59E0B" },
        { label: "Trains Affected",    value: String(view.routeIntelligence.impactedTrainCount),      sub: `${view.routeIntelligence.totalDelayMinutes} min total delay`, color: "#2563EB" },
        { label: "Confidence",         value: `${Math.round(view.confidenceScore * 100)}%`,           sub: view.incidentStatus, color: "#22C55E" },
      ].map((item, i) => (
        <motion.div
          key={item.label}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.07 }}
          className="rounded-xl border border-[#E2E8F0] bg-white p-4"
        >
          <p className="text-[9px] font-bold uppercase tracking-widest text-[#94A3B8] mb-1">{item.label}</p>
          <p className="text-[22px] font-bold leading-none" style={{ color: item.color }}>{item.value}</p>
          <p className="text-[11px] text-[#94A3B8] mt-1">{item.sub}</p>
        </motion.div>
      ))}
    </div>
  );
}

function ActionPlanCard({ actions }: { actions: GeminiAction[] }) {
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Action Plan</p>
        <span className="text-[10px] text-[#94A3B8]">{actions.length} actions</span>
      </div>
      <div className="divide-y divide-[#F1F5F9]">
        {actions.map((action, i) => {
          const urgency = URGENCY_CONFIG[action.urgency] ?? URGENCY_CONFIG.AS_NEEDED;
          return (
            <motion.div
              key={action.actionCode}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.04 }}
              className="flex items-start gap-3 px-4 py-3 hover:bg-[#F8FAFC] transition-colors"
            >
              <span
                className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md flex-shrink-0 mt-0.5 whitespace-nowrap"
                style={{ color: urgency.color, background: urgency.bg }}
              >
                {action.urgency.replace(/_/g, " ")}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-[12px] font-semibold text-[#0F172A] leading-tight">{action.actionCode.replace(/_/g, " ")}</p>
                <p className="text-[11px] text-[#64748B] leading-snug mt-0.5">{action.description}</p>
              </div>
              <span className="text-[10px] text-[#94A3B8] font-medium flex-shrink-0 mt-0.5">{action.assignedTo}</span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function EscalationCard({ view }: { view: AuthorityView }) {
  const esc = view.escalationDecision;
  const isRequired = esc.required;
  return (
    <div className={`rounded-xl border-2 p-4 ${isRequired ? "border-[#EF4444] bg-[#FEF2F2]" : "border-[#E2E8F0] bg-white"}`}>
      <div className="flex items-center gap-2 mb-2">
        <span className={`text-[11px] font-bold uppercase tracking-wider ${isRequired ? "text-[#B91C1C]" : "text-[#22C55E]"}`}>
          {isRequired ? "⚠ Escalation Required" : "✓ No Escalation Required"}
        </span>
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${isRequired ? "bg-[#FCA5A5] text-[#7F1D1D]" : "bg-[#BBF7D0] text-[#14532D]"}`}>
          {esc.level}
        </span>
      </div>
      <p className="text-[12px] text-[#475569] mb-3 leading-snug">{esc.reason}</p>
      {esc.notifyParties.length > 0 && (
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] mb-1.5">Notify</p>
          <div className="flex flex-wrap gap-1.5">
            {esc.notifyParties.map((party) => (
              <span key={party} className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-white border border-[#E2E8F0] text-[#0F172A]">
                {party}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ResourceRecommendationsCard({ recommendations }: { recommendations: ResourceRecommendation[] }) {
  if (!recommendations.length) return null;
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-[#F1F5F9] bg-[#F8FAFC]">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Resource Recommendations</p>
      </div>
      <div className="divide-y divide-[#F1F5F9]">
        {recommendations.map((rec, i) => {
          const urgency = URGENCY_CONFIG[rec.urgency] ?? URGENCY_CONFIG.AS_NEEDED;
          return (
            <div key={i} className="flex items-start gap-3 px-4 py-3">
              <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md flex-shrink-0 mt-0.5" style={{ color: urgency.color, background: urgency.bg }}>
                {rec.urgency.replace(/_/g, " ")}
              </span>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[12px] font-semibold text-[#0F172A]">{rec.unitCount}× {rec.resourceType.replace(/_/g, " ")}</span>
                  <span className="text-[10px] text-[#64748B]">→ {rec.deployTo}</span>
                </div>
                <p className="text-[11px] text-[#94A3B8] mt-0.5">{rec.reason}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ConfidenceCard({ view }: { view: AuthorityView }) {
  const breakdown = view.confidenceBreakdown;
  const items = [
    { label: "Hazard Detection",    value: breakdown.hazardConfidence },
    { label: "Resource Data",       value: breakdown.resourceCompleteness },
    { label: "Agent Consistency",   value: breakdown.agentConsistency },
    { label: "Reroute Certainty",   value: breakdown.rerouteCertainty },
    { label: "Passenger Estimate",  value: breakdown.passengerEstimateQuality },
  ];
  const overall = view.confidenceScore;
  const overallColor = overall >= 0.8 ? "#22C55E" : overall >= 0.6 ? "#F59E0B" : "#EF4444";

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
      <div className="flex items-center justify-between mb-4">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Confidence Score</p>
        <span className="text-[24px] font-bold" style={{ color: overallColor }}>{Math.round(overall * 100)}%</span>
      </div>
      <div className="flex flex-col gap-2.5">
        {items.map((item) => (
          <div key={item.label}>
            <div className="flex justify-between items-center mb-1">
              <span className="text-[11px] text-[#64748B]">{item.label}</span>
              <span className="text-[11px] font-semibold text-[#0F172A]">{Math.round(item.value * 100)}%</span>
            </div>
            <div className="h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
              <motion.div
                className="h-full rounded-full"
                style={{ background: item.value >= 0.8 ? "#22C55E" : item.value >= 0.6 ? "#F59E0B" : "#EF4444" }}
                initial={{ width: 0 }}
                animate={{ width: `${item.value * 100}%` }}
                transition={{ duration: 0.8, ease: "easeOut" }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ResolutionBreakdownCard({ view }: { view: AuthorityView }) {
  const b = view.resolutionBreakdown;
  const items = [
    { label: "Incident Type Base",   value: b.incidentTypeBase,       color: "#2563EB" },
    { label: "Risk Level",           value: b.riskLevelAdder,         color: "#8B5CF6" },
    { label: "Train Delays",         value: b.trainDelayContribution,  color: "#F59E0B" },
    { label: "Resource Gaps",        value: b.resourceGapPenalty,      color: "#EF4444" },
    { label: "Passenger Volume",     value: b.passengerCountPenalty,   color: "#F59E0B" },
    { label: "Evacuation",           value: b.evacuationPenalty,       color: "#EF4444" },
  ].filter((i) => i.value > 0);

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
      <div className="flex items-center justify-between mb-4">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Est. Resolution</p>
        <span className="text-[24px] font-bold text-[#0F172A]">{view.estimatedResolutionMinutes} min</span>
      </div>
      <div className="flex flex-col gap-2">
        {items.map((item) => (
          <div key={item.label} className="flex items-center justify-between">
            <span className="text-[11px] text-[#64748B]">{item.label}</span>
            <span className="text-[12px] font-semibold" style={{ color: item.color }}>+{item.value} min</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TimelineCard({ events }: { events: TimelineEvent[] }) {
  const sourceColors: Record<string, string> = {
    SAFETY_AGENT:   "#F59E0B",
    CROWD_AGENT:    "#8B5CF6",
    ROUTE_AGENT:    "#0EA5E9",
    RESOURCE_AGENT: "#22C55E",
    COMMAND_AI:     "#2563EB",
  };

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-[#F1F5F9] bg-[#F8FAFC]">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Incident Timeline</p>
      </div>
      <div className="p-4 flex flex-col gap-3">
        {events.map((event, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.06 }}
            className="flex items-start gap-3"
          >
            <div className="flex flex-col items-center gap-1">
              <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: sourceColors[event.source] ?? "#94A3B8" }} />
              {i < events.length - 1 && <div className="w-px flex-1 min-h-[16px] bg-[#E2E8F0]" />}
            </div>
            <div className="flex-1 pb-1">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] font-mono text-[#94A3B8]">
                  {new Date(event.time).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                </span>
                <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: sourceColors[event.source] ?? "#94A3B8" }}>
                  {event.source.replace(/_/g, " ")}
                </span>
              </div>
              <p className="text-[12px] text-[#475569] leading-snug">{event.event}</p>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ─── Main authority screen ────────────────────────────────────────────────────

function AuthorityViewContent({ view, isMock }: { view: AuthorityView; isMock: boolean }) {
  const priority = PRIORITY_CONFIG[view.priorityLevel] ?? PRIORITY_CONFIG.MEDIUM;

  return (
    <div className="flex flex-col gap-5">
      {/* Mock banner */}
      {isMock && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#FFFBEB] border border-[#FDE68A]">
          <span className="text-[10px] font-bold text-[#B45309] uppercase tracking-wider">Demo Mode</span>
          <span className="text-[11px] text-[#92400E]">AI unavailable — rule-based analysis</span>
          <span className="ml-auto text-[10px] text-[#94A3B8] font-mono">model: {view.model}</span>
        </div>
      )}

      {/* Incident header */}
      <div className="rounded-2xl border-2 p-5" style={{ borderColor: priority.border, background: priority.bg }}>
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
          <div>
            <PriorityBadge level={view.priorityLevel} responseLevel={view.responseLevel} />
            <h1 className="text-[18px] font-bold text-[#0F172A] mt-2 leading-tight">{view.incidentHeadline}</h1>
          </div>
          <span className={`text-[10px] font-bold px-2.5 py-1.5 rounded-lg flex-shrink-0 ${
            view.incidentStatus === "ACTIVE" ? "bg-[#FEF2F2] text-[#B91C1C]" :
            view.incidentStatus === "CONTAINED" ? "bg-[#FFFBEB] text-[#B45309]" :
            "bg-[#F0FDF4] text-[#15803D]"
          }`}>
            ● {view.incidentStatus}
          </span>
        </div>
        <p className="text-[13px] text-[#475569] leading-relaxed">{view.situationNarrative}</p>
        <p className="text-[10px] text-[#94A3B8] font-mono mt-2">
          Generated: {new Date(view.generatedAt).toLocaleTimeString("en-IN")} · Next review: {new Date(view.nextReviewTime).toLocaleTimeString("en-IN")}
        </p>
      </div>

      {/* Risk summary KPIs */}
      <RiskSummaryCard view={view} />

      {/* Escalation — prominent when required */}
      <EscalationCard view={view} />

      {/* Action plan */}
      <ActionPlanCard actions={view.actionPlan} />

      {/* Resource recommendations */}
      <ResourceRecommendationsCard recommendations={view.resourceRecommendations} />

      {/* Analytics row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <ConfidenceCard view={view} />
        <ResolutionBreakdownCard view={view} />
      </div>

      {/* Timeline */}
      {view.incidentTimeline.length > 0 && (
        <TimelineCard events={view.incidentTimeline} />
      )}

      {/* Authority advisory */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-[#F1F5F9] bg-[#F8FAFC]">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Authority Advisory</p>
        </div>
        <pre className="text-[12px] text-[#475569] p-4 whitespace-pre-wrap font-sans leading-relaxed">
          {view.authorityAdvisory}
        </pre>
      </div>

      {/* Affected zones */}
      {view.affectedZones.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] self-center">Affected Zones:</span>
          {view.affectedZones.map((zone) => (
            <span key={zone} className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]">
              {zone}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Prisma Incident shape (minimal — only fields we need) ────────────────────
interface PrismaIncident {
  id:          string;
  title:       string;
  type:        string;
  severity:    string;
  status:      string;
  location:    string;
  createdAt:   string;
}

/**
 * Build a ResponseAgentRequestSchema payload from a Prisma Incident record.
 * The four sub-agent outputs are synthesised from the incident's known fields
 * using the same approach used in the passenger report form.
 * No extra specialist agents are called.
 */
function buildPayloadFromIncident(incident: PrismaIncident) {
  const now          = new Date().toISOString();
  const incidentId   = incident.id;

  const riskLevel =
    incident.severity === "CRITICAL" ? "CRITICAL" :
    incident.severity === "HIGH"     ? "HIGH"      :
    incident.severity === "MEDIUM"   ? "MODERATE"  : "LOW";

  const estimatedDelay =
    incident.type === "DELAY"          ? 90  :
    incident.type === "SIGNAL_FAILURE" ? 120 :
    incident.type === "DERAILMENT"     ? 180 : 60;

  return {
    incidentId,
    safety: {
      incidentId,
      riskLevel,
      hazards: [{ code: incident.type, description: incident.title, confidence: 0.90 }],
      evacuationRequired: incident.severity === "CRITICAL",
      affectedPassengerCount: incident.severity === "CRITICAL" ? 2000 : incident.severity === "HIGH" ? 1200 : 500,
      assessedAt: incident.createdAt ?? now,
    },
    crowd: {
      incidentId,
      platforms: [
        { platformId: "P1", platformName: "Platform 1", occupancyPercent: 70, densityLevel: "DENSE" as const,   flowRate: "SLOW" as const   },
        { platformId: "P2", platformName: "Platform 2", occupancyPercent: 40, densityLevel: "NORMAL" as const,  flowRate: "SMOOTH" as const },
      ],
      stationDensityLevel: "DENSE" as const,
      totalPassengersOnsite: 3500,
      bottleneckPlatformIds: ["P1"],
      assessedAt: incident.createdAt ?? now,
    },
    route: {
      incidentId,
      affectedTrains: [
        { trainNumber: "12951", scheduledDeparture: now, estimatedDelay, impact: "MAJOR_DELAY" as const, alternativeRouteAvailable: true },
      ],
      suggestedReroute: incident.type === "SIGNAL_FAILURE" ? "Use alternate platform" : null,
      impactedTrainCount: 2,
      totalDelayMinutes: estimatedDelay * 2,
      assessedAt: incident.createdAt ?? now,
    },
    resources: {
      incidentId,
      availableResources: [
        { resourceType: "SECURITY_PERSONNEL" as const, availableUnits: 8,  deployedUnits: 2, responseTimeMinutes: 5  },
        { resourceType: "MEDICAL_TEAM"        as const, availableUnits: 2,  deployedUnits: 0, responseTimeMinutes: 10 },
        { resourceType: "MAINTENANCE_CREW"    as const, availableUnits: 4,  deployedUnits: 1, responseTimeMinutes: 15 },
      ],
      resourceGaps:   incident.severity === "CRITICAL" ? ["EMERGENCY_SERVICES" as const] : [],
      nearbyStations: ["Dadar", "Bandra"],
      assessedAt: incident.createdAt ?? now,
    },
  };
}

// ─── Page ──────────────────────────────────────────────────────────────────────

export default function AuthorityPage() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { apiFetch } = useApiFetch();
  const router = useRouter();

  // List of incidents from GET /api/incidents
  const [incidents,          setIncidents]          = useState<PrismaIncident[]>([]);
  const [incidentsLoading,   setIncidentsLoading]   = useState(false);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);

  // Redirect if not authorized
  useEffect(() => {
    if (!authLoading && (!isAuthenticated || (user?.role !== "ADMIN" && user?.role !== "OPERATIONS_OFFICER"))) {
      router.replace("/login");
    }
  }, [authLoading, isAuthenticated, user, router]);

  // Fetch real incidents once authenticated
  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    if (user?.role !== "ADMIN" && user?.role !== "OPERATIONS_OFFICER") return;

    setIncidentsLoading(true);
    apiFetch("/incidents")
      .then(async (res) => {
        if (!res.ok) return;
        const body = await res.json();
        const list: PrismaIncident[] = body?.data ?? body ?? [];
        setIncidents(list);
        // Pre-select the most recent OPEN incident, fall back to first
        const open = list.find((i) => i.status === "OPEN" || i.status === "IN_PROGRESS");
        setSelectedIncidentId((open ?? list[0])?.id ?? null);
      })
      .catch(() => {/* non-fatal — will fall back to demo */})
      .finally(() => setIncidentsLoading(false));
  // apiFetch is stable
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, isAuthenticated, user?.role]);

  // Build the agent payload from the selected incident, or fall back to DEMO_INPUT
  const selectedIncident = incidents.find((i) => i.id === selectedIncidentId) ?? null;
  const agentInput = selectedIncident
    ? buildPayloadFromIncident(selectedIncident)
    : DEMO_INPUT;

  const canFetch = !authLoading && isAuthenticated &&
    (user?.role === "ADMIN" || user?.role === "OPERATIONS_OFFICER");

  const { authorityView, isLoading, error, isMock, lastFetchedAt, refetch } =
    useIncidentAnalysis(canFetch ? agentInput : null, { refreshIntervalMs: 5 * 60 * 1000 });

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <motion.div animate={{ rotate: 360 }} transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }} className="w-9 h-9 rounded-full border-2 border-[#2563EB] border-t-transparent" />
      </div>
    );
  }

  const severityColor = (s: string) =>
    s === "CRITICAL" ? "#EF4444" : s === "HIGH" ? "#F59E0B" : s === "MEDIUM" ? "#2563EB" : "#22C55E";

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Header */}
      <header className="bg-[#0F172A] border-b border-[#1E293B] sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-5 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xl">🛡️</span>
            <div>
              <p className="text-[13px] font-semibold text-white leading-none">Authority Dashboard</p>
              <p className="text-[10px] text-[#475569] leading-none mt-0.5">Operational Intelligence · Restricted</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {lastFetchedAt && (
              <span className="text-[10px] text-[#475569] font-mono hidden sm:inline">
                {lastFetchedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
              </span>
            )}
            {authorityView && (
              <span className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-md ${
                authorityView.incidentStatus === "ACTIVE" ? "bg-[#EF4444]/20 text-[#EF4444]" : "bg-[#22C55E]/20 text-[#22C55E]"
              }`}>
                ● {authorityView.incidentStatus}
              </span>
            )}
            <button
              onClick={refetch}
              disabled={isLoading}
              className="h-7 px-3 rounded-lg bg-[#1E293B] text-[#94A3B8] hover:text-white text-[11px] font-medium transition-colors disabled:opacity-50 border border-[#334155]"
            >
              {isLoading ? "Loading…" : "Refresh"}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-5 py-8">

        {/* ── Incident selector ── */}
        <div className="mb-6 rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Select Incident</p>
            {incidentsLoading && (
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
                className="w-3.5 h-3.5 rounded-full border-2 border-[#2563EB] border-t-transparent"
              />
            )}
            {incidents.length === 0 && !incidentsLoading && (
              <span className="text-[10px] text-[#94A3B8]">Demo mode — no incidents in DB</span>
            )}
          </div>

          {incidents.length > 0 ? (
            <div className="divide-y divide-[#F1F5F9]">
              {incidents.slice(0, 5).map((inc) => {
                const sc = severityColor(inc.severity);
                const sel = selectedIncidentId === inc.id;
                return (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => setSelectedIncidentId(inc.id)}
                    className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
                      sel ? "bg-[#EFF6FF]" : "hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <div className="w-2 h-2 rounded-full shrink-0" style={{ background: sc }} />
                    <div className="flex-1 min-w-0">
                      <p className={`text-[13px] font-semibold truncate ${sel ? "text-[#1E40AF]" : "text-[#0F172A]"}`}>
                        {inc.title}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {inc.location} · {inc.type.replace(/_/g, " ")}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md" style={{ color: sc, background: sc + "15" }}>
                        {inc.severity}
                      </span>
                      <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-md ${
                        inc.status === "OPEN"        ? "bg-[#FEF2F2] text-[#B91C1C]" :
                        inc.status === "IN_PROGRESS" ? "bg-[#FFFBEB] text-[#B45309]" :
                        "bg-[#F0FDF4] text-[#15803D]"
                      }`}>
                        {inc.status.replace(/_/g, " ")}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : !incidentsLoading ? (
            /* No incidents in DB — show the demo input description */
            <div className="px-4 py-3 flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-[#EF4444] shrink-0" />
              <div className="flex-1">
                <p className="text-[13px] font-semibold text-[#0F172A]">Signal Failure — Platform 3</p>
                <p className="text-[11px] text-[#64748B]">Mumbai Central · Demo incident</p>
              </div>
              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md bg-[#FEF2F2] text-[#B91C1C]">HIGH</span>
            </div>
          ) : null}
        </div>

        {/* Loading */}
        {isLoading && !authorityView && (
          <div className="flex flex-col items-center justify-center py-24 gap-4">
            <motion.div animate={{ rotate: 360 }} transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }} className="w-10 h-10 rounded-full border-2 border-[#2563EB] border-t-transparent" />
            <p className="text-[14px] text-[#64748B]">Generating operational intelligence…</p>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="flex items-center gap-3 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA]">
            <span className="text-xl">⚠️</span>
            <p className="text-[13px] text-[#DC2626]">{error}</p>
          </div>
        )}

        {/* Authority view */}
        {authorityView && <AuthorityViewContent view={authorityView} isMock={isMock} />}
      </main>
    </div>
  );
}
