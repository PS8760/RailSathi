"use client";

import { useState } from "react";
import { motion } from "framer-motion";

type IncidentType =
  | "TRAIN_DELAY" | "PLATFORM_CONGESTION" | "SIGNAL_FAILURE"
  | "TRACK_DAMAGE" | "FIRE_INCIDENT" | "MEDICAL_EMERGENCY"
  | "SECURITY_THREAT" | "POWER_FAILURE" | "UNAUTHORIZED_ACCESS";

type RiskCategory = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
type Impact = "PASSENGERS" | "OPERATIONS" | "INFRASTRUCTURE" | "MULTIPLE";
type UrgencyLevel = "LOW" | "MODERATE" | "HIGH" | "IMMEDIATE";

export interface AlertChannel {
  role: string;
  reason: string;
  priority: "IMMEDIATE" | "HIGH" | "NORMAL";
}

export interface SafetyReport {
  incidentType: IncidentType;
  severity: number;
  riskCategory: RiskCategory;
  impact: Impact;
  urgency: UrgencyLevel;
  confidence: number;
  escalationRequired: boolean;
  requiresHumanReview: boolean;
  narrativeAnalysis: string;
  affectedPassengers: number;
  locationDetails: string;
  alertChannels: AlertChannel[];
  specificActions: string[];

  // Advanced agent fields (optional — present when advanced agent is used)
  humanWelfareScore?: number;
  immediateLifeRisk?: boolean;
  incidentEvolutionRisk?: "STABLE" | "ESCALATING" | "RAPIDLY_ESCALATING" | "CONTAINED";
  estimatedResponseTime?: number;
  timeToAct?: number;
  dataQuality?: "RICH" | "ADEQUATE" | "SPARSE" | "AMBIGUOUS";
  informationGaps?: string[];
  decisionBasis?: string;
  criticalInsight?: string;
}

const RISK_COLORS: Record<RiskCategory, string> = {
  LOW: "#22C55E", MEDIUM: "#F59E0B", HIGH: "#EF4444", CRITICAL: "#DC2626",
};

function getSeverityColor(s: number): string {
  if (s <= 3) return "#22C55E";
  if (s <= 6) return "#F59E0B";
  if (s <= 8) return "#EF4444";
  return "#DC2626";
}

function SeverityArcGauge({ severity }: { severity: number }) {
  const r = 60; const cx = 80; const cy = 80; const sw = 10;
  const arcLength = 2 * Math.PI * r;
  const pct = (severity - 1) / 9;
  const offset = arcLength * (1 - pct);
  const color = getSeverityColor(severity);
  const ticks = [1, 3, 5, 7, 9, 10];
  const tickAngle = (val: number) => ((val - 1) / 9) * 180;

  return (
    <div className="flex flex-col items-center">
      <svg width="160" height="120" viewBox="0 0 160 120" className="overflow-visible">
        <path d={`M ${cx - r},${cy} A ${r},${r} 0 0,1 ${cx + r},${cy}`} fill="none" stroke="var(--hover-bg)" strokeWidth={sw} strokeLinecap="round" />
        <motion.path d={`M ${cx - r},${cy} A ${r},${r} 0 0,1 ${cx + r},${cy}`} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeDasharray={arcLength} initial={{ strokeDashoffset: arcLength }} animate={{ strokeDashoffset: offset }} transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }} />
        {ticks.map((t) => {
          const a = ((tickAngle(t) - 90) * Math.PI) / 180;
          const tx = cx + r * Math.cos(a);
          const ty = cy + r * Math.sin(a);
          return (
            <g key={t}>
              <line x1={tx} y1={ty} x2={tx + 5 * Math.cos(a + Math.PI)} y2={ty + 5 * Math.sin(a + Math.PI)} stroke="var(--border)" strokeWidth={1} />
              <text x={tx + 12 * Math.cos(a + Math.PI)} y={ty + 12 * Math.sin(a + Math.PI)} textAnchor="middle" dominantBaseline="middle" className="text-[8px] fill-[var(--subtle)] font-medium">{t}</text>
            </g>
          );
        })}
      </svg>
      <div className="flex items-baseline gap-1.5 -mt-2">
        <motion.span className="text-[32px] font-bold tabular-nums leading-none" style={{ color }} initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, delay: 0.3 }}>{severity}</motion.span>
        <span className="text-[11px] text-subtle font-medium">/ 10</span>
      </div>
      <motion.span className="text-[11px] font-semibold mt-1 px-2.5 py-0.5 rounded-full" style={{ color, backgroundColor: color + "18" }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.5 }}>
        {severity <= 3 ? "Low" : severity <= 6 ? "Medium" : severity <= 8 ? "High" : "Critical"}
      </motion.span>
    </div>
  );
}

