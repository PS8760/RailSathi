"use client";

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence, useInView } from "framer-motion";
import Link from "next/link";

/* ── Live clock ── */
function LiveClock() {
  const [time, setTime] = useState("09:41 AM");
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setTime(now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }));
    };
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);
  return <span className="font-mono text-[10px] text-muted">{time} · 24 May 2025</span>;
}

/* ── Incident feed (auto-cycles) ── */
const INCIDENTS = [
  { id: 1, time: "09:41", title: "Train 12951 — 90 min delay", platform: "Platform 3", risk: "High",     color: "#EF4444" },
  { id: 2, time: "08:32", title: "Platform Congestion",         platform: "Platform 2", risk: "Moderate", color: "#F59E0B" },
  { id: 3, time: "07:55", title: "Signal Fault Cleared",        platform: "Line 4",     risk: "Resolved", color: "#22C55E" },
  { id: 4, time: "07:20", title: "Crowd surge — Gate 3",        platform: "Platform 1", risk: "Low",      color: "#94A3B8" },
];

/* ── SVG train map ── */
const LINES = [
  { x1:42, y1:85, x2:125, y2:85, ok:true  },
  { x1:125,y1:85, x2:205, y2:52, ok:true  },
  { x1:205,y1:52, x2:305, y2:52, ok:false },
  { x1:305,y1:52, x2:382, y2:85, ok:true  },
  { x1:382,y1:85, x2:462, y2:85, ok:true  },
  { x1:125,y1:85, x2:162, y2:135,ok:true  },
  { x1:162,y1:135,x2:282, y2:135,ok:true  },
  { x1:282,y1:135,x2:382, y2:85, ok:false },
];
const STATIONS = [
  { cx:42,  cy:85,  label:"CST",      alert:false },
  { cx:125, cy:85,  label:"Dadar",    alert:false },
  { cx:205, cy:52,  label:"Kurla",    alert:true  },
  { cx:305, cy:52,  label:"Thane",    alert:false },
  { cx:382, cy:85,  label:"Kalyan",   alert:false },
  { cx:462, cy:85,  label:"Badlapur", alert:false },
  { cx:162, cy:135, label:"Bandra",   alert:false },
  { cx:282, cy:135, label:"Andheri",  alert:false },
];

/* ── KPI card ── */
function KPICard({
  label, value, sub, color, delay = 0,
}: {
  label: string; value: string; sub: string; color: string; delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay }}
      className="rounded-xl bg-[#1E293B] border border-[#334155] p-3.5"
    >
      <p className="text-[9px] text-muted uppercase tracking-widest font-semibold mb-1.5">{label}</p>
      <p className="text-[22px] font-bold leading-none" style={{ color }}>{value}</p>
      <p className="text-[9px] text-muted mt-1">{sub}</p>
    </motion.div>
  );
}

