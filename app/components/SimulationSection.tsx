"use client";

import { useState, useRef } from "react";
import { motion, AnimatePresence, useInView } from "framer-motion";

type RiskLevel = "Low" | "Moderate" | "High" | "Critical";

interface SimResult {
  occupancy: number;
  riskScore: number;
  riskLevel: RiskLevel;
  staff: { security: number; medical: number };
  announcements: number;
  dispersionTime: number;
  recommendation: string;
  alternativePlatform: number;
}

function compute(delay: number, passengers: number, platform: number): SimResult {
  const bases = [45, 63, 61, 38, 28];
  const base  = bases[platform - 1] ?? 50;
  const extra = (passengers / 1200) * (delay / 90) * 38;
  const occupancy = Math.min(Math.round(base + extra), 100);
  const riskScore = Math.min(Math.round((occupancy / 100) * 10), 10);

  let riskLevel: RiskLevel = "Low";
  if (riskScore >= 9) riskLevel = "Critical";
  else if (riskScore >= 7) riskLevel = "High";
  else if (riskScore >= 5) riskLevel = "Moderate";

  const security        = Math.max(2, Math.round((occupancy / 100) * 7));
  const medical         = occupancy > 75 ? 1 : 0;
  const announcements   = Math.min(Math.ceil(delay / 30), 4);
  const dispersionTime  = Math.round((passengers / 1200) * 48);
  const alt             = platform === 5 ? 1 : platform + 1;
  const recommendation  = occupancy > 80
    ? `Redirect passengers to Platform ${alt} and deploy additional security immediately.`
    : `Monitor crowd density. Deploy standard protocols on Platform ${platform}.`;

  return { occupancy, riskScore, riskLevel, staff: { security, medical }, announcements, dispersionTime, recommendation, alternativePlatform: alt };
}

const riskPalette: Record<RiskLevel, { text: string; bg: string; border: string; ring: string }> = {
  Low:      { text: "#16A34A", bg: "#F0FDF4", border: "#BBF7D0", ring: "#22C55E" },
  Moderate: { text: "#D97706", bg: "#FFFBEB", border: "#FDE68A", ring: "#F59E0B" },
  High:     { text: "#DC2626", bg: "#FEF2F2", border: "#FECACA", ring: "#EF4444" },
  Critical: { text: "#B91C1C", bg: "#FEE2E2", border: "#FCA5A5", ring: "#EF4444" },
};

/* ── Animated gauge ── */
function RiskGauge({ score, level }: { score: number; level: RiskLevel }) {
  const pal   = riskPalette[level];
  const angle = -135 + (score / 10) * 270; // -135° to +135°
  return (
    <div className="flex flex-col items-center">
      <div className="relative w-20 h-12 overflow-hidden mb-1">
        <svg viewBox="0 0 80 44" className="w-full h-full">
          {/* Track */}
          <path d="M8 40 A32 32 0 0 1 72 40" fill="none" stroke="#E2E8F0" strokeWidth="6" strokeLinecap="round" />
          {/* Fill */}
          <motion.path
            d="M8 40 A32 32 0 0 1 72 40"
            fill="none"
            stroke={pal.ring}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray="100.5"
            initial={{ strokeDashoffset: 100.5 }}
            animate={{ strokeDashoffset: 100.5 - (score / 10) * 100.5 }}
            transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
          />
          {/* Needle */}
          <motion.line
            x1="40" y1="40" x2="40" y2="12"
            stroke={pal.text}
            strokeWidth="2"
            strokeLinecap="round"
            initial={{ rotate: -135, originX: "40px", originY: "40px" }}
            animate={{ rotate: angle }}
            transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: "40px 40px" }}
          />
          <circle cx="40" cy="40" r="3" fill={pal.text} />
        </svg>
      </div>
      <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: pal.text }}>
        Risk {score}/10
      </p>
    </div>
  );
}