function ConfidenceMeter({ confidence }: { confidence: number }) {
  const pct = Math.round(confidence * 100);
  const color = confidence >= 0.75 ? "#22C55E" : confidence >= 0.6 ? "#F59E0B" : "#EF4444";
  const r = 36; const cx = 48; const cy = 48; const sw = 6;
  const arc = Math.PI * r; const offset = arc * (1 - confidence);

  return (
    <div className="flex flex-col items-center">
      <svg width="96" height="60" viewBox="0 0 96 60" className="overflow-visible">
        <path d={`M ${cx - r},${cy} A ${r},${r} 0 0,1 ${cx + r},${cy}`} fill="none" stroke="var(--hover-bg)" strokeWidth={sw} strokeLinecap="round" />
        <motion.path d={`M ${cx - r},${cy} A ${r},${r} 0 0,1 ${cx + r},${cy}`} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeDasharray={arc} initial={{ strokeDashoffset: arc }} animate={{ strokeDashoffset: offset }} transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }} />
      </svg>
      <div className="flex items-baseline gap-1 -mt-1">
        <motion.span className="text-[24px] font-bold tabular-nums leading-none" style={{ color }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: 0.2 }}>{pct}</motion.span>
        <span className="text-[10px] text-subtle font-medium">%</span>
      </div>
    </div>
  );
}

function RiskBadge({ risk }: { risk: RiskCategory }) {
  const color = RISK_COLORS[risk];
  const isHigh = risk === "HIGH" || risk === "CRITICAL";
  return (
    <motion.div className="relative flex items-center gap-2.5 px-4 py-3.5 rounded-xl" style={{ backgroundColor: color + "10", borderColor: color + "30", borderWidth: 1 }} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4, delay: 0.2 }}>
      {isHigh && <motion.div className="absolute inset-0 rounded-xl" style={{ borderColor: color + "20", borderWidth: 1 }} animate={{ scale: [1, 1.04, 1] }} transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }} />}
      <div className="relative z-10 flex items-center gap-2.5">
        <motion.div className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} animate={isHigh ? { scale: [1, 1.3, 1] } : undefined} transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }} />
        <div>
          <p className="text-[9px] font-bold uppercase tracking-widest text-subtle">Risk Level</p>
          <p className="text-[16px] font-bold" style={{ color }}>{risk}</p>
        </div>
      </div>
    </motion.div>
  );
}

function ImpactCard({ impact }: { impact: Impact }) {
  const label = impact.charAt(0) + impact.slice(1).toLowerCase();
  return (
    <motion.div className="flex items-center gap-3 px-4 py-3.5 rounded-xl border border-border bg-card-bg" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.3 }}>
      <div className="w-9 h-9 rounded-lg bg-[#7C3AED]/10 flex items-center justify-center">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#7C3AED" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
      </div>
      <div>
        <p className="text-[9px] font-bold uppercase tracking-widest text-subtle">Impact</p>
        <p className="text-[14px] font-semibold text-fg">{label}</p>
      </div>
    </motion.div>
  );
}

