"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth, useApiFetch, ROLE_CONFIG } from "../context/AuthContext";
import PageTransition from "../components/PageTransition";
import type { AuthorityView } from "../../agents/response/types/authority-view.types";
import type { GeminiAction, ResourceRecommendation, TimelineEvent } from "../../agents/response/gemini/gemini-response.types";
import type { PassengerView } from "../../agents/response/types/passenger-view.types";

// ─── Passenger report shapes (matches GET /passenger/reports) ─────────────────
interface ReportSummary {
  id:           string;
  reporterName: string;
  incidentType: string;
  location:     string;
  trainNumber:  string | null;
  status:       string;
  createdAt:    string;
  announcement: { id: string; title: string; createdAt: string } | null;
}

interface ReportDetail extends ReportSummary {
  reporterEmail: string;
  description:   string | null;
  passengerView: PassengerView;
  authorityView: AuthorityView | null;
}

interface StoredAnnouncement {
  id:        string;
  title:     string;
  body:      string;
  createdAt: string;
}

// ─── Animated counter ─────────────────────────────────────────────────────────
function AnimNum({ value }: { value: string }) {
  const [display, setDisplay] = useState("0");
  useEffect(() => {
    const num = parseFloat(value.replace(/[^0-9.]/g, ""));
    if (isNaN(num)) { setDisplay(value); return; }
    const suffix = value.replace(/[0-9.]/g, "");
    const steps = 24;
    let i = 0;
    const id = setInterval(() => {
      i++;
      const v = num * (1 - Math.pow(1 - i / steps, 3));
      setDisplay((Number.isInteger(num) ? Math.round(v) : v.toFixed(1)) + suffix);
      if (i >= steps) clearInterval(id);
    }, 40);
    return () => clearInterval(id);
  }, [value]);
  return <>{display}</>;
}

// ─── KPI cards per role ───────────────────────────────────────────────────────
const CARDS: Record<string, { label: string; value: string; sub: string; color: string; icon: string }[]> = {
  OPERATIONS_OFFICER: [
    { label: "Active Incidents",    value: "07",    sub: "2 critical",          color: "#EF4444", icon: "M12 9v2m0 4h.01M12 2L2 19h20L12 2z" },
    { label: "Affected Passengers", value: "12.5K", sub: "+1.2K pending",       color: "#F59E0B", icon: "M17 20h5v-2a3 3 0 0 0-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 0 1 5.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 0 1 9.288 0M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" },
    { label: "Agent Response Time", value: "65 s",  sub: "avg. this shift",     color: "#2563EB", icon: "M13 10V3L4 14h7v7l9-11h-7z" },
    { label: "System Health",       value: "99.6%", sub: "all systems nominal", color: "#22C55E", icon: "M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" },
  ],
  ADMIN: [
    { label: "Total Users",     value: "142",   sub: "across all stations", color: "#7C3AED", icon: "M12 4.354a4 4 0 1 1 0 5.292M15 21H3v-1a6 6 0 0 1 12 0v1zm0 0h6v-1a6 6 0 0 0-9-5.197M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z" },
    { label: "Active Sessions", value: "38",    sub: "online now",          color: "#2563EB", icon: "M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2v-4M9 21H5a2 2 0 0 0-2-2v-4m0 0h18" },
    { label: "Stations Online", value: "24/24", sub: "full coverage",       color: "#22C55E", icon: "M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3V7z" },
    { label: "System Uptime",   value: "99.6%", sub: "30-day average",      color: "#22C55E", icon: "M9 19v-6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2zm0 0V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v10m-6 0a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2m0 0V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z" },
  ],
  STATION_MANAGER: [
    { label: "Platform Status", value: "4/5",  sub: "1 congested",  color: "#F59E0B", icon: "M4 5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5zM4 13a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-6zM16 13a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1v-6z" },
    { label: "Avg Occupancy",   value: "61%",  sub: "platform avg.", color: "#F59E0B", icon: "M9 19v-6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2zm0 0V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v10m-6 0a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2m0 0V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z" },
    { label: "Active Staff",    value: "18",   sub: "on duty now",  color: "#2563EB", icon: "M17 20h5v-2a3 3 0 0 0-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 0 1 5.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 0 1 9.288 0M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" },
    { label: "Incidents Today", value: "02",   sub: "1 resolved",   color: "#22C55E", icon: "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2M9 12l2 2 4-4" },
  ],
};

const RECENT_ACTIONS = [
  { time: "09:41", text: "Agent flow dispatched for Train 12951 delay",     type: "alert"   },
  { time: "09:38", text: "Platform 3 occupancy threshold breached — 92%",   type: "warning" },
  { time: "09:30", text: "4 security personnel deployed to Platform 3",      type: "action"  },
  { time: "09:22", text: "PA announcement queued — diversion to Platform 5", type: "action"  },
  { time: "08:55", text: "Train 22119 arrived on schedule — Platform 1",     type: "ok"      },
];

const typeColors: Record<string, string> = {
  alert: "#EF4444", warning: "#F59E0B", action: "#2563EB", ok: "#22C55E",
};

