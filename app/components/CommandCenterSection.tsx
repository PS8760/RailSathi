"use client";

import { motion } from "framer-motion";

const incidents = [
  {
    time: "09:41",
    title: "Train 12951 Delay",
    platform: "Platform 3 · High Risk",
    color: "#EF4444",
  },
  {
    time: "08:32",
    title: "Platform Congestion",
    platform: "Platform 2 · Medium Risk",
    color: "#F59E0B",
  },
  {
    time: "07:55",
    title: "Signal Fault Cleared",
    platform: "Line 4 · Resolved",
    color: "#22C55E",
  },
];

const lineMapSegments = [
  { x1: 40, y1: 80, x2: 120, y2: 80, active: true },
  { x1: 120, y1: 80, x2: 200, y2: 50, active: true },
  { x1: 200, y1: 50, x2: 300, y2: 50, active: false },
  { x1: 300, y1: 50, x2: 380, y2: 80, active: true },
  { x1: 380, y1: 80, x2: 460, y2: 80, active: true },
  { x1: 120, y1: 80, x2: 160, y2: 130, active: true },
  { x1: 160, y1: 130, x2: 280, y2: 130, active: true },
  { x1: 280, y1: 130, x2: 380, y2: 80, active: false },
];

const stations = [
  { cx: 40, cy: 80, label: "CST", active: true },
  { cx: 120, cy: 80, label: "Dadar", active: true },
  { cx: 200, cy: 50, label: "Kurla", active: false, alert: true },
  { cx: 300, cy: 50, label: "Thane", active: false },
  { cx: 380, cy: 80, label: "Kalyan", active: true },
  { cx: 460, cy: 80, label: "Badlapur", active: true },
  { cx: 160, cy: 130, label: "Bandra", active: true },
  { cx: 280, cy: 130, label: "Andheri", active: true },
];