function UrgencyBadge({ urgency }: { urgency: UrgencyLevel }) {
  const color = urgency === "IMMEDIATE" ? "#DC2626" : urgency === "HIGH" ? "#EF4444" : urgency === "MODERATE" ? "#F59E0B" : "#22C55E";
  return (
    <motion.div className="flex items-center gap-3 px-4 py-3.5 rounded-xl border border-border bg-card-bg relative overflow-hidden" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.4 }}>
      {urgency === "IMMEDIATE" && <motion.div className="absolute inset-0" style={{ background: `radial-gradient(circle at 50% 0%, ${color}10, transparent 70%)` }} animate={{ opacity: [0.4, 0.8, 0.4] }} transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }} />}
      <div className="relative z-10 flex items-center gap-3">
        <motion.div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ backgroundColor: color + "15" }} animate={urgency === "IMMEDIATE" ? { scale: [1, 1.06, 1] } : undefined} transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
        </motion.div>
        <div>
          <p className="text-[9px] font-bold uppercase tracking-widest text-subtle">Urgency</p>
          <p className="text-[14px] font-semibold" style={{ color }}>{urgency}</p>
        </div>
      </div>
    </motion.div>
  );
}

function NarrativeAnalysis({ text }: { text: string }) {
  if (!text) return null;
  return (
    <motion.div className="rounded-xl border border-border bg-card-bg p-4" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.15 }}>
      <div className="flex items-center gap-2 mb-2.5">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
        <span className="text-[11px] font-semibold text-fg">Expert Narrative Analysis</span>
      </div>
      <p className="text-[13px] text-muted leading-relaxed">{text}</p>
    </motion.div>
  );
}

function AlertChannelsCards({ channels }: { channels: AlertChannel[] }) {
  if (!channels || channels.length === 0) return null;
  const priorityColors: Record<string, string> = { IMMEDIATE: "#DC2626", HIGH: "#EF4444", NORMAL: "#F59E0B" };
  return (
    <motion.div className="rounded-xl border border-border bg-card-bg p-4" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.75 }}>
      <div className="flex items-center gap-2 mb-3">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 01-3.46 0" /></svg>
        <span className="text-[11px] font-semibold text-fg">Alert Channels</span>
      </div>
      <div className="space-y-2">
        {channels.map((ch, i) => (
          <motion.div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ backgroundColor: (priorityColors[ch.priority] || "#F59E0B") + "08", borderColor: (priorityColors[ch.priority] || "#F59E0B") + "20", borderWidth: 1 }} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, delay: 0.85 + i * 0.08 }}>
            <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: (priorityColors[ch.priority] || "#F59E0B") + "15" }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={priorityColors[ch.priority] || "#F59E0B"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 29l2-2m-4 0l-2 2m-2-2l2-2" /><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" /></svg>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[12px] font-semibold text-fg">{ch.role.replace(/_/g, " ")}</span>
                <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded" style={{ color: priorityColors[ch.priority] || "#F59E0B", backgroundColor: (priorityColors[ch.priority] || "#F59E0B") + "12" }}>{ch.priority}</span>
              </div>
              <p className="text-[11px] text-muted mt-0.5">{ch.reason}</p>
            </div>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}

function LocationDetail({ text }: { text: string }) {
  if (!text) return null;
  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-bg border border-border">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" /></svg>
      <span className="text-[11px] text-muted">{text}</span>
    </div>
  );
}

