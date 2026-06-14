"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import Image from "next/image";
import {
  useIncidentStore,
  useActiveIncidents,
  useCriticalIncidents,
  useStampedeAlerts,
  type LiveIncident,
  type CorridorSegment,
} from "../context/IncidentStore";
import { RAILWAY_SCENARIOS } from "../context/simulationData";
import AgentSimulation from "./AgentSimulation";

interface OpsDashboardProps {
  user: { name: string; avatar: string; station?: string; employeeId?: string };
  roleConfig: { badge: string; badgeColor: string; label: string };
  logout: () => void;
}

const RISK_COLOR: Record<string, { text: string; bg: string; border: string }> = {
  LOW:      { text: "#22C55E", bg: "#F0FDF4", border: "#BBF7D0" },
  MEDIUM:   { text: "#2563EB", bg: "#EFF6FF", border: "#BFDBFE" },
  HIGH:     { text: "#F59E0B", bg: "#FFFBEB", border: "#FDE68A" },
  CRITICAL: { text: "#EF4444", bg: "#FEF2F2", border: "#FECACA" },
  MODERATE: { text: "#F59E0B", bg: "#FFFBEB", border: "#FDE68A" },
  IMMEDIATE:{ text: "#EF4444", bg: "#FEF2F2", border: "#FECACA" },
};

const AGENT_LABELS = [
  { key: "safety",   label: "Safety",   color: "#F59E0B" },
  { key: "crowd",    label: "Crowd",    color: "#8B5CF6" },
  { key: "route",    label: "Route",    color: "#0EA5E9" },
  { key: "resource", label: "Resource", color: "#22C55E" },
  { key: "response", label: "Response", color: "#EF4444" },
] as const;

const SOURCE_CONFIG = {
  PASSENGER_APP:  { label: "Passenger App",  color: "#2563EB" },
  SOCIAL_MEDIA:   { label: "Social Media",   color: "#8B5CF6" },
  OFFICIAL_STAFF: { label: "Official Staff", color: "#22C55E" },
};

const VERDICT_CONFIG = {
  VERIFIED_TRUE:  { label: "VERIFIED",     color: "#22C55E", bg: "#F0FDF4" },
  CORROBORATED:   { label: "CORROBORATED", color: "#2563EB", bg: "#EFF6FF" },
  REJECTED_PRANK: { label: "REJECTED",     color: "#EF4444", bg: "#FEF2F2" },
  PENDING:        { label: "PENDING",      color: "#94A3B8", bg: "#F8FAFC" },
};

const STATUS_LABEL: Record<string, { label: string; color: string }> = {
  INGRESS:      { label: "Ingress",        color: "#94A3B8" },
  ASSESSING:    { label: "Assessing",      color: "#F59E0B" },
  VERIFIED:     { label: "Verified",       color: "#2563EB" },
  AGENT_RUNNING:{ label: "Agents Running", color: "#8B5CF6" },
  ACTION_READY: { label: "Action Ready",   color: "#F59E0B" },
  BROADCAST:    { label: "Broadcast Sent", color: "#22C55E" },
  RESOLVED:     { label: "Resolved",       color: "#22C55E" },
};

// ─── Live Clock ───────────────────────────────────────────────────────────────

