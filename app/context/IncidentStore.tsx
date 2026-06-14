"use client";

import {
  createContext, useContext, useState, useEffect,
  useCallback, useRef, type ReactNode,
} from "react";

export type IncidentStatus = "INGRESS" | "ASSESSING" | "VERIFIED" | "AGENT_RUNNING" | "ACTION_READY" | "BROADCAST" | "RESOLVED";
export type AgentStatus = "idle" | "running" | "done" | "error";

export interface AgentPipelineState {
  safety: AgentStatus; crowd: AgentStatus; route: AgentStatus;
  resource: AgentStatus; response: AgentStatus;
}
export interface RouteDecision {
  strategy: string; delaySaved: string; approved: boolean;
  approvedAt?: string; approvedBy?: string;
}
export interface ResourceDispatch {
  units: { type: string; count: number; from: string; eta: string }[];
  approved: boolean; overriddenBy?: string;
}
export interface PABroadcast {
  id: string; script: string; sentAt: string; sentBy: string; trainNumbers: string[];
}
export interface LiveIncident {
  id: string; displayId: string; scenarioId: string | null;
  title: string; type: string; location: string; stationCode: string;
  division: string; reportedAt: string; status: IncidentStatus;
  severity: number;
  riskCategory: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  urgency: "LOW" | "MODERATE" | "HIGH" | "IMMEDIATE";
  affectedPassengers: number;
  stampedeRisk: "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
  agents: AgentPipelineState;
  safetyOutput: any; crowdOutput: any;
  routeDecision: RouteDecision | null;
  resourceDispatch: ResourceDispatch | null;
  paScript: string | null; broadcasts: PABroadcast[];
  ingressReports: {
    id: string; source: "PASSENGER_APP" | "SOCIAL_MEDIA" | "OFFICIAL_STAFF";
    text: string; gpsVerified: boolean;
    verdict: "CORROBORATED" | "REJECTED_PRANK" | "VERIFIED_TRUE" | "PENDING";
  }[];
}
export interface CorridorSegment {
  from: string; to: string; fromName: string; toName: string;
  status: "clear" | "delayed" | "blocked"; delayMins?: number; incidentId?: string;
}

interface IncidentStoreValue {
  incidents: LiveIncident[];
  corridor: CorridorSegment[];
  auditLog: { time: string; actor: string; action: string; target: string; type: string }[];
  seq: number;
  isLoading: boolean;
  lastUpdated: Date | null;
  approveRoute: (incidentId: string, operatorName: string) => Promise<void>;
  confirmDispatch: (incidentId: string, operatorName: string) => Promise<void>;
  broadcastPA: (incidentId: string, operatorName: string) => Promise<void>;
  fileReport: (report: { title: string; type: string; location: string; stationCode: string; description: string; severity: number }, reportedBy?: string) => Promise<void>;
  applyPipeline: (incidentId: string, pipeline: any, operatorName: string) => Promise<void>;
}

const Ctx = createContext<IncidentStoreValue | null>(null);

async function mutate(action: string, payload: Record<string, any>) {
  await fetch("/api/live-state", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...payload }),
  });
}

export function IncidentStoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{
    incidents: LiveIncident[]; corridor: CorridorSegment[];
    auditLog: any[]; seq: number;
  }>({ incidents: [], corridor: [], auditLog: [], seq: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const seqRef = useRef(0);

  const poll = useCallback(async () => {
    try {
      const res = await fetch("/api/live-state");
      const data = await res.json();
      if (data.seq !== seqRef.current) {
        seqRef.current = data.seq;
        setState(data);
        setLastUpdated(new Date());
      }
      setIsLoading(false);
    } catch { /* network hiccup — keep last state */ }
  }, []);

  useEffect(() => {
    poll();
    const id = setInterval(poll, 3000);
    return () => clearInterval(id);
  }, [poll]);

  const approveRoute = useCallback(async (incidentId: string, operatorName: string) => {
    await mutate("approveRoute", { incidentId, operatorName });
    await poll();
  }, [poll]);

  const confirmDispatch = useCallback(async (incidentId: string, operatorName: string) => {
    await mutate("confirmDispatch", { incidentId, operatorName });
    await poll();
  }, [poll]);

  const broadcastPA = useCallback(async (incidentId: string, operatorName: string) => {
    await mutate("broadcastPA", { incidentId, operatorName });
    await poll();
  }, [poll]);

  const fileReport = useCallback(async (
    report: { title: string; type: string; location: string; stationCode: string; description: string; severity: number },
    reportedBy = "Station Manager",
  ) => {
    await mutate("fileReport", { ...report, reportedBy });
    await poll();
  }, [poll]);

  const applyPipeline = useCallback(async (incidentId: string, pipeline: any, operatorName: string) => {
    await mutate("applyPipeline", { incidentId, pipeline, operatorName });
    await poll();
  }, [poll]);

  return (
    <Ctx.Provider value={{
      ...state, isLoading, lastUpdated,
      approveRoute, confirmDispatch, broadcastPA, fileReport, applyPipeline,
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useIncidentStore(): IncidentStoreValue {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useIncidentStore must be inside IncidentStoreProvider");
  return ctx;
}

export function useActiveIncidents() {
  return useIncidentStore().incidents.filter(i => i.status !== "RESOLVED");
}
export function useCriticalIncidents() {
  return useIncidentStore().incidents.filter(i =>
    (i.riskCategory === "HIGH" || i.riskCategory === "CRITICAL") && i.status !== "RESOLVED");
}
export function useStampedeAlerts() {
  return useIncidentStore().incidents.filter(i =>
    (i.stampedeRisk === "HIGH" || i.stampedeRisk === "CRITICAL") && i.status !== "RESOLVED");
}
export function useStationIncidents(stationCode: string) {
  return useIncidentStore().incidents.filter(i =>
    i.stationCode === stationCode && i.status !== "RESOLVED");
}
