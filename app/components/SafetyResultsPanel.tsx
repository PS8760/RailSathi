"use client";

import { motion } from "framer-motion";

type IncidentType =
  | "TRAIN_DELAY" | "PLATFORM_CONGESTION" | "SIGNAL_FAILURE"
  | "TRACK_DAMAGE" | "FIRE_INCIDENT" | "MEDICAL_EMERGENCY"
  | "SECURITY_THREAT" | "POWER_FAILURE" | "UNAUTHORIZED_ACCESS";

type RiskCategory = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
type Impact = "PASSENGERS" | "OPERATIONS" | "INFRASTRUCTURE" | "MULTIPLE";
type UrgencyLevel = "LOW" | "MODERATE" | "HIGH" | "IMMEDIATE";

export interface SafetyReport {
  incidentType: IncidentType;
  severity: number;
  riskCategory: RiskCategory;
  impact: Impact;
  urgency: UrgencyLevel;
  confidence: number;
  escalationRequired: boolean;
  requiresHumanReview: boolean;
}

const INCIDENT_LABELS: Record<IncidentType, string> = {
  TRAIN_DELAY: "Train Delay",
  PLATFORM_CONGESTION: "Platform Congestion",
  SIGNAL_FAILURE: "Signal Failure",
  TRACK_DAMAGE: "Track Damage",
  FIRE_INCIDENT: "Fire Incident",
  MEDICAL_EMERGENCY: "Medical Emergency",
  SECURITY_THREAT: "Security Threat",
  POWER_FAILURE: "Power Failure",
  UNAUTHORIZED_ACCESS: "Unauthorized Access",
};

const TIMELINE_STEPS = [
  { key: "incidentType", label: "What happened?", icon: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" },
  { key: "severity", label: "How severe?", icon: "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" },
  { key: "riskCategory", label: "How risky?", icon: "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" },
  { key: "impact", label: "Who's affected?", icon: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" },
  { key: "urgency", label: "How urgent?", icon: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" },
  { key: "confidence", label: "How confident?", icon: "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" },
  { key: "escalationRequired", label: "Escalate?", icon: "M3 21h18M3 10h18M3 7l9-4 9 4M3 14h18" },
];

function getSeverityColor(s: number): string {
  if (s <= 3) return "#22C55E";
  if (s <= 6) return "#F59E0B";
  if (s <= 8) return "#EF4444";
  return "#DC2626";
}

function getSeverityLabel(s: number): string {
  if (s <= 3) return "Low";
  if (s <= 6) return "Medium";
  if (s <= 8) return "High";
  return "Critical";
}

function getConfidenceLabel(c: number): string {
  if (c >= 0.9) return "Very High";
  if (c >= 0.75) return "High";
  if (c >= 0.6) return "Moderate";
  if (c >= 0.4) return "Low";
  return "Very Low";
}

const RISK_COLORS: Record<RiskCategory, string> = {
  LOW: "#22C55E", MEDIUM: "#F59E0B", HIGH: "#EF4444", CRITICAL: "#DC2626",
};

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
        <path d={`M ${cx - r},${cy} A ${r},${r} 0 0,1 ${cx + r},${cy}`} fill="none" stroke="#F1F5F9" strokeWidth={sw} strokeLinecap="round" />
        <motion.path d={`M ${cx - r},${cy} A ${r},${r} 0 0,1 ${cx + r},${cy}`} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeDasharray={arcLength} initial={{ strokeDashoffset: arcLength }} animate={{ strokeDashoffset: offset }} transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }} />
        {ticks.map((t) => {
          const a = ((tickAngle(t) - 90) * Math.PI) / 180;
          const tx = cx + r * Math.cos(a);
          const ty = cy + r * Math.sin(a);
          return (
            <g key={t}>
              <line x1={tx} y1={ty} x2={tx + 5 * Math.cos(a + Math.PI)} y2={ty + 5 * Math.sin(a + Math.PI)} stroke="#CBD5E1" strokeWidth={1} />
              <text x={tx + 12 * Math.cos(a + Math.PI)} y={ty + 12 * Math.sin(a + Math.PI)} textAnchor="middle" dominantBaseline="middle" className="text-[8px] fill-[#94A3B8] font-medium">{t}</text>
            </g>
          );
        })}
      </svg>
      <div className="flex items-baseline gap-1.5 -mt-2">
        <motion.span className="text-[32px] font-bold tabular-nums leading-none" style={{ color }} initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, delay: 0.3 }}>{severity}</motion.span>
        <span className="text-[11px] text-[#94A3B8] font-medium">/ 10</span>
      </div>
      <motion.span className="text-[11px] font-semibold mt-1 px-2.5 py-0.5 rounded-full" style={{ color, backgroundColor: color + "18" }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.5 }}>{getSeverityLabel(severity)}</motion.span>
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
        <path d={`M ${cx - r},${cy} A ${r},${r} 0 0,1 ${cx + r},${cy}`} fill="none" stroke="#F1F5F9" strokeWidth={sw} strokeLinecap="round" />
        <motion.path d={`M ${cx - r},${cy} A ${r},${r} 0 0,1 ${cx + r},${cy}`} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeDasharray={arc} initial={{ strokeDashoffset: arc }} animate={{ strokeDashoffset: offset }} transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }} />
      </svg>
      <div className="flex items-baseline gap-1 -mt-1">
        <motion.span className="text-[24px] font-bold tabular-nums leading-none" style={{ color }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: 0.2 }}>{pct}</motion.span>
        <span className="text-[10px] text-[#94A3B8] font-medium">%</span>
      </div>
      <span className="text-[9px] text-[#64748B] font-medium mt-0.5">{getConfidenceLabel(confidence)}</span>
    </div>
  );
}

