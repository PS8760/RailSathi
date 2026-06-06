"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";

/* ── CountUp ── */
function CountUp({ to, duration = 1400 }: { to: number; duration?: number }) {
  const [count, setCount]    = useState(0);
  const ref      = useRef<HTMLSpanElement>(null);
  const started  = useRef(false);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (prefersReduced) { setCount(to); return; }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !started.current) {
          started.current = true;
          const start = Date.now();
          const tick = () => {
            const p = Math.min((Date.now() - start) / duration, 1);
            setCount(Math.round((1 - Math.pow(1 - p, 3)) * to));
            if (p < 1) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }
      },
      { threshold: 0.5 }
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, [to, duration, prefersReduced]);

  return <span ref={ref}>{count.toLocaleString()}</span>;
}

/* ── Ticker ── */
const tickerItems = [
  { text: "Train 12951 — Platform 3 — 90 min delay", color: "#EF4444" },
  { text: "Platform 2 — Crowd density high", color: "#F59E0B" },
  { text: "Train 22119 — On time — Platform 1", color: "#22C55E" },
  { text: "Signal cleared — Line 4", color: "#22C55E" },
  { text: "Staff deployed — Platform 3 — 4 personnel", color: "#2563EB" },
];

function LiveTicker() {
  return (
    <div className="overflow-hidden relative flex items-center bg-[#0F172A] rounded-lg h-8">
      <div className="flex-shrink-0 flex items-center gap-2 px-3 bg-[#EF4444] h-full">
        <span className="relative flex h-1.5 w-1.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" />
        </span>
        <span className="text-[10px] font-bold uppercase tracking-widest text-white">Live</span>
      </div>
      <div className="overflow-hidden flex-1 ml-3">
        <div className="ticker-inner flex items-center gap-8 whitespace-nowrap">
          {[...tickerItems, ...tickerItems].map((item, i) => (
            <span key={i} className="inline-flex items-center gap-2 text-[11px] font-medium" style={{ color: item.color }}>
              <span className="w-1 h-1 rounded-full flex-shrink-0" style={{ background: item.color }} />
              {item.text}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── Platform bars ── */
const platforms = [
  { id: 1, occupancy: 45, label: "P1 — Main Arrival" },
  { id: 2, occupancy: 63, label: "P2 — Express" },
  { id: 3, occupancy: 92, label: "P3 — Delayed" },
  { id: 4, occupancy: 38, label: "P4 — Suburban" },
  { id: 5, occupancy: 28, label: "P5 — Available" },
];

function PlatformBar({ platform, index }: { platform: typeof platforms[number]; index: number }) {
  const isCritical = platform.id === 3;
  const color      = isCritical ? "#EF4444" : platform.occupancy > 60 ? "#F59E0B" : "#22C55E";

  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.35, delay: 0.6 + index * 0.07 }}
      className={`flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors ${
        isCritical ? "bg-red-50 border border-red-200" : "bg-white border border-[#E2E8F0]"
      }`}
    >
      <span className="text-[10px] font-bold w-5 flex-shrink-0" style={{ color }}>P{platform.id}</span>
      <div className="flex-1 h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
        <motion.div
          className="h-full rounded-full"
          style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: `${platform.occupancy}%` }}
          transition={{ duration: 0.9, delay: 0.7 + index * 0.07, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      <span className="text-[10px] font-semibold w-8 text-right flex-shrink-0" style={{ color }}>
        {platform.occupancy}%
      </span>
      {isCritical && (
        <motion.span
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 1.2 }}
          className="text-[8px] font-bold uppercase tracking-wider text-white bg-[#EF4444] px-1.5 py-0.5 rounded-sm flex-shrink-0"
        >
          HIGH
        </motion.span>
      )}
    </motion.div>
  );
}

