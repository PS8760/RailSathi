"use client";

import { useState, useEffect, useCallback, type FormEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import Image from "next/image";
import { useIncidentStore, useStationIncidents } from "../context/IncidentStore";
import { generatePlatformData } from "./PlatformMonitor";

// ─── Types ────────────────────────────────────────────────────────────────────

interface StationDashboardProps {
  user: {
    name: string;
    avatar: string;
    station?: string;
    employeeId?: string;
  };
  roleConfig: { badge: string; badgeColor: string; label: string };
  logout: () => void;
}

// ─── Station-specific data ────────────────────────────────────────────────────
// In production this comes from the API. For demo, deterministic seeded data.

const INCOMING_TRAINS = [
  { trainNo: "22226", name: "Vande Bharat Exp", platform: 3, eta: "10:15", delay: 185, passengers: 820,  type: "VANDE_BHARAT" },
  { trainNo: "11007", name: "Deccan Express",   platform: 2, eta: "10:42", delay: 120, passengers: 460,  type: "EXPRESS"      },
  { trainNo: "12027", name: "Shatabdi Exp",     platform: 1, eta: "11:05", delay: 0,   passengers: 390,  type: "SHATABDI"     },
  { trainNo: "98701", name: "KYN-CSMT Local",   platform: 4, eta: "11:18", delay: 0,   passengers: 640,  type: "LOCAL"        },
  { trainNo: "11023", name: "Sahyadri Exp",     platform: 5, eta: "11:34", delay: 8,   passengers: 285,  type: "EXPRESS"      },
];

const STAFF_POSITIONS = [
  { id: "RPF-01", name: "Suresh Kumar",   role: "RPF",         platform: 1, status: "on-duty"  },
  { id: "RPF-02", name: "Dinesh Patil",   role: "RPF",         platform: 3, status: "on-duty"  },
  { id: "RPF-03", name: "Amit Sharma",    role: "RPF",         platform: 3, status: "on-duty"  },
  { id: "STF-01", name: "Kavita More",    role: "Station Staff", platform: 2, status: "on-duty"  },
  { id: "STF-02", name: "Rajan Nair",     role: "Station Staff", platform: 4, status: "on-duty"  },
  { id: "STF-03", name: "Pooja Singh",    role: "Station Staff", platform: 1, status: "on-duty"  },
  { id: "MED-01", name: "Dr. Anand Rao",  role: "Medical",      platform: 0, status: "standby"  },
];

const INCIDENT_TYPES = [
  "TRAIN_DELAY", "PLATFORM_CONGESTION", "SIGNAL_FAILURE",
  "MEDICAL_EMERGENCY", "SECURITY_THREAT", "FIRE_INCIDENT", "OTHER",
] as const;

const TRAIN_TYPE_COLOR: Record<string, { color: string; bg: string }> = {
  VANDE_BHARAT: { color: "#2563EB", bg: "#EFF6FF" },
  SHATABDI:     { color: "#0EA5E9", bg: "#F0F9FF" },
  EXPRESS:      { color: "#22C55E", bg: "#F0FDF4" },
  LOCAL:        { color: "#64748B", bg: "#F8FAFC" },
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

// ─── Platform Occupancy Board ─────────────────────────────────────────────────
// The station manager's primary tool. If P3 hits 78% they need to act NOW.

function PlatformBoard({ station }: { station: string }) {
  const platforms = [1, 2, 3, 4, 5].map(p => ({
    ...generatePlatformData(station, p),
    number: p,
  }));

  const densityColor = (d: number) =>
    d >= 90 ? "#EF4444" : d >= 75 ? "#F59E0B" : d >= 50 ? "#2563EB" : "#22C55E";

  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Platform Occupancy</p>
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
          <span className="text-[10px] text-[#22C55E] font-semibold">Live</span>
        </div>
      </div>
      <div className="p-4 space-y-3">
        {platforms.map((p, i) => {
          const density = p.crowdDensity;
          const color = densityColor(density);
          const isAlert = density >= 75;
          return (
            <motion.div
              key={p.number}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.07, duration: 0.35 }}
              className={`rounded-xl p-3 border transition-all ${
                isAlert ? "border-opacity-60" : "border-[#F1F5F9] bg-[#F8FAFC]"
              }`}
              style={isAlert ? {
                borderColor: color + "60",
                background: color + "08",
              } : {}}
            >
              <div className="flex items-center justify-between gap-3 mb-2">
                <div className="flex items-center gap-2.5">
                  {/* Platform number badge */}
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center font-black text-[13px] flex-shrink-0"
                    style={{ background: color + "18", color }}
                  >
                    {p.number}
                  </div>
                  <div>
                    <p className="text-[12px] font-semibold text-[#0F172A]">Platform {p.number}</p>
                    <p className="text-[10px] text-[#94A3B8]">
                      {p.currentCrowd.toLocaleString()} / {p.capacity.toLocaleString()} pax
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {isAlert && (
                    <motion.span
                      animate={{ opacity: [1, 0.4, 1] }}
                      transition={{ duration: 0.9, repeat: Infinity }}
                      className="text-[8px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
                      style={{ color, background: color + "18" }}
                    >
                      {density >= 90 ? "CRITICAL" : "ALERT"}
                    </motion.span>
                  )}
                  <span className="text-[16px] font-black tabular-nums" style={{ color }}>
                    {density}%
                  </span>
                </div>
              </div>
              {/* Density bar */}
              <div className="h-2 bg-white rounded-full overflow-hidden border border-[#E2E8F0]">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: color }}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(density, 100)}%` }}
                  transition={{ duration: 0.9, delay: 0.1 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
              {/* Threshold markers */}
              {density < 75 && (
                <div className="flex items-center gap-3 mt-1.5">
                  <span className="text-[9px] text-[#94A3B8]">Alert at 75%</span>
                  <div className="flex-1 h-px bg-[#F1F5F9]" />
                  <span className="text-[9px] text-[#94A3B8]">Critical at 90%</span>
                </div>
              )}
              {isAlert && (
                <p className="text-[10px] mt-1.5 font-medium" style={{ color }}>
                  {density >= 90
                    ? "⚠ Immediate action required — redirect passengers"
                    : "Monitor closely — approaching critical threshold"
                  }
                </p>
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Incoming Trains Panel ────────────────────────────────────────────────────

function IncomingTrains() {
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Next 5 Arrivals</p>
        <span className="text-[10px] text-[#64748B] font-medium">Pre-position staff accordingly</span>
      </div>
      <div className="divide-y divide-[#F1F5F9]">
        {INCOMING_TRAINS.map((train, i) => {
          const tc = TRAIN_TYPE_COLOR[train.type] ?? TRAIN_TYPE_COLOR.EXPRESS;
          const hasDelay = train.delay > 0;
          const paxLoad = train.passengers >= 600 ? "HIGH" : train.passengers >= 400 ? "MED" : "LOW";
          const paxColor = paxLoad === "HIGH" ? "#EF4444" : paxLoad === "MED" ? "#F59E0B" : "#22C55E";

          return (
            <motion.div
              key={train.trainNo}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06, duration: 0.3 }}
              className="flex items-center gap-3 px-4 py-3 hover:bg-[#F8FAFC] transition-colors"
            >
              {/* Train type badge */}
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 text-[8px] font-black uppercase"
                style={{ background: tc.bg, color: tc.color }}
              >
                {train.type === "VANDE_BHARAT" ? "VB" : train.type === "SHATABDI" ? "ST" : train.type === "LOCAL" ? "LC" : "EX"}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <p className="text-[13px] font-semibold text-[#0F172A] truncate">{train.name}</p>
                  <span className="text-[9px] text-[#94A3B8] font-mono flex-shrink-0">#{train.trainNo}</span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] text-[#64748B]">
                    Pltfm <span className="font-bold text-[#0F172A]">{train.platform}</span>
                  </span>
                  <span className="text-[#E2E8F0]">·</span>
                  <span className="text-[10px] font-semibold" style={{ color: paxColor }}>
                    {train.passengers} pax · {paxLoad} load
                  </span>
                </div>
              </div>

              <div className="text-right flex-shrink-0">
                <p className="text-[13px] font-bold text-[#0F172A]">{train.eta}</p>
                {hasDelay ? (
                  <p className="text-[10px] font-bold text-[#EF4444]">+{train.delay}m delay</p>
                ) : (
                  <p className="text-[10px] text-[#22C55E] font-medium">On time</p>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Directives Panel ─────────────────────────────────────────────────────────
// Orders from Ops + Resource Agent. Mandatory acknowledgement.

function DirectivesPanel({ stationCode }: { stationCode: string }) {
  const stationIncidents = useStationIncidents(stationCode);
  const [acknowledged, setAcknowledged] = useState<Set<string>>(new Set());

  const directiveIncidents = stationIncidents.filter(
    i => i.resourceDispatch?.approved && i.status !== "RESOLVED"
  );

  if (directiveIncidents.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 flex flex-col items-center gap-3 text-center">
        <div className="w-10 h-10 rounded-xl bg-[#F0FDF4] flex items-center justify-center">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#22C55E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
          </svg>
        </div>
        <div>
          <p className="text-[13px] font-semibold text-[#0F172A]">No active directives</p>
          <p className="text-[11px] text-[#94A3B8] mt-0.5">All clear from Ops Command</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {directiveIncidents.map(inc => {
        const isAcknowledged = acknowledged.has(inc.id);
        return (
          <motion.div
            key={inc.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={`rounded-2xl border-2 overflow-hidden transition-all ${
              isAcknowledged ? "border-[#BBF7D0]" : "border-[#FDE68A]"
            }`}
            style={{ background: isAcknowledged ? "#F0FDF4" : "#FFFBEB" }}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: isAcknowledged ? "#BBF7D0" : "#FDE68A" }}>
              <div className="flex items-center gap-2">
                {!isAcknowledged && (
                  <motion.span
                    animate={{ opacity: [1, 0.3, 1] }}
                    transition={{ duration: 0.8, repeat: Infinity }}
                    className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] flex-shrink-0"
                  />
                )}
                <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: isAcknowledged ? "#166534" : "#92400E" }}>
                  {isAcknowledged ? "✓ Acknowledged" : "Action Required — Ops Directive"}
                </span>
              </div>
              <span className="text-[10px] font-mono text-[#94A3B8]">{inc.displayId}</span>
            </div>
            <div className="p-4">
              <p className="text-[13px] font-semibold text-[#0F172A] mb-3">{inc.title}</p>
              {inc.resourceDispatch && (
                <div className="space-y-2 mb-4">
                  {inc.resourceDispatch.units.map((unit, i) => (
                    <div key={i} className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/60 border border-white">
                      <div className="w-7 h-7 rounded-lg bg-[#22C55E]/15 flex items-center justify-center flex-shrink-0">
                        <span className="text-[10px] font-black text-[#22C55E]">{unit.count}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-semibold text-[#0F172A]">{unit.type}</p>
                        <p className="text-[10px] text-[#64748B]">From {unit.from}</p>
                      </div>
                      <span className="text-[11px] font-bold text-[#F59E0B]">ETA {unit.eta}</span>
                    </div>
                  ))}
                </div>
              )}
              {inc.broadcasts.length > 0 && (
                <div className="p-3 rounded-xl bg-white/60 border border-white mb-4">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[#94A3B8] mb-1">PA Script Received</p>
                  <p className="text-[11px] text-[#475569] italic">&ldquo;{inc.paScript}&rdquo;</p>
                </div>
              )}
              {!isAcknowledged ? (
                <button
                  onClick={() => setAcknowledged(prev => new Set([...prev, inc.id]))}
                  className="w-full h-10 rounded-xl bg-[#F59E0B] text-white text-[13px] font-bold flex items-center justify-center gap-2 hover:bg-[#D97706] transition-colors"
                >
                  Acknowledge & Prepare Station
                </button>
              ) : (
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0]">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#22C55E" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                  </svg>
                  <p className="text-[11px] font-semibold text-[#166534]">Station prepared · Awaiting resource arrival</p>
                </div>
              )}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

// ─── Staff Board ──────────────────────────────────────────────────────────────

function StaffBoard() {
  const [staff, setStaff] = useState(STAFF_POSITIONS);
  const [moving, setMoving] = useState<string | null>(null);

  const reassign = (id: string, newPlatform: number) => {
    setMoving(id);
    setTimeout(() => {
      setStaff(prev => prev.map(s => s.id === id ? { ...s, platform: newPlatform } : s));
      setMoving(null);
    }, 600);
  };

  const byPlatform = [0, 1, 2, 3, 4, 5].map(p => ({
    platform: p,
    staff: staff.filter(s => s.platform === p),
  })).filter(g => g.staff.length > 0);

  const roleColor = (role: string) =>
    role === "RPF" ? "#EF4444" : role === "Medical" ? "#22C55E" : "#2563EB";

  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Staff Deployment</p>
        <span className="text-[10px] text-[#64748B]">{staff.length} on duty</span>
      </div>
      <div className="p-4 space-y-3">
        {byPlatform.map(group => (
          <div key={group.platform} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] mb-2">
              {group.platform === 0 ? "Standby / Base" : `Platform ${group.platform}`}
            </p>
            <div className="space-y-1.5">
              {group.staff.map(s => (
                <motion.div
                  key={s.id}
                  layout
                  animate={{ opacity: moving === s.id ? 0.4 : 1 }}
                  className="flex items-center gap-2.5 py-1"
                >
                  <div
                    className="w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0 text-[8px] font-bold text-white"
                    style={{ background: roleColor(s.role) }}
                  >
                    {s.role === "RPF" ? "R" : s.role === "Medical" ? "M" : "S"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-medium text-[#0F172A]">{s.name}</p>
                    <p className="text-[9px] text-[#94A3B8]">{s.role}</p>
                  </div>
                  {/* Quick reassign dropdown */}
                  <select
                    value={s.platform}
                    onChange={e => reassign(s.id, Number(e.target.value))}
                    className="text-[9px] border border-[#E2E8F0] rounded-md px-1.5 py-1 bg-white text-[#475569] cursor-pointer focus:outline-none focus:border-[#F59E0B] transition-colors"
                  >
                    <option value={0}>Standby</option>
                    {[1,2,3,4,5].map(p => <option key={p} value={p}>P{p}</option>)}
                  </select>
                </motion.div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Incident Report Form ─────────────────────────────────────────────────────
// The station manager is the primary source of ground truth.
// This feeds directly into the Safety Agent pipeline via IncidentStore.

function IncidentReportForm({ stationCode, stationName }: { stationCode: string; stationName: string }) {
  const { fileReport } = useIncidentStore();
  const [form, setForm] = useState({
    title: "", type: "TRAIN_DELAY" as typeof INCIDENT_TYPES[number],
    description: "", severity: 5,
  });
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const set = (k: keyof typeof form, v: string | number) =>
    setForm(p => ({ ...p, [k]: v }));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim()) return;
    setLoading(true);
    await fileReport({
      title: form.title,
      type: form.type,
      location: stationName,
      stationCode,
      description: form.description,
      severity: form.severity,
    }, "Station Manager");
    setSubmitted(form.title);
    setForm({ title: "", type: "TRAIN_DELAY", description: "", severity: 5 });
    setLoading(false);
  };

  const severityColor = form.severity >= 8 ? "#EF4444" : form.severity >= 6 ? "#F59E0B" : "#22C55E";

  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">File Incident Report</p>
        <p className="text-[10px] text-[#64748B] mt-0.5">Feeds directly into Safety Agent pipeline</p>
      </div>
      <form onSubmit={handleSubmit} className="p-5 space-y-4">

        {/* Success state */}
        <AnimatePresence>
          {submitted && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3.5 flex items-start gap-3"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#22C55E" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0 mt-0.5">
                <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              <div>
                <p className="text-[12px] font-semibold text-[#166534]">Report filed — Safety Agent processing</p>
                <p className="text-[10px] text-[#22C55E] mt-0.5 italic">&ldquo;{submitted}&rdquo; · Status updates will appear in Directives panel</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Title */}
        <div>
          <label className="block text-[10px] font-semibold text-[#64748B] uppercase tracking-wider mb-1.5">
            Incident Title
          </label>
          <input
            type="text"
            value={form.title}
            onChange={e => set("title", e.target.value)}
            placeholder="e.g. Signal failure at Platform 3"
            required
            className="w-full h-10 px-3.5 rounded-xl border border-[#E2E8F0] text-[13px] text-[#0F172A] placeholder-[#CBD5E1] focus:outline-none focus:border-[#F59E0B] focus:ring-1 focus:ring-[#F59E0B]/20 transition-all bg-[#F8FAFC]"
          />
        </div>

        {/* Type */}
        <div>
          <label className="block text-[10px] font-semibold text-[#64748B] uppercase tracking-wider mb-1.5">
            Incident Type
          </label>
          <select
            value={form.type}
            onChange={e => set("type", e.target.value)}
            className="w-full h-10 px-3.5 rounded-xl border border-[#E2E8F0] text-[13px] text-[#0F172A] focus:outline-none focus:border-[#F59E0B] transition-all bg-[#F8FAFC] cursor-pointer"
          >
            {INCIDENT_TYPES.map(t => (
              <option key={t} value={t}>{t.replace(/_/g, " ")}</option>
            ))}
          </select>
        </div>

        {/* Severity slider */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-[10px] font-semibold text-[#64748B] uppercase tracking-wider">
              Severity Assessment
            </label>
            <span className="text-[14px] font-black tabular-nums" style={{ color: severityColor }}>
              {form.severity}/10
            </span>
          </div>
          <div className="relative">
            <div className="h-2 bg-[#F1F5F9] rounded-full overflow-hidden mb-1">
              <motion.div
                className="h-full rounded-full"
                style={{ background: severityColor }}
                animate={{ width: `${(form.severity / 10) * 100}%` }}
                transition={{ type: "spring", stiffness: 200, damping: 30 }}
              />
            </div>
            <input
              type="range"
              min={1} max={10} step={1}
              value={form.severity}
              onChange={e => set("severity", Number(e.target.value))}
              className="absolute inset-0 w-full opacity-0 cursor-pointer"
            />
          </div>
          <div className="flex justify-between text-[9px] text-[#94A3B8] mt-0.5">
            <span>Minor</span>
            <span>Moderate</span>
            <span>Critical</span>
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="block text-[10px] font-semibold text-[#64748B] uppercase tracking-wider mb-1.5">
            Field Observation
          </label>
          <textarea
            value={form.description}
            onChange={e => set("description", e.target.value)}
            placeholder="Describe exactly what you observed — location, time, visible conditions..."
            required
            rows={3}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] text-[13px] text-[#0F172A] placeholder-[#CBD5E1] focus:outline-none focus:border-[#F59E0B] focus:ring-1 focus:ring-[#F59E0B]/20 transition-all bg-[#F8FAFC] resize-none leading-relaxed"
          />
        </div>

        <button
          type="submit"
          disabled={loading || !form.title.trim() || !form.description.trim()}
          className="w-full h-11 rounded-xl text-white text-[13px] font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ background: loading ? "#94A3B8" : "#F59E0B" }}
        >
          {loading ? (
            <>
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 0.9, repeat: Infinity, ease: "linear" }}
                className="w-4 h-4 rounded-full border-2 border-white border-t-transparent"
              />
              Filing Report…
            </>
          ) : (
            <>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 9v2m0 4h.01M12 2L2 19h20L12 2z"/>
              </svg>
              File Report to Safety Agent
            </>
          )}
        </button>
      </form>
    </div>
  );
}

// ─── Main Station Dashboard ───────────────────────────────────────────────────

export default function StationDashboard({ user, roleConfig, logout }: StationDashboardProps) {
  const stationName = user.station ?? "Dadar";
  // Derive a station code from name — in production this comes from the DB
  const stationCode = stationName === "Dadar" ? "DDR"
    : stationName === "Kalyan" ? "KYN"
    : stationName === "Mumbai Central" ? "MMCT"
    : stationName.slice(0, 3).toUpperCase();

  const stationIncidents = useStationIncidents(stationCode);
  const [tab, setTab] = useState<"overview" | "staff" | "report">("overview");

  // KPI snapshot
  const platformData = [1,2,3,4,5].map(p => generatePlatformData(stationName, p));
  const alertPlatforms = platformData.filter(p => p.crowdDensity >= 75).length;
  const avgOccupancy = Math.round(platformData.reduce((s, p) => s + p.crowdDensity, 0) / platformData.length);
  const scheduledToday = INCOMING_TRAINS.length;
  const delayedToday = INCOMING_TRAINS.filter(t => t.delay > 0).length;

  const kpis = [
    { label: "Platform Alerts", value: alertPlatforms.toString(), sub: "above 75% density",   color: alertPlatforms > 0 ? "#F59E0B" : "#22C55E", pulse: alertPlatforms > 0 },
    { label: "Avg Occupancy",   value: `${avgOccupancy}%`,        sub: "all platforms",        color: avgOccupancy >= 75 ? "#EF4444" : avgOccupancy >= 50 ? "#F59E0B" : "#22C55E", pulse: false },
    { label: "Trains Today",    value: `${scheduledToday - delayedToday}/${scheduledToday}`,   sub: `${delayedToday} delayed`, color: delayedToday > 0 ? "#F59E0B" : "#22C55E", pulse: false },
    { label: "Active Staff",    value: STAFF_POSITIONS.length.toString(), sub: "on duty",      color: "#2563EB", pulse: false },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC]">

      {/* Header */}
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-5 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/">
              <Image src="/RailSathi_logo.png" alt="RailSathi" width={28} height={28} className="rounded-lg flex-shrink-0" />
            </Link>
            <div className="hidden sm:flex items-center gap-2">
              <span className="text-[14px] font-semibold text-[#0F172A]">RailSathi</span>
              <span className="text-[#CBD5E1]">·</span>
              <span
                className="text-[11px] font-bold px-2 py-0.5 rounded-md"
                style={{ color: roleConfig.badgeColor, background: roleConfig.badgeColor + "18" }}
              >
                {stationName} Station
              </span>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex items-center gap-1 bg-[#F8FAFC] rounded-lg p-1 border border-[#E2E8F0]">
            {([
              { id: "overview", label: "Overview"     },
              { id: "staff",    label: "Staff"        },
              { id: "report",   label: "File Report"  },
            ] as const).map(t => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`relative h-7 px-3 rounded-md text-[11px] font-semibold transition-colors ${
                  tab === t.id ? "text-[#0F172A]" : "text-[#94A3B8] hover:text-[#475569]"
                }`}
              >
                {tab === t.id && (
                  <motion.span
                    layoutId="stn-tab"
                    className="absolute inset-0 rounded-md bg-white border border-[#E2E8F0] shadow-sm"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
                <span className="relative flex items-center gap-1">
                  {t.label}
                  {t.id === "report" && stationIncidents.length > 0 && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444]" />
                  )}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <LiveClock />
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[10px] font-bold"
              style={{ background: roleConfig.badgeColor }}
            >
              {user.avatar}
            </div>
            <div className="hidden sm:block">
              <p className="text-[12px] font-medium text-[#0F172A] leading-tight">{user.name}</p>
              <p className="text-[10px] text-[#94A3B8] font-mono leading-tight">{user.employeeId ?? roleConfig.badge}</p>
            </div>
            <button
              onClick={logout}
              className="h-7 px-2.5 rounded-md border border-[#E2E8F0] text-[11px] font-medium text-[#475569] hover:bg-[#FEF2F2] hover:text-[#EF4444] hover:border-[#FECACA] transition-all"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-5 py-6">
        <AnimatePresence mode="wait">

          {/* ── Overview tab ── */}
          {tab === "overview" && (
            <motion.div
              key="overview"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
            >
              {/* KPI strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
                {kpis.map((k, i) => (
                  <motion.div
                    key={k.label}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.06 }}
                    className="rounded-2xl border border-[#E2E8F0] bg-white p-4"
                  >
                    <div className="flex items-start justify-between mb-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">{k.label}</p>
                      {k.pulse && (
                        <span className="w-2 h-2 rounded-full flex-shrink-0 mt-0.5" style={{ background: k.color }}>
                          <motion.span
                            className="block w-full h-full rounded-full"
                            style={{ background: k.color }}
                            animate={{ scale: [1, 2, 1], opacity: [0.7, 0, 0.7] }}
                            transition={{ duration: 1.5, repeat: Infinity }}
                          />
                        </span>
                      )}
                    </div>
                    <p className="text-[26px] font-black leading-none" style={{ color: k.color }}>{k.value}</p>
                    <p className="text-[10px] text-[#94A3B8] mt-1">{k.sub}</p>
                  </motion.div>
                ))}
              </div>

              {/* Directives — most important, top of overview */}
              {stationIncidents.length > 0 && (
                <div className="mb-5">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-3">Ops Directives</p>
                  <DirectivesPanel stationCode={stationCode} />
                </div>
              )}

              {/* Two-column: platform board + incoming trains */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <PlatformBoard station={stationName} />
                <IncomingTrains />
              </div>
            </motion.div>
          )}

          {/* ── Staff tab ── */}
          {tab === "staff" && (
            <motion.div
              key="staff"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
            >
              <div className="mb-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-1">Staff Deployment Board</p>
                <p className="text-[12px] text-[#64748B]">Reassign staff between platforms using the dropdown. Changes take effect immediately.</p>
              </div>
              <StaffBoard />
            </motion.div>
          )}

          {/* ── Report tab ── */}
          {tab === "report" && (
            <motion.div
              key="report"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="max-w-xl"
            >
              <div className="mb-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-1">Ground Truth Report</p>
                <p className="text-[12px] text-[#64748B]">
                  You are the primary source of ground truth. Your report feeds directly into the Safety Agent — it will verify, score, and escalate to Ops Command within seconds.
                </p>
              </div>
              <IncidentReportForm stationCode={stationCode} stationName={stationName} />

              {/* Filed reports — recent */}
              {stationIncidents.length > 0 && (
                <div className="mt-6">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-3">Your Filed Reports</p>
                  <div className="space-y-3">
                    {stationIncidents.map(inc => (
                      <div key={inc.id} className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 flex items-start gap-3">
                        <div>
                          <div className="flex items-center gap-2 mb-0.5">
                            <p className="text-[12px] font-semibold text-[#0F172A]">{inc.title}</p>
                            <span className="text-[9px] font-mono text-[#94A3B8]">{inc.displayId}</span>
                          </div>
                          <p className="text-[10px] text-[#64748B]">{inc.type.replace(/_/g, " ")} · Severity {inc.severity}/10</p>
                        </div>
                        <div className="ml-auto flex-shrink-0 text-right">
                          <span
                            className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
                            style={{
                              color: inc.agents.safety === "done" ? "#22C55E" : inc.agents.safety === "running" ? "#F59E0B" : "#94A3B8",
                              background: inc.agents.safety === "done" ? "#F0FDF4" : inc.agents.safety === "running" ? "#FFFBEB" : "#F8FAFC",
                            }}
                          >
                            Safety: {inc.agents.safety === "done" ? "Verified" : inc.agents.safety === "running" ? "Assessing…" : "Pending"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}

        </AnimatePresence>
      </main>
    </div>
  );
}
