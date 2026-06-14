"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import { useIncidentStore, type LiveIncident, type CorridorSegment } from "../context/IncidentStore";
import AgentSimulation from "../components/AgentSimulation";
import type { AuthorityView } from "@/agents/response/types/authority-view.types";
import type { PassengerView } from "@/agents/response/types/passenger-view.types";

const RISK_COLOR: Record<string, { text: string; bg: string; border: string }> = {
  LOW:      { text: "#15803D", bg: "#F0FDF4", border: "#BBF7D0" },
  MEDIUM:   { text: "#B45309", bg: "#FFFBEB", border: "#FDE68A" },
  HIGH:     { text: "#B91C1C", bg: "#FEF2F2", border: "#FECACA" },
  CRITICAL: { text: "#7F1D1D", bg: "#FEE2E2", border: "#FCA5A5" },
  MODERATE: { text: "#B45309", bg: "#FFFBEB", border: "#FDE68A" },
};
const STATUS_COLOR: Record<string, string> = {
  INGRESS: "#94A3B8", ASSESSING: "#F59E0B", VERIFIED: "#2563EB",
  AGENT_RUNNING: "#8B5CF6", ACTION_READY: "#22C55E", BROADCAST: "#0EA5E9", RESOLVED: "#64748B",
};
const AGENT_COLOR: Record<string, string> = {
  safety: "#F59E0B", crowd: "#8B5CF6", route: "#0EA5E9", resource: "#22C55E", response: "#EF4444",
};
function riskCfg(r: string) { return RISK_COLOR[r] ?? RISK_COLOR.MEDIUM; }

