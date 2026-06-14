"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useIncidentStore, type LiveIncident } from "../context/IncidentStore";

const PRESET_SCENARIOS = [
  {
    id: "motor-seizure",
    title: "Vande Bharat Traction Motor Seizure",
    incidentType: "SIGNAL_FAILURE",
    incidentDescription: "Train 22226 Vande Bharat Express catastrophic traction motor seizure at KM 54.2 between Karjat and Kalyan. Train halted on main line. Smoke visible from coach C3. 820 passengers on board. Platform 2 at Kalyan Junction at 62% occupancy.",
    stationCode: "KYN",
    stationName: "Kalyan Junction",
    severity: 8,
    affectedPassengers: 14200,
    platformOccupancy: 62,
    currentCrowd: 620,
    platformCapacity: 1000,
  },
  {
    id: "ohe-snap",
    title: "OHE Wire Snap at Lonavala Platform 3",
    incidentType: "POWER_FAILURE",
    incidentDescription: "Overhead Equipment wire snapped at Lonavala Station Platform 3. Sparking observed. Train 11007 Deccan Express halted. Platform 3 at 79% occupancy. Evacuation required.",
    stationCode: "LNL",
    stationName: "Lonavala",
    severity: 7,
    affectedPassengers: 8200,
    platformOccupancy: 79,
    currentCrowd: 790,
    platformCapacity: 1000,
  },
  {
    id: "stampede",
    title: "Critical Platform Congestion — Kalyan P2",
    incidentType: "PLATFORM_CONGESTION",
    incidentDescription: "Platform 2 at Kalyan Junction reached 91% occupancy. Crowd surge near entry gates. RPF reports pushing near platform edge. Medical team on standby. 1,400 passengers on platform, capacity 1,500.",
    stationCode: "KYN",
    stationName: "Kalyan Junction",
    severity: 9,
    affectedPassengers: 1400,
    platformOccupancy: 91,
    currentCrowd: 1365,
    platformCapacity: 1500,
  },
];

function incidentToScenario(inc: LiveIncident) {
  return {
    id: inc.id,
    title: inc.title,
    incidentType: inc.type,
    incidentDescription: inc.ingressReports[0]?.text ?? inc.title,
    stationCode: inc.stationCode,
    stationName: inc.location,
    severity: inc.severity,
    affectedPassengers: inc.affectedPassengers || 500,
    platformOccupancy: 70,
    currentCrowd: 700,
    platformCapacity: 1000,
  };
}

const AGENTS = [
  { key: "safety",   name: "Safety Agent",   color: "#F59E0B", desc: "LLM incident verification + rule validation" },
  { key: "crowd",    name: "Crowd Agent",    color: "#8B5CF6", desc: "Platform density analysis + T+15/30/60 prediction" },
  { key: "route",    name: "Route Agent",    color: "#0EA5E9", desc: "Optimal routing + bypass feasibility" },
  { key: "resource", name: "Resource Agent", color: "#22C55E", desc: "3-law resource allocation (match/proximity/medical)" },
  { key: "response", name: "Response Agent", color: "#EF4444", desc: "PA script + station directives broadcast" },
] as const;

type AgentKey = typeof AGENTS[number]["key"];

interface LogLine { time: string; prefix: string; color: string; text: string; }

function nowTime() {
  return new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
}

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