/* ── Main component ── */
export default function HeroSection() {
  return (
    <section id="mission" className="relative min-h-screen bg-[#F8FAFC] pt-16 overflow-hidden">

      {/* Dot-grid background */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.03]"
        style={{
          backgroundImage: "radial-gradient(#0F172A 1px, transparent 1px)",
          backgroundSize: "32px 32px",
        }}
      />
      {/* Soft top gradient */}
      <div className="absolute top-0 left-0 right-0 h-80 bg-gradient-to-b from-[#EFF6FF]/40 to-transparent pointer-events-none" />

      <div className="relative max-w-7xl mx-auto px-5 sm:px-6 pt-12 pb-20">

        {/* ── Live brief badge ── */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.05 }}
          className="inline-flex items-center gap-2 bg-white border border-[#E2E8F0] rounded-full px-3.5 py-1.5 mb-10 shadow-sm"
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#22C55E] opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#22C55E]" />
          </span>
          <span className="text-[11px] font-semibold text-[#22C55E] uppercase tracking-widest">Live Operational Brief</span>
          <span className="text-[11px] text-[#94A3B8] hidden sm:inline">· Mumbai Central · 09:41 AM</span>
        </motion.div>

        {/* ── Ticker ── */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.15 }}
          className="mb-12"
        >
          <LiveTicker />
        </motion.div>

        {/* ── Two-column layout ── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-start">

          {/* LEFT */}
          <div>
            {/* Headline */}
            <div className="overflow-hidden mb-4">
              {["Real-time intelligence.", "Smarter railway", "operations."].map((line, i) => (
                <motion.div
                  key={line}
                  initial={{ y: "100%", opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.6, delay: 0.2 + i * 0.1, ease: [0.22, 1, 0.36, 1] }}
                >
                  <h1 className={`text-4xl md:text-5xl lg:text-[54px] font-semibold leading-[1.08] tracking-tight ${
                    i === 1 ? "text-[#2563EB]" : "text-[#0F172A]"
                  }`}>
                    {line}
                  </h1>
                </motion.div>
              ))}
            </div>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.55 }}
              className="text-[15px] text-[#64748B] leading-relaxed max-w-[420px] mb-8"
            >
              RailSathi predicts disruptions, assesses impact and recommends
              actions — before situations escalate.
            </motion.p>

            {/* Incident card */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.65 }}
              className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden mb-5 shadow-sm"
            >
              {/* header strip */}
              <div className="flex items-center gap-2.5 bg-amber-50 border-b border-amber-200/80 px-4 py-2.5">
                <motion.svg
                  animate={{ rotate: [0, 5, -5, 0] }}
                  transition={{ duration: 2, repeat: Infinity, repeatDelay: 3 }}
                  width="14" height="14" viewBox="0 0 24 24" fill="none" className="text-[#F59E0B] flex-shrink-0"
                >
                  <path d="M12 2L2 19h20L12 2z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
                  <path d="M12 9v5M12 16.5v.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                </motion.svg>
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#92400E]">Active Incident</span>
                <span className="ml-auto text-[10px] text-[#B45309] font-mono">09:41 AM</span>
              </div>

              <div className="px-4 py-4">
                <p className="text-[15px] font-semibold text-[#0F172A] mb-4">Train 12951 Delayed by 90 Minutes</p>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: "Expected Impact", node: <><span className="text-[22px] font-bold text-[#2563EB] leading-none">+<CountUp to={1200} /></span><p className="text-[11px] text-[#64748B] mt-0.5">Passengers</p></> },
                    { label: "Occupancy (P3)",   node: <p className="text-[14px] font-semibold text-[#0F172A] mt-1">61% <span className="text-[#94A3B8] font-normal">→</span> <span className="text-[#EF4444]">92%</span></p> },
                    { label: "Operational Risk", node: <p className="text-[14px] font-bold text-[#EF4444] mt-1 uppercase tracking-wide">HIGH</p> },
                  ].map((item) => (
                    <div key={item.label}>
                      <p className="text-[9px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-1">{item.label}</p>
                      {item.node}
                    </div>
                  ))}
                </div>
                <div className="mt-4 pt-3.5 border-t border-[#F1F5F9]">
                  <a href="#simulation" className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors group">
                    View Incident Details
                    <motion.svg
                      width="12" height="12" viewBox="0 0 12 12" fill="none"
                      animate={{ x: [0, 3, 0] }}
                      transition={{ duration: 1.5, repeat: Infinity, repeatDelay: 1.5 }}
                    >
                      <path d="M2 6h8M7 3l3 3-3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                    </motion.svg>
                  </a>
                </div>
              </div>
            </motion.div>

            {/* Status + CTAs */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, delay: 0.8 }}
              className="flex flex-wrap items-center gap-3"
            >
              <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#22C55E]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                All Systems Operational
              </span>
              <span className="text-[#E2E8F0]">·</span>
              <a
                href="#intelligence"
                className="inline-flex items-center gap-1.5 h-8 px-4 rounded-lg bg-[#2563EB] text-white text-[12px] font-medium hover:bg-[#1D4ED8] transition-colors"
              >
                See Agent Intelligence →
              </a>
            </motion.div>
          </div>

          {/* RIGHT — station visual */}
          <motion.div
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.65, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="relative"
          >
            {/* Platform occupancy panel */}
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.55 }}
              className="absolute top-3 left-3 z-20 glass rounded-xl p-3.5 shadow-md w-[188px]"
            >
              <p className="text-[9px] font-bold uppercase tracking-widest text-[#94A3B8] mb-2.5">Platform Occupancy</p>
              <div className="flex flex-col gap-1.5">
                {platforms.map((p, i) => <PlatformBar key={p.id} platform={p} index={i} />)}
              </div>
            </motion.div>

            {/* Main image */}
            <div className="relative rounded-2xl overflow-hidden border border-[#E2E8F0] shadow-2xl aspect-[16/10]">
              <Image
                src="/hero_section.png"
                alt="RailSathi isometric station view"
                fill
                className="object-cover"
                priority
                sizes="(max-width: 1024px) 100vw, 50vw"
              />

              {/* Platform 3 heat overlay */}
              <motion.div
                className="absolute inset-0"
                animate={{ opacity: [0.7, 1, 0.7] }}
                transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                style={{
                  background: "radial-gradient(ellipse 28% 16% at 55% 50%, rgba(239,68,68,0.25) 0%, rgba(239,68,68,0.08) 60%, transparent 100%)",
                }}
              />

              {/* P3 ping */}
              <div className="absolute" style={{ top: "43%", left: "52%" }}>
                <span className="relative flex h-3.5 w-3.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#EF4444] opacity-50" />
                  <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-[#EF4444] border-2 border-white shadow-md" />
                </span>
              </div>

              {/* P3 label */}
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.9, type: "spring", stiffness: 300 }}
                className="absolute bg-[#EF4444] text-white text-[9px] font-bold px-2 py-0.5 rounded shadow-lg"
                style={{ top: "34%", left: "55%" }}
              >
                P3 · 92% · HIGH RISK
              </motion.div>

              {/* Bottom gradient + labels */}
              <div className="absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-white/70 to-transparent" />
              <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
                <span className="text-[10px] font-medium text-[#475569] bg-white/85 px-2 py-1 rounded-md border border-[#E2E8F0]">
                  Mumbai Central · Live
                </span>
                <span className="text-[10px] font-semibold text-[#22C55E] bg-white/85 px-2 py-1 rounded-md border border-[#E2E8F0] flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
                  Real-time
                </span>
              </div>
            </div>

            {/* Stats strip */}
            <div className="mt-3 grid grid-cols-3 gap-2.5">
              {[
                { label: "Avg Response",    value: "17 min",  sub: "traditional",  accent: false },
                { label: "RailSathi",       value: "65 sec",  sub: "98% faster",   accent: true  },
                { label: "System Health",   value: "99.6%",   sub: "uptime",       accent: false },
              ].map((stat, i) => (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.9 + i * 0.07 }}
                  className={`rounded-xl border px-3 py-3 ${
                    stat.accent ? "bg-[#EFF6FF] border-[#BFDBFE]" : "bg-white border-[#E2E8F0]"
                  }`}
                >
                  <p className="text-[9px] text-[#94A3B8] uppercase tracking-wider font-semibold mb-1">{stat.label}</p>
                  <p className={`text-[17px] font-bold leading-none ${stat.accent ? "text-[#2563EB]" : "text-[#0F172A]"}`}>
                    {stat.value}
                  </p>
                  <p className="text-[10px] text-[#64748B] mt-0.5">{stat.sub}</p>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
