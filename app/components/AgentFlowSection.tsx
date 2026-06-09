"use client";

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence, useInView } from "framer-motion";

const SUBTLE = "var(--subtle)";
const HOVER_BG = "var(--hover-bg)";
const BORDER = "var(--border)";

const agents = [
  {
    id: "commander",
    name: "Commander",
    full: "Commander Agent",
    role: "Orchestrates entire workflow",
    color: "#2563EB", bg: "#EFF6FF", border: "#BFDBFE",
    icon: "M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 20c0-3.314 3.582-6 8-6s8 2.686 8 6",
    output: "Workflow initiated. Dispatching sub-agents for incident analysis on Train 12951.",
  },
  {
    id: "safety",
    name: "Safety",
    full: "Safety Agent",
    role: "Analyses incident severity",
    color: "#F59E0B", bg: "#FFFBEB", border: "#FDE68A",
    icon: "M12 2L4 6v6c0 5.25 3.75 10.15 8 11.5C16.25 22.15 20 17.25 20 12V6l-8-4zM9 12l2 2 4-4",
    output: "Severity: HIGH. Delay 90 min. Platform 3 overcrowding risk detected. Confidence 94%.",
  },
  {
    id: "crowd",
    name: "Crowd",
    full: "Crowd Agent",
    role: "Predicts crowd dynamics",
    color: "#8B5CF6", bg: "#F5F3FF", border: "#DDD6FE",
    icon: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 7a4 4 0 1 1 8 0 4 4 0 0 1-8 0M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
    output: "Platform 3: 61% → 92% in 22 min. Spillover to P2 & P4 predicted at T+35 min.",
  },
  {
    id: "route",
    name: "Route",
    full: "Route Agent",
    role: "Identifies optimal routing",
    color: "#0EA5E9", bg: "#F0F9FF", border: "#BAE6FD",
    icon: "M3 12h18M3 6h18M3 18h18",
    output: "Redirect to Platform 5 (28% occupancy). Gate 3-B optimal. PA Zone 4 activated.",
  },
  {
    id: "resource",
    name: "Resource",
    full: "Resource Agent",
    role: "Recommends deployment",
    color: "#22C55E", bg: "#F0FDF4", border: "#BBF7D0",
    icon: "M21 13.255A23.931 23.931 0 0 1 12 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2m4 6h.01M5 20h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2z",
    output: "Deploy: 4 security, 1 medical team, 2 crowd barriers. ETA 8 min. Cost: ₹4,200.",
  },
  {
    id: "response",
    name: "Response",
    full: "Response Agent",
    role: "Generates action plan",
    color: "#EF4444", bg: "#FEF2F2", border: "#FECACA",
    icon: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zM14 2v6h6M9 13h6M9 17h4",
    output: "Action plan complete. 3 PA queued. Staff en-route. Est. crowd dispersion: 45 min.",
  },
];

const LOG_LINES = [
  { prefix: "SYS",  text: "RailSathi v2.1 · Incident detected · Dispatching agents…", color: SUBTLE },
  ...agents.map(a => ({ prefix: a.id.toUpperCase().slice(0,3), text: a.output, color: a.color })),
  { prefix: "SYS",  text: "Action plan delivered in 65 seconds. Response teams notified.", color: "var(--green)" },
];