// ─── Shared demo input for the Agent tab ─────────────────────────────────────
// The agent tab uses the same signal-failure incident used in /authority.
// In Step 5 this will be replaced by a real incident selector.
const AGENT_DEMO_INPUT = {
  incidentId: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568",
  safety: {
    incidentId: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568",
    riskLevel: "HIGH",
    hazards: [{ code: "SIGNAL_FAILURE", description: "Signal failure at Platform 3", confidence: 0.95 }],
    evacuationRequired: false,
    affectedPassengerCount: 1200,
    assessedAt: new Date().toISOString(),
  },
  crowd: {
    incidentId: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568",
    platforms: [
      { platformId: "P3", platformName: "Platform 3", occupancyPercent: 92, densityLevel: "OVERCROWDED", flowRate: "SLOW" },
      { platformId: "P5", platformName: "Platform 5", occupancyPercent: 28, densityLevel: "SPARSE",      flowRate: "SMOOTH" },
    ],
    stationDensityLevel: "DENSE",
    totalPassengersOnsite: 8500,
    bottleneckPlatformIds: ["P3"],
    assessedAt: new Date().toISOString(),
  },
  route: {
    incidentId: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568",
    affectedTrains: [
      { trainNumber: "12951", scheduledDeparture: new Date().toISOString(), estimatedDelay: 90, impact: "MAJOR_DELAY", alternativeRouteAvailable: true },
    ],
    suggestedReroute: "Divert via Platform 5 using Loop Line",
    impactedTrainCount: 3,
    totalDelayMinutes: 270,
    assessedAt: new Date().toISOString(),
  },
  resources: {
    incidentId: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568",
    availableResources: [
      { resourceType: "SECURITY_PERSONNEL", availableUnits: 12, deployedUnits: 4, responseTimeMinutes: 5 },
      { resourceType: "MEDICAL_TEAM",        availableUnits: 0,  deployedUnits: 0, responseTimeMinutes: 10 },
    ],
    resourceGaps: ["MEDICAL_TEAM"],
    nearbyStations: ["Dadar", "Bandra"],
    assessedAt: new Date().toISOString(),
  },
};

// ─── Authority view display components ───────────────────────────────────────
// These mirror the components in /authority/page.tsx, kept inline to avoid
// a circular import. They are only rendered inside the "agent" tab.

const PRIORITY_CFG: Record<string, { color: string; bg: string; border: string }> = {
  LOW:      { color: "#15803D", bg: "#F0FDF4", border: "#BBF7D0" },
  MEDIUM:   { color: "#B45309", bg: "#FFFBEB", border: "#FDE68A" },
  HIGH:     { color: "#B91C1C", bg: "#FEF2F2", border: "#FECACA" },
  CRITICAL: { color: "#450A0A", bg: "#FEE2E2", border: "#FCA5A5" },
};

const URGENCY_CFG: Record<string, { color: string; bg: string }> = {
  IMMEDIATE:     { color: "#EF4444", bg: "#FEF2F2" },
  WITHIN_5_MIN:  { color: "#F59E0B", bg: "#FFFBEB" },
  WITHIN_15_MIN: { color: "#2563EB", bg: "#EFF6FF" },
  WITHIN_30_MIN: { color: "#8B5CF6", bg: "#F5F3FF" },
  AS_NEEDED:     { color: "#64748B", bg: "#F8FAFC" },
};

function AgentKPIRow({ view }: { view: AuthorityView }) {
  const items = [
    { label: "Priority",           value: view.priorityLevel,                                  color: PRIORITY_CFG[view.priorityLevel]?.color ?? "#64748B" },
    { label: "Passengers At Risk", value: view.riskSummary.affectedPassengerCount.toLocaleString(), color: "#F59E0B" },
    { label: "Trains Affected",    value: String(view.routeIntelligence.impactedTrainCount),    color: "#2563EB" },
    { label: "Confidence",         value: `${Math.round(view.confidenceScore * 100)}%`,         color: "#22C55E" },
  ];
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {items.map((item, i) => (
        <motion.div
          key={item.label}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.07 }}
          className="rounded-xl border border-[#E2E8F0] bg-white p-4"
        >
          <p className="text-[9px] font-bold uppercase tracking-widest text-[#94A3B8] mb-1">{item.label}</p>
          <p className="text-[22px] font-bold leading-none" style={{ color: item.color }}>{item.value}</p>
        </motion.div>
      ))}
    </div>
  );
}

