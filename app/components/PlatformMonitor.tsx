"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { CrowdRiskLevel } from "@/agents/crowd/types";
import { analyzeCrowd } from "@/agents/crowd/service";
import type { CrowdAnalysisResult } from "@/agents/crowd/types";

// ─── Station list (easily extend by adding entries here) ─────────────────────

export const MONITOR_STATIONS = [
  "Kalyan", "Thane", "Nerul", "Panvel", "Dadar", "Dombivli",
  "Thakurli", "CSMT", "Vashi", "Airoli", "Digha Gaon", "Juinagar",
  "Matunga", "Ghatkopar", "Diva", "Mumbra", "Sion", "Andheri",
  "Goregaon", "Byculla", "Mulund", "Kanjurmarg",
] as const;

export type MonitorStation = (typeof MONITOR_STATIONS)[number];

// ─── Deterministic seeded generation ─────────────────────────────────────────

function seededRand(seed: number, min: number, max: number): number {
  // LCG-style deterministic pseudo-random
  const s = Math.abs(Math.sin(seed) * 10000);
  const frac = s - Math.floor(s);
  return Math.round(min + frac * (max - min));
}

export interface GeneratedPlatformData {
  platformName: string;
  capacity: number;
  currentCrowd: number;
  incomingPassengers: number;
  delayedTrains: number;
  crowdDensity: number;
  congestionLevel: CrowdRiskLevel;
}

export function generatePlatformData(
  station: string,
  platform: number
): GeneratedPlatformData {
  const stationSeed = station
    .split("")
    .reduce((a, c) => a + c.charCodeAt(0), 0);
  const seed = stationSeed + platform * 100;

  const capacity        = seededRand(seed,          800,  2000);
  const currentCrowd    = seededRand(seed + 1,      Math.round(capacity * 0.1), capacity);
  const incomingPassengers = seededRand(seed + 2,   20,   500);
  const delayedTrains   = seededRand(seed + 3,      0,    5);

  const crowdDensity = Math.round((currentCrowd / capacity) * 100);
  const congestionLevel: CrowdRiskLevel =
    crowdDensity < 40 ? "LOW"
    : crowdDensity < 70 ? "MODERATE"
    : crowdDensity < 90 ? "HIGH"
    : "CRITICAL";

  return {
    platformName: `${station} — Platform ${platform}`,
    capacity,
    currentCrowd,
    incomingPassengers,
    delayedTrains,
    crowdDensity,
    congestionLevel,
  };
}

// ─── Theme ────────────────────────────────────────────────────────────────────

const RISK_COLORS: Record<CrowdRiskLevel, { text: string; bg: string; border: string; badge: string; label: string }> = {
  LOW:      { text: "#22C55E", bg: "#F0FDF4", border: "#BBF7D0", badge: "#22C55E18", label: "Low"         },
  MODERATE: { text: "#F59E0B", bg: "#FFFBEB", border: "#FDE68A", badge: "#F59E0B18", label: "Moderate"    },
  HIGH:     { text: "#EF4444", bg: "#FEF2F2", border: "#FECACA", badge: "#EF444418", label: "High"        },
  CRITICAL: { text: "#9F1239", bg: "#FFF1F2", border: "#FECDD3", badge: "#9F123918", label: "Critical"    },
};

const SEVERITY_COLORS: Record<string, string> = {
  INFO: "#22C55E", WARNING: "#F59E0B", HIGH: "#EF4444", CRITICAL: "#9F1239",
};

// ─── Reusable sub-components ──────────────────────────────────────────────────