function SafetyTimeline({ report }: { report: SafetyReport }) {
  const items = TIMELINE_STEPS.map((step) => {
    let value: string; let color: string;
    switch (step.key) {
      case "incidentType": value = INCIDENT_LABELS[report.incidentType]; color = "#2563EB"; break;
      case "severity": value = `${report.severity}/10 · ${getSeverityLabel(report.severity)}`; color = getSeverityColor(report.severity); break;
      case "riskCategory": value = report.riskCategory; color = RISK_COLORS[report.riskCategory]; break;
      case "impact": value = report.impact.charAt(0) + report.impact.slice(1).toLowerCase(); color = "#7C3AED"; break;
      case "urgency": value = report.urgency; color = report.urgency === "IMMEDIATE" ? "#DC2626" : report.urgency === "HIGH" ? "#EF4444" : report.urgency === "MODERATE" ? "#F59E0B" : "#22C55E"; break;
      case "confidence": value = `${Math.round(report.confidence * 100)}% · ${getConfidenceLabel(report.confidence)}`; color = report.confidence >= 0.6 ? "#22C55E" : "#EF4444"; break;
      case "escalationRequired": value = report.escalationRequired ? "Yes — Escalate" : "No"; color = report.escalationRequired ? "#EF4444" : "#22C55E"; break;
      default: value = ""; color = "#94A3B8";
    }
    return { ...step, value, color };
  });

  return (
    <div className="relative">
      <div className="absolute left-[17px] top-3 bottom-3 w-0.5 bg-[#E2E8F0]" />
      <div className="space-y-0">
        {items.map((item, i) => (
          <motion.div key={item.key} className="relative flex items-start gap-4 py-2.5" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.35, delay: 0.1 + i * 0.08 }}>
            <div className="relative z-10 w-9 h-9 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: item.color + "15" }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={item.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={item.icon} /></svg>
            </div>
            <div className="min-w-0 flex-1 pt-1">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-0.5">{item.label}</p>
              <motion.p className="text-[14px] font-semibold text-[#0F172A]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, delay: 0.25 + i * 0.08 }}>{item.value}</motion.p>
            </div>
          </motion.div>
        ))}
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
          <p className="text-[9px] font-bold uppercase tracking-widest text-[#94A3B8]">Risk Level</p>
          <p className="text-[16px] font-bold" style={{ color }}>{risk}</p>
        </div>
      </div>
    </motion.div>
  );
}

function ImpactCard({ impact }: { impact: Impact }) {
  const icons: Record<Impact, string> = {
    PASSENGERS: "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z",
    OPERATIONS: "M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4",
    INFRASTRUCTURE: "M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z",
    MULTIPLE: "M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z",
  };
  const label = impact.charAt(0) + impact.slice(1).toLowerCase();
  return (
    <motion.div className="flex items-center gap-3 px-4 py-3.5 rounded-xl border border-[#E2E8F0] bg-white" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.3 }}>
      <div className="w-9 h-9 rounded-lg bg-[#7C3AED]/10 flex items-center justify-center">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#7C3AED" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={icons[impact]} /></svg>
      </div>
      <div>
        <p className="text-[9px] font-bold uppercase tracking-widest text-[#94A3B8]">Impact</p>
        <p className="text-[14px] font-semibold text-[#0F172A]">{label}</p>
      </div>
    </motion.div>
  );
}