function AgentEscalation({ view }: { view: AuthorityView }) {
  const esc = view.escalationDecision;
  return (
    <div className={`rounded-xl border-2 p-4 ${esc.required ? "border-[#EF4444] bg-[#FEF2F2]" : "border-[#E2E8F0] bg-white"}`}>
      <div className="flex items-center gap-2 mb-1.5">
        <span className={`text-[11px] font-bold uppercase tracking-wider ${esc.required ? "text-[#B91C1C]" : "text-[#22C55E]"}`}>
          {esc.required ? "⚠ Escalation Required" : "✓ No Escalation Required"}
        </span>
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${esc.required ? "bg-[#FCA5A5] text-[#7F1D1D]" : "bg-[#BBF7D0] text-[#14532D]"}`}>
          {esc.level}
        </span>
      </div>
      <p className="text-[12px] text-[#475569] leading-snug mb-2">{esc.reason}</p>
      {esc.notifyParties.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {esc.notifyParties.map((p) => (
            <span key={p} className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-white border border-[#E2E8F0] text-[#0F172A]">{p}</span>
          ))}
        </div>
      )}
    </div>
  );
}

function AgentActionPlan({ actions }: { actions: GeminiAction[] }) {
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Action Plan</p>
        <span className="text-[10px] text-[#94A3B8]">{actions.length} actions</span>
      </div>
      <div className="divide-y divide-[#F1F5F9]">
        {actions.map((action, i) => {
          const u = URGENCY_CFG[action.urgency] ?? URGENCY_CFG.AS_NEEDED;
          return (
            <motion.div
              key={action.actionCode}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.04 }}
              className="flex items-start gap-3 px-4 py-3 hover:bg-[#F8FAFC] transition-colors"
            >
              <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md shrink-0 mt-0.5 whitespace-nowrap" style={{ color: u.color, background: u.bg }}>
                {action.urgency.replace(/_/g, " ")}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-[12px] font-semibold text-[#0F172A] leading-tight">{action.actionCode.replace(/_/g, " ")}</p>
                <p className="text-[11px] text-[#64748B] leading-snug mt-0.5">{action.description}</p>
              </div>
              <span className="text-[10px] text-[#94A3B8] font-medium shrink-0 mt-0.5">{action.assignedTo}</span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function AgentResources({ recommendations }: { recommendations: ResourceRecommendation[] }) {
  if (!recommendations.length) return null;
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-[#F1F5F9] bg-[#F8FAFC]">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Resource Recommendations</p>
      </div>
      <div className="divide-y divide-[#F1F5F9]">
        {recommendations.map((rec, i) => {
          const u = URGENCY_CFG[rec.urgency] ?? URGENCY_CFG.AS_NEEDED;
          return (
            <div key={i} className="flex items-start gap-3 px-4 py-3">
              <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md shrink-0 mt-0.5" style={{ color: u.color, background: u.bg }}>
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

function AgentTimeline({ events }: { events: TimelineEvent[] }) {
  if (!events.length) return null;
  const sourceColors: Record<string, string> = {
    SAFETY_AGENT: "#F59E0B", CROWD_AGENT: "#8B5CF6", ROUTE_AGENT: "#0EA5E9",
    RESOURCE_AGENT: "#22C55E", COMMAND_AI: "#2563EB",
  };
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-[#F1F5F9] bg-[#F8FAFC]">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Incident Timeline</p>
      </div>
      <div className="p-4 flex flex-col gap-3">
        {events.map((ev, i) => (
          <div key={i} className="flex items-start gap-3">
            <div className="flex flex-col items-center gap-1">
              <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: sourceColors[ev.source] ?? "#94A3B8" }} />
              {i < events.length - 1 && <div className="w-px flex-1 min-h-[16px] bg-[#E2E8F0]" />}
            </div>
            <div className="flex-1 pb-1">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] font-mono text-[#94A3B8]">
                  {new Date(ev.time).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                </span>
                <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: sourceColors[ev.source] ?? "#94A3B8" }}>
                  {ev.source.replace(/_/g, " ")}
                </span>
              </div>
              <p className="text-[12px] text-[#475569] leading-snug">{ev.event}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Reports tab ─────────────────────────────────────────────────────────────
// Shows incoming passenger reports. Clicking one loads the stored analysis
// and provides a "Publish Advisory" button to close the loop.

function ReportsTab() {
  const { apiFetch } = useApiFetch();

  const [reports,         setReports]         = useState<ReportSummary[]>([]);
  const [reportsLoading,  setReportsLoading]  = useState(false);
  const [reportsError,    setReportsError]    = useState<string | null>(null);

  const [selectedId,      setSelectedId]      = useState<string | null>(null);
  const [detail,          setDetail]          = useState<ReportDetail | null>(null);
  const [detailLoading,   setDetailLoading]   = useState(false);
  const [detailError,     setDetailError]     = useState<string | null>(null);

  // Announce form state
  const [showAnnounce,    setShowAnnounce]    = useState(false);
  const [annTitle,        setAnnTitle]        = useState("");
  const [annBody,         setAnnBody]         = useState("");
  const [annLoading,      setAnnLoading]      = useState(false);
  const [annError,        setAnnError]        = useState<string | null>(null);
  const [published,       setPublished]       = useState<StoredAnnouncement | null>(null);

  // Load report list on mount
  useEffect(() => {
    setReportsLoading(true);
    apiFetch("/passenger/reports")
      .then(async (res) => {
        const body = await res.json();
        setReports(body?.data ?? body ?? []);
      })
      .catch(() => setReportsError("Could not load reports."))
      .finally(() => setReportsLoading(false));
  }, [apiFetch]);

  // Load detail when a report is selected
  useEffect(() => {
    if (!selectedId) return;
    setDetail(null);
    setDetailError(null);
    setShowAnnounce(false);
    setPublished(null);
    setDetailLoading(true);

    apiFetch(`/passenger/reports/${selectedId}`)
      .then(async (res) => {
        const body = await res.json();
        const d: ReportDetail = body?.data ?? body;
        setDetail(d);
        // Pre-fill announce body from stored passengerView.broadcastMessage
        const bcast = (d.passengerView as any)?.broadcastMessage ?? "";
        setAnnTitle(`Official Update — ${d.incidentType.replace(/_/g, " ")}`);
        setAnnBody(bcast);
        // If already announced, show it
        if (d.announcement) {
          setPublished(d.announcement as unknown as StoredAnnouncement);
        }
      })
      .catch(() => setDetailError("Could not load report details."))
      .finally(() => setDetailLoading(false));
  }, [selectedId, apiFetch]);

  const handlePublish = useCallback(async () => {
    if (!selectedId) return;
    setAnnLoading(true);
    setAnnError(null);
    try {
      const res  = await apiFetch(`/passenger/reports/${selectedId}/announce`, {
        method: "POST",
        body:   JSON.stringify({ title: annTitle, body: annBody }),
      });
      const body = await res.json();
      if (!res.ok) {
        setAnnError(body?.message ?? `Failed (${res.status})`);
        return;
      }
      const ann: StoredAnnouncement = body?.data ?? body;
      setPublished(ann);
      setShowAnnounce(false);
      // Update list row status
      setReports((prev) =>
        prev.map((r) =>
          r.id === selectedId
            ? { ...r, status: "ACTIONED", announcement: { id: ann.id, title: ann.title, createdAt: ann.createdAt } }
            : r,
        ),
      );
    } catch {
      setAnnError("Network error.");
    } finally {
      setAnnLoading(false);
    }
  }, [apiFetch, selectedId, annTitle, annBody]);

  const statusColor = (s: string) =>
    s === "ACTIONED" ? "#22C55E" : s === "REVIEWED" ? "#2563EB" : "#F59E0B";

  const URGENCY_COLORS: Record<string, { color: string; bg: string }> = {
    IMMEDIATE:     { color: "#EF4444", bg: "#FEF2F2" },
    WITHIN_5_MIN:  { color: "#F59E0B", bg: "#FFFBEB" },
    WITHIN_15_MIN: { color: "#2563EB", bg: "#EFF6FF" },
    WITHIN_30_MIN: { color: "#8B5CF6", bg: "#F5F3FF" },
    AS_NEEDED:     { color: "#64748B", bg: "#F8FAFC" },
  };

  return (
    <motion.div
      key="reports"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.3 }}
      className="grid grid-cols-1 lg:grid-cols-5 gap-5"
    >
      {/* ── Left: report list ── */}
      <div className="lg:col-span-2 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Incoming Reports</p>
          {reportsLoading && (
            <motion.div animate={{ rotate: 360 }} transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
              className="w-3.5 h-3.5 rounded-full border-2 border-[#2563EB] border-t-transparent" />
          )}
        </div>

        {reportsError && (
          <p className="text-[12px] text-[#DC2626] px-1">{reportsError}</p>
        )}

        {!reportsLoading && reports.length === 0 && !reportsError && (
          <div className="rounded-xl border-2 border-dashed border-[#E2E8F0] bg-white p-8 text-center">
            <p className="text-[13px] font-semibold text-[#0F172A] mb-1">No reports yet</p>
            <p className="text-[12px] text-[#64748B]">Passenger incident reports will appear here.</p>
          </div>
        )}

        <div className="flex flex-col gap-2">
          {reports.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedId(r.id)}
              className={`w-full text-left rounded-xl border-2 px-4 py-3 transition-all ${
                selectedId === r.id
                  ? "border-[#2563EB] bg-[#EFF6FF]"
                  : "border-[#E2E8F0] bg-white hover:border-[#BFDBFE]"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[12px] font-semibold text-[#0F172A] truncate">
                  {r.incidentType.replace(/_/g, " ")}
                </span>
                <span
                  className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md shrink-0"
                  style={{ color: statusColor(r.status), background: statusColor(r.status) + "18" }}
                >
                  {r.status}
                </span>
              </div>
              <p className="text-[11px] text-[#64748B] truncate">{r.location}</p>
              <div className="flex items-center justify-between mt-1">
                <p className="text-[10px] text-[#94A3B8]">{r.reporterName}</p>
                <p className="text-[10px] text-[#94A3B8] font-mono">
                  {new Date(r.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
              {r.announcement && (
                <div className="mt-1.5 flex items-center gap-1">
                  <span className="text-[10px] text-[#22C55E]">✓ Advisory published</span>
                </div>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ── Right: report detail + analysis ── */}
      <div className="lg:col-span-3 flex flex-col gap-4">
        {!selectedId && (
          <div className="rounded-2xl border-2 border-dashed border-[#E2E8F0] bg-white p-10 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#F1F5F9] flex items-center justify-center mx-auto mb-3 text-2xl">📋</div>
            <p className="text-[14px] font-semibold text-[#0F172A] mb-1">Select a report</p>
            <p className="text-[12px] text-[#64748B]">Click any report on the left to see the Response Agent analysis.</p>
          </div>
        )}

        {detailLoading && (
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 flex flex-col items-center gap-3">
            <motion.div animate={{ rotate: 360 }} transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
              className="w-9 h-9 rounded-full border-2 border-[#2563EB] border-t-transparent" />
            <p className="text-[13px] text-[#64748B]">Loading analysis…</p>
          </div>
        )}

        {detailError && (
          <div className="flex items-center gap-3 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA]">
            <span>⚠️</span>
            <p className="text-[13px] text-[#DC2626]">{detailError}</p>
          </div>
        )}

        {detail && !detailLoading && (
          <>
            {/* Report metadata */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8] mb-1">Passenger Report</p>
                  <p className="text-[15px] font-semibold text-[#0F172A]">
                    {detail.incidentType.replace(/_/g, " ")}
                  </p>
                </div>
                <span
                  className="text-[10px] font-bold uppercase px-2 py-1 rounded-lg shrink-0"
                  style={{ color: statusColor(detail.status), background: statusColor(detail.status) + "18" }}
                >
                  {detail.status}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12px]">
                <div><span className="text-[#94A3B8]">Location: </span><span className="text-[#0F172A] font-medium">{detail.location}</span></div>
                {detail.trainNumber && (
                  <div><span className="text-[#94A3B8]">Train: </span><span className="text-[#0F172A] font-medium">{detail.trainNumber}</span></div>
                )}
                <div><span className="text-[#94A3B8]">Reporter: </span><span className="text-[#0F172A] font-medium">{detail.reporterName}</span></div>
                <div><span className="text-[#94A3B8]">Time: </span><span className="text-[#0F172A] font-medium font-mono">{new Date(detail.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span></div>
              </div>
              {detail.description && (
                <p className="mt-2 text-[12px] text-[#64748B] italic">"{detail.description}"</p>
              )}
            </div>

            {/* Authority view — action plan + escalation */}
            {detail.authorityView && (
              <>
                {/* Situation */}
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8] mb-2">AI Situation Assessment</p>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[12px] font-bold px-2.5 py-1 rounded-lg bg-[#FEF2F2] text-[#B91C1C]">
                      {detail.authorityView.priorityLevel}
                    </span>
                    <span className="text-[12px] font-bold px-2.5 py-1 rounded-lg bg-[#0F172A] text-white">
                      {detail.authorityView.responseLevel}
                    </span>
                  </div>
                  <p className="text-[13px] font-semibold text-[#0F172A] mb-1">{detail.authorityView.incidentHeadline}</p>
                  <p className="text-[12px] text-[#64748B] leading-relaxed">{detail.authorityView.situationNarrative}</p>
                </div>

                {/* Action plan */}
                <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Action Plan</p>
                    <span className="text-[10px] text-[#94A3B8]">{detail.authorityView.actionPlan.length} actions</span>
                  </div>
                  <div className="divide-y divide-[#F1F5F9] max-h-64 overflow-y-auto">
                    {detail.authorityView.actionPlan.map((action, i) => {
                      const u = URGENCY_COLORS[action.urgency] ?? URGENCY_COLORS.AS_NEEDED;
                      return (
                        <div key={i} className="flex items-start gap-3 px-4 py-2.5">
                          <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md shrink-0 mt-0.5 whitespace-nowrap"
                            style={{ color: u.color, background: u.bg }}>
                            {action.urgency.replace(/_/g, " ")}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-[11px] font-semibold text-[#0F172A]">{action.actionCode.replace(/_/g, " ")}</p>
                            <p className="text-[10px] text-[#64748B] mt-0.5">{action.description}</p>
                          </div>
                          <span className="text-[10px] text-[#94A3B8] shrink-0">{action.assignedTo}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Escalation */}
                {detail.authorityView.escalationDecision.required && (
                  <div className="rounded-xl border-2 border-[#EF4444] bg-[#FEF2F2] p-4">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[11px] font-bold text-[#B91C1C]">⚠ Escalation Required</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#FCA5A5] text-[#7F1D1D]">
                        {detail.authorityView.escalationDecision.level}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#475569]">{detail.authorityView.escalationDecision.reason}</p>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {detail.authorityView.escalationDecision.notifyParties.map((p) => (
                        <span key={p} className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-white border border-[#FECACA] text-[#0F172A]">{p}</span>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Passenger advisory preview */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-[#F1F5F9] bg-[#F8FAFC]">
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Passenger Advisory (sent to passenger)</p>
              </div>
              <div className="p-4">
                <p className="text-[13px] font-semibold text-[#0F172A] mb-1">{(detail.passengerView as any)?.headline}</p>
                <p className="text-[12px] text-[#64748B] mb-3">{(detail.passengerView as any)?.currentSituation}</p>
                <pre className="text-[11px] text-[#64748B] bg-[#F8FAFC] rounded-lg p-3 whitespace-pre-wrap font-sans leading-relaxed max-h-40 overflow-y-auto">
                  {(detail.passengerView as any)?.broadcastMessage}
                </pre>
              </div>
            </div>

            {/* Publish announcement — or show already published */}
            {published ? (
              <div className="rounded-xl border-2 border-[#22C55E] bg-[#F0FDF4] p-4">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[#22C55E]">✓</span>
                  <p className="text-[12px] font-bold text-[#15803D]">Official Advisory Published</p>
                </div>
                <p className="text-[12px] font-semibold text-[#0F172A]">{published.title}</p>
                <p className="text-[11px] text-[#64748B] mt-1">
                  Sent at {new Date(published.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Publish Official Advisory</p>
                  <button
                    type="button"
                    onClick={() => setShowAnnounce((v) => !v)}
                    className="text-[11px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
                  >
                    {showAnnounce ? "Cancel" : "Compose →"}
                  </button>
                </div>

                <AnimatePresence>
                  {showAnnounce && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="flex flex-col gap-3 pt-1">
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B] mb-1">Title</label>
                          <input
                            type="text"
                            value={annTitle}
                            onChange={(e) => setAnnTitle(e.target.value)}
                            className="w-full h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[12px] text-[#0F172A] outline-none focus:border-[#2563EB] transition-all"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B] mb-1">Advisory Body</label>
                          <textarea
                            rows={6}
                            value={annBody}
                            onChange={(e) => setAnnBody(e.target.value)}
                            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[12px] text-[#0F172A] outline-none focus:border-[#2563EB] transition-all resize-none"
                          />
                        </div>
                        {annError && (
                          <p className="text-[12px] text-[#DC2626]">{annError}</p>
                        )}
                        <button
                          type="button"
                          onClick={handlePublish}
                          disabled={annLoading || !annTitle.trim() || !annBody.trim()}
                          className="h-9 w-full rounded-lg bg-[#22C55E] text-white text-[12px] font-semibold flex items-center justify-center gap-2 hover:bg-[#16A34A] transition-colors disabled:opacity-50"
                        >
                          {annLoading ? (
                            <>
                              <motion.span animate={{ rotate: 360 }} transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
                                className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full" />
                              Publishing…
                            </>
                          ) : (
                            "📢 Publish to Passengers"
                          )}
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </>
        )}
      </div>
    </motion.div>
  );
}

// ─── Agent tab — orchestrates the fetch and renders the authority view ────────
function AgentTab() {
  const { apiFetch } = useApiFetch();
  const [authorityView, setAuthorityView] = useState<AuthorityView | null>(null);
  const [isLoading,     setIsLoading]     = useState(false);
  const [isMock,        setIsMock]        = useState(false);
  const [error,         setError]         = useState<string | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<Date | null>(null);

  const runAnalysis = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/agents/response/authority-view", {
        method: "POST",
        body:   JSON.stringify(AGENT_DEMO_INPUT),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body?.message ?? body?.error?.message ?? `Request failed (${res.status})`);
        return;
      }
      // authority-view returns AuthorityView directly (not wrapped in data:{})
      const view: AuthorityView = body?.data ?? body;
      setAuthorityView(view);
      setIsMock(!!(body?.isMockResponse));
      setLastFetchedAt(new Date());
    } catch {
      setError("Network error — unable to reach the server.");
    } finally {
      setIsLoading(false);
    }
  }, [apiFetch]);

  const priority = authorityView ? (PRIORITY_CFG[authorityView.priorityLevel] ?? PRIORITY_CFG.MEDIUM) : null;

  return (
    <motion.div
      key="agent"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.3 }}
      className="flex flex-col gap-5"
    >
      {/* Header row */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Response Agent</p>
          <p className="text-[15px] font-semibold text-[#0F172A] mt-0.5">Operational Intelligence</p>
          {lastFetchedAt && (
            <p className="text-[10px] text-[#94A3B8] font-mono mt-0.5">
              Last run: {lastFetchedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </p>
          )}
        </div>
        <button
          onClick={runAnalysis}
          disabled={isLoading}
          className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-[#0F172A] text-white text-[12px] font-medium hover:bg-[#1E293B] transition-colors disabled:opacity-50"
        >
          {isLoading ? (
            <>
              <motion.span
                animate={{ rotate: 360 }}
                transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
                className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full"
              />
              Analysing…
            </>
          ) : (
            <>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                <path d="M13 10V3L4 14h7v7l9-11h-7z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              {authorityView ? "Re-run Analysis" : "Run Analysis"}
            </>
          )}
        </button>
      </div>

      {/* Empty state */}
      {!isLoading && !authorityView && !error && (
        <div className="rounded-2xl border-2 border-dashed border-[#E2E8F0] bg-white p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#F1F5F9] flex items-center justify-center mx-auto mb-3">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="text-[#94A3B8]">
              <path d="M13 10V3L4 14h7v7l9-11h-7z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <p className="text-[14px] font-semibold text-[#0F172A] mb-1">No analysis yet</p>
          <p className="text-[13px] text-[#64748B] max-w-xs mx-auto">
            Click "Run Analysis" to send the active incident through the Response Agent and see the full operational intelligence report.
          </p>
        </div>
      )}

      {/* Loading */}
      {isLoading && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 flex flex-col items-center gap-4">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
            className="w-10 h-10 rounded-full border-2 border-[#2563EB] border-t-transparent"
          />
          <div className="text-center">
            <p className="text-[14px] font-semibold text-[#0F172A]">Generating operational intelligence…</p>
            <p className="text-[12px] text-[#94A3B8] mt-1">Safety · Crowd · Route · Resource agents processing</p>
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA]">
          <span className="text-xl">⚠️</span>
          <div className="flex-1">
            <p className="text-[13px] text-[#DC2626]">{error}</p>
          </div>
          <button
            onClick={runAnalysis}
            className="text-[11px] font-semibold text-[#DC2626] hover:text-[#991B1B] transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* Authority view output */}
      {authorityView && priority && (
        <>
          {isMock && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#FFFBEB] border border-[#FDE68A]">
              <span className="text-[10px] font-bold text-[#B45309] uppercase tracking-wider">Demo Mode</span>
              <span className="text-[11px] text-[#92400E]">Gemini unavailable — rule-based analysis active</span>
            </div>
          )}

          {/* Incident header */}
          <div className="rounded-2xl border-2 p-5" style={{ borderColor: priority.border, background: priority.bg }}>
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[12px] font-bold px-2.5 py-1 rounded-lg" style={{ color: priority.color, background: "white", border: `1px solid ${priority.border}` }}>
                    {authorityView.priorityLevel}
                  </span>
                  <span className="text-[12px] font-bold px-2.5 py-1 rounded-lg bg-[#0F172A] text-white">
                    {authorityView.responseLevel}
                  </span>
                </div>
                <h2 className="text-[17px] font-bold text-[#0F172A] leading-tight">{authorityView.incidentHeadline}</h2>
              </div>
              <span className={`text-[10px] font-bold px-2.5 py-1.5 rounded-lg shrink-0 ${
                authorityView.incidentStatus === "ACTIVE"    ? "bg-[#FEF2F2] text-[#B91C1C]" :
                authorityView.incidentStatus === "CONTAINED" ? "bg-[#FFFBEB] text-[#B45309]" :
                "bg-[#F0FDF4] text-[#15803D]"
              }`}>
                ● {authorityView.incidentStatus}
              </span>
            </div>
            <p className="text-[13px] text-[#475569] leading-relaxed">{authorityView.situationNarrative}</p>
            <p className="text-[10px] text-[#94A3B8] font-mono mt-2">
              Generated: {new Date(authorityView.generatedAt).toLocaleTimeString("en-IN")} · Est. resolution: {authorityView.estimatedResolutionMinutes} min
            </p>
          </div>

          {/* KPI row */}
          <AgentKPIRow view={authorityView} />

          {/* Escalation */}
          <AgentEscalation view={authorityView} />

          {/* Action plan */}
          <AgentActionPlan actions={authorityView.actionPlan} />

          {/* Resource recommendations */}
          <AgentResources recommendations={authorityView.resourceRecommendations} />

          {/* Timeline */}
          <AgentTimeline events={authorityView.incidentTimeline} />

          {/* Authority advisory */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-[#F1F5F9] bg-[#F8FAFC]">
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Authority Advisory</p>
            </div>
            <pre className="text-[12px] text-[#475569] p-4 whitespace-pre-wrap font-sans leading-relaxed">
              {authorityView.authorityAdvisory}
            </pre>
          </div>
        </>
      )}
    </motion.div>
  );
}

// ─── Dashboard page ───────────────────────────────────────────────────────────
export default function DashboardPage() {
  const { user, isAuthenticated, isLoading, logout, roleConfig } = useAuth();
  const router = useRouter();

  // "agent" tab only available to full-access roles
  const canSeeAgentTab = user?.role === "ADMIN" || user?.role === "OPERATIONS_OFFICER";

  type DashTab = "overview" | "incidents" | "activity" | "agent" | "reports";
  const [tab,       setTab]       = useState<DashTab>("overview");
  const [entryAnim, setEntryAnim] = useState(true);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/login");
  }, [isLoading, isAuthenticated, router]);

  // Redirect PASSENGER role in an effect — never call router.replace during render
  useEffect(() => {
    if (user?.role === "PASSENGER") router.replace("/passenger");
  }, [user, router]);

  useEffect(() => {
    const t = setTimeout(() => setEntryAnim(false), 650);
    return () => clearTimeout(t);
  }, []);

  // Loading spinner — also shown while the PASSENGER redirect is in flight
  if (entryAnim || isLoading || !user || !roleConfig) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
          className="w-9 h-9 rounded-full border-2 border-[#2563EB] border-t-transparent"
        />
      </div>
    );
  }

  // Render a neutral loading screen while the useEffect redirect fires for PASSENGER
  if (user.role === "PASSENGER") {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
          className="w-9 h-9 rounded-full border-2 border-[#0EA5E9] border-t-transparent"
        />
      </div>
    );
  }

  // Truly unknown role
  if (!ROLE_CONFIG[user.role]) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4 }}
          className="max-w-sm w-full text-center"
        >
          <div className="w-16 h-16 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center mx-auto mb-4">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" className="text-[#EF4444]">
              <path d="M12 2L2 19h20L12 2z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/>
              <path d="M12 9v5M12 16.5v.5"  stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            </svg>
          </div>
          <h2 className="text-[20px] font-semibold text-[#0F172A] mb-2">No dashboard access</h2>
          <p className="text-[14px] text-[#64748B] mb-6 leading-relaxed">
            Your account doesn&apos;t have access to the operations dashboard.
            Contact your administrator for access.
          </p>
          <div className="flex gap-3">
            <Link href="/" className="flex-1 h-10 rounded-xl border border-[#E2E8F0] flex items-center justify-center text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC]">
              ← Home
            </Link>
            <button
              onClick={logout}
              className="flex-1 h-10 rounded-xl bg-[#EF4444] text-white text-[13px] font-medium hover:bg-[#DC2626] transition-colors"
            >
              Sign out
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  const cards = CARDS[user.role] ?? [];

  // Build tab list — agent tab only for full-access roles
  const TABS: { key: DashTab; label: string }[] = [
    { key: "overview",  label: "Overview"  },
    { key: "incidents", label: "Incidents" },
    { key: "activity",  label: "Activity"  },
    { key: "reports",   label: "📥 Reports" },
    ...(canSeeAgentTab ? [{ key: "agent" as DashTab, label: "🤖 Agent" }] : []),
  ];

  return (
    <PageTransition>
    <div className="min-h-screen bg-[#F8FAFC]">

      {/* ── Top bar ── */}
      <motion.header
        initial={{ y: -8, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.4 }}
        className="bg-white border-b border-[#E2E8F0] sticky top-0 z-40 safe-top"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/">
              <Image src="/RailSathi_logo.png" alt="RailSathi" width={28} height={28} className="rounded-lg shrink-0" />
            </Link>
            <div className="hidden sm:flex items-center gap-2 min-w-0">
              <span className="text-[14px] font-semibold text-[#0F172A]">RailSathi</span>
              <span className="text-[#CBD5E1]">·</span>
              <span className="text-[12px] text-[#64748B] truncate">{user.station ?? "Command Center"}</span>
            </div>
          </div>

          {/* Tab bar */}
          <div className="hidden sm:flex items-center gap-1 bg-[#F8FAFC] rounded-lg p-1 border border-[#E2E8F0]">
            {TABS.map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`relative h-7 px-3 rounded-md text-[11px] font-semibold transition-colors ${
                  tab === key ? "text-[#0F172A]" : "text-[#94A3B8] hover:text-[#475569]"
                }`}
              >
                {tab === key && (
                  <motion.span
                    layoutId="tab-bg"
                    className="absolute inset-0 rounded-md bg-white border border-[#E2E8F0] shadow-sm"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[10px] font-bold shrink-0"
              style={{ background: roleConfig.badgeColor }}
            >
              {user.avatar}
            </div>
            <div className="hidden sm:block">
              <p className="text-[12px] font-medium text-[#0F172A] leading-tight">{user.name}</p>
              <p className="text-[10px] text-[#94A3B8] leading-tight">{roleConfig.label}</p>
            </div>
            <button
              onClick={logout}
              className="h-7 px-2.5 rounded-md border border-[#E2E8F0] text-[11px] font-medium text-[#475569] hover:bg-[#FEF2F2] hover:text-[#EF4444] hover:border-[#FECACA] transition-all ml-1"
            >
              Sign out
            </button>
          </div>
        </div>
      </motion.header>

      {/* ── Main ── */}
      <main className="max-w-7xl mx-auto px-5 sm:px-6 py-8">

        {/* Welcome banner */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8"
        >
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span
                className="text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-md"
                style={{ color: roleConfig.badgeColor, background: roleConfig.badgeColor + "18" }}
              >
                {roleConfig.badge} · {roleConfig.priority} Priority
              </span>
              <span className="flex items-center gap-1 text-[10px] text-[#22C55E] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                Live
              </span>
            </div>
            <h1 className="text-[26px] font-semibold tracking-tight text-[#0F172A]">
              Welcome back, {(user.name ?? user.email).split(" ")[0]}
            </h1>
            <p className="text-[13px] text-[#64748B] mt-0.5">
              {user.station ? `${user.station} · ` : ""}{roleConfig.description}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/#command-center"
              className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-[#2563EB] text-white text-[12px] font-medium hover:bg-[#1D4ED8] transition-colors"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                <rect x="3"  y="3"  width="7" height="7" rx="1" stroke="currentColor" strokeWidth="1.8"/>
                <rect x="14" y="3"  width="7" height="7" rx="1" stroke="currentColor" strokeWidth="1.8"/>
                <rect x="3"  y="14" width="7" height="7" rx="1" stroke="currentColor" strokeWidth="1.8"/>
                <rect x="14" y="14" width="7" height="7" rx="1" stroke="currentColor" strokeWidth="1.8"/>
              </svg>
              Command Center
            </Link>
          </div>
        </motion.div>

        {/* ── Tab content ── */}
        <AnimatePresence mode="wait">

          {/* Overview */}
          {tab === "overview" && (
            <motion.div
              key="overview"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
            >
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                {cards.map((card, i) => (
                  <motion.div
                    key={card.label}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: i * 0.07 }}
                    className="rounded-2xl border border-[#E2E8F0] bg-white p-5 hover:shadow-sm transition-shadow"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">{card.label}</p>
                      <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ background: card.color + "18" }}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={card.color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d={card.icon} />
                        </svg>
                      </div>
                    </div>
                    <p className="text-[28px] font-bold leading-none" style={{ color: card.color }}>
                      <AnimNum value={card.value} />
                    </p>
                    <p className="text-[11px] text-[#94A3B8] mt-1.5">{card.sub}</p>
                  </motion.div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.3 }}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-5"
                >
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-4">Access Level</p>
                  <div className="flex items-center gap-3 mb-4">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center text-white font-bold text-[13px]"
                      style={{ background: roleConfig.badgeColor }}
                    >
                      {roleConfig.badge}
                    </div>
                    <div>
                      <p className="text-[15px] font-semibold text-[#0F172A]">{roleConfig.label}</p>
                      <p className="text-[12px] text-[#64748B]">{roleConfig.description}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(roleConfig.uiAccess === "full"
                      ? ["Command Center", "Agent Flow", "Simulation", "Analytics", "Agent Intelligence"]
                      : roleConfig.uiAccess === "limited"
                      ? ["Platform View", "Incident Reports", "Staff Roster"]
                      : []
                    ).map(f => (
                      <span key={f} className="text-[10px] font-medium px-2 py-1 rounded-md bg-[#F1F5F9] text-[#475569]">{f}</span>
                    ))}
                  </div>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.38 }}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-5"
                >
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-4">Recent Activity</p>
                  <div className="flex flex-col gap-2.5">
                    {RECENT_ACTIONS.slice(0, 4).map((a, i) => (
                      <div key={i} className="flex items-start gap-2.5">
                        <span className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ background: typeColors[a.type] }} />
                        <div className="min-w-0">
                          <p className="text-[12px] text-[#475569] leading-tight truncate">{a.text}</p>
                          <p className="text-[10px] text-[#94A3B8] mt-0.5 font-mono">{a.time}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              </div>
            </motion.div>
          )}

          {/* Incidents */}
          {tab === "incidents" && (
            <motion.div
              key="incidents"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
                <p className="text-[12px] font-bold uppercase tracking-widest text-[#94A3B8]">Active Incidents</p>
                <span className="text-[11px] text-[#EF4444] font-semibold flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444] animate-pulse" />
                  2 critical
                </span>
              </div>
              {[
                { id: "INC-001", title: "Train 12951 — 90 min delay", platform: "Platform 3", risk: "High",     time: "09:41", passengers: "+1,200" },
                { id: "INC-002", title: "Platform 2 crowd density",   platform: "Platform 2", risk: "Moderate", time: "08:32", passengers: "+350"   },
                { id: "INC-003", title: "Signal fault — Line 4",      platform: "Line 4",     risk: "Resolved", time: "07:55", passengers: "N/A"    },
              ].map((inc, i) => {
                const c = inc.risk === "High" ? "#EF4444" : inc.risk === "Moderate" ? "#F59E0B" : "#22C55E";
                return (
                  <motion.div
                    key={inc.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.06 }}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-[#F1F5F9] last:border-0 hover:bg-[#F8FAFC] transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5" style={{ background: c + "15" }}>
                        <span className="w-2 h-2 rounded-full" style={{ background: c }} />
                      </div>
                      <div>
                        <p className="text-[13px] font-semibold text-[#0F172A]">{inc.title}</p>
                        <p className="text-[11px] text-[#64748B]">{inc.platform} · {inc.time}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 ml-11 sm:ml-0">
                      <span className="text-[11px] text-[#64748B]">Impact: <span className="font-semibold text-[#0F172A]">{inc.passengers}</span></span>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md" style={{ color: c, background: c + "15" }}>
                        {inc.risk}
                      </span>
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          )}

          {/* Activity */}
          {tab === "activity" && (
            <motion.div
              key="activity"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC]">
                <p className="text-[12px] font-bold uppercase tracking-widest text-[#94A3B8]">Activity Log</p>
              </div>
              <div className="divide-y divide-[#F1F5F9]">
                {RECENT_ACTIONS.map((a, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="flex items-start gap-4 px-5 py-3.5 hover:bg-[#F8FAFC] transition-colors"
                  >
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5" style={{ background: typeColors[a.type] + "18" }}>
                      <span className="w-2 h-2 rounded-full" style={{ background: typeColors[a.type] }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] text-[#0F172A] leading-tight">{a.text}</p>
                    </div>
                    <span className="text-[11px] text-[#94A3B8] font-mono shrink-0">{a.time}</span>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}

          {/* Passenger Reports tab — all authority roles */}
          {tab === "reports" && <ReportsTab />}

          {/* Response Agent tab — ADMIN + OPERATIONS_OFFICER only */}
          {tab === "agent" && canSeeAgentTab && <AgentTab />}
        </AnimatePresence>

        {/* Back to landing */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="mt-8 flex items-center gap-3"
        >
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[12px] text-[#64748B] hover:text-[#0F172A] transition-colors"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
              <path d="M19 12H5M12 5l-7 7 7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            Back to landing page
          </Link>
        </motion.div>
      </main>
    </div>
    </PageTransition>
  );
}
