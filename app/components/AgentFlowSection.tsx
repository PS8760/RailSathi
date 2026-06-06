"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

const agents = [
  {
    id: "commander",
    name: "Commander Agent",
    role: "Orchestrates entire workflow",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.8" />
        <path
          d="M4 20c0-3.314 3.582-6 8-6s8 2.686 8 6"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    ),
    color: "#2563EB",
    bg: "#EFF6FF",
    border: "#BFDBFE",
    output: "Workflow initiated. Dispatching sub-agents for incident analysis.",
  },
  {
    id: "safety",
    name: "Safety Agent",
    role: "Analyses incident and severity",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <path
          d="M12 2L4 6v6c0 5.25 3.75 10.15 8 11.5C16.25 22.15 20 17.25 20 12V6l-8-4z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M9 12l2 2 4-4"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
    color: "#F59E0B",
    bg: "#FFFBEB",
    border: "#FDE68A",
    output:
      "Severity: HIGH. Train 12951 delay 90min. Platform 3 overcrowding risk detected.",
  },
  {
    id: "crowd",
    name: "Crowd Agent",
    role: "Predicts crowd impact",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <path
          d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="9" cy="7" r="4" stroke="currentColor" strokeWidth="1.8" />
        <path
          d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    ),
    color: "#8B5CF6",
    bg: "#F5F3FF",
    border: "#DDD6FE",
    output:
      "Platform 3 occupancy: 61% → 92%. Spillover risk to Platform 2 and 4 in 35 min.",
  },
  {
    id: "route",
    name: "Route Agent",
    role: "Identifies optimal platform & routes",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <path
          d="M3 12h18M3 6h18M3 18h18"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="9" cy="6" r="2" fill="currentColor" />
        <circle cx="15" cy="12" r="2" fill="currentColor" />
        <circle cx="9" cy="18" r="2" fill="currentColor" />
      </svg>
    ),
    color: "#0EA5E9",
    bg: "#F0F9FF",
    border: "#BAE6FD",
    output:
      "Redirect to Platform 5 (28% occupancy). Announce via PA. Gate 3-B optimal entry.",
  },
  {
    id: "resource",
    name: "Resource Agent",
    role: "Recommends resources",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <rect
          x="2"
          y="7"
          width="20"
          height="14"
          rx="2"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <path
          d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <path
          d="M12 12v4M10 14h4"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    ),
    color: "#22C55E",
    bg: "#F0FDF4",
    border: "#BBF7D0",
    output:
      "Deploy: 4 security personnel, 1 medical team, 2 crowd control barriers. ETA 8 min.",
  },
  {
    id: "response",
    name: "Response Agent",
    role: "Generates final action plan",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <path
          d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M14 2v6h6M9 13h6M9 17h4"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    ),
    color: "#EF4444",
    bg: "#FEF2F2",
    border: "#FECACA",
    output:
      "Action plan ready. 3 announcements queued. Staff alerted. Estimated crowd dispersion: 45 min.",
  },
];