export default function CommandCenterSection() {
  const ref    = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });
  const [activeIncident, setActiveIncident] = useState(0);
  const [trainX, setTrainX] = useState(162);

  /* Auto-cycle incidents */
  useEffect(() => {
    const id = setInterval(() => setActiveIncident(p => (p + 1) % INCIDENTS.length), 3200);
    return () => clearInterval(id);
  }, []);

  /* Animate train position */
  useEffect(() => {
    if (!inView) return;
    let dir = 1;
    const id = setInterval(() => {
      setTrainX(x => {
        const next = x + dir * 2;
        if (next >= 280 || next <= 125) dir *= -1;
        return next;
      });
    }, 60);
    return () => clearInterval(id);
  }, [inView]);

  return (
    <section id="command-center" className="bg-bg border-t border-border py-20" ref={ref}>
      <div className="max-w-7xl mx-auto px-5 sm:px-6">

        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-primary mb-3">Product Preview</p>
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-fg mb-3">
              See RailSathi in Action
            </h2>
            <p className="text-[15px] text-muted max-w-md leading-relaxed">
              A live window into the command center — monitoring incidents, tracking agents,
              and generating response plans in seconds.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-[#0F172A] dark:bg-[#1E293B] text-white text-[13px] font-medium hover:bg-[#1E293B] dark:hover:bg-[#334155] transition-colors whitespace-nowrap flex-shrink-0"
          >
            Enter Command Center
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M2 6h8M7 3l3 3-3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </Link>
        </motion.div>

        {/* Dashboard mockup */}
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.99 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="rounded-2xl border border-[#1E293B] bg-[#0B1120] overflow-hidden shadow-2xl"
        >
          {/* ── Window chrome ── */}
          <div className="flex items-center justify-between px-5 py-3 border-b border-[#1E293B] bg-[#0F172A]">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-[#EF4444]/75" />
              <div className="w-3 h-3 rounded-full bg-[#F59E0B]/75" />
              <div className="w-3 h-3 rounded-full bg-[#22C55E]/75" />
              <span className="ml-3 text-[10px] text-muted font-mono">RailSathi AI · Command Center · Mumbai Central</span>
            </div>
            <div className="flex items-center gap-3">
              <LiveClock />
              <span className="flex items-center gap-1.5 text-[10px] text-green font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-green animate-pulse" />
                Live
              </span>
            </div>
          </div>

          {/* ── Body ── */}
          <div className="flex" style={{ minHeight: 500 }}>

            {/* Sidebar */}
            <div className="w-12 bg-[#080E1A] border-r border-[#1E293B] flex flex-col items-center py-5 gap-4 flex-shrink-0">
              {[
                { icon: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z", active: true  },
                { icon: "M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3V7z",                active: false },
                { icon: "M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9",        active: false },
                { icon: "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z", active: false },
              ].map((item, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: -6 }}
                  animate={inView ? { opacity: 1, x: 0 } : {}}
                  transition={{ delay: 0.3 + i * 0.07 }}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                    item.active ? "bg-[#1E293B]" : "hover:bg-[#1E293B]/60"
                  }`}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
                    stroke={item.active ? "var(--primary)" : "var(--muted)"} strokeWidth="1.8"
                    strokeLinecap="round" strokeLinejoin="round"
                  >
                    <path d={item.icon} />
                  </svg>
                </motion.div>
              ))}
            </div>

            {/* Main panel */}
            <div className="flex-1 p-4 flex flex-col gap-4 min-w-0">

              {/* Top bar */}
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] text-muted uppercase tracking-widest font-semibold">Operational Overview</p>
                  <p className="text-[16px] font-semibold text-white mt-0.5">Mumbai Central Station</p>
                </div>
                {/* Alert badge */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeIncident}
                    initial={{ opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -8 }}
                    transition={{ duration: 0.3 }}
                    className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg border"
                    style={{
                      background: INCIDENTS[activeIncident].color + "12",
                      borderColor: INCIDENTS[activeIncident].color + "40",
                    }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: INCIDENTS[activeIncident].color }} />
                    <span className="text-[11px] font-semibold" style={{ color: INCIDENTS[activeIncident].color }}>
                      {INCIDENTS[activeIncident].title}
                    </span>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* KPI strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <KPICard label="Active Incidents"    value="07"    sub="2 critical"      color="#EF4444" delay={0.1} />
                <KPICard label="Affected Passengers" value="12.5K" sub="+1.2K pending"   color="#F59E0B" delay={0.18}/>
                <KPICard label="Avg Response Time"   value="17 m"  sub="traditional"     color="#94A3B8" delay={0.26}/>
                <KPICard label="System Health"       value="99.6%" sub="all systems"     color="#22C55E" delay={0.34}/>
              </div>

              {/* Map + Feed */}
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 flex-1">

                {/* Live map */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={inView ? { opacity: 1 } : {}}
                  transition={{ delay: 0.5 }}
                  className="sm:col-span-3 rounded-xl bg-[#1E293B] border border-[#334155] p-4"
                >
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-[9px] text-muted uppercase tracking-widest font-semibold">Live Station Map</p>
                    <span className="text-[9px] text-green font-mono flex items-center gap-1">
                      <span className="w-1 h-1 rounded-full bg-green animate-pulse" />
                      Real-time
                    </span>
                  </div>
                  <svg viewBox="0 0 504 170" className="w-full" xmlns="http://www.w3.org/2000/svg">
                    {/* Tracks */}
                    {LINES.map((l, i) => (
                      <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2}
                        stroke={l.ok ? "#334155" : "#1E293B"} strokeWidth="2.5" strokeLinecap="round" />
                    ))}
                    {/* Congestion halo */}
                    <ellipse cx="205" cy="52" rx="24" ry="16" fill="rgba(239,68,68,0.12)" />
                    <ellipse cx="205" cy="52" rx="14" ry="9"  fill="rgba(239,68,68,0.18)" />
                    {/* Stations */}
                    {STATIONS.map(s => (
                      <g key={s.label}>
                        {s.alert && (
                          <circle cx={s.cx} cy={s.cy} r="9" fill="rgba(239,68,68,0.15)" className="animate-ping" />
                        )}
                        <circle cx={s.cx} cy={s.cy} r="5"
                          fill={s.alert ? "#EF4444" : "var(--primary)"}
                          stroke={s.alert ? "var(--red-border)" : "var(--primary-border)"}
                          strokeWidth="1.5"
                        />
                        <text x={s.cx} y={s.cy + 15} textAnchor="middle" fill="var(--muted)" fontSize="7.5" fontFamily="monospace">
                          {s.label}
                        </text>
                      </g>
                    ))}
                    {/* Moving train */}
                    <circle cx={trainX} cy={135} r="4.5" fill="var(--green)" stroke="#0F172A" strokeWidth="1.5" />
                  </svg>
                </motion.div>

                {/* Incident feed */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={inView ? { opacity: 1 } : {}}
                  transition={{ delay: 0.6 }}
                  className="sm:col-span-2 rounded-xl bg-[#1E293B] border border-[#334155] p-4 flex flex-col"
                >
                  <p className="text-[9px] text-muted uppercase tracking-widest font-semibold mb-3">Recent Incidents</p>
                  <div className="flex flex-col gap-2.5">
                    {INCIDENTS.map((inc, i) => (
                      <motion.div
                        key={inc.id}
                        initial={{ opacity: 0, x: 8 }}
                        animate={inView ? { opacity: 1, x: 0 } : {}}
                        transition={{ delay: 0.65 + i * 0.07 }}
                        className={`flex items-start gap-2.5 p-2 rounded-lg transition-colors ${
                          i === activeIncident ? "bg-[#0F172A]/60" : ""
                        }`}
                      >
                        <div className="w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0" style={{ background: inc.color }} />
                        <div className="min-w-0">
                          <p className="text-[9px] text-muted font-mono">· {inc.time}</p>
                          <p className="text-[11px] font-medium text-white leading-tight truncate">{inc.title}</p>
                          <p className="text-[9px] mt-0.5" style={{ color: inc.color }}>
                            {inc.platform} · {inc.risk}
                          </p>
                        </div>
                      </motion.div>
                    ))}
                  </div>

                  {/* Agent status mini */}
                  <div className="mt-auto pt-3 border-t border-[#334155]">
                    <p className="text-[9px] text-muted uppercase tracking-widest font-semibold mb-2">Agent Status</p>
                    <div className="flex gap-1.5 flex-wrap">
                      {["CMD","SAF","CRD","RTE","RES","RSP"].map((a, i) => (
                        <motion.span
                          key={a}
                          initial={{ scale: 0 }}
                          animate={inView ? { scale: 1 } : {}}
                          transition={{ delay: 0.8 + i * 0.05, type: "spring", stiffness: 300 }}
                          className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-[#22C55E]/15 text-[#22C55E]"
                        >
                          {a}
                        </motion.span>
                      ))}
                    </div>
                  </div>
                </motion.div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