function EscalationBanner({ required, humanReview }: { required: boolean; humanReview: boolean }) {
  if (!required && !humanReview) return null;
  const color = required ? "#EF4444" : "#F59E0B";
  const title = required ? "Escalation Required" : "Human Review Recommended";
  const msg = required ? "This incident requires immediate escalation to senior operations management." : "Confidence below threshold — a human operator should review this assessment.";

  return (
    <motion.div className={`rounded-xl border p-4 relative overflow-hidden ${required ? 'bg-[#FEF2F2] dark:bg-red-bg' : 'bg-[#FFFBEB]'}`} style={{ borderColor: color }} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.6 }}>
      <motion.div className="absolute inset-0" style={{ background: `radial-gradient(circle at 30% 50%, ${color}15, transparent 70%)` }} animate={{ opacity: [0.5, 1, 0.5] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }} />
      <div className="relative z-10 flex items-start gap-3">
        <motion.div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: color }} animate={required ? { scale: [1, 1.08, 1] } : undefined} transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            {required ? <path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" /> : <path d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />}
          </svg>
        </motion.div>
        <div className="pt-0.5">
          <p className="text-[13px] font-bold" style={{ color: required ? "#DC2626" : "#D97706" }}>{title}</p>
          <p className="text-[11px]" style={{ color }}>{msg}</p>
        </div>
      </div>
    </motion.div>
  );
}

function RuleOverrides({ overrides }: { overrides: string[] }) {
  if (!overrides || overrides.length === 0) return null;
  return (
    <motion.div className="rounded-xl border border-border bg-card-bg p-4" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.7 }}>
      <div className="flex items-center gap-2 mb-2.5">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" /></svg>
        <span className="text-[11px] font-semibold text-fg">Rule Overrides Applied</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {overrides.map((rule) => (
          <span key={rule} className="px-2 py-1 rounded-md bg-[#FFFBEB] border border-[#FDE68A] text-[10px] font-mono text-[#92400E]">
            {rule}
          </span>
        ))}
      </div>
    </motion.div>
  );
}

function ActionSteps({ actions }: { actions: string[] }) {
  if (!actions || actions.length === 0) return null;
  return (
    <motion.div className="rounded-xl border border-border bg-card-bg p-4" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.8 }}>
      <div className="flex items-center gap-2 mb-3">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>
        <span className="text-[11px] font-semibold text-fg">Recommended Actions</span>
      </div>
      <div className="space-y-1.5">
        {actions.map((action, i) => (
          <motion.div key={i} className="flex items-center gap-2.5" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, delay: 0.9 + i * 0.1 }}>
            <div className="w-5 h-5 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: "var(--primary)" }}>
              <span className="text-[9px] font-bold text-white">{i + 1}</span>
            </div>
            <span className="text-[12px] text-[#334155] dark:text-muted">{action}</span>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}

function ExecutionMetadata({ info }: { info: { agentVersion: string; modelUsed: string; latencyMs: number; tokenUsage: { prompt: number; completion: number; total: number }; attemptCount: number; reasoningPassMs?: number; synthesisPassMs?: number; totalPasses?: number } }) {
  return (
    <motion.div className="rounded-xl border border-border bg-bg p-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, delay: 1 }}>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3 text-[10px] text-muted">
          <span className="flex items-center gap-1">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
            {info.latencyMs}ms
          </span>
          <span className="flex items-center gap-1">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" /></svg>
            {info.tokenUsage.total} tokens
          </span>
          <span className="flex items-center gap-1">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" /></svg>
            {info.modelUsed}
          </span>
          {info.totalPasses && info.totalPasses > 1 && (
            <span className="flex items-center gap-1 text-primary font-semibold">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" /></svg>
              {info.totalPasses} passes
            </span>
          )}
          {info.reasoningPassMs && (
            <span className="flex items-center gap-1 text-[#7C3AED]">
              ↻ reason {info.reasoningPassMs}ms
            </span>
          )}
        </div>
        <span className="text-[9px] text-subtle font-mono">v{info.agentVersion}</span>
      </div>
    </motion.div>
  );
}

// ─────────────────────────────────────────────
// Advanced agent components
// ─────────────────────────────────────────────