export default function AgentFlowSection() {
  const [activeIndex, setActiveIndex] = useState(-1);
  const [running, setRunning] = useState(false);

  const runFlow = () => {
    if (running) return;
    setRunning(true);
    setActiveIndex(-1);
    agents.forEach((_, i) => {
      setTimeout(() => {
        setActiveIndex(i);
        if (i === agents.length - 1) {
          setTimeout(() => setRunning(false), 800);
        }
      }, i * 900);
    });
  };

  // Auto-run on mount
  useEffect(() => {
    const timer = setTimeout(() => runFlow(), 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section
      id="intelligence"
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
              Multi-Agent Architecture
            </p>
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-[#0F172A] mb-3">
              AI Agent Intelligence Flow
            </h2>
            <p className="text-[15px] text-[#64748B] max-w-lg">
              Multi-agent system working in sequence to deliver actionable
              recommendations in seconds.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={runFlow}
              disabled={running}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-md bg-[#2563EB] text-white text-[13px] font-medium hover:bg-[#1D4ED8] transition-colors duration-200 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                className={running ? "animate-spin" : ""}
              >
                {running ? (
                  <path
                    d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                ) : (
                  <path
                    d="M5 3l14 9-14 9V3z"
                    fill="currentColor"
                  />
                )}
              </svg>
              {running ? "Running..." : "Simulate Incident Flow"}
            </button>
            <a
              href="#simulation"
              className="text-[12px] font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors flex items-center gap-1"
            >
              See How It Works →
            </a>
          </div>
        </motion.div>

        {/* Agent Flow */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-8">
          {agents.map((agent, i) => {
            const isActive = activeIndex >= i;
            const isCurrent = activeIndex === i;
            return (
              <motion.div
                key={agent.id}
                animate={
                  isCurrent
                    ? { scale: [1, 1.03, 1] }
                    : { scale: 1 }
                }
                transition={{ duration: 0.3 }}
                className={`relative rounded-xl border p-4 transition-all duration-500 ${
                  isActive
                    ? `border-[${agent.border}] shadow-sm`
                    : "border-[#E2E8F0] bg-white opacity-50"
                }`}
                style={
                  isActive
                    ? { background: agent.bg, borderColor: agent.border }
                    : {}
                }
              >
                {/* Step connector */}
                {i < agents.length - 1 && (
                  <div className="absolute -right-[7px] top-1/2 -translate-y-1/2 z-10 hidden lg:block">
                    <div
                      className={`w-3.5 h-px transition-colors duration-500 ${
                        activeIndex > i ? "bg-[#2563EB]" : "bg-[#E2E8F0]"
                      }`}
                    />
                  </div>
                )}

                {/* Active pulse ring */}
                {isCurrent && (
                  <div
                    className="absolute inset-0 rounded-xl animate-ping opacity-20"
                    style={{ background: agent.bg, border: `1px solid ${agent.color}` }}
                  />
                )}

                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center mb-3 transition-colors duration-500"
                  style={
                    isActive
                      ? { background: agent.color + "20", color: agent.color }
                      : { background: "#F1F5F9", color: "#94A3B8" }
                  }
                >
                  {agent.icon}
                </div>
                <p
                  className="text-[12px] font-semibold leading-tight mb-1 transition-colors duration-500"
                  style={{ color: isActive ? agent.color : "#94A3B8" }}
                >
                  {agent.name}
                </p>
                <p className="text-[10px] text-[#94A3B8] leading-tight">
                  {agent.role}
                </p>

                {/* Status indicator */}
                {isActive && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="absolute top-3 right-3 w-2 h-2 rounded-full"
                    style={{ background: agent.color }}
                  />
                )}
              </motion.div>
            );
          })}
        </div>

        {/* Output log */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC]">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" />
              <div className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />
              <div className="w-2.5 h-2.5 rounded-full bg-[#22C55E]" />
              <span className="text-[11px] text-[#94A3B8] ml-2 font-mono uppercase tracking-wider">
                Agent Output Log
              </span>
            </div>
            <span className="text-[10px] text-[#22C55E] font-medium flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
              Live
            </span>
          </div>
          <div className="p-4 min-h-[80px] font-mono">
            <AnimatePresence mode="wait">
              {activeIndex >= 0 ? (
                <motion.div
                  key={activeIndex}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.3 }}
                  className="flex items-start gap-3"
                >
                  <span
                    className="text-[11px] font-bold uppercase tracking-wider flex-shrink-0"
                    style={{ color: agents[activeIndex].color }}
                  >
                    [{agents[activeIndex].name}]
                  </span>
                  <span className="text-[12px] text-[#475569]">
                    {agents[activeIndex].output}
                  </span>
                </motion.div>
              ) : (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-[12px] text-[#94A3B8]"
                >
                  Awaiting incident trigger...
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