/* ── Animated bar ── */
function OccupancyBar({ pct, level }: { pct: number; level: RiskLevel }) {
  const pal = riskPalette[level];
  return (
    <div>
      <div className="flex justify-between items-center mb-1.5">
        <span className="text-[10px] text-[#94A3B8] font-medium uppercase tracking-wider">Occupancy</span>
        <motion.span
          className="text-[18px] font-bold"
          style={{ color: pal.text }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          key={pct}
        >
          {pct}%
        </motion.span>
      </div>
      <div className="h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
        <motion.div
          className="h-full rounded-full"
          style={{ background: pal.ring }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
    </div>
  );
}

/* ── Slider ── */
function Slider({
  label, min, max, step, value, onChange, format,
}: {
  label: string; min: number; max: number; step: number;
  value: number; onChange: (v: number) => void; format: (v: number) => string;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <div className="flex justify-between items-center mb-2">
        <label className="text-[12px] font-medium text-[#475569]">{label}</label>
        <span className="text-[13px] font-bold text-[#0F172A] tabular-nums">{format(value)}</span>
      </div>
      <div className="relative">
        <div className="h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden">
          <motion.div
            className="h-full bg-[#2563EB] rounded-full"
            animate={{ width: `${pct}%` }}
            transition={{ type: "spring", stiffness: 200, damping: 30 }}
          />
        </div>
        <input
          type="range" min={min} max={max} step={step} value={value}
          onChange={e => onChange(Number(e.target.value))}
          className="absolute inset-0 w-full opacity-0 cursor-pointer h-full"
          style={{ margin: 0 }}
        />
      </div>
      <div className="flex justify-between text-[9px] text-[#CBD5E1] mt-1 font-medium">
        <span>{format(min)}</span>
        <span>{format(max)}</span>
      </div>
    </div>
  );
}

export default function SimulationSection() {
  const [delay,      setDelay]      = useState(90);
  const [passengers, setPassengers] = useState(1200);
  const [platform,   setPlatform]   = useState(3);
  const [result,     setResult]     = useState<SimResult | null>(null);
  const [running,    setRunning]    = useState(false);
  const [ran,        setRan]        = useState(false);

  const ref    = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-100px" });

  const pal = result ? riskPalette[result.riskLevel] : null;

  const handleRun = () => {
    setRunning(true);
    setResult(null);
    setTimeout(() => {
      setResult(compute(delay, passengers, platform));
      setRunning(false);
      setRan(true);
    }, 1100);
  };

  return (
    <section id="simulation" className="bg-white border-t border-[#E2E8F0] py-20" ref={ref}>
      <div className="max-w-7xl mx-auto px-5 sm:px-6">

        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mb-12"
        >
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#2563EB] mb-3">
            Interactive Scenario Modelling
          </p>
          <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-[#0F172A] mb-3">
            Simulation Engine
          </h2>
          <p className="text-[15px] text-[#64748B] max-w-md leading-relaxed">
            Adjust parameters and see the full AI-powered impact prediction in real-time.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">

          {/* ── Controls ── */}
          <motion.div
            initial={{ opacity: 0, x: -14 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 flex flex-col gap-6"
          >
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">
              Simulation Parameters
            </p>

            <Slider
              label="Delay Duration"
              min={15} max={180} step={15}
              value={delay} onChange={setDelay}
              format={v => `${v} min`}
            />
            <Slider
              label="Passenger Volume"
              min={200} max={3000} step={100}
              value={passengers} onChange={setPassengers}
              format={v => v.toLocaleString()}
            />

            {/* Platform selector */}
            <div>
              <label className="block text-[12px] font-medium text-[#475569] mb-2">
                Affected Platform
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map(p => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPlatform(p)}
                    className={`h-9 rounded-lg text-[12px] font-semibold transition-all duration-200 ${
                      platform === p
                        ? "bg-[#2563EB] text-white shadow-sm"
                        : "bg-white border border-[#E2E8F0] text-[#475569] hover:border-[#2563EB]/40"
                    }`}
                  >
                    P{p}
                  </button>
                ))}
              </div>
            </div>

            {/* Run button */}
            <button
              onClick={handleRun}
              disabled={running}
              className="relative h-11 w-full rounded-xl bg-[#2563EB] text-white text-[14px] font-semibold flex items-center justify-center gap-2 overflow-hidden hover:bg-[#1D4ED8] active:bg-[#1E40AF] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {/* shimmer on hover */}
              <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full hover:translate-x-full transition-transform duration-700 pointer-events-none" />
              {running ? (
                <>
                  <motion.span
                    animate={{ rotate: 360 }}
                    transition={{ duration: 0.9, repeat: Infinity, ease: "linear" }}
                    className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full"
                  />
                  Analysing…
                </>
              ) : (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                    <path d="M5 3l14 9-14 9V3z" fill="currentColor"/>
                  </svg>
                  Run Simulation
                </>
              )}
            </button>
          </motion.div>

          {/* ── Results ── */}
          <motion.div
            initial={{ opacity: 0, x: 14 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.08 }}
            className="lg:col-span-3 rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden"
          >
            {/* Panel header */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC]">
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">
                Simulation Result
              </p>
              <AnimatePresence>
                {ran && !running && (
                  <motion.span
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-[10px] text-[#22C55E] font-semibold flex items-center gap-1"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                    Completed
                  </motion.span>
                )}
              </AnimatePresence>
            </div>

            <div className="p-5">
              <AnimatePresence mode="wait">

                {/* Loading */}
                {running && (
                  <motion.div
                    key="loading"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col items-center justify-center py-16 gap-4"
                  >
                    <div className="relative w-12 h-12">
                      <motion.div
                        className="absolute inset-0 rounded-full border-2 border-[#2563EB]/20"
                      />
                      <motion.div
                        className="absolute inset-0 rounded-full border-2 border-[#2563EB] border-t-transparent"
                        animate={{ rotate: 360 }}
                        transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
                      />
                    </div>
                    <div className="text-center">
                      <p className="text-[13px] font-semibold text-[#0F172A] mb-1">Running analysis…</p>
                      <p className="text-[11px] text-[#94A3B8]">6 agents processing</p>
                    </div>
                    {/* Animated steps */}
                    <div className="flex items-center gap-1.5">
                      {["Safety","Crowd","Route","Resource"].map((s, i) => (
                        <motion.span
                          key={s}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: [0, 1, 0] }}
                          transition={{ duration: 0.6, delay: i * 0.22, repeat: Infinity }}
                          className="text-[10px] text-[#94A3B8] font-mono"
                        >
                          {s}
                        </motion.span>
                      ))}
                    </div>
                  </motion.div>
                )}

                {/* Empty state */}
                {!running && !result && (
                  <motion.div
                    key="empty"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col items-center justify-center py-16 gap-3"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-[#F1F5F9] flex items-center justify-center">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="text-[#94A3B8]">
                        <path d="M5 3l14 9-14 9V3z" fill="currentColor"/>
                      </svg>
                    </div>
                    <p className="text-[13px] text-[#94A3B8] text-center max-w-xs">
                      Configure parameters and run simulation to see predictions
                    </p>
                  </motion.div>
                )}

                {/* Results */}
                {!running && result && pal && (
                  <motion.div
                    key="result"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4 }}
                  >
                    {/* Top row: occupancy bar + gauge */}
                    <div className="grid grid-cols-2 gap-4 mb-5">
                      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                        <OccupancyBar pct={result.occupancy} level={result.riskLevel} />
                        <p className="text-[10px] text-[#94A3B8] mt-2">Platform {platform}</p>
                      </div>
                      <div
                        className="rounded-xl border p-4 flex flex-col items-center justify-center"
                        style={{ background: pal.bg, borderColor: pal.border }}
                      >
                        <RiskGauge score={result.riskScore} level={result.riskLevel} />
                        <motion.p
                          initial={{ opacity: 0, scale: 0.85 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ delay: 0.6, type: "spring" }}
                          className="text-[14px] font-bold mt-1"
                          style={{ color: pal.text }}
                        >
                          {result.riskLevel} Risk
                        </motion.p>
                      </div>
                    </div>

                    {/* Metrics row */}
                    <div className="grid grid-cols-3 gap-3 mb-4">
                      {[
                        {
                          label: "Required Staff",
                          node: (
                            <div>
                              <span className="text-[22px] font-bold text-[#0F172A]">{result.staff.security}</span>
                              <span className="text-[11px] text-[#64748B] ml-1">security</span>
                              {result.staff.medical > 0 && (
                                <p className="text-[10px] text-[#94A3B8]">+ {result.staff.medical} medical</p>
                              )}
                            </div>
                          ),
                        },
                        {
                          label: "PA Announcements",
                          node: (
                            <div>
                              <span className="text-[22px] font-bold text-[#2563EB]">{result.announcements}</span>
                              <span className="text-[11px] text-[#64748B] ml-1">queued</span>
                            </div>
                          ),
                        },
                        {
                          label: "Crowd Dispersion",
                          node: (
                            <div>
                              <span className="text-[22px] font-bold text-[#0F172A]">{result.dispersionTime}</span>
                              <span className="text-[11px] text-[#64748B] ml-1">min</span>
                              <p className="text-[10px] text-[#94A3B8]">est. after action</p>
                            </div>
                          ),
                        },
                      ].map(item => (
                        <motion.div
                          key={item.label}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.35, delay: 0.2 }}
                          className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                        >
                          <p className="text-[9px] text-[#94A3B8] uppercase tracking-wider font-semibold mb-1.5">{item.label}</p>
                          {item.node}
                        </motion.div>
                      ))}
                    </div>

                    {/* Recommendation */}
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.35, delay: 0.3 }}
                      className="flex items-start gap-3 p-3.5 rounded-xl border"
                      style={{ background: pal.bg, borderColor: pal.border }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="flex-shrink-0 mt-0.5" style={{ color: pal.text }}>
                        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.8"/>
                        <path d="M12 8v4M12 16h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                      </svg>
                      <p className="text-[12px] leading-relaxed" style={{ color: pal.text }}>
                        <span className="font-semibold">Recommendation: </span>
                        {result.recommendation}
                      </p>
                    </motion.div>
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
