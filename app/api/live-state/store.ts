/**
 * Server-side shared incident store.
 *
 * Module-level variables persist across all Next.js API route requests
 * in the same server process. This is the single source of truth that
 * all browser tabs poll — Ops, Station Manager, Passenger — and all
 * mutations (file report, approve route, broadcast PA) write to.
 *
 * This solves the core problem: React context lives per-tab.
 * This store lives on the server, shared by all tabs simultaneously.
 */

import type { LiveIncident, CorridorSegment } from "@/app/context/IncidentStore";
import { RAILWAY_SCENARIOS } from "@/app/context/simulationData";

// ─── Seed incidents from scenarios ───────────────────────────────────────────

function seed(): LiveIncident[] {
  return RAILWAY_SCENARIOS.map((s, index) => {
    const isCritical = s.liveTelemetry.stampedeRiskRating === "HIGH" || s.liveTelemetry.stampedeRiskRating === "CRITICAL";
    return {
      id: `inc-${s.scenarioId.toLowerCase()}`,
      displayId: `INC-${2840 + index}`,
      scenarioId: s.scenarioId,
      title: s.meta.triggerEvent,
      type: s.scenarioId === "SCENARIO-001" ? "SIGNAL_FAILURE" : "POWER_FAILURE",
      location: s.meta.baseLocation,
      stationCode: s.liveTelemetry.targetStationCode,
      division: s.meta.division,
      reportedAt: new Date(Date.now() - (index + 1) * 8 * 60000).toISOString(),
      status: "ACTION_READY" as const,
      severity: isCritical ? 8 : 6,
      riskCategory: (isCritical ? "HIGH" : "MEDIUM") as any,
      urgency: (isCritical ? "HIGH" : "MODERATE") as any,
      affectedPassengers: s.liveTelemetry.impactedPassengers,
      stampedeRisk: s.liveTelemetry.stampedeRiskRating as any,
      agents: { safety: "done" as const, crowd: "done" as const, route: "done" as const, resource: "done" as const, response: "done" as const },
      safetyOutput: {
        incidentType: "SIGNAL_FAILURE" as any,
        severity: isCritical ? 8 : 6,
        riskCategory: (isCritical ? "HIGH" : "MEDIUM") as any,
        impact: "MULTIPLE" as any,
        urgency: (isCritical ? "HIGH" : "MODERATE") as any,
        confidence: 0.94,
        escalationRequired: isCritical,
        requiresHumanReview: false,
      },
      crowdOutput: null,
      routeDecision: {
        strategy: s.routeAgentPayload.routeStrategy,
        delaySaved: s.routeAgentPayload.delaySaved,
        approved: false,
      },
      resourceDispatch: {
        units: (s.agentOrchestrations.ResourceAgent.units ?? []).map(u => {
          const parts = u.split(" (");
          return {
            type: parts[0] ?? u,
            count: parseInt(u.match(/\d+/)?.[0] ?? "1"),
            from: parts[1]?.replace(")", "") ?? "Base",
            eta: `${Math.floor(Math.random() * 10) + 5} min`,
          };
        }),
        approved: false,
      },
      paScript: s.responseAgentPayload.paScript,
      broadcasts: [],
      ingressReports: s.ingressReports.map(r => ({
        id: r.reportId,
        source: r.source,
        text: r.text,
        gpsVerified: r.gpsVerified,
        verdict: r.status,
      })),
    };
  });
}

// ─── Audit log entry ─────────────────────────────────────────────────────────

export interface AuditEntry {
  time: string;
  actor: string;
  action: string;
  target: string;
  type: "report" | "agent" | "action" | "broadcast" | "admin";
}

// ─── Shared server state ──────────────────────────────────────────────────────

// These are module-level — survive across all requests in the same process.
// On Next.js dev server, hot reload resets them (expected).
// On production, they persist for the lifetime of the server instance.