function HumanWelfareBar({ score, immediateLifeRisk }: { score: number; immediateLifeRisk?: boolean }) {
  const color = score >= 80 ? "#DC2626" : score >= 60 ? "#EF4444" : score >= 40 ? "#F59E0B" : score >= 20 ? "#2563EB" : "#22C55E";
  const label = score >= 80 ? "CRITICAL RISK" : score >= 60 ? "HIGH RISK" : score >= 40 ? "MODERATE RISK" : score >= 20 ? "LOW RISK" : "MINIMAL RISK";

  return (
    <motion.div
      className="rounded-xl border border-border bg-card-bg p-4"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.1 }}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" />
          </svg>
          <span className="text-[11px] font-semibold text-fg">Human Welfare Risk</span>
          {immediateLifeRisk && (
            <motion.span
              className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/30"
              animate={{ opacity: [1, 0.5, 1] }}
              transition={{ duration: 1.2, repeat: Infinity }}
            >
              LIFE AT RISK
            </motion.span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold" style={{ color }}>{score}</span>
          <span className="text-[9px] text-subtle">/100</span>
        </div>
      </div>
      <div className="relative h-2.5 rounded-full bg-hover-bg overflow-hidden">
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ backgroundColor: color }}
          initial={{ width: "0%" }}
          animate={{ width: `${score}%` }}
          transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      <div className="flex items-center justify-between mt-2">
        <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color }}>{label}</span>
        <span className="text-[10px] text-subtle">Composite welfare index</span>
      </div>
    </motion.div>
  );
}

