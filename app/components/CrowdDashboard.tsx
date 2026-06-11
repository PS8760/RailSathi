"use client";

import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { CrowdAnalysisResult, CrowdRiskLevel } from "@/agents/crowd/types";
import type { PassengerSearchResult, PlatformOption } from "@/agents/crowd/passenger-service";
import { STATIONS, getDestinations } from "@/agents/crowd/station-data";
import PlatformMonitor from "./PlatformMonitor";

// ─── Theme helpers ────────────────────────────────────────────────────────────

const RISK_COLORS: Record<CrowdRiskLevel, { text: string; bg: string; border: string; badge: string }> = {
  LOW:      { text: "#22C55E", bg: "#F0FDF4", border: "#BBF7D0", badge: "#22C55E18" },
  MODERATE: { text: "#F59E0B", bg: "#FFFBEB", border: "#FDE68A", badge: "#F59E0B18" },
  HIGH:     { text: "#EF4444", bg: "#FEF2F2", border: "#FECACA", badge: "#EF444418" },
  CRITICAL: { text: "#9F1239", bg: "#FFF1F2", border: "#FECDD3", badge: "#9F123918" },
};

const SEVERITY_COLORS: Record<string, string> = {
  INFO: "#22C55E", WARNING: "#F59E0B", HIGH: "#EF4444", CRITICAL: "#9F1239",
};

const TRAIN_TYPE_COLORS: Record<string, { text: string; bg: string }> = {
  "Slow Local": { text: "#64748B", bg: "#F1F5F9" },
  "Fast Local": { text: "#2563EB", bg: "#EFF6FF" },
  "AC Local":   { text: "#8B5CF6", bg: "#F5F3FF" },
  "Express":    { text: "#D97706", bg: "#FEF3C7" },
};

// ─── Shared sub-components ────────────────────────────────────────────────────

function CrowdBar({ percent, risk }: { percent: number; risk: CrowdRiskLevel }) {
  const color = RISK_COLORS[risk].text;
  return (
    <div className="w-full h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
      <motion.div
        className="h-full rounded-full"
        style={{ background: color }}
        initial={{ width: 0 }}
        animate={{ width: `${Math.min(percent, 100)}%` }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
      />
    </div>
  );
}

function TrainTypeBadge({ type }: { type: string }) {
  const colors = TRAIN_TYPE_COLORS[type] ?? { text: "#64748B", bg: "#F1F5F9" };
  return (
    <span
      className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md"
      style={{ color: colors.text, background: colors.bg }}
    >
      {type}
    </span>
  );
}

function WorkflowViz({ steps }: { steps: { id: string; label: string; description: string }[] }) {
  const STEP_COLORS = ["#2563EB", "#8B5CF6", "#0EA5E9", "#F59E0B", "#22C55E"];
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
              style={{ background: STEP_COLORS[i] + "18", border: `1.5px solid ${STEP_COLORS[i]}40` }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={STEP_COLORS[i]} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {step.id === "observe"   && <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" />}
                {step.id === "analyze"   && <path d="M9 19v-6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2zm0 0V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v10m-6 0a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2m0 0V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z" />}
                {step.id === "predict"   && <path d="M22 12h-4l-3 9L9 3l-3 9H2" />}
                {step.id === "decide"    && <path d="M12 22V8M5 12l7-7 7 7" />}
                {step.id === "recommend" && <path d="M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" />}
              </svg>
            </motion.div>
            {i < steps.length - 1 && (
              <div className="hidden sm:block h-px flex-1" style={{ background: STEP_COLORS[i] + "40", minWidth: "1rem" }} />
            )}
          </div>
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 + 0.08 }}
            className="sm:text-center min-w-0"
          >
            <p className="text-[11px] font-bold" style={{ color: STEP_COLORS[i] }}>{step.label}</p>
            <p className="text-[9px] text-[#94A3B8] leading-snug hidden sm:block mt-0.5 max-w-[80px] sm:mx-auto">{step.description}</p>
          </motion.div>
        </div>
      ))}
    </div>
  );
}

// ─── OccupancyGauge ───────────────────────────────────────────────────────────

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

// ─── PredictionChart ──────────────────────────────────────────────────────────