function UrgencyBadge({ urgency }: { urgency: UrgencyLevel }) {
  const color = urgency === "IMMEDIATE" ? "#DC2626" : urgency === "HIGH" ? "#EF4444" : urgency === "MODERATE" ? "#F59E0B" : "#22C55E";
  return (
    <motion.div className="flex items-center gap-3 px-4 py-3.5 rounded-xl border border-[#E2E8F0] bg-white relative overflow-hidden" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.4 }}>
      {urgency === "IMMEDIATE" && <motion.div className="absolute inset-0" style={{ background: `radial-gradient(circle at 50% 0%, ${color}10, transparent 70%)` }} animate={{ opacity: [0.4, 0.8, 0.4] }} transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }} />}
      <div className="relative z-10 flex items-center gap-3">
        <motion.div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ backgroundColor: color + "15" }} animate={urgency === "IMMEDIATE" ? { scale: [1, 1.06, 1] } : undefined} transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
        </motion.div>
        <div>
          <p className="text-[9px] font-bold uppercase tracking-widest text-[#94A3B8]">Urgency</p>
          <p className="text-[14px] font-semibold" style={{ color }}>{urgency}</p>
        </div>
      </div>
    </motion.div>
  );
}

function EscalationBanner({ required, humanReview }: { required: boolean; humanReview: boolean }) {
  if (!required && !humanReview) return null;
  const color = required ? "#EF4444" : "#F59E0B";
  const bg = required ? "#FEF2F2" : "#FFFBEB";
  const title = required ? "Escalation Required" : "Human Review Recommended";
  const msg = required ? "This incident requires immediate escalation to senior operations management." : "Confidence below threshold — a human operator should review this assessment.";

  return (
    <motion.div className="rounded-xl border p-4 relative overflow-hidden" style={{ borderColor: color, backgroundColor: bg }} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.6 }}>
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

interface Props {
  report: SafetyReport;
  inputType: "text" | "image" | "audio" | "video";
  mediaPreview?: string;
  onReset: () => void;
}

export default function SafetyResultsPanel({ report, inputType, mediaPreview, onReset }: Props) {
  const typeLabel = { text: "Text Report", image: "Image Analysis", audio: "Audio Analysis", video: "Video Analysis" };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-[#22C55E]" />
          <span className="text-[11px] font-medium text-[#64748B]">{typeLabel[inputType]} · Assessment Complete</span>
        </div>
        <button onClick={onReset} className="text-[11px] text-[#64748B] hover:text-[#2563EB] transition-colors font-medium">New analysis</button>
      </div>

      {mediaPreview && (
        <motion.div className="rounded-xl overflow-hidden border border-[#E2E8F0] bg-[#F8FAFC]" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} transition={{ duration: 0.3 }}>
          {inputType === "image" ? (
            <img src={mediaPreview} alt="Uploaded" className="w-full max-h-64 object-contain" />
          ) : inputType === "video" ? (
            <video src={mediaPreview} controls className="w-full max-h-64" />
          ) : inputType === "audio" ? (
            <div className="flex items-center gap-3 p-4">
              <div className="w-10 h-10 rounded-xl bg-[#2563EB]/10 flex items-center justify-center">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>
              </div>
              <audio src={mediaPreview} controls className="flex-1 h-9" />
            </div>
          ) : null}
        </motion.div>
      )}

      <EscalationBanner required={report.escalationRequired} humanReview={report.requiresHumanReview} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-1">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
            <p className="text-[9px] font-bold uppercase tracking-widest text-[#94A3B8] mb-3 text-center">Severity</p>
            <SeverityArcGauge severity={report.severity} />
          </div>
        </div>
        <div className="lg:col-span-1">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
            <p className="text-[9px] font-bold uppercase tracking-widest text-[#94A3B8] mb-3 text-center">Confidence</p>
            <ConfidenceMeter confidence={report.confidence} />
          </div>
        </div>
        <div className="lg:col-span-1 space-y-3">
          <RiskBadge risk={report.riskCategory} />
          <ImpactCard impact={report.impact} />
          <UrgencyBadge urgency={report.urgency} />
        </div>
      </div>

      <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
        <p className="text-[9px] font-bold uppercase tracking-widest text-[#94A3B8] mb-1">Assessment Timeline</p>
        <p className="text-[11px] text-[#94A3B8] mb-3">Seven dimensions evaluated by the Safety Agent</p>
        <SafetyTimeline report={report} />
      </div>
    </motion.div>
  );
}