let _incidents: LiveIncident[] = seed();
let _incidentCounter = 2843;

let _corridor: CorridorSegment[] = [
  { from: "CSMT", to: "KYN",  fromName: "CSMT",     toName: "Kalyan",   status: "clear"   },
  { from: "KYN",  to: "KJT",  fromName: "Kalyan",   toName: "Karjat",   status: "blocked", delayMins: 185, incidentId: "inc-scenario-001" },
  { from: "KJT",  to: "LNL",  fromName: "Karjat",   toName: "Lonavala", status: "delayed", delayMins: 120, incidentId: "inc-scenario-002" },
  { from: "LNL",  to: "PUNE", fromName: "Lonavala", toName: "Pune",     status: "clear"   },
];

let _auditLog: AuditEntry[] = [
  { time: "09:41:00", actor: "System",       action: "INC-2840 created — Vande Bharat seizure", target: "INC-2840", type: "agent"  },
  { time: "09:41:02", actor: "Safety Agent", action: "VERIFIED — severity 8/10",                target: "INC-2840", type: "agent"  },
  { time: "09:41:08", actor: "System",       action: "INC-2841 created — OHE wire snap",         target: "INC-2841", type: "agent"  },
];

// Sequence number — clients compare this to know if anything changed.
// Avoids unnecessary re-renders: if seq matches what client has, skip update.
let _seq = 1;

function bump() { _seq++; }

// ─── Public API ───────────────────────────────────────────────────────────────

