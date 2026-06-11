"use client";

import { useState, useRef } from "react";
import { motion, AnimatePresence, useInView } from "framer-motion";

// ─────────────────────────────────────────────────────────────────────────────
// Crowd Agent temp data  (simulates output from the Crowd Agent)
// ─────────────────────────────────────────────────────────────────────────────

interface Platform {
  id: string;
  crowd: number;
  capacity: number;
  status: "open" | "maintenance" | "closed";
  length_m: number;
  type: "main" | "suburban" | "goods";
}

interface Train {
  id: string;
  type: "express" | "suburban" | "goods";
  length_m: number;
  passengers: number;
  arrival_eta_min: number;
  status: "scheduled" | "delayed" | "at_platform" | "departed";
  assigned_platform: string | null;
}

interface StationData {
  station_id: string;
  label: string;
  platforms: Platform[];
  connectors: Record<string, string[]>;
  trains: Train[];
}

const CROWD_AGENT_DATA: StationData[] = [
  {
    station_id: "NDLS",
    label: "New Delhi Railway Station",
    platforms: [
      { id: "P1", crowd: 95,  capacity: 200, status: "open",        length_m: 400, type: "main"     },
      { id: "P2", crowd: 50,  capacity: 200, status: "open",        length_m: 400, type: "main"     },
      { id: "P3", crowd: 20,  capacity: 200, status: "open",        length_m: 350, type: "suburban" },
      { id: "P4", crowd: 80,  capacity: 150, status: "open",        length_m: 300, type: "suburban" },
      { id: "P5", crowd: 10,  capacity: 150, status: "maintenance", length_m: 300, type: "suburban" },
      { id: "P6", crowd: 0,   capacity: 100, status: "closed",      length_m: 200, type: "goods"    },
    ],
    connectors: {
      P1: ["P2", "P3"],
      P2: ["P1", "P3", "P4"],
      P3: ["P2", "P4"],
      P4: ["P2", "P3", "P5"],
      P5: ["P4"],
      P6: [],
    },
    trains: [
      { id: "TR001", type: "express",  length_m: 420, passengers: 1200, arrival_eta_min: 5,  status: "scheduled", assigned_platform: null },
      { id: "TR002", type: "express",  length_m: 300, passengers: 800,  arrival_eta_min: 12, status: "scheduled", assigned_platform: null },
      { id: "TR004", type: "express",  length_m: 380, passengers: 1000, arrival_eta_min: 25, status: "delayed",   assigned_platform: null },
    ],
  },
  {
    station_id: "HWH",
    label: "Howrah Junction",
    platforms: [
      { id: "P1", crowd: 70,  capacity: 250, status: "open", length_m: 500, type: "main"     },
      { id: "P2", crowd: 230, capacity: 250, status: "open", length_m: 500, type: "main"     },
      { id: "P3", crowd: 40,  capacity: 200, status: "open", length_m: 400, type: "main"     },
      { id: "P4", crowd: 15,  capacity: 200, status: "open", length_m: 400, type: "suburban" },
    ],
    connectors: {
      P1: ["P2", "P3"],
      P2: ["P1", "P3"],
      P3: ["P1", "P2", "P4"],
      P4: ["P3"],
    },
    trains: [
      { id: "TR005", type: "express",  length_m: 400, passengers: 950,  arrival_eta_min: 8,  status: "scheduled", assigned_platform: null },
      { id: "TR006", type: "suburban", length_m: 180, passengers: 400,  arrival_eta_min: 3,  status: "scheduled", assigned_platform: null },
    ],
  },
  {
    station_id: "CSMT",
    label: "CSMT Mumbai",
    platforms: [
      { id: "P1", crowd: 120, capacity: 300, status: "open", length_m: 600, type: "main"     },
      { id: "P2", crowd: 60,  capacity: 300, status: "open", length_m: 600, type: "main"     },
      { id: "P3", crowd: 285, capacity: 300, status: "open", length_m: 600, type: "main"     },
      { id: "P4", crowd: 90,  capacity: 250, status: "open", length_m: 500, type: "main"     },
      { id: "P5", crowd: 30,  capacity: 200, status: "open", length_m: 400, type: "suburban" },
    ],
    connectors: {
      P1: ["P2", "P4"],
      P2: ["P1", "P3"],
      P3: ["P2", "P4"],
      P4: ["P1", "P3", "P5"],
      P5: ["P4"],
    },
    trains: [
      { id: "TR007", type: "express",  length_m: 380, passengers: 1100, arrival_eta_min: 4,  status: "scheduled", assigned_platform: null },
      { id: "TR008", type: "suburban", length_m: 190, passengers: 600,  arrival_eta_min: 10, status: "scheduled", assigned_platform: null },
    ],
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// API types (mirror route.ts)
// ─────────────────────────────────────────────────────────────────────────────

interface Assignment {
  train_id: string;
  platform_id: string;
  score: number;
  reasons: string[];
  is_fallback: boolean;
}

interface CongestionAlert {
  platform_id: string;
  density: number;
  level: "WARNING" | "CRITICAL";
  crowd: number;
  capacity: number;
  message: string;
}

interface PathRecommendation {
  from_platform: string;
  to_platform: string;
  path: string[];
  max_density_on_path: number;
  hops: number;
}

interface RouteAgentResult {
  station_id: string;
  summary: string;
  assignments: Assignment[];
  congestion_alerts: CongestionAlert[];
  path_recommendations: PathRecommendation[];
  unassigned_trains: string[];
  rule_overrides: string[];
  errors: string[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Helper: crowd density → color
// ─────────────────────────────────────────────────────────────────────────────

function densityColor(crowd: number, capacity: number): string {
  const d = crowd / capacity;
  if (d >= 0.9) return "#EF4444";
  if (d >= 0.7) return "#F59E0B";
  return "#22C55E";
}

function statusBadge(status: Platform["status"]) {
  if (status === "maintenance") return { label: "Maint.", color: "#F59E0B" };
  if (status === "closed")      return { label: "Closed", color: "#EF4444" };
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────────────────────────

function PlatformCrowdBar({ p, index }: { p: Platform; index: number }) {
  const pct   = Math.round((p.crowd / p.capacity) * 100);
  const color = densityColor(p.crowd, p.capacity);
  const badge = statusBadge(p.status);

  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, delay: index * 0.05 }}
      className="flex items-center gap-2"
    >
      <span className="text-[10px] font-bold w-5 flex-shrink-0" style={{ color }}>
        {p.id}
      </span>
      <div className="flex-1 h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
        <motion.div
          className="h-full rounded-full"
          style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: p.status === "open" ? `${pct}%` : "0%" }}
          transition={{ duration: 0.8, delay: 0.2 + index * 0.05, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      {badge ? (
        <span className="text-[9px] font-bold w-12 text-right flex-shrink-0" style={{ color: badge.color }}>
          {badge.label}
        </span>
      ) : (
        <span className="text-[10px] font-semibold w-8 text-right flex-shrink-0 tabular-nums" style={{ color }}>
          {pct}%
        </span>
      )}
    </motion.div>
  );
}

function StationCard({
  station,
  isSelected,
  onClick,
}: {
  station: StationData;
  isSelected: boolean;
  onClick: () => void;
}) {
  const criticalCount = station.platforms.filter(
    (p) => p.status === "open" && p.crowd / p.capacity >= 0.9
  ).length;
  const warningCount = station.platforms.filter(
    (p) => p.status === "open" && p.crowd / p.capacity >= 0.7 && p.crowd / p.capacity < 0.9
  ).length;

  return (
    <motion.button
      onClick={onClick}
      whileTap={{ scale: 0.98 }}
      className={`w-full text-left rounded-2xl border-2 p-4 transition-all duration-200 ${
        isSelected
          ? "border-[#2563EB] bg-[#EFF6FF] shadow-sm"
          : "border-[#E2E8F0] bg-white hover:border-[#2563EB]/40 hover:bg-[#F8FAFC]"
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#2563EB] mb-0.5">
            {station.station_id}
          </p>
          <p className="text-[13px] font-semibold text-[#0F172A] leading-tight">
            {station.label}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          {criticalCount > 0 && (
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#EF4444] border border-[#FECACA]">
              {criticalCount} CRITICAL
            </span>
          )}
          {warningCount > 0 && (
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A]">
              {warningCount} WARN
            </span>
          )}
        </div>
      </div>

      {/* Platform bars */}
      <div className="space-y-1.5">
        {station.platforms.map((p, i) => (
          <PlatformCrowdBar key={p.id} p={p} index={i} />
        ))}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-[#F1F5F9]">
        <span className="text-[10px] text-[#94A3B8]">
          {station.trains.length} train{station.trains.length !== 1 ? "s" : ""} pending
        </span>
        <span className="text-[10px] font-medium" style={{ color: isSelected ? "#2563EB" : "#94A3B8" }}>
          {isSelected ? "Selected ✓" : "Select →"}
        </span>
      </div>
    </motion.button>
  );
}

function AssignmentCard({ a, index }: { a: Assignment; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.07 }}
      className={`rounded-xl border p-3.5 ${
        a.is_fallback
          ? "border-[#FDE68A] bg-[#FFFBEB]"
          : "border-[#BBF7D0] bg-[#F0FDF4]"
      }`}
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-2">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{
              background: a.is_fallback ? "#F59E0B22" : "#22C55E22",
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
              stroke={a.is_fallback ? "#D97706" : "#16A34A"} strokeWidth="2"
              strokeLinecap="round" strokeLinejoin="round"
            >
              <path d="M3 12h18M3 6h18M3 18h18" />
            </svg>
          </div>
          <div>
            <p className="text-[12px] font-bold text-[#0F172A]">{a.train_id}</p>
            <p className="text-[10px] text-[#64748B]">→ Platform {a.platform_id}</p>
          </div>
        </div>
        <div className="text-right flex-shrink-0">
          <p className="text-[11px] font-bold" style={{ color: a.is_fallback ? "#D97706" : "#16A34A" }}>
            {a.is_fallback ? "Fallback" : "Optimal"}
          </p>
          <p className="text-[10px] text-[#94A3B8]">score {a.score.toFixed(1)}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1 mt-1">
        {a.reasons.map((r, i) => (
          <span key={i} className="text-[9px] px-1.5 py-0.5 rounded-md bg-white/70 border border-[#E2E8F0] text-[#475569]">
            {r}
          </span>
        ))}
      </div>
    </motion.div>
  );
}

function AlertCard({ alert, index }: { alert: CongestionAlert; index: number }) {
  const isCritical = alert.level === "CRITICAL";
  const color  = isCritical ? "#EF4444" : "#F59E0B";
  const bg     = isCritical ? "#FEF2F2" : "#FFFBEB";
  const border = isCritical ? "#FECACA" : "#FDE68A";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.07 }}
      className="rounded-xl border p-3.5 flex items-start gap-3"
      style={{ background: bg, borderColor: border }}
    >
      <motion.div
        className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
        style={{ background: color + "22" }}
        animate={isCritical ? { scale: [1, 1.1, 1] } : undefined}
        transition={{ duration: 1.5, repeat: Infinity }}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
          stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
        >
          <path d="M12 9v2m0 4h.01M12 2L2 19h20L12 2z" />
        </svg>
      </motion.div>
      <div className="min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color }}>
            {alert.level}
          </span>
          <span className="text-[10px] font-bold text-[#0F172A]">Platform {alert.platform_id}</span>
          <span className="text-[10px] text-[#94A3B8]">{Math.round(alert.density * 100)}% full</span>
        </div>
        <p className="text-[11px] leading-relaxed" style={{ color }}>{alert.message}</p>
      </div>
    </motion.div>
  );
}

function PathCard({ rec, index }: { rec: PathRecommendation; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.07 }}
      className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-3.5"
    >
      <div className="flex items-center gap-2 mb-2">
        <div className="w-7 h-7 rounded-lg bg-[#0EA5E9]/15 flex items-center justify-center flex-shrink-0">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
            stroke="#0EA5E9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          >
            <path d="M5 12h14M12 5l7 7-7 7" />
          </svg>
        </div>
        <div>
          <p className="text-[11px] font-bold text-[#0F172A]">
            {rec.from_platform} → {rec.to_platform}
          </p>
          <p className="text-[10px] text-[#64748B]">
            {rec.hops} hop{rec.hops !== 1 ? "s" : ""} · max density {Math.round(rec.max_density_on_path * 100)}%
          </p>
        </div>
      </div>
      {/* Path visual */}
      <div className="flex items-center gap-1 flex-wrap">
        {rec.path.map((pid, i) => (
          <span key={i} className="flex items-center gap-1">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-[#BAE6FD] text-[#0369A1]">
              {pid}
            </span>
            {i < rec.path.length - 1 && (
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none"
                stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round"
              >
                <path d="M9 18l6-6-6-6" />
              </svg>
            )}
          </span>
        ))}
      </div>
    </motion.div>
  );
}

function LoadingState() {
  return (
    <div className="flex flex-col items-center justify-center py-14 gap-4">
      <div className="relative w-12 h-12">
        <motion.div
          className="absolute inset-0 rounded-full border-2 border-[#0EA5E9]/20"
          animate={{ scale: [1, 1.12, 1] }}
          transition={{ duration: 2, repeat: Infinity }}
        />
        <motion.div
          className="absolute inset-0 rounded-full border-2 border-[#0EA5E9] border-t-transparent"
          animate={{ rotate: 360 }}
          transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
        />
      </div>
      <div className="text-center">
        <p className="text-[13px] font-semibold text-[#0F172A] mb-1">Route Agent Analysing</p>
        <div className="flex justify-center gap-1.5">
          {["Scoring", "Ranking", "Routing"].map((s, i) => (
            <motion.span
              key={s}
              className="text-[10px] text-[#94A3B8] font-mono"
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.25 }}
            >
              {s}
            </motion.span>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main section
// ─────────────────────────────────────────────────────────────────────────────

export default function RouteAgentSection() {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [result,      setResult]      = useState<RouteAgentResult | null>(null);
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState<string | null>(null);
  const [ran,         setRan]         = useState(false);

  const sectionRef = useRef<HTMLDivElement>(null);
  const inView     = useInView(sectionRef, { once: true, margin: "-100px" });

  const selectedStation = CROWD_AGENT_DATA[selectedIdx];

  const handleRun = async () => {
    if (loading) return;
    setLoading(true);
    setResult(null);
    setError(null);

    try {
      const payload = {
        station_id:  selectedStation.station_id,
        platforms:   selectedStation.platforms,
        connectors:  selectedStation.connectors,
        trains:      selectedStation.trains,
      };

      const res = await fetch("/api/agents/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();

      if (!json.success || !json.data) {
        setError(json.error?.message ?? "Route Agent failed");
        return;
      }
      setResult(json.data as RouteAgentResult);
      setRan(true);
    } catch {
      setError("Failed to connect to the Route Agent.");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setResult(null);
    setError(null);
    setRan(false);
  };

  return (
    <section
      id="route-agent"
      className="bg-[#F8FAFC] border-t border-[#E2E8F0] py-20"
      ref={sectionRef}
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-6">

        {/* ── Header ── */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#0EA5E9] mb-3">
              Crowd Agent → Route Agent
            </p>
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-[#0F172A] mb-3">
              Route Optimisation Engine
            </h2>
            <p className="text-[15px] text-[#64748B] max-w-lg leading-relaxed">
              Live crowd density from the Crowd Agent feeds directly into the Route
              Agent — which assigns platforms, detects congestion, and recommends
              passenger dispersal paths in real time.
            </p>
          </div>

          {/* Crowd Agent feed badge */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.4, delay: 0.15 }}
            className="flex items-center gap-2.5 px-4 py-3 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] flex-shrink-0"
          >
            <motion.div
              className="w-2 h-2 rounded-full bg-[#0EA5E9]"
              animate={{ scale: [1, 1.4, 1], opacity: [1, 0.6, 1] }}
              transition={{ duration: 1.8, repeat: Infinity }}
            />
            <span className="text-[11px] font-semibold text-[#0369A1]">
              Crowd Agent data feed active
            </span>
          </motion.div>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">

          {/* ── Left: Station selector + crowd data ── */}
          <motion.div
            initial={{ opacity: 0, x: -14 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-2 flex flex-col gap-4"
          >
            {/* Section label */}
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8]">
                Crowd Agent Output
              </p>
              <span className="text-[9px] font-semibold text-[#22C55E] flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
                Live feed
              </span>
            </div>

            {/* Station cards */}
            {CROWD_AGENT_DATA.map((station, i) => (
              <motion.div
                key={station.station_id}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
              >
                <StationCard
                  station={station}
                  isSelected={selectedIdx === i}
                  onClick={() => { setSelectedIdx(i); handleReset(); }}
                />
              </motion.div>
            ))}

            {/* Run button */}
            <motion.button
              onClick={handleRun}
              disabled={loading}
              whileTap={{ scale: 0.97 }}
              className="relative h-12 w-full rounded-xl bg-[#0EA5E9] text-white text-[14px] font-semibold flex items-center justify-center gap-2 overflow-hidden hover:bg-[#0284C7] active:bg-[#0369A1] transition-colors disabled:opacity-60 disabled:cursor-not-allowed mt-1"
            >
              <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full hover:translate-x-full transition-transform duration-700 pointer-events-none" />
              {loading ? (
                <>
                  <motion.span
                    animate={{ rotate: 360 }}
                    transition={{ duration: 0.9, repeat: Infinity, ease: "linear" }}
                    className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full"
                  />
                  Running…
                </>
              ) : (
                <>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7" />
                  </svg>
                  Run Route Agent
                </>
              )}
            </motion.button>
          </motion.div>

          {/* ── Right: Results panel ── */}
          <motion.div
            initial={{ opacity: 0, x: 14 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.08 }}
            className="lg:col-span-3 rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden"
          >
            {/* Panel chrome */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC]">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full" style={{ background: loading ? "#0EA5E9" : ran && result ? "#22C55E" : "#E2E8F0" }} />
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">
                  Route Agent Output
                </p>
              </div>
              <AnimatePresence>
                {ran && !loading && result && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex items-center gap-2"
                  >
                    <span className="text-[10px] text-[#22C55E] font-semibold flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" /> Completed
                    </span>
                    <button
                      onClick={handleReset}
                      className="text-[10px] text-[#94A3B8] hover:text-[#0EA5E9] transition-colors font-medium ml-1"
                    >
                      Reset
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="p-5">
              <AnimatePresence mode="wait">

                {/* Loading */}
                {loading && (
                  <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <LoadingState />
                  </motion.div>
                )}

                {/* Error */}
                {!loading && error && (
                  <motion.div
                    key="error"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex items-start gap-3 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA]"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0 mt-0.5">
                      <path d="M12 9v2m0 4h.01M12 2L2 19h20L12 2z" />
                    </svg>
                    <p className="text-[13px] text-[#991B1B] font-medium">{error}</p>
                  </motion.div>
                )}

                {/* Empty state */}
                {!loading && !error && !result && (
                  <motion.div
                    key="empty"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col items-center justify-center py-14 gap-3"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-[#F0F9FF] border border-[#BAE6FD] flex items-center justify-center">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0EA5E9" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3 12h18M3 6h18M3 18h18" />
                      </svg>
                    </div>
                    <p className="text-[13px] text-[#94A3B8] text-center max-w-xs leading-relaxed">
                      Select a station and run the Route Agent to see platform assignments and congestion alerts.
                    </p>
                  </motion.div>
                )}

                {/* Results */}
                {!loading && !error && result && (
                  <motion.div
                    key="result"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4 }}
                    className="space-y-5"
                  >
                    {/* Summary banner */}
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-4 py-3"
                    >
                      <p className="text-[11px] font-bold uppercase tracking-widest text-[#0369A1] mb-1">Summary</p>
                      <p className="text-[12px] text-[#0F172A] leading-relaxed">{result.summary}</p>
                    </motion.div>

                    {/* Stats row */}
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { label: "Assigned",   value: result.assignments.length,       color: "#22C55E" },
                        { label: "Alerts",     value: result.congestion_alerts.length, color: result.congestion_alerts.some(a => a.level === "CRITICAL") ? "#EF4444" : "#F59E0B" },
                        { label: "Unassigned", value: result.unassigned_trains.length, color: result.unassigned_trains.length > 0 ? "#EF4444" : "#22C55E" },
                      ].map((stat, i) => (
                        <motion.div
                          key={stat.label}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.08 }}
                          className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-center"
                        >
                          <p className="text-[9px] font-bold uppercase tracking-widest text-[#94A3B8] mb-1">{stat.label}</p>
                          <p className="text-[26px] font-bold leading-none" style={{ color: stat.color }}>{stat.value}</p>
                        </motion.div>
                      ))}
                    </div>

                    {/* Congestion alerts */}
                    {result.congestion_alerts.length > 0 && (
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-2">
                          Congestion Alerts
                        </p>
                        <div className="space-y-2">
                          {result.congestion_alerts.map((alert, i) => (
                            <AlertCard key={alert.platform_id} alert={alert} index={i} />
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Platform assignments */}
                    {result.assignments.length > 0 && (
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-2">
                          Platform Assignments
                        </p>
                        <div className="space-y-2">
                          {result.assignments.map((a, i) => (
                            <AssignmentCard key={a.train_id} a={a} index={i} />
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Path recommendations */}
                    {result.path_recommendations.length > 0 && (
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-2">
                          Passenger Routing Paths
                        </p>
                        <div className="space-y-2">
                          {result.path_recommendations.map((rec, i) => (
                            <PathCard key={`${rec.from_platform}-${rec.to_platform}`} rec={rec} index={i} />
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Unassigned trains */}
                    {result.unassigned_trains.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3"
                      >
                        <p className="text-[10px] font-bold uppercase tracking-widest text-[#EF4444] mb-1">
                          Unassigned Trains
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {result.unassigned_trains.map((tid) => (
                            <span key={tid} className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white border border-[#FECACA] text-[#991B1B]">
                              {tid}
                            </span>
                          ))}
                        </div>
                      </motion.div>
                    )}

                    {/* Rule overrides (collapsible) */}
                    {result.rule_overrides.length > 0 && (
                      <details className="group">
                        <summary className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] cursor-pointer list-none flex items-center gap-1.5 hover:text-[#64748B] transition-colors">
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="group-open:rotate-90 transition-transform">
                            <path d="M9 18l6-6-6-6" />
                          </svg>
                          {result.rule_overrides.length} Rule Override{result.rule_overrides.length > 1 ? "s" : ""} Applied
                        </summary>
                        <div className="mt-2 flex flex-wrap gap-1.5 pl-4">
                          {result.rule_overrides.map((r, i) => (
                            <span key={i} className="text-[9px] font-mono px-2 py-0.5 rounded-md bg-[#F1F5F9] border border-[#E2E8F0] text-[#64748B]">
                              {r}
                            </span>
                          ))}
                        </div>
                      </details>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