export default function CommandCenterSection() {
  return (
    <section
      id="command-center"
      className="bg-[#F8FAFC] border-t border-[#E2E8F0] py-20"
    >
      <div className="max-w-7xl mx-auto px-6">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12"
        >
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#2563EB] mb-3">
              Product Preview
            </p>
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-[#0F172A] mb-3">
              See RailSathi in Action
            </h2>
            <p className="text-[15px] text-[#64748B] max-w-lg">
              Explore the full command center. Monitor live incidents, view agent
              insights and track actions in real-time.
            </p>
          </div>
          <a
            href="#simulation"
            className="inline-flex items-center gap-2 h-10 px-5 rounded-md bg-[#0F172A] text-white text-[13px] font-medium hover:bg-[#1E293B] transition-colors duration-200 whitespace-nowrap"
          >
            Enter Command Center
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path
                d="M2 6h8M7 3l3 3-3 3"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </a>
        </motion.div>

        {/* Dashboard mockup */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="rounded-2xl border border-[#1E293B] bg-[#0F172A] overflow-hidden shadow-2xl"
        >
          {/* Window chrome */}
          <div className="flex items-center justify-between px-5 py-3 border-b border-[#1E293B]">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-[#EF4444]/80" />
              <div className="w-3 h-3 rounded-full bg-[#F59E0B]/80" />
              <div className="w-3 h-3 rounded-full bg-[#22C55E]/80" />
              <span className="ml-3 text-[11px] text-[#475569] font-mono hidden sm:inline">
                RailSathi — Command Center · Mumbai Central
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-[#22C55E] font-medium flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
                Live
              </span>
            </div>
          </div>

          {/* Dashboard body */}
          <div className="flex min-h-[480px] overflow-x-auto">
            {/* Sidebar */}
            <div className="w-12 bg-[#0B1120] border-r border-[#1E293B] flex flex-col items-center py-4 gap-5 flex-shrink-0">
              {[
                // Grid
                <svg key="grid" width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <rect x="3" y="3" width="7" height="7" rx="1" stroke="#475569" strokeWidth="1.8"/>
                  <rect x="14" y="3" width="7" height="7" rx="1" stroke="#475569" strokeWidth="1.8"/>
                  <rect x="3" y="14" width="7" height="7" rx="1" stroke="#475569" strokeWidth="1.8"/>
                  <rect x="14" y="14" width="7" height="7" rx="1" stroke="#2563EB" strokeWidth="1.8"/>
                </svg>,
                // Map
                <svg key="map" width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3V7z" stroke="#475569" strokeWidth="1.8" strokeLinejoin="round"/>
                </svg>,
                // Alert
                <svg key="alert" width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" stroke="#475569" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>,
                // Settings
                <svg key="settings" width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="3" stroke="#475569" strokeWidth="1.8"/>
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" stroke="#475569" strokeWidth="1.8"/>
                </svg>,
              ].map((icon, i) => (
                <div
                  key={i}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                    i === 0 ? "bg-[#1E293B]" : "hover:bg-[#1E293B]/50"
                  }`}
                >
                  {icon}
                </div>
              ))}
            </div>

            {/* Main content */}
            <div className="flex-1 p-5 flex flex-col gap-4 min-w-[480px]">
              {/* Top bar */}
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-[#475569] uppercase tracking-wider font-medium">
                    Operational Overview
                  </p>
                  <p className="text-[15px] font-semibold text-white mt-0.5">
                    Mumbai Central Station
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[#475569] font-mono">
                    09:41 AM · 24 May 2025
                  </span>
                </div>
              </div>

              {/* Metrics strip */}
              <div className="grid grid-cols-4 gap-3">
                {[
                  { label: "Active Incidents", value: "07", sub: "2 critical", color: "#EF4444" },
                  { label: "Affected Passengers", value: "12.5K", sub: "+1.2K pending", color: "#F59E0B" },
                  { label: "Avg. Response Time", value: "17 min", sub: "traditional", color: "#94A3B8" },
                  { label: "System Health", value: "99.6%", sub: "all systems", color: "#22C55E" },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="rounded-lg bg-[#1E293B] border border-[#334155] p-3"
                  >
                    <p className="text-[9px] text-[#475569] uppercase tracking-wider font-medium mb-1">
                      {m.label}
                    </p>
                    <p
                      className="text-[20px] font-bold leading-none"
                      style={{ color: m.color }}
                    >
                      {m.value}
                    </p>
                    <p className="text-[9px] text-[#475569] mt-1">{m.sub}</p>
                  </div>
                ))}
              </div>

              {/* Map + Incidents */}
              <div className="grid grid-cols-5 gap-3 flex-1">
                {/* Live line map */}
                <div className="col-span-3 rounded-lg bg-[#1E293B] border border-[#334155] p-4">
                  <p className="text-[9px] text-[#475569] uppercase tracking-wider font-medium mb-4">
                    Live Station Map
                  </p>
                  <svg
                    viewBox="0 0 500 170"
                    className="w-full"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    {/* Track lines */}
                    {lineMapSegments.map((seg, i) => (
                      <line
                        key={i}
                        x1={seg.x1}
                        y1={seg.y1}
                        x2={seg.x2}
                        y2={seg.y2}
                        stroke={seg.active ? "#334155" : "#1E293B"}
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    ))}

                    {/* Heat zone for congested area */}
                    <ellipse
                      cx="200"
                      cy="50"
                      rx="28"
                      ry="18"
                      fill="rgba(239,68,68,0.15)"
                    />

                    {/* Station nodes */}
                    {stations.map((s) => (
                      <g key={s.label}>
                        <circle
                          cx={s.cx}
                          cy={s.cy}
                          r="5"
                          fill={s.alert ? "#EF4444" : s.active ? "#2563EB" : "#334155"}
                          stroke={s.alert ? "#FCA5A5" : s.active ? "#BFDBFE" : "#475569"}
                          strokeWidth="1.5"
                        />
                        <text
                          x={s.cx}
                          y={s.cy + 14}
                          textAnchor="middle"
                          fill="#475569"
                          fontSize="8"
                          fontFamily="monospace"
                        >
                          {s.label}
                        </text>
                      </g>
                    ))}

                    {/* Train indicator */}
                    <motion.circle
                      cx={160}
                      cy={80}
                      r="4"
                      fill="#22C55E"
                      animate={{ cx: [160, 200, 200] }}
                      transition={{
                        duration: 3,
                        repeat: Infinity,
                        repeatType: "reverse",
                        ease: "easeInOut",
                      }}
                    />
                  </svg>
                </div>

                {/* Recent incidents */}
                <div className="col-span-2 rounded-lg bg-[#1E293B] border border-[#334155] p-4">
                  <p className="text-[9px] text-[#475569] uppercase tracking-wider font-medium mb-4">
                    Recent Incidents
                  </p>
                  <div className="flex flex-col gap-3">
                    {incidents.map((inc) => (
                      <div
                        key={inc.time}
                        className="flex items-start gap-3"
                      >
                        <div
                          className="w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0"
                          style={{ background: inc.color }}
                        />
                        <div className="min-w-0">
                          <p className="text-[10px] text-[#94A3B8] font-mono mb-0.5">
                            · {inc.time}
                          </p>
                          <p className="text-[11px] font-medium text-white leading-tight">
                            {inc.title}
                          </p>
                          <p
                            className="text-[10px] mt-0.5"
                            style={{ color: inc.color }}
                          >
                            {inc.platform}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