export const ServerStore = {

  getState() {
    return {
      incidents: _incidents,
      corridor: _corridor,
      auditLog: _auditLog,
      seq: _seq,
    };
  },

  fileReport(report: {
    title: string; type: string; location: string;
    stationCode: string; description: string; severity: number;
    reportedBy: string;
  }): LiveIncident {
    const id = `inc-${Date.now()}`;
    const displayId = `INC-${_incidentCounter++}`;
    const inc: LiveIncident = {
      id,
      displayId,
      scenarioId: null,
      title: report.title,
      type: report.type,
      location: report.location,
      stationCode: report.stationCode,
      division: "Pune-Kalyan",
      reportedAt: new Date().toISOString(),
      status: "INGRESS",
      severity: report.severity,
      riskCategory: report.severity >= 8 ? "CRITICAL" : report.severity >= 6 ? "HIGH" : report.severity >= 4 ? "MEDIUM" : "LOW",
      urgency: report.severity >= 8 ? "IMMEDIATE" : report.severity >= 6 ? "HIGH" : "MODERATE",
      affectedPassengers: 0,
      stampedeRisk: "LOW",
      agents: { safety: "idle", crowd: "idle", route: "idle", resource: "idle", response: "idle" },
      safetyOutput: null,
      crowdOutput: null,
      routeDecision: null,
      resourceDispatch: null,
      paScript: null,
      broadcasts: [],
      ingressReports: [{
        id: `rep-${Date.now()}`,
        source: "OFFICIAL_STAFF",
        text: report.description,
        gpsVerified: true,
        verdict: "PENDING",
      }],
    };
    _incidents = [inc, ..._incidents];
    _auditLog = [{ time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }), actor: report.reportedBy, action: `Filed report — ${report.title}`, target: displayId, type: "report" }, ..._auditLog];
    bump();

    // Safety Agent fires after 1.5s, completes after 4s — server-side setTimeout
    setTimeout(() => {
      _incidents = _incidents.map(i => i.id !== id ? i : { ...i, status: "ASSESSING", agents: { ...i.agents, safety: "running" } });
      bump();
    }, 1500);

    setTimeout(() => {
      _incidents = _incidents.map(i => {
        if (i.id !== id) return i;
        return {
          ...i,
          status: "VERIFIED",
          agents: { ...i.agents, safety: "done" },
          safetyOutput: {
            incidentType: "TRAIN_DELAY" as any,
            severity: report.severity,
            riskCategory: (report.severity >= 8 ? "CRITICAL" : report.severity >= 6 ? "HIGH" : "MEDIUM") as any,
            impact: "OPERATIONS" as any,
            urgency: (report.severity >= 6 ? "HIGH" : "MODERATE") as any,
            confidence: 0.88,
            escalationRequired: report.severity >= 7,
            requiresHumanReview: report.severity >= 8,
          },
          ingressReports: i.ingressReports.map(r => ({ ...r, verdict: "VERIFIED_TRUE" as const })),
        };
      });
      _auditLog = [{ time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }), actor: "Safety Agent", action: "VERIFIED incident", target: displayId, type: "agent" }, ..._auditLog];
      bump();
    }, 4000);

    return inc;
  },

  applyPipelineResult(incidentId: string, pipeline: any, operatorName: string) {
    const stages = pipeline.stages;
    const route = stages.route?.output;
    const resource = stages.resource?.output;
    const response = stages.response?.output;

    _incidents = _incidents.map(i => {
      if (i.id !== incidentId) return i;
      return {
        ...i,
        status: "ACTION_READY" as const,
        agents: { safety: "done" as const, crowd: "done" as const, route: "done" as const, resource: "done" as const, response: "done" as const },
        safetyOutput: stages.safety?.output ?? i.safetyOutput,
        crowdOutput: stages.crowd?.output ?? null,
        routeDecision: route ? { strategy: route.strategy, delaySaved: route.delaySavedLabel, approved: false } : i.routeDecision,
        resourceDispatch: resource ? {
          units: resource.units?.map((u: any) => ({ type: u.type, count: u.count, from: u.sourceBase, eta: `${u.etaMins} min` })) ?? [],
          approved: false,
        } : i.resourceDispatch,
        paScript: response?.paScript ?? i.paScript,
      };
    });
    _auditLog = [{ time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }), actor: operatorName, action: "Pipeline complete — action plan ready", target: incidentId, type: "agent" }, ..._auditLog];
    bump();
  },

  approveRoute(incidentId: string, operatorName: string) {
    _incidents = _incidents.map(i => {
      if (i.id !== incidentId || !i.routeDecision) return i;
      return { ...i, routeDecision: { ...i.routeDecision, approved: true, approvedAt: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }), approvedBy: operatorName } };
    });
    _auditLog = [{ time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }), actor: operatorName, action: "Approved route decision", target: incidentId, type: "action" }, ..._auditLog];
    bump();
  },

  confirmDispatch(incidentId: string, operatorName: string) {
    _incidents = _incidents.map(i => {
      if (i.id !== incidentId || !i.resourceDispatch) return i;
      return { ...i, resourceDispatch: { ...i.resourceDispatch, approved: true, overriddenBy: operatorName } };
    });
    _auditLog = [{ time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }), actor: operatorName, action: "Confirmed resource dispatch", target: incidentId, type: "action" }, ..._auditLog];
    bump();
  },

  broadcastPA(incidentId: string, operatorName: string) {
    const broadcast = {
      id: `pa-${Date.now()}`,
      script: "",
      sentAt: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
      sentBy: operatorName,
      trainNumbers: ["22226", "11007"],
    };
    _incidents = _incidents.map(i => {
      if (i.id !== incidentId || !i.paScript) return i;
      return { ...i, status: "BROADCAST" as const, broadcasts: [{ ...broadcast, script: i.paScript }, ...i.broadcasts] };
    });
    // Update corridor — clear blocked segments if dispatch confirmed
    _corridor = _corridor.map(seg => {
      if (seg.incidentId === incidentId) return { ...seg, status: "delayed" as const, delayMins: 45 };
      return seg;
    });
    _auditLog = [{ time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }), actor: operatorName, action: "Broadcast PA to all stations + passenger portal", target: incidentId, type: "broadcast" }, ..._auditLog];
    bump();
  },

  getSeq() { return _seq; },
};