function EvolutionRiskBadge({
  evolution,
  timeToAct,
  estimatedResponseTime
}: {
  evolution?: string;
  timeToAct?: number;
  estimatedResponseTime?: number;
}) {
  if (!evolution) return null;

  const config = {
    STABLE: { color: "#22C55E", icon: "M9 12l2 2 4-4", label: "Stable", desc: "Situation is controlled and not worsening" },
    CONTAINED: { color: "#2563EB", icon: "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944", label: "Contained", desc: "Active response is containing the incident" },
    ESCALATING: { color: "#F59E0B", icon: "M13 7h8m0 0v8m0-8l-8 8-4-4-6 6", label: "Escalating", desc: "Situation is growing worse — act quickly" },
    RAPIDLY_ESCALATING: { color: "#DC2626", icon: "M13 7h8m0 0v8m0-8l-8 8-4-4-6 6", label: "Rapidly Escalating", desc: "Critical — situation deteriorating fast" },
  }[evolution] ?? { color: "#94A3B8", icon: "M12 9v2m0 4h.01", label: evolution, desc: "" };

  return (
    <motion.div
      className="rounded-xl border bg-card-bg p-4"
      style={{ borderColor: config.color + "40" }}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.2 }}
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: config.color + "15" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={config.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d={config.icon} />
          </svg>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <p className="text-[9px] font-bold uppercase tracking-widest text-subtle">Incident Trajectory</p>
          </div>
          <p className="text-[14px] font-bold" style={{ color: config.color }}>{config.label}</p>
          <p className="text-[11px] text-muted mt-0.5">{config.desc}</p>
        </div>
        {(timeToAct !== undefined || estimatedResponseTime !== undefined) && (
          <div className="text-right shrink-0">
            {timeToAct !== undefined && timeToAct > 0 && (
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-subtle">Act within</p>
                <p className="text-[18px] font-bold leading-tight" style={{ color: timeToAct <= 5 ? "#DC2626" : timeToAct <= 15 ? "#F59E0B" : "#22C55E" }}>
                  {timeToAct}<span className="text-[10px] font-normal text-muted ml-0.5">min</span>
                </p>
              </div>
            )}
            {estimatedResponseTime !== undefined && estimatedResponseTime > 0 && (
              <div className="mt-1">
                <p className="text-[9px] font-bold uppercase tracking-wider text-subtle">Est. response</p>
                <p className="text-[13px] font-semibold text-fg">{estimatedResponseTime}m</p>
              </div>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}

function DecisionIntelligence({
  decisionBasis,
  criticalInsight,
  informationGaps,
  dataQuality,
}: {
  decisionBasis?: string;
  criticalInsight?: string;
  informationGaps?: string[];
  dataQuality?: string;
}) {
  if (!decisionBasis && !criticalInsight && (!informationGaps || informationGaps.length === 0)) return null;

  const qualityConfig = {
    RICH: { color: "#22C55E", label: "Rich data" },
    ADEQUATE: { color: "#2563EB", label: "Adequate data" },
    SPARSE: { color: "#F59E0B", label: "Sparse data" },
    AMBIGUOUS: { color: "#EF4444", label: "Ambiguous data" },
  }[dataQuality ?? "ADEQUATE"] ?? { color: "#94A3B8", label: dataQuality ?? "" };

  return (
    <motion.div
      className="rounded-xl border border-border bg-card-bg p-4 space-y-3"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.25 }}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
          </svg>
          <span className="text-[11px] font-semibold text-fg">Decision Intelligence</span>
        </div>
        {dataQuality && (
          <span
            className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full"
            style={{ color: qualityConfig.color, backgroundColor: qualityConfig.color + "12" }}
          >
            {qualityConfig.label}
          </span>
        )}
      </div>

      {decisionBasis && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-bg border border-border">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0"><path d="M22 11.08V12a10 10 0 11-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>
          <div>
            <p className="text-[9px] font-bold uppercase tracking-widest text-subtle mb-0.5">Why this rating</p>
            <p className="text-[12px] text-fg leading-relaxed">{decisionBasis}</p>
          </div>
        </div>
      )}

      {criticalInsight && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-[#FFFBEB] dark:bg-[#78350F]/10 border border-[#FDE68A] dark:border-[#78350F]/30">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#D97706" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0"><path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" /></svg>
          <div>
            <p className="text-[9px] font-bold uppercase tracking-widest text-[#92400E] dark:text-[#D97706] mb-0.5">Critical insight</p>
            <p className="text-[12px] text-[#78350F] dark:text-[#FDE68A] leading-relaxed">{criticalInsight}</p>
          </div>
        </div>
      )}

      {informationGaps && informationGaps.length > 0 && (
        <div>
          <p className="text-[9px] font-bold uppercase tracking-widest text-subtle mb-2">Information gaps</p>
          <div className="flex flex-wrap gap-1.5">
            {informationGaps.map((gap, i) => (
              <span key={i} className="text-[10px] px-2 py-1 rounded-md bg-hover-bg border border-border text-muted">
                {gap}
              </span>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}

function FeedbackButtons({ feedback, onFeedback }: {  feedback: { type: "positive" | "negative" | null; submitted: boolean };
  onFeedback: (type: "positive" | "negative") => void;
}) {
  if (feedback.submitted) {
    return (
      <motion.div className="flex items-center gap-2 text-[11px] text-green font-medium" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 11-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>
        Feedback received
      </motion.div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-[10px] text-subtle">Was this helpful?</span>
      <button onClick={() => onFeedback("positive")} className={`p-1.5 rounded-lg transition-colors ${feedback.type === "positive" ? "bg-green/10 text-green" : "text-subtle hover:text-green hover:bg-green/5"}`}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 9V5a3 3 0 00-3-3l-4 9v11h11.28a2 2 0 002-1.7l1.38-9a2 2 0 00-2-3.3H14zM7 22H4a2 2 0 01-2-2v-7a2 2 0 012-2h3" /></svg>
      </button>
      <button onClick={() => onFeedback("negative")} className={`p-1.5 rounded-lg transition-colors ${feedback.type === "negative" ? "bg-red/10 text-red" : "text-subtle hover:text-red hover:bg-red/5"}`}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 15v4a3 3 0 003 3l4-9V2H5.72a2 2 0 00-2 1.7l-1.38 9a2 2 0 002 3.3H10z" /><path d="M17 2h3a2 2 0 012 2v7a2 2 0 01-2 2h-3" /></svg>
      </button>
    </div>
  );
}

interface TimelineItem {
  label: string;
  value: string;
}

function SafetyTimeline({ items }: { items: TimelineItem[] }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="relative">
      <div className="absolute left-[17px] top-3 bottom-3 w-0.5 bg-border" />
      <div className="space-y-0">
        {items.map((item, i) => (
          <motion.div key={item.label} className="relative flex items-start gap-4 py-2.5" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.35, delay: 0.1 + i * 0.08 }}>
            <div className="relative z-10 w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-primary/15">
              <span className="text-[12px] font-bold text-primary">{i + 1}</span>
            </div>
            <div className="min-w-0 flex-1 pt-1">
              <p className="text-[10px] font-bold uppercase tracking-widest text-subtle mb-0.5">{item.label}</p>
              <motion.p className="text-[14px] font-semibold text-fg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, delay: 0.25 + i * 0.08 }}>{item.value}</motion.p>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

interface Props {
  report: SafetyReport;
  inputType: "text" | "image" | "audio" | "video";
  mediaPreview?: string;
  onReset: () => void;
  executionInfo?: {
    agentVersion: string;
    modelUsed: string;
    latencyMs: number;
    tokenUsage: { prompt: number; completion: number; total: number };
    attemptCount: number;
    reasoningPassMs?: number;
    synthesisPassMs?: number;
    totalPasses?: number;
  };
  ruleOverridesApplied?: string[];
  feedback?: { type: "positive" | "negative" | null; submitted: boolean };
  onFeedback?: (type: "positive" | "negative") => void;
  agentUpgrades?: string[];
}

export default function SafetyResultsPanel({ report, inputType, mediaPreview, onReset, executionInfo, ruleOverridesApplied, feedback, onFeedback, agentUpgrades }: Props) {
  const typeLabel = { text: "Text Report", image: "Image Analysis", audio: "Audio Analysis", video: "Video Analysis" };
  const [showRaw, setShowRaw] = useState(false);

  const timelineItems: TimelineItem[] = [
    { label: "What happened", value: report.incidentType.replace(/_/g, " ") },
    { label: "Severity", value: `${report.severity}/10` },
    { label: "Risk level", value: report.riskCategory },
    { label: "Impact", value: report.impact.charAt(0) + report.impact.slice(1).toLowerCase() },
    { label: "Urgency", value: report.urgency },
    { label: "Confidence", value: `${Math.round(report.confidence * 100)}%` },
    { label: "Escalate", value: report.escalationRequired ? "Yes" : "No" },
  ];

  if (report.affectedPassengers !== undefined) {
    timelineItems.splice(3, 0, { label: "Affected passengers", value: String(report.affectedPassengers) });
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-green" />
          <span className="text-[11px] font-medium text-muted">{typeLabel[inputType]} · Assessment Complete</span>
          {executionInfo && (
            <span className="text-[10px] text-subtle tabular-nums">({executionInfo.latencyMs}ms)</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {onFeedback && feedback && (
            <FeedbackButtons feedback={feedback} onFeedback={onFeedback} />
          )}
          <button onClick={() => setShowRaw(!showRaw)} className="text-[11px] text-muted hover:text-primary transition-colors font-medium">
            {showRaw ? "Hide raw" : "Raw"}
          </button>
          <button onClick={onReset} className="text-[11px] text-muted hover:text-primary transition-colors font-medium">New analysis</button>
        </div>
      </div>

      {showRaw && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="rounded-xl overflow-hidden border border-border bg-[#1E293B]">
          <pre className="p-4 text-[11px] text-[#E2E8F0] font-mono overflow-x-auto leading-relaxed">
{JSON.stringify({ report, ruleOverridesApplied, executionInfo }, null, 2)}
          </pre>
        </motion.div>
      )}

      {mediaPreview && (
        <motion.div className="rounded-xl overflow-hidden border border-border bg-bg" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} transition={{ duration: 0.3 }}>
          {inputType === "image" ? (
            <img src={mediaPreview} alt="Uploaded" className="w-full max-h-64 object-contain" />
          ) : inputType === "video" ? (
            <video src={mediaPreview} controls className="w-full max-h-64" />
          ) : inputType === "audio" ? (
            <div className="flex items-center gap-3 p-4">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>
              </div>
              <audio src={mediaPreview} controls className="flex-1 h-9" />
            </div>
          ) : null}
        </motion.div>
      )}

      <EscalationBanner required={report.escalationRequired} humanReview={report.requiresHumanReview} />

      {/* Advanced agent: human welfare + evolution risk */}
      {report.humanWelfareScore !== undefined && (
        <HumanWelfareBar
          score={report.humanWelfareScore}
          immediateLifeRisk={report.immediateLifeRisk}
        />
      )}

      {(report.incidentEvolutionRisk || report.timeToAct !== undefined) && (
        <EvolutionRiskBadge
          evolution={report.incidentEvolutionRisk}
          timeToAct={report.timeToAct}
          estimatedResponseTime={report.estimatedResponseTime}
        />
      )}

      {report.locationDetails && (
        <LocationDetail text={report.locationDetails} />
      )}

      {report.narrativeAnalysis && (
        <NarrativeAnalysis text={report.narrativeAnalysis} />
      )}

      {ruleOverridesApplied && ruleOverridesApplied.length > 0 && (
        <RuleOverrides overrides={ruleOverridesApplied} />
      )}

      {/* Advanced: decision intelligence panel */}
      {(report.decisionBasis || report.criticalInsight || (report.informationGaps && report.informationGaps.length > 0)) && (
        <DecisionIntelligence
          decisionBasis={report.decisionBasis}
          criticalInsight={report.criticalInsight}
          informationGaps={report.informationGaps}
          dataQuality={report.dataQuality}
        />
      )}

      {/* Advanced agent badge */}
      {agentUpgrades && agentUpgrades.length > 0 && (
        <motion.div
          className="flex flex-wrap gap-1.5"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3, delay: 0.8 }}
        >
          <span className="text-[9px] font-bold uppercase tracking-widest text-subtle self-center mr-1">Advanced Agent:</span>
          {agentUpgrades.slice(0, 4).map((u) => (
            <span key={u} className="text-[9px] px-2 py-0.5 rounded-md bg-primary/5 border border-primary/15 text-primary font-medium">
              {u}
            </span>
          ))}
        </motion.div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-1">
          <div className="rounded-xl border border-border bg-card-bg p-4">
            <p className="text-[9px] font-bold uppercase tracking-widest text-subtle mb-3 text-center">Severity</p>
            <SeverityArcGauge severity={report.severity} />
          </div>
        </div>
        <div className="lg:col-span-1">
          <div className="rounded-xl border border-border bg-card-bg p-4">
            <p className="text-[9px] font-bold uppercase tracking-widest text-subtle mb-3 text-center">Confidence</p>
            <ConfidenceMeter confidence={report.confidence} />
          </div>
        </div>
        <div className="lg:col-span-1 space-y-3">
          <RiskBadge risk={report.riskCategory} />
          <ImpactCard impact={report.impact} />
          <UrgencyBadge urgency={report.urgency} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ActionSteps actions={report.specificActions} />
        {report.alertChannels && report.alertChannels.length > 0 && (
          <AlertChannelsCards channels={report.alertChannels} />
        )}
      </div>

      <div className="rounded-xl border border-border bg-card-bg p-4">
        <p className="text-[9px] font-bold uppercase tracking-widest text-subtle mb-3">Assessment Summary</p>
        <SafetyTimeline items={timelineItems} />
      </div>

      {executionInfo && (
        <ExecutionMetadata info={executionInfo} />
      )}
    </motion.div>
  );
}