// ── KPI Bar ───────────────────────────────────────────────────────────────────
function KPIBar({ incidents }: { incidents: LiveIncident[] }) {
  const active = incidents.filter(i => i.status !== "RESOLVED").length;
  const critical = incidents.filter(i => i.riskCategory === "CRITICAL" || i.riskCategory === "HIGH").length;
  const totalPax = incidents.reduce((s, i) => s + (i.affectedPassengers || 0), 0);
  const actionReady = incidents.filter(i => i.status === "ACTION_READY").length;
  const kpis = [
    { label: "Active Incidents",   value: String(active),             sub: "requiring attention",    color: active > 0 ? "#EF4444" : "#22C55E",           icon: "🚨" },
    { label: "High / Critical",    value: String(critical),           sub: "priority incidents",     color: critical > 0 ? "#F59E0B" : "#22C55E",          icon: "⚠️" },
    { label: "Passengers At Risk", value: totalPax.toLocaleString(),  sub: "across all incidents",   color: "#2563EB",                                      icon: "👥" },
    { label: "Action Ready",       value: String(actionReady),        sub: "awaiting your decision", color: actionReady > 0 ? "#8B5CF6" : "#94A3B8",        icon: "✅" },
  ];
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {kpis.map((k, i) => (
        <motion.div key={k.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
          className="rounded-2xl border border-[#E2E8F0] bg-white p-4 flex items-start gap-3">
          <span className="text-2xl leading-none mt-0.5">{k.icon}</span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-1">{k.label}</p>
            <p className="text-[28px] font-black leading-none" style={{ color: k.color }}>{k.value}</p>
            <p className="text-[11px] text-[#94A3B8] mt-1">{k.sub}</p>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

// ── Corridor Map ──────────────────────────────────────────────────────────────
function CorridorMap({ corridor }: { corridor: CorridorSegment[] }) {
  const SEG_COLOR = { clear: "#22C55E", delayed: "#F59E0B", blocked: "#EF4444" };
  const SEG_LABEL = { clear: "Clear", delayed: "Delayed", blocked: "Blocked" };
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Corridor — Mumbai to Pune Main Line</p>
        <div className="flex items-center gap-3 text-[9px] font-semibold">
          {(["clear", "delayed", "blocked"] as const).map(s => (
            <span key={s} className="flex items-center gap-1" style={{ color: SEG_COLOR[s] }}>
              <span className="w-2 h-2 rounded-full inline-block" style={{ background: SEG_COLOR[s] }} />
              {SEG_LABEL[s]}
            </span>
          ))}
        </div>
      </div>
      <div className="p-4 overflow-x-auto">
        <div className="flex items-center gap-0 min-w-max">
          {corridor.map((seg, i) => {
            const c = SEG_COLOR[seg.status];
            return (
              <div key={i} className="flex items-center gap-0">
                <div className="flex flex-col items-center gap-1">
                  <div className="w-10 h-10 rounded-xl border-2 border-[#E2E8F0] bg-white flex items-center justify-center">
                    <span className="text-[8px] font-black text-[#0F172A]">{seg.from}</span>
                  </div>
                  <span className="text-[8px] text-[#64748B] font-medium whitespace-nowrap">{seg.fromName}</span>
                </div>
                <div className="flex flex-col items-center mx-1">
                  <div className="relative h-3 flex items-center" style={{ width: 80 }}>
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full h-1.5 rounded-full" style={{ background: c + "30" }} />
                    </div>
                    <motion.div className="absolute left-0 h-1.5 rounded-full" style={{ background: c }}
                      initial={{ width: 0 }} animate={{ width: "100%" }} transition={{ duration: 1, delay: i * 0.2 }} />
                    {seg.status !== "clear" && (
                      <motion.div className="absolute w-4 h-4 rounded-full flex items-center justify-center text-[8px]"
                        style={{ background: c, top: "50%", translateY: "-50%" }}
                        animate={{ left: ["10%", "80%", "10%"] }}
                        transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}>
                        🚂
                      </motion.div>
                    )}
                  </div>
                  {seg.delayMins && (
                    <span className="text-[8px] font-bold mt-0.5 whitespace-nowrap" style={{ color: c }}>+{seg.delayMins}m delay</span>
                  )}
                </div>
                {i === corridor.length - 1 && (
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-10 h-10 rounded-xl border-2 border-[#E2E8F0] bg-white flex items-center justify-center">
                      <span className="text-[8px] font-black text-[#0F172A]">{seg.to}</span>
                    </div>
                    <span className="text-[8px] text-[#64748B] font-medium whitespace-nowrap">{seg.toName}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── Agent Pipeline Strip (compact, for incident cards) ────────────────────────
function AgentPipelineStrip({ inc }: { inc: LiveIncident }) {
  const agents = ["safety", "crowd", "route", "resource", "response"] as const;
  return (
    <div className="flex items-center gap-1 mt-2">
      {agents.map((a, i) => {
        const st = inc.agents[a];
        const c = AGENT_COLOR[a];
        return (
          <div key={a} className="flex items-center gap-0.5">
            <div className="flex flex-col items-center gap-0.5">
              <div className="w-5 h-5 rounded-md flex items-center justify-center"
                style={{ background: st === "done" ? c : st === "running" ? c + "40" : "#F1F5F9" }}>
                {st === "done" ? (
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                    <path d="M2 5l2 2 4-4" stroke="white" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                ) : st === "running" ? (
                  <motion.div className="w-1.5 h-1.5 rounded-full" style={{ background: c }}
                    animate={{ opacity: [1, 0.3, 1] }} transition={{ duration: 0.6, repeat: Infinity }} />
                ) : (
                  <div className="w-1.5 h-1.5 rounded-full bg-[#CBD5E1]" />
                )}
              </div>
              <span className="text-[6px] font-bold uppercase" style={{ color: st === "done" ? c : "#CBD5E1" }}>{a.slice(0, 3)}</span>
            </div>
            {i < agents.length - 1 && (
              <div className="w-3 h-px mb-3" style={{ background: st === "done" ? c + "60" : "#E2E8F0" }} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Incident Card ─────────────────────────────────────────────────────────────
function IncidentCard({ inc, selected, onClick }: { inc: LiveIncident; selected: boolean; onClick: () => void }) {
  const rc = riskCfg(inc.riskCategory);
  const sc = STATUS_COLOR[inc.status] ?? "#94A3B8";
  const age = Math.floor((Date.now() - new Date(inc.reportedAt).getTime()) / 60000);
  return (
    <motion.button layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} onClick={onClick}
      className={"w-full text-left rounded-2xl border-2 p-4 transition-all " + (selected ? "border-[#2563EB] bg-[#EFF6FF]" : "border-[#E2E8F0] bg-white hover:border-[#BFDBFE]")}
      style={{ borderColor: selected ? "#2563EB" : inc.riskCategory === "CRITICAL" ? "#FECACA" : undefined }}>
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[9px] font-black px-2 py-0.5 rounded-md"
            style={{ color: rc.text, background: rc.bg, border: "1px solid " + rc.border }}>
            {inc.riskCategory}
          </span>
          <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]" style={{ color: sc }}>
            {inc.status.replace(/_/g, " ")}
          </span>
          <span className="text-[9px] text-[#94A3B8] font-mono">{inc.displayId}</span>
        </div>
        <span className="text-[9px] text-[#94A3B8] whitespace-nowrap">{age < 60 ? age + "m ago" : Math.floor(age / 60) + "h ago"}</span>
      </div>
      <p className="text-[13px] font-bold text-[#0F172A] leading-snug mb-1">{inc.title}</p>
      <p className="text-[11px] text-[#64748B]">{inc.location} · {inc.division}</p>
      <div className="flex items-center gap-3 mt-2">
        <span className="text-[10px] text-[#F59E0B] font-semibold">{"👥 " + inc.affectedPassengers.toLocaleString() + " pax"}</span>
        <span className="text-[10px] text-[#64748B]">{"Sev " + inc.severity + "/10"}</span>
        {inc.stampedeRisk !== "LOW" && (
          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#FEF2F2] text-[#EF4444]">
            {"Stampede " + inc.stampedeRisk}
          </span>
        )}
      </div>
      <AgentPipelineStrip inc={inc} />
    </motion.button>
  );
}

// ── Incident Detail Panel ─────────────────────────────────────────────────────
function IncidentDetail({ inc, user, approveRoute, confirmDispatch, broadcastPA }: {
  inc: LiveIncident; user: any;
  approveRoute: (id: string, name: string) => Promise<void>;
  confirmDispatch: (id: string, name: string) => Promise<void>;
  broadcastPA: (id: string, name: string) => Promise<void>;
}) {
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const rc = riskCfg(inc.riskCategory);
  const act = async (fn: () => Promise<void>, key: string) => { setActionLoading(key); await fn(); setActionLoading(null); };
  const agents = ["safety", "crowd", "route", "resource", "response"] as const;
  const agentLabels: Record<string, string> = { safety: "Safety", crowd: "Crowd", route: "Route", resource: "Resource", response: "Response" };
  const agentDescs: Record<string, string> = {
    safety: "Risk & hazard assessment", crowd: "Platform density forecast",
    route: "Optimal diversion routing", resource: "Personnel & equipment dispatch", response: "PA broadcast & directives",
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-2xl border-2 p-4" style={{ borderColor: rc.border, background: rc.bg }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="text-[10px] font-black px-2 py-0.5 rounded-md"
                style={{ color: rc.text, background: "white", border: "1px solid " + rc.border }}>
                {inc.riskCategory}
              </span>
              <span className="text-[9px] font-mono text-[#94A3B8]">{inc.displayId}</span>
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full"
                style={{ color: STATUS_COLOR[inc.status] ?? "#94A3B8", background: (STATUS_COLOR[inc.status] ?? "#94A3B8") + "15" }}>
                {"● " + inc.status.replace(/_/g, " ")}
              </span>
            </div>
            <h2 className="text-[16px] font-bold text-[#0F172A] leading-snug">{inc.title}</h2>
            <p className="text-[12px] text-[#64748B] mt-0.5">{inc.location + " · " + inc.division}</p>
          </div>
          <div className="text-right flex-shrink-0">
            <p className="text-[28px] font-black leading-none" style={{ color: rc.text }}>{inc.severity}</p>
            <p className="text-[9px] text-[#94A3B8]">/ 10 severity</p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t" style={{ borderColor: rc.border }}>
          <div className="rounded-xl bg-white/70 p-2.5">
            <p className="text-[8px] text-[#94A3B8] uppercase tracking-wider mb-0.5">Passengers at Risk</p>
            <p className="text-[16px] font-black text-[#F59E0B]">{inc.affectedPassengers.toLocaleString()}</p>
          </div>
          <div className="rounded-xl bg-white/70 p-2.5">
            <p className="text-[8px] text-[#94A3B8] uppercase tracking-wider mb-0.5">Stampede Risk</p>
            <p className="text-[16px] font-black" style={{ color: inc.stampedeRisk === "LOW" ? "#22C55E" : inc.stampedeRisk === "MODERATE" ? "#F59E0B" : "#EF4444" }}>
              {inc.stampedeRisk}
            </p>
          </div>
          <div className="rounded-xl bg-white/70 p-2.5">
            <p className="text-[8px] text-[#94A3B8] uppercase tracking-wider mb-0.5">Reported</p>
            <p className="text-[12px] font-bold text-[#0F172A]">
              {new Date(inc.reportedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
            </p>
          </div>
        </div>
      </div>

      {/* Agent pipeline */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-[#F1F5F9] bg-[#F8FAFC]">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">AI Agent Pipeline</p>
        </div>
        <div className="p-4">
          <div className="flex items-start">
            {agents.map((a, i) => {
              const st = inc.agents[a];
              const c = AGENT_COLOR[a];
              return (
                <div key={a} className="flex items-start flex-1">
                  <div className="flex flex-col items-center flex-1">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-2"
                      style={{ background: st === "done" ? c : st === "running" ? c + "25" : "#F8FAFC", border: "2px solid " + (st === "done" ? c : st === "running" ? c + "60" : "#E2E8F0") }}>
                      {st === "done" ? (
                        <svg width="16" height="16" viewBox="0 0 12 12" fill="none">
                          <path d="M2 6l3 3 5-5" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      ) : st === "running" ? (
                        <motion.div className="w-3 h-3 rounded-full" style={{ background: c }}
                          animate={{ scale: [1, 1.4, 1], opacity: [1, 0.4, 1] }} transition={{ duration: 0.7, repeat: Infinity }} />
                      ) : (
                        <div className="w-3 h-3 rounded-full bg-[#CBD5E1]" />
                      )}
                    </div>
                    <p className="text-[9px] font-bold text-center" style={{ color: st === "done" ? c : "#94A3B8" }}>{agentLabels[a]}</p>
                    <p className="text-[8px] text-[#94A3B8] text-center leading-tight mt-0.5 px-1">{agentDescs[a]}</p>
                  </div>
                  {i < 4 && (
                    <div className="w-6 h-px mt-5 flex-shrink-0" style={{ background: st === "done" ? c + "60" : "#E2E8F0" }} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Field reports */}
      {inc.ingressReports.length > 0 && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-[#F1F5F9] bg-[#F8FAFC]">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">{"Field Reports (" + inc.ingressReports.length + ")"}</p>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {inc.ingressReports.slice(0, 3).map(r => {
              const vc = r.verdict === "VERIFIED_TRUE" ? "#22C55E" : r.verdict === "REJECTED_PRANK" ? "#EF4444" : r.verdict === "CORROBORATED" ? "#2563EB" : "#F59E0B";
              const sl = r.source === "PASSENGER_APP" ? "Passenger App" : r.source === "SOCIAL_MEDIA" ? "Social Media" : "Staff Report";
              return (
                <div key={r.id} className="px-4 py-3 flex items-start gap-3">
                  <span className="text-[8px] font-bold px-1.5 py-0.5 rounded-md mt-0.5 flex-shrink-0"
                    style={{ color: vc, background: vc + "15" }}>
                    {r.verdict.replace(/_/g, " ")}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] text-[#475569] leading-snug">{r.text}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[9px] text-[#94A3B8]">{sl}</span>
                      {r.gpsVerified && <span className="text-[9px] text-[#22C55E] font-semibold">GPS verified</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Safety output */}
      {inc.safetyOutput && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-[#F1F5F9] bg-[#F8FAFC] flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-[#F59E0B]" />
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Safety Agent Assessment</p>
          </div>
          <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: "Severity",   value: inc.safetyOutput.severity + "/10",                          color: inc.safetyOutput.severity >= 7 ? "#EF4444" : "#F59E0B" },
              { label: "Risk",       value: inc.safetyOutput.riskCategory,                              color: riskCfg(inc.safetyOutput.riskCategory).text },
              { label: "Urgency",    value: inc.safetyOutput.urgency,                                   color: "#8B5CF6" },
              { label: "Confidence", value: Math.round((inc.safetyOutput.confidence ?? 0) * 100) + "%", color: "#2563EB" },
            ].map(item => (
              <div key={item.label} className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                <p className="text-[8px] text-[#94A3B8] uppercase tracking-wider font-semibold mb-0.5">{item.label}</p>
                <p className="text-[15px] font-bold" style={{ color: item.color }}>{item.value}</p>
              </div>
            ))}
            {inc.safetyOutput.escalationRequired && (
              <div className="col-span-2 sm:col-span-4 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FEF2F2] border border-[#FECACA]">
                <span className="text-[#EF4444]">⚠</span>
                <p className="text-[11px] font-bold text-[#B91C1C]">Escalation Required — Notify divisional control</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Route decision */}
      {inc.routeDecision && (
        <div className={"rounded-2xl border-2 p-4 " + (inc.routeDecision.approved ? "border-[#22C55E]/40 bg-[#F0FDF4]" : "border-[#E2E8F0] bg-white")}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-[#0EA5E9]" />
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Route Decision</p>
            </div>
            {inc.routeDecision.approved ? (
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#22C55E]/20 text-[#15803D]">
                {"Approved by " + ((inc.routeDecision as any).approvedBy ?? "operator")}
              </span>
            ) : (
              <button disabled={actionLoading === "route"}
                onClick={() => act(() => approveRoute(inc.id, user.name), "route")}
                className="h-7 px-3 rounded-lg bg-[#0EA5E9] text-white text-[10px] font-bold hover:bg-[#0284C7] transition-colors disabled:opacity-50">
                {actionLoading === "route" ? "Approving..." : "Approve Route"}
              </button>
            )}
          </div>
          <p className="text-[13px] font-semibold text-[#0F172A]">{inc.routeDecision.strategy}</p>
          <p className="text-[11px] text-[#22C55E] mt-1">{"Delay saved: " + inc.routeDecision.delaySaved}</p>
        </div>
      )}

      {/* Resource dispatch */}
      {inc.resourceDispatch && inc.resourceDispatch.units.length > 0 && (
        <div className={"rounded-2xl border-2 overflow-hidden " + (inc.resourceDispatch.approved ? "border-[#22C55E]/40 bg-[#F0FDF4]" : "border-[#E2E8F0] bg-white")}>
          <div className="px-4 py-3 border-b border-[#F1F5F9] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-[#22C55E]" />
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Resource Dispatch</p>
            </div>
            {inc.resourceDispatch.approved ? (
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#22C55E]/20 text-[#15803D]">Dispatched</span>
            ) : (
              <button disabled={actionLoading === "dispatch"}
                onClick={() => act(() => confirmDispatch(inc.id, user.name), "dispatch")}
                className="h-7 px-3 rounded-lg bg-[#22C55E] text-white text-[10px] font-bold hover:bg-[#16A34A] transition-colors disabled:opacity-50">
                {actionLoading === "dispatch" ? "Confirming..." : "Confirm Dispatch"}
              </button>
            )}
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {inc.resourceDispatch.units.slice(0, 4).map((u, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#22C55E]/10 flex items-center justify-center flex-shrink-0">
                  <span className="text-[11px] font-black text-[#22C55E]">{u.count}</span>
                </div>
                <div className="flex-1">
                  <p className="text-[12px] font-semibold text-[#0F172A]">{u.type}</p>
                  <p className="text-[10px] text-[#64748B]">{"From " + u.from}</p>
                </div>
                <span className="text-[10px] font-bold text-[#F59E0B]">{"ETA " + u.eta}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PA Broadcast */}
      {inc.paScript && (
        <div className={"rounded-2xl border-2 overflow-hidden " + (inc.broadcasts.length > 0 ? "border-[#22C55E]/40 bg-[#F0FDF4]" : "border-[#E2E8F0] bg-white")}>
          <div className="px-4 py-3 border-b border-[#F1F5F9] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-[#EF4444]" />
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">PA Broadcast Script</p>
            </div>
            {inc.broadcasts.length > 0 ? (
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#22C55E]/20 text-[#15803D]">
                {"Broadcast at " + inc.broadcasts[0].sentAt}
              </span>
            ) : (
              <button disabled={actionLoading === "pa"}
                onClick={() => act(() => broadcastPA(inc.id, user.name), "pa")}
                className="h-7 px-3 rounded-lg bg-[#EF4444] text-white text-[10px] font-bold hover:bg-[#DC2626] transition-colors disabled:opacity-50">
                {actionLoading === "pa" ? "Broadcasting..." : "Broadcast PA"}
              </button>
            )}
          </div>
          <div className="p-4">
            <p className="text-[11px] text-[#475569] leading-relaxed italic">
              {"\u201c" + inc.paScript.slice(0, 300) + (inc.paScript.length > 300 ? "..." : "") + "\u201d"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Audit Log ─────────────────────────────────────────────────────────────────
function AuditLog({ log }: { log: { time: string; actor: string; action: string; target: string; type: string }[] }) {
  const typeColor: Record<string, string> = { report: "#F59E0B", agent: "#8B5CF6", action: "#22C55E", broadcast: "#EF4444", admin: "#2563EB" };
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Activity Log</p>
        <span className="flex items-center gap-1 text-[9px] text-[#22C55E] font-semibold">
          <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />Live
        </span>
      </div>
      <div className="divide-y divide-[#F1F5F9] max-h-64 overflow-y-auto">
        {log.slice(0, 15).map((entry, i) => (
          <motion.div key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}
            className="flex items-start gap-3 px-4 py-2.5">
            <span className="text-[9px] font-mono text-[#94A3B8] flex-shrink-0 mt-0.5 w-14">{entry.time}</span>
            <div className="w-1.5 h-1.5 rounded-full flex-shrink-0 mt-1.5" style={{ background: typeColor[entry.type] ?? "#94A3B8" }} />
            <div className="flex-1 min-w-0">
              <span className="text-[10px] font-semibold text-[#0F172A]">{entry.actor}</span>
              <span className="text-[10px] text-[#64748B]">{" — " + entry.action}</span>
            </div>
            <span className="text-[9px] font-mono text-[#CBD5E1] flex-shrink-0">{entry.target}</span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ── Reports Tab ───────────────────────────────────────────────────────────────

const INCIDENT_ICONS: Record<string, string> = {
  DELAY: "⏱", SIGNAL_FAILURE: "🔴", DERAILMENT: "🚨", WEATHER: "🌧",
  FIRE: "🔥", MEDICAL_EMERGENCY: "🏥", OVERCROWDING: "👥", SECURITY_THREAT: "🔒", OTHER: "ℹ️",
};

interface ReportSummary {
  id: string; reporterName: string; incidentType: string;
  location: string; trainNumber: string | null; trainName: string | null;
  coachNumber: string | null; status: string;
  verificationStatus: "UNVERIFIED" | "VERIFIED_TRUE" | "DISMISSED_SPAM" | "NEEDS_INVESTIGATION";
  createdAt: string; announcement: { id: string; title: string } | null;
}
interface ReportDetail extends ReportSummary {
  description: string | null;
  passengerView: PassengerView;
  authorityView: AuthorityView | null;
  isMock: boolean;
  aiAnalysis: {
    isGenuine: boolean; confidence: number; category: string;
    severity: "INFO" | "WARNING" | "CRITICAL";
    shouldBroadcast: boolean; broadcastMessage: string; adminNote: string; language: string;
  } | null;
}

function ReportsTab({ onNewReport, onRunSimulation }: { onNewReport?: () => void; onRunSimulation?: (scenario: any) => void }) {
  const [reports, setReports]           = useState<ReportSummary[]>([]);
  const [loading, setLoading]           = useState(true);
  const [selectedId, setSelectedId]     = useState<string | null>(null);
  const [detail, setDetail]             = useState<ReportDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [annTitle, setAnnTitle]         = useState("");
  const [annBody, setAnnBody]           = useState("");
  const [annLoading, setAnnLoading]     = useState(false);
  const [published, setPublished]       = useState(false);
  const [newCount, setNewCount]         = useState(0);
  const [verifyLoading, setVerifyLoading] = useState<string | null>(null);

  useEffect(() => {
    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    const connect = () => {
      es = new EventSource("/api/passenger/reports-stream");
      es.addEventListener("init", (e) => {
        try { const d = JSON.parse((e as MessageEvent).data); setReports(Array.isArray(d) ? d : []); } catch { /**/ }
        setLoading(false);
      });
      es.addEventListener("new_report", (e) => {
        try {
          const r = JSON.parse((e as MessageEvent).data);
          setReports(prev => {
            if (prev.find(x => x.id === r.id)) return prev;
            setNewCount(n => n + 1);
            onNewReport?.();
            return [r, ...prev];
          });
        } catch { /**/ }
      });
      es.onerror = () => { es?.close(); setLoading(false); retryTimer = setTimeout(connect, 3000); };
    };
    connect();
    return () => { es?.close(); if (retryTimer) clearTimeout(retryTimer); };
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    setDetail(null); setDetailLoading(true); setPublished(false);
    fetch("/api/passenger/report-detail/" + selectedId)
      .then(r => r.json())
      .then(d => {
        const rep = d.data ?? d;
        setDetail(rep);
        setAnnTitle("Official Update — " + (rep.incidentType?.replace(/_/g, " ") ?? ""));
        setAnnBody((rep.passengerView as any)?.broadcastMessage ?? "");
        setPublished(!!rep.announcement);
      })
      .catch(() => {})
      .finally(() => setDetailLoading(false));
  }, [selectedId]);

  const publish = async () => {
    if (!selectedId) return;
    setAnnLoading(true);
    await fetch("/api/passenger/announcements", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: annTitle, body: annBody, reportId: selectedId, incidentType: detail?.incidentType, location: detail?.location }),
    });
    setPublished(true); setAnnLoading(false);
    setReports(p => p.map(r => r.id === selectedId ? { ...r, status: "ACTIONED", announcement: { id: "done", title: annTitle } } : r));
  };

  const verify = async (vs: "VERIFIED_TRUE" | "DISMISSED_SPAM" | "NEEDS_INVESTIGATION") => {
    if (!selectedId || !detail) return;
    setVerifyLoading(vs);
    await fetch("/api/passenger/verify", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reportId: selectedId, verificationStatus: vs, verifiedBy: "Authority" }),
    });
    setDetail(prev => prev ? { ...prev, verificationStatus: vs } : prev);
    setReports(p => p.map(r => r.id === selectedId ? { ...r, verificationStatus: vs, status: "REVIEWED" } : r));
    setVerifyLoading(null);
  };

  const handleRunSimulation = () => {
    if (!detail) return;
    const sevMap: Record<string, number> = { CRITICAL: 9, WARNING: 7, INFO: 4 };
    const typeMap: Record<string, string> = {
      FIRE: "FIRE", MEDICAL_EMERGENCY: "MEDICAL", SECURITY_THREAT: "SECURITY",
      SIGNAL_FAILURE: "SIGNAL_FAILURE", DELAY: "DELAY", OTHER: "OTHER", OVERCROWDING: "PLATFORM_CONGESTION",
    };
    onRunSimulation?.({
      id: "report-" + detail.id,
      title: (detail.trainName ?? detail.trainNumber ?? "Train") + " — " + (detail.incidentType ?? "Incident").replace(/_/g, " "),
      incidentType: typeMap[detail.incidentType ?? "OTHER"] ?? "OTHER",
      incidentDescription: detail.description ?? (detail.incidentType ?? "Incident").replace(/_/g, " ") + " at " + detail.location,
      stationCode: "KYN",
      stationName: detail.location ?? "Station",
      severity: sevMap[detail.aiAnalysis?.severity ?? "WARNING"] ?? 7,
      affectedPassengers: detail.aiAnalysis?.severity === "CRITICAL" ? 2000 : 600,
      platformOccupancy: 72, currentCrowd: 720, platformCapacity: 1000,
    });
  };

  const statusColor = (s: string) => s === "ACTIONED" ? "#22C55E" : s === "REVIEWED" ? "#2563EB" : "#F59E0B";
  const statusLabel = (s: string) => s === "ACTIONED" ? "Advisory Sent" : s === "REVIEWED" ? "Reviewed" : "Pending";
  const vColor = (v: string) => v === "VERIFIED_TRUE" ? "#22C55E" : v === "DISMISSED_SPAM" ? "#EF4444" : v === "NEEDS_INVESTIGATION" ? "#F59E0B" : "#94A3B8";
  const vLabel = (v: string) => v === "VERIFIED_TRUE" ? "✓ Verified Genuine" : v === "DISMISSED_SPAM" ? "✗ Dismissed as Spam" : v === "NEEDS_INVESTIGATION" ? "⚠ Needs Investigation" : "Unverified";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-5">

      {/* ── Left: report list ── */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[13px] font-bold text-[#0F172A]">Incoming Reports</p>
            <p className="text-[11px] text-[#64748B]">Submitted by passengers via the app</p>
          </div>
          <div className="flex items-center gap-2">
            {newCount > 0 && (
              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}
                className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#EF4444] text-white">
                +{newCount} new
              </motion.span>
            )}
            <span className="flex items-center gap-1 text-[9px] text-[#22C55E] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />Live
            </span>
          </div>
        </div>

        {/* Skeleton while loading */}
        {loading && [1,2,3].map(i => (
          <div key={i} className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-2 animate-pulse">
            <div className="flex gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F1F5F9] flex-shrink-0" />
              <div className="flex-1 space-y-2"><div className="h-3 bg-[#F1F5F9] rounded w-3/4" /><div className="h-2.5 bg-[#F1F5F9] rounded w-1/2" /></div>
            </div>
          </div>
        ))}

        {!loading && reports.length === 0 && (
          <div className="rounded-2xl border-2 border-dashed border-[#E2E8F0] p-10 text-center">
            <p className="text-3xl mb-2">📋</p>
            <p className="text-[13px] font-semibold text-[#0F172A]">No passenger reports yet</p>
            <p className="text-[11px] text-[#64748B] mt-1">When a passenger submits a report from the app, it appears here instantly.</p>
          </div>
        )}

        {reports.map((r, idx) => (
          <motion.button key={r.id}
            initial={idx === 0 && newCount > 0 ? { opacity: 0, y: -10, scale: 0.97 } : false}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            onClick={() => { setSelectedId(r.id); setNewCount(0); }}
            className={"w-full text-left rounded-2xl border-2 p-4 transition-all " +
              (selectedId === r.id ? "border-[#2563EB] bg-[#EFF6FF] shadow-sm" : "border-[#E2E8F0] bg-white hover:border-[#BFDBFE] hover:shadow-sm")}>
            <div className="flex items-start gap-3">
              {/* Incident type icon */}
              <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 text-xl"
                style={{ background: r.status === "ACTIONED" ? "#F0FDF4" : r.status === "REVIEWED" ? "#EFF6FF" : "#FFFBEB" }}>
                {INCIDENT_ICONS[r.incidentType] ?? "ℹ️"}
              </div>
              <div className="flex-1 min-w-0">
                {/* Incident type + status */}
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-[12px] font-bold text-[#0F172A]">
                    {(r.incidentType ?? "Unknown").replace(/_/g, " ")}
                  </span>
                  <span className="text-[8px] font-bold uppercase px-1.5 py-0.5 rounded-full"
                    style={{ color: statusColor(r.status), background: statusColor(r.status) + "15" }}>
                    {statusLabel(r.status)}
                  </span>
                </div>
                {/* Location */}
                <p className="text-[11px] font-semibold text-[#475569] truncate">📍 {r.location}</p>
                {/* Train number if present */}
                {r.trainNumber && (
                  <p className="text-[10px] text-[#64748B]">🚂 Train {r.trainNumber}</p>
                )}
                {/* Reporter + time */}
                <div className="flex items-center gap-2 mt-1.5">
                  <span className="text-[9px] text-[#94A3B8]">
                    {r.reporterName} · {new Date(r.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                  {r.announcement && (
                    <span className="text-[8px] font-bold px-1.5 py-0.5 rounded-full bg-[#F0FDF4] text-[#15803D]">
                      ✓ Advisory sent
                    </span>
                  )}
                </div>
              </div>
            </div>
          </motion.button>
        ))}
      </div>

      {/* ── Right: report detail ── */}
      <div>
        {!selectedId && (
          <div className="rounded-2xl border-2 border-dashed border-[#E2E8F0] p-16 text-center flex flex-col items-center">
            <p className="text-4xl mb-3">👈</p>
            <p className="text-[15px] font-bold text-[#0F172A]">Select a report to review</p>
            <p className="text-[12px] text-[#94A3B8] mt-1 max-w-xs">
              Each report comes with full AI triage — priority level, action plan, and a draft advisory ready to publish.
            </p>
          </div>
        )}

        {detailLoading && (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-12 flex flex-col items-center gap-3">
            <motion.div animate={{ rotate: 360 }} transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
              className="w-8 h-8 rounded-full border-2 border-[#2563EB] border-t-transparent" />
            <p className="text-[13px] text-[#64748B]">Loading AI analysis...</p>
          </div>
        )}

        {detail && !detailLoading && (
          <div className="space-y-4">

            {/* ① What the passenger reported */}
            <div className="rounded-2xl border-2 border-[#E2E8F0] bg-white overflow-hidden">
              <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#F1F5F9] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="text-xl">{INCIDENT_ICONS[detail.incidentType] ?? "ℹ️"}</span>
                  <div>
                    <p className="text-[13px] font-bold text-[#0F172A]">{(detail.incidentType ?? "Unknown").replace(/_/g, " ")}</p>
                    <p className="text-[11px] text-[#64748B]">{"Reported by " + detail.reporterName}</p>
                  </div>
                </div>
                <span className="text-[9px] font-bold px-2 py-0.5 rounded-full border"
                  style={{ color: vColor(detail.verificationStatus ?? "UNVERIFIED"), background: vColor(detail.verificationStatus ?? "UNVERIFIED") + "15", borderColor: vColor(detail.verificationStatus ?? "UNVERIFIED") + "40" }}>
                  {vLabel(detail.verificationStatus ?? "UNVERIFIED")}
                </span>
              </div>
              <div className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                  <p className="text-[8px] text-[#94A3B8] uppercase tracking-wider mb-0.5">Location</p>
                  <p className="text-[12px] font-bold text-[#0F172A]">{"📍 " + detail.location}</p>
                </div>
                {detail.trainNumber && (
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                    <p className="text-[8px] text-[#94A3B8] uppercase tracking-wider mb-0.5">Train</p>
                    <p className="text-[12px] font-bold text-[#0F172A]">{"🚂 " + ((detail as any).trainName ?? detail.trainNumber)}</p>
                    {(detail as any).coachNumber && <p className="text-[10px] text-[#64748B]">{"Coach " + (detail as any).coachNumber}</p>}
                  </div>
                )}
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                  <p className="text-[8px] text-[#94A3B8] uppercase tracking-wider mb-0.5">Time</p>
                  <p className="text-[12px] font-bold text-[#0F172A]">
                    {new Date(detail.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
              </div>
              {detail.description && (
                <div className="px-4 pb-4">
                  <p className="text-[10px] text-[#94A3B8] uppercase tracking-wider mb-1">Passenger&apos;s words (verbatim)</p>
                  <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3">
                    <p className="text-[12px] text-[#78350F] leading-relaxed italic">&ldquo;{detail.description}&rdquo;</p>
                  </div>
                </div>
              )}
            </div>

            {/* ② Groq AI Pre-Triage */}
            {(detail as any).aiAnalysis && (() => {
              const ai = (detail as any).aiAnalysis;
              const borderCls = ai.isGenuine && ai.severity === "CRITICAL" ? "border-[#FECACA] bg-[#FEF2F2]"
                : ai.isGenuine && ai.severity === "WARNING" ? "border-[#FDE68A] bg-[#FFFBEB]"
                : ai.isGenuine ? "border-[#BBF7D0] bg-[#F0FDF4]" : "border-[#E2E8F0] bg-[#F8FAFC]";
              return (
                <div className={"rounded-2xl border-2 overflow-hidden " + borderCls}>
                  <div className="px-4 py-3 border-b border-black/5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-base">{ai.isGenuine && ai.severity === "CRITICAL" ? "🚨" : ai.isGenuine ? "⚠️" : "ℹ️"}</span>
                      <p className="text-[12px] font-bold text-[#0F172A]">Groq AI Pre-Triage</p>
                      <span className="text-[9px] text-[#94A3B8]">— analyzed at submission</span>
                    </div>
                    <span className={"text-[10px] font-bold px-2 py-0.5 rounded-lg " + (ai.severity === "CRITICAL" ? "bg-[#EF4444] text-white" : ai.severity === "WARNING" ? "bg-[#F59E0B] text-white" : "bg-[#F1F5F9] text-[#64748B]")}>
                      {ai.severity}
                    </span>
                  </div>
                  <div className="p-4 space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-xl bg-white border border-black/5 p-3">
                        <p className="text-[8px] text-[#94A3B8] uppercase tracking-wider mb-0.5">Category</p>
                        <p className="text-[13px] font-black text-[#0F172A]">{ai.category}</p>
                      </div>
                      <div className="rounded-xl bg-white border border-black/5 p-3">
                        <p className="text-[8px] text-[#94A3B8] uppercase tracking-wider mb-0.5">Confidence</p>
                        <p className="text-[13px] font-black" style={{ color: ai.confidence >= 70 ? "#22C55E" : ai.confidence >= 40 ? "#F59E0B" : "#EF4444" }}>
                          {ai.confidence}%
                        </p>
                      </div>
                      <div className="rounded-xl bg-white border border-black/5 p-3">
                        <p className="text-[8px] text-[#94A3B8] uppercase tracking-wider mb-0.5">Genuine?</p>
                        <p className="text-[13px] font-black" style={{ color: ai.isGenuine ? "#22C55E" : "#EF4444" }}>
                          {ai.isGenuine ? "YES" : "NO"}
                        </p>
                      </div>
                    </div>
                    <div className="rounded-xl bg-white border border-black/5 p-3">
                      <p className="text-[9px] text-[#94A3B8] uppercase tracking-wider mb-1">AI Admin Note</p>
                      <p className="text-[11px] text-[#475569] leading-relaxed">{ai.adminNote}</p>
                    </div>
                    {ai.shouldBroadcast && (
                      <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-3 flex items-start gap-2">
                        <span className="text-base flex-shrink-0">📢</span>
                        <div>
                          <p className="text-[10px] font-bold text-[#92400E] mb-0.5">Suggested passenger broadcast</p>
                          <p className="text-[11px] text-[#B45309] font-mono">&ldquo;{ai.broadcastMessage}&rdquo;</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* ③ Authority Verification */}
            {(detail.verificationStatus === "UNVERIFIED" || !(detail as any).verificationStatus) ? (
              <div className="rounded-2xl border-2 border-[#2563EB]/30 bg-white overflow-hidden">
                <div className="px-4 py-3 bg-[#EFF6FF] border-b border-[#BFDBFE] flex items-center gap-2">
                  <span className="text-base">🔍</span>
                  <div>
                    <p className="text-[12px] font-bold text-[#1E40AF]">Authority Verification Required</p>
                    <p className="text-[10px] text-[#3B82F6]">Review the report and AI analysis, then make a decision</p>
                  </div>
                </div>
                <div className="p-4 space-y-3">
                  <p className="text-[11px] text-[#64748B] leading-relaxed">
                    AI confidence: <span className="font-bold" style={{ color: (detail as any).aiAnalysis?.confidence >= 70 ? "#22C55E" : "#F59E0B" }}>
                      {(detail as any).aiAnalysis?.confidence ?? "—"}%
                    </span>. Cross-reference with live train status before deciding.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button disabled={!!verifyLoading} onClick={() => verify("VERIFIED_TRUE")}
                      className="h-11 rounded-xl bg-[#22C55E] text-white text-[12px] font-bold flex items-center justify-center gap-2 hover:bg-[#16A34A] transition-colors disabled:opacity-50">
                      {verifyLoading === "VERIFIED_TRUE" ? <motion.div animate={{ rotate: 360 }} transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }} className="w-4 h-4 rounded-full border-2 border-white border-t-transparent" /> : "✓"}
                      Genuine
                    </button>
                    <button disabled={!!verifyLoading} onClick={() => verify("NEEDS_INVESTIGATION")}
                      className="h-11 rounded-xl bg-[#F59E0B] text-white text-[12px] font-bold flex items-center justify-center gap-2 hover:bg-[#D97706] transition-colors disabled:opacity-50">
                      {verifyLoading === "NEEDS_INVESTIGATION" ? <motion.div animate={{ rotate: 360 }} transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }} className="w-4 h-4 rounded-full border-2 border-white border-t-transparent" /> : "⚠"}
                      Investigate
                    </button>
                    <button disabled={!!verifyLoading} onClick={() => verify("DISMISSED_SPAM")}
                      className="h-11 rounded-xl bg-[#F1F5F9] text-[#64748B] text-[12px] font-bold flex items-center justify-center gap-2 hover:bg-[#E2E8F0] transition-colors disabled:opacity-50">
                      {verifyLoading === "DISMISSED_SPAM" ? <motion.div animate={{ rotate: 360 }} transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }} className="w-4 h-4 rounded-full border-2 border-[#64748B] border-t-transparent" /> : "✗"}
                      Dismiss Spam
                    </button>
                  </div>
                </div>
              </div>
            ) : detail.verificationStatus === "VERIFIED_TRUE" ? (
              <div className="rounded-2xl border-2 border-[#22C55E]/40 bg-[#F0FDF4] overflow-hidden">
                <div className="px-4 py-3 bg-[#DCFCE7] border-b border-[#BBF7D0] flex items-center gap-2">
                  <span className="text-base">✅</span>
                  <div>
                    <p className="text-[12px] font-bold text-[#15803D]">Verified GENUINE — Run AI pipeline now</p>
                    <p className="text-[10px] text-[#22C55E]">Pre-fills all 5 agents with this incident&apos;s data</p>
                  </div>
                </div>
                <div className="p-4">
                  <button onClick={handleRunSimulation}
                    className="w-full h-12 rounded-xl text-white text-[13px] font-bold flex items-center justify-center gap-3 transition-all hover:scale-[1.01] active:scale-[0.99]"
                    style={{ background: "linear-gradient(135deg, #2563EB 0%, #7C3AED 100%)" }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M5 3l14 9-14 9V3z"/></svg>
                    Run 5-Agent Pipeline on This Incident
                    <span className="text-[10px] font-normal opacity-70">→ Simulation tab</span>
                  </button>
                  <p className="text-[10px] text-[#64748B] text-center mt-2">
                    Safety → Crowd → Route → Resource → Response agents will use the passenger&apos;s exact report data
                  </p>
                </div>
              </div>
            ) : detail.verificationStatus === "DISMISSED_SPAM" ? (
              <div className="rounded-2xl border-2 border-[#E2E8F0] bg-[#F8FAFC] p-4 flex items-center gap-3">
                <span className="text-2xl">🗑️</span>
                <div>
                  <p className="text-[12px] font-bold text-[#64748B]">Dismissed as Spam</p>
                  <p className="text-[11px] text-[#94A3B8] mt-0.5">No action required. Logged for abuse tracking.</p>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border-2 border-[#FDE68A] bg-[#FFFBEB] p-4 flex items-center gap-3">
                <span className="text-2xl">🔎</span>
                <div>
                  <p className="text-[12px] font-bold text-[#B45309]">Under Investigation</p>
                  <p className="text-[11px] text-[#92400E] mt-0.5">Awaiting field confirmation.</p>
                </div>
              </div>
            )}

            {/* ④ Publish Advisory — only after verification */}
            {detail.verificationStatus === "VERIFIED_TRUE" && (
              !published ? (
                <div className="rounded-2xl border-2 border-[#2563EB]/30 bg-white overflow-hidden">
                  <div className="px-4 py-3 bg-[#EFF6FF] border-b border-[#BFDBFE] flex items-center gap-2">
                    <span className="text-lg">📢</span>
                    <div>
                      <p className="text-[12px] font-bold text-[#1E40AF]">Publish Official Advisory</p>
                      <p className="text-[10px] text-[#3B82F6]">Pushed instantly to passenger app</p>
                    </div>
                  </div>
                  <div className="p-4 space-y-3">
                    <input value={annTitle} onChange={e => setAnnTitle(e.target.value)}
                      placeholder="Advisory title"
                      className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] text-[13px] text-[#0F172A] focus:outline-none focus:border-[#2563EB] transition-all" />
                    <textarea value={annBody} onChange={e => setAnnBody(e.target.value)} rows={4}
                      placeholder="Message for passengers on this train..."
                      className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] text-[12px] text-[#0F172A] focus:outline-none focus:border-[#2563EB] resize-none transition-all placeholder-[#CBD5E1]" />
                    <button onClick={publish} disabled={annLoading || !annTitle || !annBody}
                      className="w-full h-11 rounded-xl bg-[#2563EB] text-white text-[13px] font-bold flex items-center justify-center gap-2 hover:bg-[#1D4ED8] transition-colors disabled:opacity-50">
                      {annLoading ? <><motion.div animate={{ rotate: 360 }} transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }} className="w-4 h-4 rounded-full border-2 border-white border-t-transparent" />Publishing...</> : <>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 2L11 13M22 2L15 22l-4-9-9-4 19-7z"/></svg>
                        Push to Passenger App
                      </>}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border-2 border-[#22C55E]/40 bg-[#F0FDF4] p-4 flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-[#22C55E] flex items-center justify-center flex-shrink-0">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                  </div>
                  <div>
                    <p className="text-[13px] font-bold text-[#15803D]">Advisory Published</p>
                    <p className="text-[11px] text-[#166534] mt-0.5">Passengers see this instantly in their Updates tab.</p>
                  </div>
                </div>
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function AuthorityPage() {
  const { user, isAuthenticated, isLoading, logout, roleConfig } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<"overview" | "reports" | "simulation">("overview");
  const [mounted, setMounted] = useState(false);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [pendingReports, setPendingReports] = useState(0);
  const [simulationScenario, setSimulationScenario] = useState<any>(null);

  const { incidents, corridor, auditLog, isLoading: storeLoading, lastUpdated, approveRoute, confirmDispatch, broadcastPA } = useIncidentStore();

  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/login");
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    if (!selectedIncidentId && incidents.length > 0) {
      const first = incidents.find(i => i.status !== "RESOLVED") ?? incidents[0];
      setSelectedIncidentId(first.id);
    }
  }, [incidents, selectedIncidentId]);

  if (!mounted || isLoading || !user || !roleConfig) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <motion.div animate={{ rotate: 360 }} transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
          className="w-9 h-9 rounded-full border-2 border-[#2563EB] border-t-transparent" />
      </div>
    );
  }

  if (user.role === "passenger") { router.replace("/passenger"); return null; }

  const selectedIncident = incidents.find(i => i.id === selectedIncidentId) ?? null;
  const activeIncidents = incidents.filter(i => i.status !== "RESOLVED");

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <header className="bg-[#0F172A] border-b border-[#1E293B] sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-5 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/"><Image src="/RailSathi_logo.png" alt="RailSathi" width={28} height={28} className="rounded-lg" /></Link>
            <div className="hidden sm:flex items-center gap-2">
              <span className="text-[14px] font-semibold text-white">RailSathi</span>
              <span className="text-[#334155]">·</span>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md text-[#F59E0B] bg-[#F59E0B]/10">Authority Dashboard</span>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-[#1E293B] rounded-lg p-1">
            {(["overview", "reports", "simulation"] as const).map(t => (
              <button key={t} onClick={() => { setTab(t); if (t === "reports") setPendingReports(0); }}
                className={"relative h-7 px-3 rounded-md text-[11px] font-semibold transition-colors " + (tab === t ? "bg-[#334155] text-white" : "text-[#475569] hover:text-white")}>
                {t === "overview" ? "Command Center" : t === "reports" ? "Reports" : "Simulation"}
                {t === "reports" && pendingReports > 0 && (
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#EF4444] text-white text-[7px] font-bold flex items-center justify-center">
                    {pendingReports}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            {lastUpdated && (
              <div className="hidden sm:flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
                <span className="text-[10px] text-[#475569] font-mono">
                  {lastUpdated.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                </span>
              </div>
            )}
            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[10px] font-bold"
              style={{ background: roleConfig.badgeColor }}>{user.avatar}</div>
            <div className="hidden sm:block">
              <p className="text-[12px] font-medium text-white leading-tight">{user.name}</p>
              <p className="text-[10px] text-[#475569] leading-tight">{roleConfig.label}</p>
            </div>
            <button onClick={logout}
              className="h-7 px-2.5 rounded-md border border-[#334155] text-[11px] font-medium text-[#475569] hover:text-[#EF4444] hover:border-[#EF4444]/40 transition-all">
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-5 py-6">
        <AnimatePresence mode="wait">

          {tab === "overview" && (
            <motion.div key="overview" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
              className="space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-[22px] font-bold text-[#0F172A]">Command Center</h1>
                  <p className="text-[12px] text-[#64748B] mt-0.5">
                    {user.name + " · " + ((user as any).station ?? "Operations HQ") + " · Live data refreshes every 3s"}
                  </p>
                </div>
                {storeLoading && (
                  <motion.div animate={{ rotate: 360 }} transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
                    className="w-5 h-5 rounded-full border-2 border-[#2563EB] border-t-transparent" />
                )}
              </div>

              <KPIBar incidents={incidents} />
              {corridor.length > 0 && <CorridorMap corridor={corridor} />}

              {activeIncidents.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-[#E2E8F0] p-12 text-center">
                  <p className="text-[28px] mb-2">✅</p>
                  <p className="text-[16px] font-bold text-[#0F172A]">All clear — no active incidents</p>
                  <p className="text-[13px] text-[#64748B] mt-1">Use the Simulation tab to test the AI pipeline.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-5">
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8] mb-2">
                      {"Active Incidents (" + activeIncidents.length + ")"}
                    </p>
                    {activeIncidents.map(inc => (
                      <IncidentCard key={inc.id} inc={inc}
                        selected={selectedIncidentId === inc.id}
                        onClick={() => setSelectedIncidentId(inc.id)} />
                    ))}
                  </div>
                  <div>
                    {selectedIncident ? (
                      <IncidentDetail inc={selectedIncident} user={user}
                        approveRoute={approveRoute} confirmDispatch={confirmDispatch} broadcastPA={broadcastPA} />
                    ) : (
                      <div className="rounded-2xl border-2 border-dashed border-[#E2E8F0] p-12 text-center">
                        <p className="text-[14px] font-semibold text-[#0F172A]">Select an incident</p>
                        <p className="text-[12px] text-[#94A3B8] mt-1">Full AI analysis and action controls appear here</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {auditLog.length > 0 && <AuditLog log={auditLog} />}
            </motion.div>
          )}

          {tab === "reports" && (
            <motion.div key="reports" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <div className="mb-4">
                <h1 className="text-[20px] font-bold text-[#0F172A]">Passenger Reports</h1>
                <p className="text-[12px] text-[#64748B] mt-0.5">Real-time reports from passengers. Review AI analysis and publish official advisories.</p>
              </div>
              <ReportsTab onNewReport={() => setPendingReports(n => n + 1)} onRunSimulation={(scenario) => { setSimulationScenario(scenario); setTab("simulation"); }} />
            </motion.div>
          )}

          {tab === "simulation" && (
            <motion.div key="simulation" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <div className="mb-4">
                <h1 className="text-[20px] font-bold text-[#0F172A]">Agent Simulation Engine</h1>
                <p className="text-[12px] text-[#64748B] mt-0.5">Run the live 5-agent pipeline. Watch each agent fire sequentially and push results to the Command Center.</p>
              </div>
              <AgentSimulation compact initialScenario={simulationScenario} />
            </motion.div>
          )}

        </AnimatePresence>
      </main>
    </div>
  );
}