export default function AgentSimulation({ compact = false, initialScenario = null }: { compact?: boolean; initialScenario?: any }) {
  const [scenario, setScenario] = useState(() => initialScenario ?? PRESET_SCENARIOS[0]);
  const [running, setRunning] = useState(false);
  const [states, setStates] = useState<Record<AgentKey, "idle" | "running" | "done">>({
    safety: "idle", crowd: "idle", route: "idle", resource: "idle", response: "idle",
  });
  const [outputs, setOutputs] = useState<Record<AgentKey, any>>({
    safety: null, crowd: null, route: null, resource: null, response: null,
  });
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [result, setResult] = useState<any>(null);
  const [elapsed, setElapsed] = useState(0);
  const [pushed, setPushed] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const t0 = useRef(0);
  const { applyPipeline, incidents } = useIncidentStore();

  const liveScenarios = incidents
    .filter(i => ["INGRESS", "ASSESSING", "VERIFIED", "ACTION_READY"].includes(i.status) && !i.scenarioId)
    .map(incidentToScenario);

  const SCENARIOS = [...liveScenarios, ...PRESET_SCENARIOS];

  const log = useCallback((prefix: string, color: string, text: string) => {
    setLogs(p => [...p, { time: nowTime(), prefix, color, text }]);
  }, []);

  useEffect(() => {
    if (initialScenario) { setScenario(initialScenario); reset(); }
  }, [initialScenario?.id]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [logs]);

  const reset = useCallback(() => {
    setResult(null);
    setLogs([]);
    setPushed(false);
    setElapsed(0);
    setStates({ safety: "idle", crowd: "idle", route: "idle", resource: "idle", response: "idle" });
    setOutputs({ safety: null, crowd: null, route: null, resource: null, response: null });
  }, []);

  const run = useCallback(async () => {
    if (running) return;
    reset();
    setRunning(true);
    t0.current = Date.now();
    timerRef.current = setInterval(() => setElapsed(Date.now() - t0.current), 80);

    log("SYS", "#475569", "Incident received — " + scenario.title);
    log("SYS", "#475569", scenario.stationName + " · Severity " + scenario.severity + "/10 · " + scenario.affectedPassengers.toLocaleString() + " pax at risk");
    log("SYS", "#2563EB", "Dispatching 5-agent pipeline...");

    const keys: AgentKey[] = ["safety", "crowd", "route", "resource", "response"];

    // Fire real API immediately while animation plays
    const apiPromise = fetch("/api/agents/pipeline", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        incidentTitle:       scenario.title,
        incidentType:        scenario.incidentType,
        incidentDescription: scenario.incidentDescription,
        stationCode:         scenario.stationCode,
        stationName:         scenario.stationName,
        severity:            scenario.severity,
        affectedPassengers:  scenario.affectedPassengers,
        platformOccupancy:   scenario.platformOccupancy,
        currentCrowd:        scenario.currentCrowd,
        platformCapacity:    scenario.platformCapacity,
      }),
    });

    // Animate agents firing one-by-one (400ms apart = ~2s visual)
    for (const k of keys) {
      const a = AGENTS.find(x => x.key === k)!;
      setStates(p => ({ ...p, [k]: "running" }));
      log(k.toUpperCase().slice(0, 3), a.color, a.desc);
      await sleep(400);
    }

    try {
      const res = await apiPromise;
      const json = await res.json();

      if (json.success) {
        const data = json.data;
        // Reveal each agent result with 180ms gap
        for (const k of keys) {
          const out = data.stages[k];
          setOutputs(p => ({ ...p, [k]: out?.output }));
          setStates(p => ({ ...p, [k]: "done" }));
          const a = AGENTS.find(x => x.key === k)!;
          log(k.toUpperCase().slice(0, 3), a.color, "Done in " + (out?.ms ?? 0) + "ms");
          await sleep(180);
        }
        if (timerRef.current) clearInterval(timerRef.current);
        setElapsed(data.totalMs);
        setResult(data);
        log("SYS", "#22C55E", "Pipeline complete — " + data.totalMs + "ms total · Action plan ready");
      } else {
        log("SYS", "#EF4444", "Error: " + json.error);
        keys.forEach(k => setStates(p => p[k] === "running" ? { ...p, [k]: "idle" } : p));
      }
    } catch (e) {
      log("SYS", "#EF4444", "Network error: " + (e instanceof Error ? e.message : "unknown"));
      keys.forEach(k => setStates(p => p[k] === "running" ? { ...p, [k]: "idle" } : p));
    } finally {
      if (timerRef.current) clearInterval(timerRef.current);
      setRunning(false);
    }
  }, [running, scenario, log, reset]);

  const pushToDashboards = useCallback(async () => {
    if (!result || pushed) return;
    await fetch("/api/live-state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "fileReport",
        title: scenario.title,
        type: scenario.incidentType,
        location: scenario.stationName,
        stationCode: scenario.stationCode,
        description: scenario.incidentDescription,
        severity: scenario.severity,
        reportedBy: "Simulation Engine",
      }),
    });
    const listRes = await fetch("/api/live-state");
    const listData = await listRes.json();
    const newInc = listData.incidents.find((i: any) => i.title === scenario.title);
    if (newInc) {
      await applyPipeline(newInc.id, result, "Simulation Engine");
    }
    setPushed(true);
    log("SYS", "#22C55E", "Pushed to all dashboards — Ops, Station, Admin notified");
  }, [result, pushed, applyPipeline, scenario, log]);

  const allDone = Object.values(states).every(s => s === "done");

  return (
    <div className={compact ? "space-y-4" : "max-w-7xl mx-auto px-5 py-8 space-y-5"}>

      {!compact && (
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#2563EB] mb-2">Multi-Agent Simulation Engine</p>
          <h1 className="text-[28px] font-bold text-[#0F172A]">Live Agent Pipeline</h1>
          <p className="text-[14px] text-[#64748B] mt-1 max-w-2xl">
            Real agents. Real logic. Watch Safety to Crowd to Route to Resource to Response fire sequentially.
          </p>
        </div>
      )}

      {initialScenario && (
        <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE]">
          <span className="w-2 h-2 rounded-full bg-[#2563EB] flex-shrink-0" />
          <p className="text-[11px] font-semibold text-[#1E40AF]">
            Pre-filled from verified passenger report — {initialScenario.title}
          </p>
        </div>
      )}

      {liveScenarios.length > 0 && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FFFBEB] border border-[#FDE68A]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] animate-pulse flex-shrink-0" />
          <p className="text-[11px] font-semibold text-[#92400E]">
            {liveScenarios.length} live incident{liveScenarios.length > 1 ? "s" : ""} filed — shown first
          </p>
        </div>
      )}

      {/* Scenario selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {SCENARIOS.map(s => {
          const isLive = liveScenarios.some(l => l.id === s.id);
          const sColor = s.severity >= 9 ? "#EF4444" : s.severity >= 7 ? "#F59E0B" : "#2563EB";
          return (
            <motion.button key={s.id} whileTap={{ scale: 0.98 }} disabled={running}
              onClick={() => { if (!running) { setScenario(s); reset(); } }}
              className={`text-left p-4 rounded-2xl border-2 transition-all disabled:opacity-50 ${
                scenario.id === s.id ? "border-[#2563EB] bg-[#EFF6FF]" : "border-[#E2E8F0] bg-white hover:border-[#BFDBFE]"
              }`}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5">
                  {isLive && (
                    <span className="text-[8px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded-full bg-[#FFFBEB] text-[#F59E0B] border border-[#FDE68A]">Live</span>
                  )}
                  <span className="text-[8px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded-full" style={{ color: sColor, background: sColor + "18" }}>
                    Sev {s.severity}/10
                  </span>
                </div>
                <span className="text-[8px] font-mono text-[#94A3B8]">{s.stationCode}</span>
              </div>
              <p className="text-[12px] font-semibold text-[#0F172A] leading-snug">{s.title}</p>
              <p className="text-[10px] text-[#64748B] mt-1">{s.affectedPassengers.toLocaleString()} pax at risk</p>
            </motion.button>
          );
        })}
      </div>

      {/* Pipeline + terminal */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-5">

        {/* Agent pipeline cards */}
        <div className="space-y-3">

          {/* Run button + timer */}
          <div className="flex items-center gap-4">
            <button onClick={run} disabled={running}
              className="h-11 px-6 rounded-xl text-white text-[13px] font-bold flex items-center gap-2 transition-colors disabled:opacity-60"
              style={{ background: running ? "#334155" : "#2563EB" }}>
              {running ? (
                <>
                  <motion.div animate={{ rotate: 360 }} transition={{ duration: 0.9, repeat: Infinity, ease: "linear" }}
                    className="w-4 h-4 rounded-full border-2 border-white border-t-transparent" />
                  Running...
                </>
              ) : (
                <>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M5 3l14 9-14 9V3z"/></svg>
                  Run Pipeline
                </>
              )}
            </button>
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full transition-colors ${running ? "bg-[#22C55E] animate-pulse" : allDone && result ? "bg-[#22C55E]" : "bg-[#CBD5E1]"}`} />
              <span className="font-mono text-[14px] font-bold" style={{ color: running || (allDone && result) ? "#22C55E" : "#94A3B8" }}>
                {result ? result.totalMs + "ms" : running ? elapsed + "ms" : "—"}
              </span>
              {result && <span className="text-[10px] text-[#94A3B8]">vs ~15 min traditional</span>}
            </div>
          </div>

          {/* Agent cards */}
          {AGENTS.map((agent, i) => {
            const state = states[agent.key];
            const output = outputs[agent.key];
            const isActive = state === "running";
            const isDone = state === "done";
            return (
              <motion.div key={agent.key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                className="rounded-2xl border overflow-hidden transition-all duration-300"
                style={{
                  borderColor: isDone ? agent.color + "40" : isActive ? agent.color + "60" : "#E2E8F0",
                  background:  isDone ? agent.color + "08" : isActive ? agent.color + "06" : "white",
                }}>
                <div className="flex items-center gap-3 px-4 py-3">
                  <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: agent.color + "18" }}>
                    {isDone ? (
                      <svg width="14" height="14" viewBox="0 0 12 12" fill="none">
                        <path d="M2 6l3 3 5-5" stroke={agent.color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    ) : isActive ? (
                      <motion.div className="w-3 h-3 rounded-full" style={{ background: agent.color }}
                        animate={{ scale: [1, 1.4, 1], opacity: [1, 0.5, 1] }} transition={{ duration: 0.7, repeat: Infinity }} />
                    ) : (
                      <div className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-[13px] font-bold" style={{ color: isDone || isActive ? agent.color : "#94A3B8" }}>
                        {agent.name}
                      </p>
                      {isActive && (
                        <motion.span animate={{ opacity: [1, 0.4, 1] }} transition={{ duration: 0.8, repeat: Infinity }}
                          className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full"
                          style={{ color: agent.color, background: agent.color + "20" }}>
                          Processing
                        </motion.span>
                      )}
                      {isDone && result && (
                        <span className="text-[9px] font-mono text-[#94A3B8]">{result.stages[agent.key]?.ms}ms</span>
                      )}
                    </div>
                    <p className="text-[10px] text-[#94A3B8] mt-0.5">{agent.desc}</p>
                  </div>
                  {i < AGENTS.length - 1 && (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" className="flex-shrink-0"
                      style={{ color: isDone ? agent.color : "#CBD5E1" }}>
                      <path d="M5 12h14M12 5l7 7-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  )}
                </div>

                <AnimatePresence>
                  {output && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                      className="border-t px-4 py-3 overflow-hidden" style={{ borderColor: agent.color + "30" }}>
                      <AgentOutputCard agentKey={agent.key} color={agent.color} output={output} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}

          {/* Push to dashboards */}
          <AnimatePresence>
            {allDone && result && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="rounded-2xl border-2 border-[#22C55E]/40 bg-[#F0FDF4] p-4">
                <p className="text-[12px] font-semibold text-[#166534] mb-3">
                  Pipeline complete. Push this incident to all dashboards.
                </p>
                {!pushed ? (
                  <button onClick={pushToDashboards}
                    className="w-full h-11 rounded-xl bg-[#22C55E] text-white text-[13px] font-bold flex items-center justify-center gap-2 hover:bg-[#16A34A] transition-colors">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M22 2L11 13M22 2L15 22l-4-9-9-4 19-7z"/>
                    </svg>
                    Push to All Dashboards
                  </button>
                ) : (
                  <div className="flex items-center gap-2 justify-center p-2.5 rounded-xl bg-[#22C55E]/20">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#22C55E" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                    </svg>
                    <p className="text-[12px] font-bold text-[#166534]">Ops + Station + Admin dashboards notified</p>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Terminal log */}
        <div className="rounded-2xl border border-[#1E293B] bg-[#0B1120] overflow-hidden flex flex-col" style={{ maxHeight: 600 }}>
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#1E293B] bg-[#0F172A]">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-[#EF4444]/70" />
              <div className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]/70" />
              <div className="w-2.5 h-2.5 rounded-full bg-[#22C55E]/70" />
              <span className="ml-2 text-[9px] text-[#475569] font-mono uppercase tracking-wider">agent.pipeline.log</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className={`w-1.5 h-1.5 rounded-full ${running ? "bg-[#22C55E] animate-pulse" : allDone && result ? "bg-[#22C55E]" : "bg-[#334155]"}`} />
              <span className="text-[9px] text-[#475569] font-mono">{running ? "running" : allDone && result ? "complete" : "idle"}</span>
            </div>
          </div>
          <div ref={logRef} className="flex-1 overflow-y-auto p-4 font-mono space-y-1" style={{ minHeight: 200 }}>
            {logs.length === 0 ? (
              <p className="text-[11px] text-[#334155]">$ awaiting pipeline trigger...</p>
            ) : (
              logs.map((line, i) => (
                <motion.div key={i} initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.15 }}
                  className="flex items-start gap-2.5">
                  <span className="text-[9px] text-[#334155] flex-shrink-0 tabular-nums">{line.time}</span>
                  <span className="text-[9px] font-bold uppercase tracking-widest flex-shrink-0 w-10" style={{ color: line.color }}>[{line.prefix}]</span>
                  <span className="text-[10px] text-[#94A3B8] leading-relaxed">{line.text}</span>
                </motion.div>
              ))
            )}
            {running && (
              <motion.div animate={{ opacity: [1, 0] }} transition={{ duration: 0.8, repeat: Infinity }}
                className="text-[11px] text-[#334155]">|</motion.div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Agent output card renderer ───────────────────────────────────────────────

function AgentOutputCard({ agentKey, color, output }: { agentKey: string; color: string; output: any }) {
  if (!output) return null;

  if (agentKey === "safety") {
    const riskColor = output.riskCategory === "HIGH" || output.riskCategory === "CRITICAL" ? "#EF4444" : output.riskCategory === "MEDIUM" ? "#F59E0B" : "#22C55E";
    return (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { label: "Severity",   value: output.severity + "/10",                            color: riskColor },
          { label: "Risk",       value: output.riskCategory,                                color: riskColor },
          { label: "Urgency",    value: output.urgency,                                     color: "#F59E0B" },
          { label: "Confidence", value: Math.round((output.confidence ?? 0) * 100) + "%",  color: "#2563EB" },
        ].map(item => (
          <div key={item.label} className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-2.5">
            <p className="text-[8px] text-[#94A3B8] uppercase tracking-wider font-semibold mb-0.5">{item.label}</p>
            <p className="text-[13px] font-bold" style={{ color: item.color }}>{item.value}</p>
          </div>
        ))}
        {(output.escalationRequired || output.requiresHumanReview) && (
          <div className="col-span-2 sm:col-span-4 flex gap-2 flex-wrap">
            {output.escalationRequired && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#EF4444] border border-[#FECACA]">Escalation Required</span>}
            {output.requiresHumanReview && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#FFFBEB] text-[#F59E0B] border border-[#FDE68A]">Human Review</span>}
          </div>
        )}
      </div>
    );
  }

  if (agentKey === "crowd") {
    const c = output.riskLevel === "CRITICAL" ? "#EF4444" : output.riskLevel === "HIGH" ? "#F59E0B" : color;
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-[#0F172A]">{output.platform}</span>
          <span className="text-[16px] font-black" style={{ color: c }}>{output.occupancyPercent}%</span>
        </div>
        <div className="h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
          <motion.div className="h-full rounded-full" style={{ background: c }}
            initial={{ width: 0 }} animate={{ width: Math.min(output.occupancyPercent, 100) + "%" }} transition={{ duration: 0.8 }} />
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[{ label: "T+15m", value: output.prediction?.min15 }, { label: "T+30m", value: output.prediction?.min30 }, { label: "T+60m", value: output.prediction?.min60 }].map(p => (
            <div key={p.label} className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-2 text-center">
              <p className="text-[8px] text-[#94A3B8] mb-0.5">{p.label}</p>
              <p className="text-[12px] font-bold" style={{ color }}>{p.value}</p>
            </div>
          ))}
        </div>
        <span className="text-[9px] font-bold px-2 py-0.5 rounded-full" style={{ color: c, background: c + "15" }}>{output.riskLevel} risk</span>
      </div>
    );
  }

  if (agentKey === "route") {
    return (
      <div className="space-y-2">
        <p className="text-[12px] font-semibold text-[#0F172A] leading-snug">{output.strategy}</p>
        <div className="flex gap-2">
          <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 flex-1">
            <p className="text-[8px] text-[#94A3B8] mb-0.5">Delay Saved</p>
            <p className="text-[14px] font-black text-[#22C55E]">{output.delaySavedLabel}</p>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 flex-1">
            <p className="text-[8px] text-[#94A3B8] mb-0.5">Shutdown</p>
            <p className="text-[12px] font-bold" style={{ color: output.shutdownRequired ? "#EF4444" : "#22C55E" }}>
              {output.shutdownRequired ? "Required" : "No"}
            </p>
          </div>
        </div>
        {output.affectedTrains?.slice(0, 2).map((t: any) => (
          <p key={t.trainNo} className="text-[10px] text-[#64748B]">
            <span className="font-bold text-[#0EA5E9]">{t.trainNo}</span> to {t.action}
          </p>
        ))}
      </div>
    );
  }

  if (agentKey === "resource") {
    const typeColor: Record<string, string> = { RPF: "#EF4444", ENGINEERING: "#F59E0B", MEDICAL: "#22C55E", FIRE: "#EF4444", MATERIAL: "#2563EB" };
    return (
      <div className="space-y-2">
        {output.units?.map((u: any, i: number) => (
          <div key={i} className="flex items-center gap-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-2.5">
            <div className="w-7 h-7 rounded-md flex items-center justify-center font-black text-[11px] flex-shrink-0"
              style={{ background: (typeColor[u.type] ?? color) + "20", color: typeColor[u.type] ?? color }}>{u.count}</div>
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-semibold text-[#0F172A]">{u.type}</p>
              <p className="text-[9px] text-[#94A3B8] truncate">From {u.sourceBase}</p>
            </div>
            <span className="text-[10px] font-bold text-[#F59E0B] flex-shrink-0">ETA {u.etaMins}m</span>
          </div>
        ))}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] text-[#64748B]">Total: <span className="font-black text-[#0F172A]">{output.totalPersonnel} personnel</span></span>
          {output.medicalRequired    && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#F0FDF4] text-[#22C55E] border border-[#BBF7D0]">Medical Required</span>}
          {output.evacuationRequired && <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#EF4444] border border-[#FECACA]">Evacuation Required</span>}
        </div>
      </div>
    );
  }

  if (agentKey === "response") {
    const toneColor: Record<string, string> = { EMERGENCY: "#EF4444", URGENT: "#F59E0B", ALERT: "#2563EB", CALM: "#22C55E" };
    const tc = toneColor[output.toneLevel] ?? color;
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-[9px] font-bold px-2 py-0.5 rounded-full" style={{ color: tc, background: tc + "15" }}>{output.toneLevel} tone</span>
          <span className="text-[9px] text-[#94A3B8]">{output.broadcastChannels?.length} channels</span>
        </div>
        <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-3">
          <p className="text-[8px] text-[#94A3B8] uppercase tracking-wider mb-1">PA Script</p>
          <p className="text-[11px] text-[#475569] leading-relaxed italic">&ldquo;{output.paScript?.slice(0, 200)}...&rdquo;</p>
        </div>
        {output.stationDirectives?.[0] && (
          <div>
            <p className="text-[9px] text-[#94A3B8] uppercase tracking-wider mb-1">{output.stationDirectives[0].stationName} Directives</p>
            {output.stationDirectives[0].actions?.slice(0, 3).map((a: string, i: number) => (
              <p key={i} className="text-[10px] text-[#475569] flex items-start gap-1.5">
                <span style={{ color: tc }} className="flex-shrink-0">-</span>{a}
              </p>
            ))}
          </div>
        )}
      </div>
    );
  }

  return null;
}