function PredictionChart({ current, min15, min30, min60, capacity }: {
  current: number; min15: number; min30: number; min60: number; capacity: number;
}) {
  const pts = [{ label: "Now", value: current }, { label: "T+15m", value: min15 }, { label: "T+30m", value: min30 }, { label: "T+60m", value: min60 }];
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

// ─── Tab 1: Passenger Assistant ───────────────────────────────────────────────

function PassengerAssistant() {
  const [from, setFrom] = useState<string>(STATIONS[0]);
  const [to,   setTo]   = useState<string>("");
  const [result, setResult] = useState<PassengerSearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  // Valid destinations for selected source — derived from config, no hardcoding
  const destinations = useMemo(() => getDestinations(from), [from]);

  // Auto-select first destination when source changes
  useEffect(() => {
    setTo(destinations[0] ?? "");
    setResult(null);
    setError(null);
  }, [destinations]);

  const handleFromChange = useCallback((val: string) => {
    setFrom(val);
    setResult(null);
    setError(null);
  }, []);

  const handleSearch = useCallback(async () => {
    if (!from || !to || from === to) {
      setError("Please select different source and destination stations.");
      return;
    }
    setError(null);
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch("/api/agents/crowd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from, to }),
      });
      const json = await res.json();
      if (!json.success) setError(json.error?.message ?? "Search failed");
      else setResult(json.data as PassengerSearchResult);
    } catch {
      setError("Network error — please try again.");
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    if (result && resultsRef.current) {
      setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
    }
  }, [result]);

  const rec      = result?.recommendation;
  const best     = rec?.bestPlatform;
  const bestRisk = best?.riskLevel ?? "LOW";
  const bestStyle = RISK_COLORS[bestRisk];

  return (
    <div className="space-y-4">
      {/* Search panel */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
        className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
        <div className="mb-5">
          <h2 className="text-[15px] font-semibold text-[#0F172A]">Find Your Best Platform</h2>
          <p className="text-[12px] text-[#64748B] mt-0.5">AI selects the least crowded platform for your journey</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
          {/* From */}
          <div>
            <label className="block text-[11px] font-semibold text-[#475569] uppercase tracking-wide mb-1.5">
              From Station
            </label>
            <div className="relative">
              <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/>
                </svg>
              </div>
              <select value={from} onChange={(e) => handleFromChange(e.target.value)}
                className="w-full h-10 pl-8 pr-8 rounded-lg border border-[#E2E8F0] text-[13px] text-[#0F172A] bg-[#F8FAFC] focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]/20 transition-all appearance-none cursor-pointer hover:border-[#CBD5E1]">
                {STATIONS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 9l6 6 6-6"/>
                </svg>
              </div>
            </div>
          </div>

          {/* To — only shows valid destinations for the selected source */}
          <div>
            <label className="block text-[11px] font-semibold text-[#475569] uppercase tracking-wide mb-1.5">
              To Station
              {destinations.length > 0 && (
                <span className="ml-1.5 text-[9px] font-medium text-[#94A3B8] normal-case tracking-normal">
                  {destinations.length} destination{destinations.length !== 1 ? "s" : ""} available
                </span>
              )}
            </label>
            <div className="relative">
              <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
                </svg>
              </div>
              <select value={to} onChange={(e) => { setTo(e.target.value); setResult(null); setError(null); }}
                disabled={destinations.length === 0}
                className="w-full h-10 pl-8 pr-8 rounded-lg border border-[#E2E8F0] text-[13px] text-[#0F172A] bg-[#F8FAFC] focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]/20 transition-all appearance-none cursor-pointer hover:border-[#CBD5E1] disabled:opacity-50 disabled:cursor-not-allowed">
                {destinations.length === 0
                  ? <option value="">No destinations available</option>
                  : destinations.map((d) => <option key={d} value={d}>{d}</option>)
                }
              </select>
              <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 9l6 6 6-6"/>
                </svg>
              </div>
            </div>
          </div>
        </div>

        <AnimatePresence>
          {error && (
            <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
              className="flex items-center gap-2 p-3 mb-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2]">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 9v2m0 4h.01M12 2L2 19h20L12 2z"/>
              </svg>
              <span className="text-[12px] text-[#EF4444] font-medium">{error}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <button onClick={handleSearch} disabled={loading}
          className="inline-flex items-center gap-2 h-10 px-6 rounded-xl bg-[#8B5CF6] text-white text-[13px] font-medium hover:bg-[#7C3AED] active:bg-[#6D28D9] disabled:opacity-60 disabled:cursor-not-allowed transition-colors">
          {loading ? (
            <>
              <motion.div animate={{ rotate: 360 }} transition={{ duration: 0.9, repeat: Infinity, ease: "linear" }}
                className="w-4 h-4 rounded-full border-2 border-white border-t-transparent" />
              Finding best platform…
            </>
          ) : (
            <>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
              </svg>
              Find Best Platform
            </>
          )}
        </button>
      </motion.div>

      {/* Loading */}
      <AnimatePresence>
        {loading && (
          <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="rounded-2xl border border-[#E2E8F0] bg-white p-8 flex flex-col items-center gap-4">
            <div className="flex items-center gap-2">
              {[0,1,2,3,4].map((i) => (
                <motion.div key={i} animate={{ scale: [1,1.5,1], opacity: [0.3,1,0.3] }}
                  transition={{ duration: 1.1, delay: i * 0.15, repeat: Infinity }}
                  className="w-2.5 h-2.5 rounded-full bg-[#8B5CF6]" />
              ))}
            </div>
            <p className="text-[13px] text-[#64748B] font-medium">Crowd Agent scanning all platforms…</p>
            <p className="text-[11px] text-[#94A3B8]">Observe → Analyze → Predict → Decide → Recommend</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Results */}
      <AnimatePresence>
        {result && !loading && best && rec && (
          <motion.div key="results" ref={resultsRef} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }}
            className="space-y-4">

            {/* Route header */}
            <div className="rounded-2xl border border-[#E2E8F0] bg-white px-5 py-4 flex items-center gap-3">
              <div className="flex items-center gap-2 flex-1 flex-wrap">
                <span className="text-[14px] font-bold text-[#0F172A]">{result.from}</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14M12 5l7 7-7 7"/>
                </svg>
                <span className="text-[14px] font-bold text-[#0F172A]">{result.to}</span>
              </div>
              <span className="text-[11px] text-[#64748B]">{result.options.length} platform{result.options.length !== 1 ? "s" : ""} available</span>
            </div>

            {/* ── AI Recommendation card ── */}
            <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }}
              className="rounded-2xl border-2 p-5"
              style={{ background: bestStyle.bg, borderColor: bestStyle.border }}>
              <div className="flex items-center gap-2 mb-4">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: bestStyle.text + "20" }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={bestStyle.text} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"/>
                  </svg>
                </div>
                <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: bestStyle.text }}>
                  AI Recommendation
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                {/* Big platform number */}
                <div className="flex-shrink-0 w-20 h-20 rounded-2xl flex flex-col items-center justify-center"
                  style={{ background: bestStyle.text + "15", border: `2px solid ${bestStyle.border}` }}>
                  <span className="text-[9px] font-bold uppercase tracking-widest" style={{ color: bestStyle.text }}>Platform</span>
                  <span className="text-[32px] font-black leading-none" style={{ color: bestStyle.text }}>{best.platformNo}</span>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <TrainTypeBadge type={best.trainType} />
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
                      style={{ color: bestStyle.text, background: bestStyle.text + "15" }}>
                      {best.crowdStatus}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-3 mb-3">
                    {[
                      { label: "Crowd",      value: `${best.crowdPercent}%` },
                      { label: "Wait",       value: `${best.waitingMins} min` },
                      { label: "Next Train", value: best.nextTrainTime },
                    ].map((item) => (
                      <div key={item.label}>
                        <p className="text-[9px] text-[#94A3B8] font-medium uppercase tracking-wide">{item.label}</p>
                        <p className="text-[13px] font-bold text-[#0F172A]">{item.value}</p>
                      </div>
                    ))}
                  </div>
                  <p className="text-[12px] text-[#475569] leading-relaxed">{rec.reason}</p>
                </div>
              </div>

              {/* Avoid warning */}
              {rec.avoidPlatforms.length > 0 && (
                <div className="mt-4 pt-4 border-t border-[#FECACA]">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#EF4444] mb-2">Avoid</p>
                  <div className="flex flex-wrap gap-2">
                    {rec.avoidPlatforms.map((ap) => (
                      <div key={ap.platformNo} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2]">
                        <span className="text-[11px] font-bold text-[#EF4444]">Platform {ap.platformNo}</span>
                        <span className="text-[10px] text-[#94A3B8]">— {ap.reason}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>

            {/* ── Platform comparison cards ── */}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-3">All Available Platforms</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {result.options.map((opt, i) => {
                  const isRecommended = opt.platformNo === best.platformNo;
                  const rs = RISK_COLORS[opt.riskLevel];
                  return (
                    <motion.div key={opt.platformNo} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.07 }}
                      className={`rounded-2xl border p-4 transition-all ${isRecommended ? "ring-2 ring-[#8B5CF6]/40" : ""}`}
                      style={{ borderColor: isRecommended ? "#8B5CF6" : "#E2E8F0", background: isRecommended ? "#F5F3FF" : "white" }}>
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <div className="w-9 h-9 rounded-xl flex items-center justify-center font-black text-[15px]"
                            style={{ background: rs.text + "15", color: rs.text }}>
                            {opt.platformNo}
                          </div>
                          <div>
                            <p className="text-[12px] font-semibold text-[#0F172A]">Platform {opt.platformNo}</p>
                            <TrainTypeBadge type={opt.trainType} />
                          </div>
                        </div>
                        {isRecommended && (
                          <span className="text-[9px] font-bold bg-[#8B5CF6] text-white px-2 py-0.5 rounded-full uppercase tracking-wider">
                            Best
                          </span>
                        )}
                      </div>

                      <CrowdBar percent={opt.crowdPercent} risk={opt.riskLevel} />

                      <div className="flex items-center justify-between mt-2 mb-1">
                        <span className="text-[11px] font-bold" style={{ color: rs.text }}>{opt.crowdPercent}% crowd</span>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md"
                          style={{ color: rs.text, background: rs.badge }}>{opt.crowdStatus}</span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-[#F1F5F9]">
                        {[
                          { label: "Wait",    value: `${opt.waitingMins}m` },
                          { label: "Travel",  value: `${opt.travelMins}m` },
                          { label: "Next",    value: opt.nextTrainTime },
                        ].map((item) => (
                          <div key={item.label} className="text-center">
                            <p className="text-[8px] text-[#94A3B8] font-medium uppercase tracking-wide">{item.label}</p>
                            <p className="text-[11px] font-bold text-[#0F172A]">{item.value}</p>
                          </div>
                        ))}
                      </div>

                      {/* Predicted crowd */}
                      <div className="mt-2 pt-2 border-t border-[#F1F5F9] flex items-center justify-between">
                        <span className="text-[9px] text-[#94A3B8]">Predicted in 15 min</span>
                        <span className="text-[10px] font-bold" style={{ color: RISK_COLORS[opt.riskLevel].text }}>
                          {opt.predicted15}%
                        </span>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* Alternative */}
            {rec.alternativePlatform && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-3">Alternative Option</p>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center font-black text-[16px] bg-[#F1F5F9] text-[#475569]">
                    {rec.alternativePlatform.platformNo}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="text-[12px] font-semibold text-[#0F172A]">Platform {rec.alternativePlatform.platformNo}</p>
                      <TrainTypeBadge type={rec.alternativePlatform.trainType} />
                    </div>
                    <p className="text-[11px] text-[#64748B]">{rec.alternativeReason}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-[13px] font-bold" style={{ color: RISK_COLORS[rec.alternativePlatform.riskLevel].text }}>
                      {rec.alternativePlatform.crowdPercent}%
                    </p>
                    <p className="text-[9px] text-[#94A3B8]">crowd</p>
                  </div>
                </div>
              </motion.div>
            )}

            {/* Workflow */}
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-5">Agent Workflow</p>
              <WorkflowViz steps={rec.workflowSteps} />
            </motion.div>
          </motion.div>
        )}

        {/* No routes found */}
        {result && !loading && result.options.length === 0 && (
          <motion.div key="no-routes" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            className="rounded-2xl border border-[#E2E8F0] bg-white p-8 flex flex-col items-center gap-3 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#F1F5F9] flex items-center justify-center">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>
              </svg>
            </div>
            <p className="text-[14px] font-semibold text-[#0F172A]">No direct platforms found</p>
            <p className="text-[12px] text-[#64748B]">No direct platform mapping from {result.from} to {result.to}. Try a different route.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

type Tab = "passenger" | "monitor";

export default function CrowdDashboard() {
  const [tab, setTab] = useState<Tab>("passenger");

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Tab switcher */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
        className="flex items-center gap-1 bg-white rounded-xl p-1 border border-[#E2E8F0] w-fit">
        {([
          { id: "passenger", label: "Passenger Assistant", icon: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 7a4 4 0 1 1 8 0 4 4 0 0 1-8 0M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" },
          { id: "monitor",   label: "Platform Monitor",   icon: "M9 19v-6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2zm0 0V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v10m-6 0a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2m0 0V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z" },
        ] as const).map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`relative flex items-center gap-1.5 h-8 px-3 rounded-lg text-[12px] font-semibold transition-colors ${
              tab === t.id ? "text-[#0F172A]" : "text-[#94A3B8] hover:text-[#475569]"
            }`}>
            {tab === t.id && (
              <motion.span layoutId="tab-indicator" className="absolute inset-0 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] shadow-sm"
                transition={{ type: "spring", stiffness: 400, damping: 30 }} />
            )}
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="relative">
              <path d={t.icon} />
            </svg>
            <span className="relative">{t.label}</span>
          </button>
        ))}
      </motion.div>

      {/* Tab content */}
      <AnimatePresence mode="wait">
        {tab === "passenger" ? (
          <motion.div key="passenger" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
            <PassengerAssistant />
          </motion.div>
        ) : (
          <motion.div key="monitor" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
            <PlatformMonitor />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