/** Station dropdown */
export function StationSelector({
  value, onChange,
}: {
  value: string;
  onChange: (s: string) => void;
}) {
  return (
    <div>
      <label className="block text-[11px] font-semibold text-[#475569] uppercase tracking-wide mb-1.5">
        Select Station
      </label>
      <div className="relative">
        <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3V7z"/>
          </svg>
        </div>
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full h-11 pl-9 pr-8 rounded-xl border border-[#E2E8F0] text-[13px] font-medium text-[#0F172A] bg-white focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]/20 transition-all appearance-none cursor-pointer hover:border-[#CBD5E1]"
        >
          {MONITOR_STATIONS.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 9l6 6 6-6"/>
          </svg>
        </div>
      </div>
    </div>
  );
}

/** Platform 1–5 selector buttons */
export function PlatformSelector({
  selected, onChange, station,
}: {
  selected: number | null;
  onChange: (p: number) => void;
  station: string;
}) {
  return (
    <div>
      <label className="block text-[11px] font-semibold text-[#475569] uppercase tracking-wide mb-2">
        Select Platform
      </label>
      <div className="flex items-center gap-2 flex-wrap">
        {[1, 2, 3, 4, 5].map((p) => {
          const data = generatePlatformData(station, p);
          const rs = RISK_COLORS[data.congestionLevel];
          const isSelected = selected === p;
          return (
            <motion.button
              key={p}
              onClick={() => onChange(p)}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.97 }}
              transition={{ type: "spring", stiffness: 400, damping: 25 }}
              className="relative flex flex-col items-center gap-1 w-[72px] py-3 rounded-2xl border-2 transition-all"
              style={{
                borderColor: isSelected ? rs.text : "#E2E8F0",
                background:  isSelected ? rs.bg   : "white",
              }}
            >
              {/* Congestion dot */}
              <div
                className="w-2 h-2 rounded-full"
                style={{ background: rs.text }}
              />
              <span
                className="text-[22px] font-black leading-none"
                style={{ color: isSelected ? rs.text : "#0F172A" }}
              >
                {p}
              </span>
              <span
                className="text-[8px] font-bold uppercase tracking-wider"
                style={{ color: isSelected ? rs.text : "#94A3B8" }}
              >
                {rs.label}
              </span>
              {isSelected && (
                <motion.div
                  layoutId="platform-selected"
                  className="absolute inset-0 rounded-2xl border-2"
                  style={{ borderColor: rs.text }}
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                />
              )}
            </motion.button>
          );
        })}
      </div>
      <p className="text-[10px] text-[#94A3B8] mt-2">
        Dot colour shows crowd level preview — click to analyse
      </p>
    </div>
  );
}

/** Congestion level badge */
export function CongestionBadge({ level }: { level: CrowdRiskLevel }) {
  const rs = RISK_COLORS[level];
  const icons: Record<CrowdRiskLevel, string> = {
    LOW:      "M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
    MODERATE: "M12 9v2m0 4h.01M12 2L2 19h20L12 2z",
    HIGH:     "M12 9v2m0 4h.01M12 2L2 19h20L12 2z",
    CRITICAL: "M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01",
  };
  return (
    <span
      className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full"
      style={{ color: rs.text, background: rs.badge }}
    >
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke={rs.text} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d={icons[level]} />
      </svg>
      {rs.label}
    </span>
  );
}

/** Single generated-data metric card */
export function CrowdMetricsCard({
  label, value, sub, color, icon,
}: {
  label: string;
  value: string;
  sub?: string;
  color: string;
  icon: string;
}) {
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 hover:shadow-sm transition-shadow">
      <div className="flex items-start justify-between mb-2">
        <p className="text-[9px] font-bold uppercase tracking-wider text-[#94A3B8]">{label}</p>
        <div className="w-6 h-6 rounded-lg flex items-center justify-center" style={{ background: color + "18" }}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d={icon} />
          </svg>
        </div>
      </div>
      <p className="text-[22px] font-bold leading-none" style={{ color }}>{value}</p>
      {sub && <p className="text-[10px] text-[#94A3B8] mt-1">{sub}</p>}
    </div>
  );
}

// ─── Circular occupancy gauge ─────────────────────────────────────────────────