export default function AgentFlowSection() {
  const [active,  setActive]  = useState(-1);
  const [running, setRunning] = useState(false);
  const [logs,    setLogs]    = useState<typeof LOG_LINES>([]);
  const logRef   = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLDivElement>(null);
  const inView   = useInView(sectionRef, { once: true, margin: "-120px" });

  const runFlow = () => {
    if (running) return;
    setRunning(true);
    setActive(-1);
    setLogs([]);

    // First log line immediately
    setLogs([LOG_LINES[0]]);

    agents.forEach((_, i) => {
      setTimeout(() => {
        setActive(i);
        setLogs(prev => [...prev, LOG_LINES[i + 1]]);
        if (i === agents.length - 1) {
          setTimeout(() => {
            setLogs(prev => [...prev, LOG_LINES[LOG_LINES.length - 1]]);
            setRunning(false);
          }, 600);
        }
      }, i * 900 + 400);
    });
  };

  // Auto-run when section enters view
  useEffect(() => {
    if (inView) {
      const t = setTimeout(runFlow, 400);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView]);

  // Auto-scroll log
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [logs]);

  return (
    <section id="intelligence" className="bg-bg border-t border-border py-20" ref={sectionRef}>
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
            <p className="text-[11px] font-bold uppercase tracking-widest text-primary mb-3">Multi-Agent Architecture</p>
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-fg mb-3">
              AI Agent Intelligence Flow
            </h2>
            <p className="text-[15px] text-muted max-w-lg leading-relaxed">
              Six specialised agents coordinate in sequence to deliver a complete action
              plan in under 65 seconds.
            </p>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <button
              onClick={runFlow}
              disabled={running}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-primary text-white text-[13px] font-medium hover:bg-primary-hover transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <motion.svg
                width="13" height="13" viewBox="0 0 24 24" fill="none"
                animate={running ? { rotate: 360 } : { rotate: 0 }}
                transition={running ? { duration: 1, repeat: Infinity, ease: "linear" } : {}}
              >
                {running
                  ? <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  : <path d="M5 3l14 9-14 9V3z" fill="currentColor"/>
                }
              </motion.svg>
              {running ? "Running…" : "Simulate Flow"}
            </button>
            <a href="#simulation" className="text-[12px] font-medium text-primary hover:text-primary-hover transition-colors">
              See Simulation →
            </a>
          </div>
        </motion.div>

        {/* Agent cards grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
          {agents.map((agent, i) => {
            const isActive  = active >= i;
            const isCurrent = active === i;
            const isDone    = active > i;
            return (
              <motion.div
                key={agent.id}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.06 }}
                animate={isCurrent ? { y: [0, -4, 0] } : { y: 0 }}
                style={isActive ? { background: agent.bg, borderColor: agent.border } : {}}
                className={`relative rounded-2xl border-2 p-4 transition-all duration-500 cursor-default ${
                  isActive ? "shadow-sm" : "border-border bg-card-bg opacity-50"
                }`}
              >
                {/* Connector right */}
                {i < agents.length - 1 && (
                  <div className="absolute -right-[7px] top-1/2 -translate-y-1/2 z-10 hidden lg:flex items-center">
                    <motion.div
                      className="h-px"
                      style={{ background: isDone ? agent.color : BORDER, width: "14px" }}
                      animate={isDone ? { scaleX: [0, 1] } : {}}
                      transition={{ duration: 0.3 }}
                    />
                  </div>
                )}

                {/* Done checkmark */}
                <AnimatePresence>
                  {isDone && (
                    <motion.div
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 320, damping: 20 }}
                      className="absolute top-2.5 right-2.5 w-4 h-4 rounded-full flex items-center justify-center"
                      style={{ background: agent.color }}
                    >
                      <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                        <path d="M1 4l2 2 4-4" stroke="white" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </motion.div>
                  )}
                  {isCurrent && (
                    <motion.div
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: [1, 1.3, 1], opacity: 1 }}
                      transition={{ duration: 0.8, repeat: Infinity }}
                      className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full"
                      style={{ background: agent.color }}
                    />
                  )}
                </AnimatePresence>

                {/* Icon */}
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center mb-3 transition-all duration-400"
                  style={isActive
                    ? { background: agent.color + "22", color: agent.color }
                    : { background: HOVER_BG, color: SUBTLE }
                  }
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d={agent.icon} />
                  </svg>
                </div>

                <p
                  className="text-[12px] font-bold leading-tight mb-1 transition-colors duration-400"
                  style={{ color: isActive ? agent.color : SUBTLE }}
                >
                  {agent.name}
                </p>
                <p className="text-[10px] text-subtle leading-tight">{agent.role}</p>
              </motion.div>
            );
          })}
        </div>

        {/* Terminal log */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="rounded-2xl border border-[#1E293B] bg-[#0B1120] overflow-hidden"
        >
          {/* Chrome */}
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#1E293B] bg-[#0F172A]">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-[#EF4444]/70" />
              <div className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]/70" />
              <div className="w-2.5 h-2.5 rounded-full bg-[#22C55E]/70" />
                  <span className="ml-2 text-[10px] text-muted font-mono uppercase tracking-wider">agent.output.log</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className={`w-1.5 h-1.5 rounded-full ${running ? "bg-green animate-pulse" : "bg-muted"}`} />
              <span className="text-[10px] text-muted font-mono">{running ? "running" : active >= 0 ? "completed" : "idle"}</span>
            </div>
          </div>

          {/* Log lines */}
          <div ref={logRef} className="p-4 h-28 overflow-y-auto font-mono">
            <AnimatePresence>
              {logs.length === 0 ? (
                <motion.p
                  key="idle"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-[11px] text-[#334155] dark:text-muted"
                >
                  $ awaiting incident trigger…
                </motion.p>
              ) : (
                logs.map((line, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.2 }}
                    className="flex items-start gap-2.5 mb-1"
                  >
                    <span className="text-[9px] font-bold uppercase tracking-widest flex-shrink-0 mt-0.5" style={{ color: line.color }}>
                      [{line.prefix}]
                    </span>
                    <span className="text-[11px] text-subtle leading-relaxed">{line.text}</span>
                  </motion.div>
                ))
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