function LiveClock() {
  const [time, setTime] = useState("");
  useEffect(() => {
    const tick = () => setTime(
      new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
    );
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return <span className="font-mono text-[12px] text-[#94A3B8] tabular-nums">{time}</span>;
}

// ─── Corridor Network Strip ───────────────────────────────────────────────────

// Live trains on the corridor — deterministic positions that animate
const LIVE_TRAINS = [
  { id: "22226", name: "VB 22226", segIndex: 1, pos: 0.3, color: "#EF4444", halted: true  }, // blocked at KYN→KJT
  { id: "11007", name: "DC 11007", segIndex: 2, pos: 0.6, color: "#F59E0B", halted: false },
  { id: "12027", name: "ST 12027", segIndex: 0, pos: 0.7, color: "#22C55E", halted: false },
  { id: "11023", name: "SH 11023", segIndex: 3, pos: 0.4, color: "#22C55E", halted: false },
];

function CorridorStrip({ segments }: { segments: CorridorSegment[] }) {
  const segColor = (s: CorridorSegment) =>
    s.status === "blocked" ? "#EF4444" : s.status === "delayed" ? "#F59E0B" : "#22C55E";
  const segBg = (s: CorridorSegment) =>
    s.status === "blocked" ? "#FEF2F2" : s.status === "delayed" ? "#FFFBEB" : "#F0FDF4";

  // Each segment gets a fixed pixel width for train positioning
  const SEG_W = 100;
  const NODE_W = 40;
  const totalW = segments.length * (SEG_W + NODE_W) + NODE_W;

  return (
    <div className="bg-[#0B1120] border border-[#1E293B] rounded-2xl px-5 py-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
          <p className="text-[10px] font-bold uppercase tracking-widest text-[#475569]">
            Pune–Kalyan Division · Live Network
          </p>
          <span className="text-[9px] text-[#334155] font-mono">
            {LIVE_TRAINS.length} trains active
          </span>
        </div>
        <div className="flex items-center gap-4">
          {[{ color: "#22C55E", label: "Clear" }, { color: "#F59E0B", label: "Delayed" }, { color: "#EF4444", label: "Blocked" }].map(l => (
            <div key={l.label} className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full" style={{ background: l.color }} />
              <span className="text-[9px] text-[#475569] font-medium">{l.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Track canvas */}
      <div className="relative overflow-x-auto">
        <div style={{ width: totalW, minWidth: "100%" }} className="relative">

          {/* Rail ties — decorative */}
          <div className="absolute" style={{ top: 18, left: 0, right: 0, height: 1 }}>
            {Array.from({ length: Math.floor(totalW / 12) }).map((_, i) => (
              <div
                key={i}
                className="absolute w-px bg-[#1E293B]"
                style={{ left: i * 12 + 6, top: -3, height: 7 }}
              />
            ))}
          </div>

          {/* Segments + stations */}
          <div className="flex items-center" style={{ paddingBottom: 28 }}>
            {segments.map((seg, i) => {
              const color = segColor(seg);
              return (
                <div key={seg.from + seg.to} className="flex items-center flex-shrink-0">
                  {/* Station node */}
                  {i === 0 && (
                    <div className="flex flex-col items-center flex-shrink-0" style={{ width: NODE_W }}>
                      <motion.div
                        className="w-4 h-4 rounded-full border-2 z-10"
                        style={{ background: "#0B1120" }}
                        animate={{ borderColor: "#22C55E", boxShadow: "0 0 6px rgba(34,197,94,0.4)" }}
                      />
                      <span className="text-[9px] font-bold text-[#334155] font-mono mt-2 whitespace-nowrap">{seg.fromName}</span>
                    </div>
                  )}

                  {/* Track segment */}
                  <div className="relative flex-shrink-0" style={{ width: SEG_W, height: 40 }}>
                    {/* Base track */}
                    <div className="absolute top-[18px] left-0 right-0 h-0.5 bg-[#1E293B]" />
                    {/* Status fill */}
                    <motion.div
                      className="absolute top-[17px] left-0 h-1 rounded-full"
                      initial={{ width: 0 }}
                      animate={{
                        width: "100%",
                        opacity: seg.status === "blocked" ? [1, 0.35, 1] : 1,
                      }}
                      transition={{
                        width: { duration: 0.7, delay: i * 0.12, ease: [0.22, 1, 0.36, 1] },
                        opacity: seg.status === "blocked" ? { duration: 1.1, repeat: Infinity } : {},
                      }}
                      style={{ background: color }}
                    />
                    {/* Delay badge */}
                    {seg.delayMins && (
                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.5 + i * 0.1 }}
                        className="absolute text-[7px] font-bold px-1 py-0.5 rounded-sm"
                        style={{ color, background: segBg(seg), top: 26, left: "50%", transform: "translateX(-50%)", whiteSpace: "nowrap" }}
                      >
                        +{seg.delayMins}m
                      </motion.div>
                    )}
                  </div>

                  {/* Right station node */}
                  <div className="flex flex-col items-center flex-shrink-0" style={{ width: NODE_W }}>
                    <motion.div
                      className="w-4 h-4 rounded-full border-2 z-10"
                      style={{ background: "#0B1120" }}
                      animate={{
                        borderColor: color,
                        boxShadow: seg.status === "blocked"
                          ? ["0 0 0px rgba(239,68,68,0)", "0 0 12px rgba(239,68,68,0.7)", "0 0 0px rgba(239,68,68,0)"]
                          : seg.status === "delayed"
                          ? "0 0 6px rgba(245,158,11,0.35)"
                          : "0 0 6px rgba(34,197,94,0.3)",
                      }}
                      transition={seg.status === "blocked" ? { duration: 1.1, repeat: Infinity } : {}}
                    />
                    <span className="text-[9px] font-bold text-[#334155] font-mono mt-2 whitespace-nowrap">{seg.toName}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Animated train markers */}
          {LIVE_TRAINS.map((train) => {
            const seg = segments[train.segIndex];
            if (!seg) return null;
            // x position: nodeOffset + segIndex*(SEG_W+NODE_W) + NODE_W + pos*SEG_W
            const xBase = NODE_W + train.segIndex * (SEG_W + NODE_W) + train.pos * SEG_W;
            return (
              <motion.div
                key={train.id}
                className="absolute z-20"
                style={{ top: 6, width: 32 }}
                initial={{ x: xBase - 16, opacity: 0 }}
                animate={{
                  x: train.halted
                    ? xBase - 16
                    : [xBase - 16, xBase - 16 + SEG_W * 0.15, xBase - 16],
                  opacity: 1,
                }}
                transition={train.halted
                  ? { opacity: { duration: 0.4 } }
                  : { x: { duration: 8, repeat: Infinity, ease: "linear" }, opacity: { duration: 0.4 } }
                }
              >
                {/* Train body */}
                <div
                  className="rounded-md px-1.5 py-0.5 flex items-center gap-1"
                  style={{
                    background: train.color + "22",
                    border: `1px solid ${train.color}60`,
                  }}
                >
                  <svg width="8" height="8" viewBox="0 0 24 24" fill={train.color}>
                    <rect x="2" y="6" width="20" height="12" rx="2"/>
                    <circle cx="7" cy="18" r="2" fill={train.color}/>
                    <circle cx="17" cy="18" r="2" fill={train.color}/>
                  </svg>
                  <span className="text-[7px] font-bold font-mono whitespace-nowrap" style={{ color: train.color }}>
                    {train.name}
                  </span>
                </div>
                {/* Halted indicator */}
                {train.halted && (
                  <motion.div
                    className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#EF4444]"
                    animate={{ opacity: [1, 0.3, 1] }}
                    transition={{ duration: 0.7, repeat: Infinity }}
                  />
                )}
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Agent Pipeline Bar ───────────────────────────────────────────────────────

function AgentPipelineBar({ agents }: { agents: LiveIncident["agents"] }) {
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {AGENT_LABELS.map((a, i) => {
        const status = agents[a.key];
        return (
          <div key={a.key} className="flex items-center gap-1.5">
            <div className="flex flex-col items-center gap-0.5">
              <motion.div
                className="w-6 h-6 rounded-lg flex items-center justify-center"
                style={{ border: "1.5px solid" }}
                animate={{
                  background: status === "done" ? a.color + "25" : status === "running" ? a.color + "40" : "#F1F5F9",
                  borderColor: status === "done" || status === "running" ? a.color : "#E2E8F0",
                }}
                transition={{ duration: 0.3 }}
              >
                {status === "done" && (
                  <svg width="9" height="9" viewBox="0 0 12 12" fill="none">
                    <path d="M2 6l3 3 5-5" stroke={a.color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                )}
                {status === "running" && (
                  <motion.div
                    className="w-2 h-2 rounded-full"
                    style={{ background: a.color }}
                    animate={{ scale: [1, 1.4, 1], opacity: [1, 0.5, 1] }}
                    transition={{ duration: 0.8, repeat: Infinity }}
                  />
                )}
                {(status === "idle" || !status) && (
                  <div className="w-1.5 h-1.5 rounded-full bg-[#CBD5E1]" />
                )}
              </motion.div>
              <span className="text-[8px] font-medium text-[#94A3B8]">{a.label}</span>
            </div>
            {i < AGENT_LABELS.length - 1 && <div className="w-3 h-px bg-[#E2E8F0] mb-3.5" />}
          </div>
        );
      })}
    </div>
  );
}

// ─── Incident Row ─────────────────────────────────────────────────────────────

function IncidentRow({ incident, isSelected, onClick }: {
  incident: LiveIncident;
  isSelected: boolean;
  onClick: () => void;
}) {
  const rc = RISK_COLOR[incident.riskCategory] ?? RISK_COLOR.MEDIUM;
  const st = STATUS_LABEL[incident.status] ?? { label: incident.status, color: "#94A3B8" };
  const diff = Math.floor((Date.now() - new Date(incident.reportedAt).getTime()) / 60000);
  const timeAgo = diff < 1 ? "Just now" : diff < 60 ? `${diff}m ago` : `${Math.floor(diff / 60)}h ago`;
  const isCritical = incident.riskCategory === "HIGH" || incident.riskCategory === "CRITICAL";

  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      onClick={onClick}
      className={`relative px-4 py-3.5 cursor-pointer transition-all border-l-[3px] ${
        isSelected
          ? "bg-[#EFF6FF] border-l-[#2563EB]"
          : "hover:bg-[#F8FAFC] border-l-transparent"
      }`}
    >
      {/* Critical pulse glow */}
      {isCritical && !isSelected && (
        <motion.div
          className="absolute inset-0 pointer-events-none"
          animate={{ opacity: [0, 0.04, 0] }}
          transition={{ duration: 2, repeat: Infinity }}
          style={{ background: rc.text }}
        />
      )}

      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex items-start gap-2.5 min-w-0">
          {/* Risk dot with pulse for critical */}
          <div className="relative mt-1 flex-shrink-0">
            <div className="w-2 h-2 rounded-full" style={{ background: rc.text }} />
            {isCritical && (
              <motion.div
                className="absolute inset-0 rounded-full"
                style={{ background: rc.text }}
                animate={{ scale: [1, 2.2, 1], opacity: [0.6, 0, 0.6] }}
                transition={{ duration: 1.5, repeat: Infinity }}
              />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[#0F172A] leading-tight">{incident.title}</p>
            <p className="text-[10px] text-[#94A3B8] font-mono mt-0.5">{incident.displayId} · {incident.stationCode} · {timeAgo}</p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1 flex-shrink-0">
          <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md" style={{ color: rc.text, background: rc.bg }}>
            {incident.riskCategory}
          </span>
          <span className="text-[9px] font-semibold" style={{ color: st.color }}>{st.label}</span>
        </div>
      </div>

      {/* Severity bar + passenger count */}
      <div className="flex items-center gap-3 ml-[18px]">
        <div className="flex-1 h-1 bg-[#F1F5F9] rounded-full overflow-hidden">
          <motion.div
            className="h-full rounded-full"
            style={{ background: rc.text }}
            initial={{ width: 0 }}
            animate={{ width: `${(incident.severity / 10) * 100}%` }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>
        <span className="text-[9px] font-bold tabular-nums flex-shrink-0" style={{ color: rc.text }}>
          {incident.severity}/10
        </span>
        <span className="text-[9px] text-[#94A3B8] flex-shrink-0 font-medium">
          {incident.affectedPassengers.toLocaleString()} pax
        </span>
      </div>
    </motion.div>
  );
}

// ─── Incident Command Panel ───────────────────────────────────────────────────

function IncidentCommandPanel({ incident, operatorName }: {
  incident: LiveIncident;
  operatorName: string;
}) {
  const { approveRoute, confirmDispatch, broadcastPA } = useIncidentStore();
  const [broadcastConfirm, setBroadcastConfirm] = useState(false);
  const rc = RISK_COLOR[incident.riskCategory] ?? RISK_COLOR.MEDIUM;
  const timeStr = new Date(incident.reportedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });

  return (
    <div className="space-y-4">

      {/* Incident header */}
      <div className="rounded-2xl border-2 p-5" style={{ background: rc.bg, borderColor: rc.border }}>
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] font-mono">{incident.displayId}</span>
              <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full" style={{ color: rc.text, background: rc.text + "20" }}>
                {incident.riskCategory} RISK
              </span>
              {incident.status === "ACTION_READY" && (
                <motion.span
                  animate={{ opacity: [1, 0.5, 1] }}
                  transition={{ duration: 1.2, repeat: Infinity }}
                  className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#D97706]"
                >
                  Awaiting Approval
                </motion.span>
              )}
              {incident.status === "BROADCAST" && (
                <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#F0FDF4] text-[#22C55E]">
                  Broadcast Sent
                </span>
              )}
            </div>
            <h2 className="text-[15px] font-bold text-[#0F172A] leading-snug">{incident.title}</h2>
            <p className="text-[11px] text-[#64748B] mt-0.5">{incident.location} · Reported {timeStr}</p>
          </div>
          <div className="text-right flex-shrink-0">
            <p className="text-[28px] font-black leading-none" style={{ color: rc.text }}>
              {incident.affectedPassengers.toLocaleString()}
            </p>
            <p className="text-[10px] text-[#94A3B8]">passengers affected</p>
          </div>
        </div>
        <div className="pt-3 border-t" style={{ borderColor: rc.border }}>
          <p className="text-[9px] font-bold uppercase tracking-widest text-[#94A3B8] mb-2">Agent Pipeline</p>
          <AgentPipelineBar agents={incident.agents} />
        </div>
      </div>

      {/* Safety Agent output */}
      {incident.safetyOutput && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#F1F5F9] bg-[#FFFBEB]">
            <span className="text-[11px] font-bold text-[#92400E] uppercase tracking-wider flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-[#F59E0B]/20 flex items-center justify-center">
                <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/>
                </svg>
              </div>
              Safety Agent Assessment
            </span>
            <span className="text-[10px] font-bold text-[#22C55E] flex items-center gap-1">
              VERIFIED <div className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
            </span>
          </div>
          <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
            {[
              { label: "Severity",   value: `${incident.safetyOutput.severity}/10`, color: rc.text },
              { label: "Risk",       value: incident.safetyOutput.riskCategory,     color: RISK_COLOR[incident.safetyOutput.riskCategory]?.text ?? "#94A3B8" },
              { label: "Urgency",    value: incident.safetyOutput.urgency,          color: RISK_COLOR[incident.safetyOutput.urgency]?.text ?? "#94A3B8" },
              { label: "Confidence", value: `${Math.round(incident.safetyOutput.confidence * 100)}%`, color: "#2563EB" },
            ].map(item => (
              <div key={item.label} className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                <p className="text-[9px] text-[#94A3B8] uppercase tracking-wider font-semibold mb-1">{item.label}</p>
                <p className="text-[14px] font-bold" style={{ color: item.color }}>{item.value}</p>
              </div>
            ))}
          </div>
          {(incident.safetyOutput.escalationRequired || incident.safetyOutput.requiresHumanReview) && (
            <div className="px-4 pb-3 flex gap-2 flex-wrap">
              {incident.safetyOutput.escalationRequired && (
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-[#FEF2F2] text-[#EF4444] border border-[#FECACA]">⚠ Escalation Required</span>
              )}
              {incident.safetyOutput.requiresHumanReview && (
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-[#FFFBEB] text-[#F59E0B] border border-[#FDE68A]">⚠ Human Review Required</span>
              )}
            </div>
          )}
          {incident.ingressReports.length > 0 && (
            <div className="px-4 pb-4">
              <p className="text-[9px] font-bold uppercase tracking-widest text-[#94A3B8] mb-2">Ingress Reports ({incident.ingressReports.length})</p>
              <div className="space-y-2">
                {incident.ingressReports.map(r => {
                  const src = SOURCE_CONFIG[r.source];
                  const vrd = VERDICT_CONFIG[r.verdict];
                  return (
                    <div key={r.id} className="flex items-start gap-3 p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: src.color }}>{src.label}</span>
                          {r.gpsVerified && <span className="text-[8px] text-[#22C55E] font-semibold">GPS ✓</span>}
                        </div>
                        <p className="text-[12px] text-[#475569] leading-snug">{r.text}</p>
                      </div>
                      <span className="text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md flex-shrink-0" style={{ color: vrd.color, background: vrd.bg }}>
                        {vrd.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Platform Density Heatmap — pulled from scenario stationPlatforms */}
      {(() => {
        if (!incident.scenarioId) return null;
        const scenario = RAILWAY_SCENARIOS.find(s => s.scenarioId === incident.scenarioId);
        if (!scenario?.stationPlatforms?.length) return null;
        return (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#F1F5F9] bg-[#F5F3FF]">
              <span className="text-[11px] font-bold text-[#5B21B6] uppercase tracking-wider flex items-center gap-2">
                <div className="w-4 h-4 rounded bg-[#8B5CF6]/20 flex items-center justify-center">
                  <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#8B5CF6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 7a4 4 0 108 0 4 4 0 00-8 0M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/>
                  </svg>
                </div>
                Crowd Agent · Platform Density
              </span>
              <span className="text-[9px] font-bold text-[#8B5CF6]">{scenario.stationPlatforms.length} platforms monitored</span>
            </div>
            <div className="p-4 space-y-3">
              {scenario.stationPlatforms.map((p, i: number) => {
                const density = p.computedDensity;
                const pColor = density >= 90 ? "#EF4444" : density >= 75 ? "#F59E0B" : density >= 50 ? "#8B5CF6" : "#22C55E";
                const pBg    = density >= 90 ? "#FEF2F2" : density >= 75 ? "#FFFBEB" : density >= 50 ? "#F5F3FF" : "#F0FDF4";
                const isCritical = density >= 75;
                return (
                  <motion.div
                    key={p.name}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.08 }}
                    className="rounded-xl border p-3"
                    style={{ borderColor: pColor + "40", background: pBg }}
                  >
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {isCritical && (
                          <motion.div
                            className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                            style={{ background: pColor }}
                            animate={{ opacity: [1, 0.3, 1] }}
                            transition={{ duration: 0.8, repeat: Infinity }}
                          />
                        )}
                        <span className="text-[12px] font-semibold text-[#0F172A] truncate">{p.name}</span>
                      </div>
                      <span className="text-[14px] font-black flex-shrink-0" style={{ color: pColor }}>{density}%</span>
                    </div>
                    {/* Density bar */}
                    <div className="h-2 bg-white/60 rounded-full overflow-hidden mb-2">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ background: pColor }}
                        initial={{ width: 0 }}
                        animate={{ width: `${density}%` }}
                        transition={{ duration: 1, delay: 0.2 + i * 0.08, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </div>
                    {/* Threshold markers */}
                    <div className="relative h-0 mb-2">
                      <div className="absolute h-1.5 w-px bg-[#F59E0B]/60" style={{ left: "75%" }} />
                      <div className="absolute h-1.5 w-px bg-[#EF4444]/60" style={{ left: "90%" }} />
                    </div>
                    <p className="text-[10px] leading-snug" style={{ color: pColor }}>{p.alertDirective}</p>
                  </motion.div>
                );
              })}
              {/* Threshold legend */}
              <div className="flex items-center gap-4 pt-1">
                {[{ color: "#F59E0B", label: "Alert threshold 75%" }, { color: "#EF4444", label: "Critical threshold 90%" }].map(t => (
                  <div key={t.label} className="flex items-center gap-1.5">
                    <div className="w-px h-3" style={{ background: t.color }} />
                    <span className="text-[9px] text-[#94A3B8]">{t.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Route Decision */}
      {incident.routeDecision && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#F1F5F9] bg-[#F0F9FF]">
            <span className="text-[11px] font-bold text-[#0369A1] uppercase tracking-wider">Route Agent Decision</span>
            {incident.routeDecision.approved
              ? <span className="text-[10px] font-bold text-[#22C55E]">✓ Approved by {incident.routeDecision.approvedBy} · {incident.routeDecision.approvedAt}</span>
              : <span className="text-[10px] font-bold text-[#F59E0B]">Awaiting Approval</span>
            }
          </div>
          <div className="p-4">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div className="flex-1">
                <p className="text-[10px] text-[#94A3B8] uppercase tracking-wider font-semibold mb-1">Route Strategy</p>
                <p className="text-[14px] font-semibold text-[#0F172A] leading-snug">{incident.routeDecision.strategy}</p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-[10px] text-[#94A3B8] uppercase tracking-wider font-semibold mb-1">Delay Saved</p>
                <p className="text-[22px] font-black text-[#22C55E]">{incident.routeDecision.delaySaved}</p>
              </div>
            </div>
            {!incident.routeDecision.approved && (
              <button
                onClick={() => approveRoute(incident.id, operatorName)}
                className="w-full h-10 rounded-xl bg-[#0EA5E9] text-white text-[13px] font-semibold flex items-center justify-center gap-2 hover:bg-[#0284C7] transition-colors"
              >
                Approve Route Decision
              </button>
            )}
          </div>
        </div>
      )}

      {/* Resource Dispatch */}
      {incident.resourceDispatch && incident.resourceDispatch.units.length > 0 && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#F1F5F9] bg-[#F0FDF4]">
            <span className="text-[11px] font-bold text-[#166534] uppercase tracking-wider">Resource Agent Dispatch</span>
            {incident.resourceDispatch.approved
              ? <span className="text-[10px] font-bold text-[#22C55E]">✓ Confirmed</span>
              : <span className="text-[10px] font-bold text-[#F59E0B]">Pending Confirmation</span>
            }
          </div>
          <div className="p-4">
            <div className="space-y-2 mb-4">
              {incident.resourceDispatch.units.map((unit, i) => (
                <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="w-8 h-8 rounded-lg bg-[#22C55E]/10 flex items-center justify-center flex-shrink-0">
                    <span className="text-[11px] font-black text-[#22C55E]">{unit.count}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[12px] font-semibold text-[#0F172A] truncate">{unit.type}</p>
                    <p className="text-[10px] text-[#64748B]">From {unit.from}</p>
                  </div>
                  <p className="text-[11px] font-bold text-[#F59E0B] flex-shrink-0">ETA {unit.eta}</p>
                </div>
              ))}
            </div>
            {!incident.resourceDispatch.approved && (
              <button
                onClick={() => confirmDispatch(incident.id, operatorName)}
                className="w-full h-10 rounded-xl bg-[#22C55E] text-white text-[13px] font-semibold flex items-center justify-center gap-2 hover:bg-[#16A34A] transition-colors"
              >
                Confirm Dispatch
              </button>
            )}
          </div>
        </div>
      )}

      {/* PA Script + Broadcast */}
      {incident.paScript && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#F1F5F9] bg-[#FEF2F2]">
            <span className="text-[11px] font-bold text-[#991B1B] uppercase tracking-wider">Response Agent · PA Script</span>
            {incident.broadcasts.length > 0 && (
              <span className="text-[10px] font-bold text-[#22C55E] flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
                Sent · {incident.broadcasts[0].sentAt}
              </span>
            )}
          </div>
          <div className="p-4">
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] mb-4">
              <p className="text-[13px] text-[#0F172A] leading-relaxed italic">&ldquo;{incident.paScript}&rdquo;</p>
            </div>
            {incident.broadcasts.length === 0 ? (
              !broadcastConfirm ? (
                <button
                  onClick={() => setBroadcastConfirm(true)}
                  className="w-full h-11 rounded-xl bg-[#EF4444] text-white text-[13px] font-bold flex items-center justify-center gap-2 hover:bg-[#DC2626] transition-colors"
                >
                  Broadcast to All Stations + Passenger Portal
                </button>
              ) : (
                <motion.div
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4"
                >
                  <p className="text-[13px] font-semibold text-[#991B1B] mb-3">
                    This broadcasts to all stations and the passenger portal simultaneously. Confirm?
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => { broadcastPA(incident.id, operatorName); setBroadcastConfirm(false); }}
                      className="flex-1 h-9 rounded-lg bg-[#EF4444] text-white text-[12px] font-bold hover:bg-[#DC2626] transition-colors"
                    >
                      Yes, Broadcast Now
                    </button>
                    <button
                      onClick={() => setBroadcastConfirm(false)}
                      className="flex-1 h-9 rounded-lg border border-[#E2E8F0] text-[12px] font-medium text-[#475569] hover:bg-[#F8FAFC] transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </motion.div>
              )
            ) : (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0]">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#22C55E" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                </svg>
                <p className="text-[12px] font-semibold text-[#166534]">
                  Broadcast confirmed · Sent by {incident.broadcasts[0].sentBy} · {incident.broadcasts[0].trainNumbers.length} trains notified
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Situation Board ──────────────────────────────────────────────────────────

function SituationBoard() {
  const activeIncidents = useActiveIncidents();
  const criticalIncidents = useCriticalIncidents();
  const stampedeAlerts = useStampedeAlerts();
  const { lastUpdated } = useIncidentStore();
  const totalAffected = activeIncidents.reduce((s, i) => s + i.affectedPassengers, 0);

  const kpis = [
    { label: "Active Incidents",    value: activeIncidents.length.toString(),   sub: `${criticalIncidents.length} critical`,    color: criticalIncidents.length > 0 ? "#EF4444" : "#22C55E", pulse: criticalIncidents.length > 0, icon: "M12 9v2m0 4h.01M12 2L2 19h20L12 2z" },
    { label: "Affected Passengers", value: totalAffected >= 1000 ? `${(totalAffected/1000).toFixed(1)}K` : String(totalAffected), sub: "across division", color: "#F59E0B", pulse: false, icon: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" },
    { label: "Stampede Alerts",     value: stampedeAlerts.length.toString(),    sub: "platforms >75%",     color: stampedeAlerts.length > 0 ? "#EF4444" : "#22C55E", pulse: stampedeAlerts.length > 0, icon: "M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" },
    { label: "Agent Response",      value: "65s",                               sub: "avg pipeline time",  color: "#2563EB", pulse: false, icon: "M13 10V3L4 14h7v7l9-11h-7z" },
  ];

  return (
    <div className="mb-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
        {kpis.map((k, i) => (
          <motion.div
            key={k.label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: i * 0.06 }}
            className="rounded-2xl border border-[#E2E8F0] bg-white p-4"
          >
            <div className="flex items-start justify-between mb-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">{k.label}</p>
              <div className="relative">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: k.color + "15" }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={k.color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d={k.icon}/>
                  </svg>
                </div>
                {k.pulse && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#EF4444]">
                    <span className="absolute inset-0 rounded-full bg-[#EF4444] animate-ping opacity-75" />
                  </span>
                )}
              </div>
            </div>
            <p className="text-[26px] font-black leading-none" style={{ color: k.color }}>{k.value}</p>
            <p className="text-[10px] text-[#94A3B8] mt-1">{k.sub}</p>
          </motion.div>
        ))}
      </div>

      <AnimatePresence>
        {stampedeAlerts.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 flex items-center gap-3 mb-3"
          >
            <motion.span
              animate={{ opacity: [1, 0.4, 1] }}
              transition={{ duration: 0.8, repeat: Infinity }}
              className="w-2 h-2 rounded-full bg-[#EF4444] flex-shrink-0"
            />
            <p className="text-[12px] font-semibold text-[#991B1B]">
              STAMPEDE RISK — {stampedeAlerts.map(a => `${a.stationCode} (${a.stampedeRisk})`).join(" · ")}
            </p>
            <span className="ml-auto text-[10px] text-[#EF4444] font-bold uppercase tracking-wider flex-shrink-0">Immediate Action</span>
          </motion.div>
        )}
      </AnimatePresence>

      {lastUpdated && (
        <p className="text-[10px] text-[#CBD5E1] font-mono">
          Polling every 4s · Last updated {lastUpdated.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
        </p>
      )}
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export default function OpsDashboard({ user, roleConfig, logout }: OpsDashboardProps) {
  const [tab, setTab] = useState<"command" | "analytics" | "simulation">("command");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const activeIncidents = useActiveIncidents();
  const { corridor } = useIncidentStore();

  useEffect(() => {
    if (activeIncidents.length > 0 && !selectedId) {
      setSelectedId(activeIncidents[0].id);
    }
  }, [activeIncidents, selectedId]);

  const selected = activeIncidents.find(i => i.id === selectedId) ?? null;

  return (
    <div className="min-h-screen bg-[#F8FAFC]">

      {/* Header */}
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-40">
        <div className="max-w-[1400px] mx-auto px-5 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/">
              <Image src="/RailSathi_logo.png" alt="RailSathi" width={28} height={28} className="rounded-lg flex-shrink-0" />
            </Link>
            <div className="hidden sm:flex items-center gap-2">
              <span className="text-[14px] font-semibold text-[#0F172A]">RailSathi</span>
              <span className="text-[#CBD5E1]">·</span>
              <span className="text-[12px] text-[#64748B]">Divisional Control Room</span>
              <span className="text-[#CBD5E1]">·</span>
              <span className="text-[12px] font-medium text-[#0F172A]">{user.station ?? "Mumbai Central"}</span>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-[#F8FAFC] rounded-lg p-1 border border-[#E2E8F0]">
            {([{ id: "command", label: "Command Center" }, { id: "analytics", label: "Analytics" }, { id: "simulation", label: "Simulation" }] as const).map(t => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`relative h-7 px-3 rounded-md text-[11px] font-semibold transition-colors ${tab === t.id ? "text-[#0F172A]" : "text-[#94A3B8] hover:text-[#475569]"}`}
              >
                {tab === t.id && (
                  <motion.span layoutId="ops-tab" className="absolute inset-0 rounded-md bg-white border border-[#E2E8F0] shadow-sm" transition={{ type: "spring", stiffness: 400, damping: 30 }} />
                )}
                <span className="relative">{t.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <LiveClock />
            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[10px] font-bold" style={{ background: roleConfig.badgeColor }}>
              {user.avatar}
            </div>
            <div className="hidden sm:block">
              <p className="text-[12px] font-medium text-[#0F172A] leading-tight">{user.name}</p>
              <p className="text-[10px] text-[#94A3B8] leading-tight font-mono">{user.employeeId ?? roleConfig.badge}</p>
            </div>
            <button onClick={logout} className="h-7 px-2.5 rounded-md border border-[#E2E8F0] text-[11px] font-medium text-[#475569] hover:bg-[#FEF2F2] hover:text-[#EF4444] hover:border-[#FECACA] transition-all">
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto px-5 py-6">
        <AnimatePresence mode="wait">

          {tab === "command" && (
            <motion.div key="command" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}>

              {/* Corridor strip */}
              <div className="mb-5"><CorridorStrip segments={corridor} /></div>

              {/* KPIs + alerts */}
              <SituationBoard />

              {/* Incident list + command panel */}
              <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-5">

                {/* Incident list */}
                <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Active Incidents</p>
                    <span className="flex items-center gap-1.5 text-[10px] font-bold text-[#EF4444]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444] animate-pulse" />
                      {activeIncidents.length} live
                    </span>
                  </div>
                  {activeIncidents.length === 0 ? (
                    <div className="p-8 text-center">
                      <p className="text-[13px] font-semibold text-[#0F172A]">All clear</p>
                      <p className="text-[11px] text-[#94A3B8] mt-1">No active incidents on the division</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#F1F5F9]">
                      {activeIncidents.map(inc => (
                        <IncidentRow key={inc.id} incident={inc} isSelected={selectedId === inc.id} onClick={() => setSelectedId(inc.id)} />
                      ))}
                    </div>
                  )}
                </div>

                {/* Command panel */}
                <div className="overflow-y-auto max-h-[calc(100vh-280px)]">
                  {selected ? (
                    <IncidentCommandPanel incident={selected} operatorName={user.name} />
                  ) : (
                    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-12 text-center">
                      <p className="text-[13px] text-[#94A3B8]">Select an incident to open the command panel</p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {tab === "analytics" && (
            <motion.div key="analytics" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { label: "Total Incidents Today",   value: "3",     sub: "2 resolved",         color: "#2563EB" },
                { label: "Avg Agent Pipeline Time", value: "65s",   sub: "target < 90s",       color: "#22C55E" },
                { label: "PA Broadcasts Sent",      value: "4",     sub: "this shift",         color: "#F59E0B" },
                { label: "Resource Deployments",    value: "6",     sub: "teams dispatched",   color: "#8B5CF6" },
                { label: "Safety Agent Accuracy",   value: "94%",   sub: "verified vs total",  color: "#22C55E" },
                { label: "Passengers Protected",    value: "22.4K", sub: "cascade prevented",  color: "#EF4444" },
              ].map((stat, i) => (
                <motion.div key={stat.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-2">{stat.label}</p>
                  <p className="text-[32px] font-black leading-none" style={{ color: stat.color }}>{stat.value}</p>
                  <p className="text-[11px] text-[#94A3B8] mt-1.5">{stat.sub}</p>
                </motion.div>
              ))}
            </motion.div>
          )}

          {/* ── Simulation tab ── */}
          {tab === "simulation" && (
            <motion.div key="simulation" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}>
              <div className="mb-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-1">Multi-Agent Simulation Engine</p>
                <p className="text-[12px] text-[#64748B]">
                  Run the live 5-agent pipeline on any incident scenario. Watch Safety → Crowd → Route → Resource → Response fire sequentially with real outputs. Push the result to all dashboards simultaneously.
                </p>
              </div>
              <AgentSimulation compact />
            </motion.div>
          )}

        </AnimatePresence>
      </main>
    </div>
  );
}