function OccupancyGauge({ percent, risk }: { percent: number; risk: CrowdRiskLevel }) {
  const r = 44, circ = 2 * Math.PI * r;
  const offset = circ - (Math.min(percent, 100) / 100) * circ;
  const color = RISK_COLORS[risk].text;
  return (
    <div className="relative flex items-center justify-center w-28 h-28 mx-auto">
      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="#E2E8F0" strokeWidth="8" />
        <motion.circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round"
          strokeDasharray={circ} initial={{ strokeDashoffset: circ }} animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[20px] font-bold leading-none" style={{ color }}>{percent}%</span>
        <span className="text-[9px] text-[#94A3B8] mt-0.5 font-medium uppercase tracking-wide">Occupied</span>
      </div>
    </div>
  );
}

// ─── Prediction chart ─────────────────────────────────────────────────────────

function PredictionChart({ current, min15, min30, min60, capacity }: {
  current: number; min15: number; min30: number; min60: number; capacity: number;
}) {
  const pts = [
    { label: "Now",   value: current },
    { label: "T+15m", value: min15   },
    { label: "T+30m", value: min30   },
    { label: "T+60m", value: min60   },
  ];
  const maxVal = Math.max(capacity * 1.1, ...pts.map((p) => p.value));
  const W = 280, H = 80, pad = { l: 10, r: 10, t: 12, b: 24 };
  const cW = W - pad.l - pad.r, cH = H - pad.t - pad.b;
  const toX = (i: number) => pad.l + (i / (pts.length - 1)) * cW;
  const toY = (v: number) => pad.t + cH - (v / maxVal) * cH;
  const pathD = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${toX(i)} ${toY(p.value)}`).join(" ");
  const areaD = `${pathD} L ${toX(pts.length - 1)} ${H - pad.b} L ${toX(0)} ${H - pad.b} Z`;
  const capY = toY(capacity);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      <line x1={pad.l} y1={capY} x2={W - pad.r} y2={capY} stroke="#EF4444" strokeWidth="1" strokeDasharray="4 3" opacity="0.5" />
      <text x={W - pad.r - 2} y={capY - 3} fontSize="7" fill="#EF4444" textAnchor="end" opacity="0.7">Capacity</text>
      <path d={areaD} fill="#2563EB" opacity="0.07" />
      <motion.path d={pathD} fill="none" stroke="#2563EB" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }} />
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={toX(i)} cy={toY(p.value)} r="3" fill="#2563EB" />
          <text x={toX(i)} y={H - pad.b + 12} fontSize="7.5" fill="#94A3B8" textAnchor="middle">{p.label}</text>
          <text x={toX(i)} y={toY(p.value) - 6} fontSize="7.5" fill="#2563EB" textAnchor="middle" fontWeight="600">{p.value}</text>
        </g>
      ))}
    </svg>
  );
}

// ─── Workflow visualisation ───────────────────────────────────────────────────

function WorkflowViz() {
  const steps = [
    { id: "observe",   label: "Observe",   desc: "Read sensor data",           color: "#2563EB", icon: "M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" },
    { id: "analyze",   label: "Analyze",   desc: "Compute density",            color: "#8B5CF6", icon: "M9 19v-6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2zm0 0V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v10m-6 0a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2m0 0V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z" },
    { id: "predict",   label: "Predict",   desc: "Forecast T+15/30/60",        color: "#0EA5E9", icon: "M22 12h-4l-3 9L9 3l-3 9H2" },
    { id: "decide",    label: "Decide",    desc: "Classify risk level",        color: "#F59E0B", icon: "M12 22V8M5 12l7-7 7 7" },
    { id: "recommend", label: "Recommend", desc: "Generate action plan",       color: "#22C55E", icon: "M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" },
  ];
  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
      {steps.map((step, i) => (
        <div key={step.id} className="flex sm:flex-col items-center gap-2 sm:gap-0 flex-1 min-w-0">
          <div className="flex items-center gap-2 sm:flex-col sm:gap-1 w-full sm:w-auto">
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: i * 0.1, type: "spring", stiffness: 300, damping: 22 }}
              className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ background: step.color + "18", border: `1.5px solid ${step.color}40` }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={step.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d={step.icon} />
              </svg>
            </motion.div>
            {i < steps.length - 1 && (
              <div className="hidden sm:block h-px flex-1" style={{ background: step.color + "40", minWidth: "1rem" }} />
            )}
          </div>
          <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 + 0.08 }}
            className="sm:text-center min-w-0">
            <p className="text-[11px] font-bold" style={{ color: step.color }}>{step.label}</p>
            <p className="text-[9px] text-[#94A3B8] leading-snug hidden sm:block mt-0.5 max-w-[80px] sm:mx-auto">{step.desc}</p>
          </motion.div>
        </div>
      ))}
    </div>
  );
}

// ─── Main PlatformMonitor component ──────────────────────────────────────────

export default function PlatformMonitor() {
  const [station, setStation]         = useState<string>("Thane");
  const [selectedPlatform, setSelectedPlatform] = useState<number | null>(null);
  const [loading, setLoading]         = useState(false);
  const [result, setResult]           = useState<CrowdAnalysisResult | null>(null);
  const [genData, setGenData]         = useState<GeneratedPlatformData | null>(null);

  // When platform is clicked, simulate a 1-second loading delay then generate data
  const handlePlatformSelect = useCallback((platform: number) => {
    setSelectedPlatform(platform);
    setLoading(true);
    setResult(null);
    setGenData(null);

    setTimeout(() => {
      const data = generatePlatformData(station, platform);
      setGenData(data);

      // Feed into the existing analyzeCrowd engine for predictions/alerts/recommendations
      const analysis = analyzeCrowd({
        platform:           data.platformName,
        capacity:           data.capacity,
        currentCrowd:       data.currentCrowd,
        incomingPassengers: data.incomingPassengers,
        delayedTrains:      data.delayedTrains,
      });
      setResult(analysis);
      setLoading(false);
    }, 1000);
  }, [station]);

  // Reset platform selection when station changes
  const handleStationChange = useCallback((s: string) => {
    setStation(s);
    setSelectedPlatform(null);
    setResult(null);
    setGenData(null);
  }, []);

  const risk = result?.riskLevel ?? "LOW";
  const rs   = RISK_COLORS[risk];

  return (
    <div className="space-y-5">

      {/* ── Selection panel ─────────────────────────────────────────────── */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
        className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-5">

        <div>
          <h2 className="text-[15px] font-semibold text-[#0F172A]">Platform Monitor</h2>
          <p className="text-[12px] text-[#64748B] mt-0.5">
            Select a station then tap a platform to instantly generate crowd metrics
          </p>
        </div>

        {/* Station selector */}
        <StationSelector value={station} onChange={handleStationChange} />

        {/* Platform selector */}
        <PlatformSelector
          selected={selectedPlatform}
          onChange={handlePlatformSelect}
          station={station}
        />
      </motion.div>

      {/* ── Loading animation ────────────────────────────────────────────── */}
      <AnimatePresence>
        {loading && (
          <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="rounded-2xl border border-[#E2E8F0] bg-white p-8 flex flex-col items-center gap-4">
            <div className="relative w-16 h-16">
              {[0, 1, 2].map((i) => (
                <motion.div key={i}
                  className="absolute inset-0 rounded-full border-2 border-[#2563EB]"
                  animate={{ scale: [1, 1.8, 1.8], opacity: [0.6, 0, 0] }}
                  transition={{ duration: 1.4, delay: i * 0.46, repeat: Infinity, ease: "easeOut" }}
                />
              ))}
              <div className="absolute inset-0 flex items-center justify-center">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 7a4 4 0 1 1 8 0 4 4 0 0 1-8 0M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </div>
            </div>
            <div className="text-center">
              <p className="text-[13px] font-semibold text-[#0F172A]">
                Analysing {station} — Platform {selectedPlatform}
              </p>
              <p className="text-[11px] text-[#94A3B8] mt-1">
                Observe → Analyze → Predict → Decide → Recommend
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {[0, 1, 2, 3, 4].map((i) => (
                <motion.div key={i}
                  animate={{ scale: [1, 1.5, 1], opacity: [0.3, 1, 0.3] }}
                  transition={{ duration: 1.0, delay: i * 0.14, repeat: Infinity }}
                  className="w-2 h-2 rounded-full bg-[#2563EB]"
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Results ─────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {result && genData && !loading && (
          <motion.div key={`${station}-${selectedPlatform}`}
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.45 }}
            className="space-y-4">

            {/* ── Risk / status banner ── */}
            <div className="rounded-2xl border-2 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              style={{ background: rs.bg, borderColor: rs.border }}>
              <div className="flex items-center gap-4">
                {/* Platform number badge */}
                <div className="w-16 h-16 rounded-2xl flex flex-col items-center justify-center flex-shrink-0"
                  style={{ background: rs.text + "18", border: `2px solid ${rs.border}` }}>
                  <span className="text-[8px] font-bold uppercase tracking-widest" style={{ color: rs.text }}>Pltfrm</span>
                  <span className="text-[28px] font-black leading-none" style={{ color: rs.text }}>{selectedPlatform}</span>
                </div>
                <div>
                  <p className="text-[14px] font-bold text-[#0F172A]">{station}</p>
                  <p className="text-[12px] text-[#64748B]">
                    {genData.currentCrowd.toLocaleString()} passengers · capacity {genData.capacity.toLocaleString()}
                  </p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <CongestionBadge level={risk} />
                    {genData.delayedTrains > 0 && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#D97706]">
                        {genData.delayedTrains} train{genData.delayedTrains > 1 ? "s" : ""} delayed
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {/* Refresh button */}
              <button
                onClick={() => selectedPlatform && handlePlatformSelect(selectedPlatform)}
                className="self-start sm:self-auto inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-[11px] font-medium transition-all"
                style={{ borderColor: rs.border, color: rs.text, background: rs.text + "10" }}
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
                </svg>
                Refresh
              </button>
            </div>

            {/* ── Generated data cards ── */}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-3">Generated Metrics</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <CrowdMetricsCard label="Current Crowd"    value={genData.currentCrowd.toLocaleString()}    color="#2563EB"    icon="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 7a4 4 0 1 1 8 0 4 4 0 0 1-8 0M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                <CrowdMetricsCard label="Capacity"         value={genData.capacity.toLocaleString()}         color="#8B5CF6"    icon="M4 5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5zM4 13a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-6zM16 13a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1v-6z" />
                <CrowdMetricsCard label="Crowd Density"    value={`${genData.crowdDensity}%`}                color={rs.text}    icon="M9 19v-6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2zm0 0V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v10m-6 0a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2m0 0V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z" />
                <CrowdMetricsCard label="Incoming Pass."   value={genData.incomingPassengers.toLocaleString()} color="#0EA5E9" icon="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                <CrowdMetricsCard label="Delayed Trains"   value={genData.delayedTrains.toString()}           color="#F59E0B"    icon="M13 10V3L4 14h7v7l9-11h-7z" />
                <CrowdMetricsCard label="Active Alerts"    value={result.alerts.length.toString()}            color="#EF4444"    icon="M15 17h5l-1.405-1.405A2.032 2.032 0 0 1 18 14.158V11a6.002 6.002 0 0 0-4-5.659V5a2 2 0 1 0-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 1 1-6 0v-1m6 0H9" />
              </div>
            </div>

            {/* ── Occupancy gauge + prediction chart ── */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col items-center">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-4 self-start">Occupancy Status</p>
                <OccupancyGauge percent={genData.crowdDensity} risk={risk} />
                <div className="mt-4 flex items-center gap-2">
                  <CongestionBadge level={risk} />
                </div>
                {/* Legend */}
                <div className="flex items-center gap-3 mt-3 flex-wrap justify-center">
                  {(["LOW", "MODERATE", "HIGH", "CRITICAL"] as CrowdRiskLevel[]).map((r) => (
                    <div key={r} className="flex items-center gap-1">
                      <div className="w-2 h-2 rounded-full" style={{ background: RISK_COLORS[r].text }} />
                      <span className="text-[9px] text-[#94A3B8] font-medium">{RISK_COLORS[r].label}</span>
                    </div>
                  ))}
                </div>
              </motion.div>

              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-1">Crowd Prediction</p>
                <p className="text-[11px] text-[#64748B] mb-4">Forecast at T+15, T+30, T+60 min</p>
                <PredictionChart
                  current={result.passengerCount}
                  min15={result.prediction.min15}
                  min30={result.prediction.min30}
                  min60={result.prediction.min60}
                  capacity={result.capacity}
                />
                <div className="grid grid-cols-3 gap-2 mt-3">
                  {[
                    { label: "T+15 min", value: result.prediction.min15 },
                    { label: "T+30 min", value: result.prediction.min30 },
                    { label: "T+60 min", value: result.prediction.min60 },
                  ].map((p) => {
                    const pct = Math.round((p.value / result.capacity) * 100);
                    const pRisk: CrowdRiskLevel = pct <= 40 ? "LOW" : pct <= 70 ? "MODERATE" : pct <= 90 ? "HIGH" : "CRITICAL";
                    return (
                      <div key={p.label} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-center">
                        <p className="text-[9px] text-[#94A3B8] font-medium mb-1">{p.label}</p>
                        <p className="text-[16px] font-bold text-[#2563EB] leading-none">{p.value}</p>
                        <p className="text-[9px] mt-0.5 font-semibold" style={{ color: RISK_COLORS[pRisk].text }}>{pct}%</p>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            </div>

            {/* ── Alerts + Recommendations ── */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Alerts */}
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-4">Active Alerts</p>
                {result.alerts.length === 0
                  ? <p className="text-[12px] text-[#94A3B8]">No active alerts — platform is clear.</p>
                  : (
                    <div className="space-y-2.5">
                      {result.alerts.map((alert, i) => {
                        const color = SEVERITY_COLORS[alert.severity] ?? "#94A3B8";
                        return (
                          <motion.div key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.08 }}
                            className="flex items-start gap-3 p-3 rounded-xl border"
                            style={{ borderColor: color + "30", background: color + "08" }}>
                            <div className="w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5" style={{ background: color + "20" }}>
                              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 9v2m0 4h.01M12 2L2 19h20L12 2z" />
                              </svg>
                            </div>
                            <div className="flex-1 min-w-0">
                              <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md inline-block mb-0.5"
                                style={{ color, background: color + "18" }}>{alert.severity}</span>
                              <p className="text-[12px] text-[#475569] leading-snug">{alert.message}</p>
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  )}
              </motion.div>

              {/* Recommendations */}
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.37 }}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-4">Recommendations</p>
                <div className="space-y-2.5">
                  {result.recommendations.map((rec, i) => (
                    <motion.div key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.07 }}
                      className="flex items-start gap-2.5">
                      <div className="w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 mt-0.5 text-white text-[9px] font-bold"
                        style={{ background: rs.text }}>{i + 1}</div>
                      <p className="text-[12px] text-[#475569] leading-snug pt-0.5">{rec}</p>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            </div>

            {/* ── Agent workflow ── */}
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.44 }}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-5">Agent Workflow</p>
              <WorkflowViz />
            </motion.div>

          </motion.div>
        )}
      </AnimatePresence>

      {/* Empty state — no platform selected yet */}
      <AnimatePresence>
        {!selectedPlatform && !loading && (
          <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="rounded-2xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-10 flex flex-col items-center gap-3 text-center">
            <div className="w-12 h-12 rounded-2xl bg-white border border-[#E2E8F0] flex items-center justify-center shadow-sm">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5zM4 13a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-6zM16 13a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1v-6z" />
              </svg>
            </div>
            <p className="text-[14px] font-semibold text-[#0F172A]">Select a platform above</p>
            <p className="text-[12px] text-[#94A3B8] max-w-xs">
              Choose a station and click any platform button to instantly generate crowd metrics and predictions.
            </p>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
