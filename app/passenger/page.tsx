"use client";

/**
 * Passenger Dashboard
 *
 * Tab 1 — Report Incident
 *   Passenger fills a form describing their incident.
 *   On submit the form fields are mapped into the ResponseAgentRequestSchema
 *   payload and sent to POST /api/agents/response/passenger-view.
 *   The response (PassengerView) is shown in Tab 2.
 *
 * Tab 2 — Live Advisory
 *   Renders the PassengerView returned by the Response Agent.
 *   All display components are reused from the original implementation.
 *
 * No new backend APIs are used. Reuses:
 *   POST /api/agents/response/passenger-view  (auth: any role including PASSENGER)
 *   useApiFetch from AuthContext
 */

import { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth, useApiFetch, ROLE_CONFIG } from "../context/AuthContext";
import type {
  PassengerView,
  AffectedServiceInfo,
  PlatformGuidance,
} from "../../agents/response/types/passenger-view.types";

// ─── Announcement shape (matches GET /passenger/announcements) ────────────────
interface Announcement {
  id:        string;
  title:     string;
  body:      string;
  createdAt: string;
  report: {
    incidentType: string;
    location:     string;
    trainNumber:  string | null;
  };
}

// ─── Incident type options ────────────────────────────────────────────────────

const INCIDENT_TYPES = [
  { value: "DELAY",             label: "Train Delay",           icon: "⏱" },
  { value: "SIGNAL_FAILURE",    label: "Signal / Technical",    icon: "🔴" },
  { value: "DERAILMENT",        label: "Derailment / Accident", icon: "🚨" },
  { value: "WEATHER",           label: "Weather Disruption",    icon: "🌧" },
  { value: "FIRE",              label: "Fire / Smoke",          icon: "🔥" },
  { value: "MEDICAL_EMERGENCY", label: "Medical Emergency",     icon: "🏥" },
  { value: "OVERCROWDING",      label: "Overcrowding / Crush",  icon: "👥" },
  { value: "SECURITY_THREAT",   label: "Security Concern",      icon: "🔒" },
  { value: "OTHER",             label: "Other / General",       icon: "ℹ️" },
] as const;

type IncidentTypeValue = (typeof INCIDENT_TYPES)[number]["value"];

// ─── Severity config (passenger-safe labels) ──────────────────────────────────

const SEVERITY_CONFIG = {
  NORMAL:           { bg: "#F0FDF4", border: "#BBF7D0", text: "#15803D", badge: "#22C55E", label: "Normal Operations" },
  DISRUPTION:       { bg: "#FFFBEB", border: "#FDE68A", text: "#B45309", badge: "#F59E0B", label: "Service Disruption" },
  MAJOR_DISRUPTION: { bg: "#FEF2F2", border: "#FECACA", text: "#B91C1C", badge: "#EF4444", label: "Major Disruption"  },
  EMERGENCY:        { bg: "#450A0A", border: "#EF4444", text: "#FEF2F2", badge: "#EF4444", label: "Emergency"         },
};

const IMPACT_CONFIG = {
  ON_TIME:   { label: "On Time",   color: "#22C55E", bg: "#F0FDF4" },
  DELAYED:   { label: "Delayed",   color: "#F59E0B", bg: "#FFFBEB" },
  CANCELLED: { label: "Cancelled", color: "#EF4444", bg: "#FEF2F2" },
  REROUTED:  { label: "Rerouted",  color: "#8B5CF6", bg: "#F5F3FF" },
};

const PLATFORM_STATUS_CONFIG = {
  OPEN:      { label: "Open",      color: "#22C55E", icon: "✓" },
  CONGESTED: { label: "Congested", color: "#F59E0B", icon: "⚠" },
  AVOID:     { label: "Avoid",     color: "#EF4444", icon: "✕" },
  CLOSED:    { label: "Closed",    color: "#6B7280", icon: "✕" },
};

// ─── Payload builder ──────────────────────────────────────────────────────────

/**
 * Maps the simple form inputs into the four-agent ResponseAgentRequestSchema
 * payload expected by POST /api/agents/response/passenger-view.
 *
 * The specialist agent payloads are constructed with sensible defaults
 * calibrated to the incident type and delay the passenger reported.
 * No separate specialist agents are called — this is a single endpoint call.
 */
function buildAgentPayload(
  incidentType: IncidentTypeValue,
  location: string,
  trainNumber: string,
  delayMinutes: number,
  description: string,
) {
  const now = new Date().toISOString();

  // ── Risk level: drives priority scoring, escalation, action urgency ──────
  const riskLevel =
    incidentType === "DERAILMENT"        ? "CRITICAL" :
    incidentType === "FIRE"              ? "CRITICAL" :
    incidentType === "SECURITY_THREAT"   ? "HIGH"     :
    incidentType === "MEDICAL_EMERGENCY" ? "HIGH"     :
    incidentType === "SIGNAL_FAILURE"    ? "HIGH"     :
    incidentType === "WEATHER"           ? "HIGH"     :
    incidentType === "OVERCROWDING"      ? "MODERATE" :
    incidentType === "DELAY"             ? "MODERATE" : "MODERATE";

  // ── Evacuation flag: forces CRITICAL actions and safety alert in output ──
  const evacuationRequired =
    incidentType === "DERAILMENT" ||
    incidentType === "FIRE";

  // ── Passenger count: calibrated to incident severity ─────────────────────
  const affectedPassengerCount =
    incidentType === "DERAILMENT"        ? 800  :
    incidentType === "FIRE"              ? 1500 :
    incidentType === "OVERCROWDING"      ? 3000 :
    incidentType === "SECURITY_THREAT"   ? 1000 :
    incidentType === "MEDICAL_EMERGENCY" ? 200  : 500;

  // ── Hazard code: detectIncidentType() reads this via substring matching ──
  // FIRE → "FIRE", MEDICAL_EMERGENCY → "MEDICAL_EMERGENCY",
  // SECURITY_THREAT → "SECURITY_THREAT", OVERCROWDING → "CROWD_SURGE"
  const hazardCode =
    incidentType === "OVERCROWDING" ? "CROWD_SURGE" : incidentType;

  // ── Hazard description: context-rich for Gemini prompt ───────────────────
  const hazardDescription =
    description.trim() ||
    `${incidentType.replace(/_/g, " ").toLowerCase()} reported at ${location}`;

  const incidentId = crypto.randomUUID();

  // ── Crowd: OVERCROWDING gets realistic overcrowded values ─────────────────
  const isOvercrowded = incidentType === "OVERCROWDING";
  const crowdDensity  = isOvercrowded ? "OVERCROWDED" as const : "DENSE" as const;
  const crowdFlow     = isOvercrowded ? "BLOCKED"     as const : "SLOW"  as const;
  const passengersOnsite = isOvercrowded ? 5000 : 2000;
  const bottleneckPlatforms = isOvercrowded ? ["P1", "P3"] : [];

  // ── Route: delay only relevant for DELAY type ─────────────────────────────
  const effectiveDelay = incidentType === "DELAY" ? delayMinutes : 0;
  const trainImpact =
    incidentType === "DERAILMENT" || incidentType === "FIRE"
      ? "CANCELLED" as const
      : effectiveDelay > 0 ? "MAJOR_DELAY" as const : "NONE" as const;

  // ── Resource gaps: signal fire/medical gaps so agent plans correctly ──────
  const resourceGaps: ("MEDICAL_TEAM" | "EMERGENCY_SERVICES" | "SECURITY_PERSONNEL")[] =
    incidentType === "FIRE"              ? ["EMERGENCY_SERVICES"] :
    incidentType === "DERAILMENT"        ? ["EMERGENCY_SERVICES", "MEDICAL_TEAM"] :
    incidentType === "MEDICAL_EMERGENCY" ? ["MEDICAL_TEAM"] :
    [];

  return {
    incidentId,
    safety: {
      incidentId,
      riskLevel,
      hazards: [
        {
          code:        hazardCode,
          description: hazardDescription,
          confidence:  0.90,
        },
      ],
      evacuationRequired,
      affectedPassengerCount,
      assessedAt: now,
    },
    crowd: {
      incidentId,
      platforms: [
        {
          platformId:       "P1",
          platformName:     "Platform 1",
          occupancyPercent: isOvercrowded ? 98 : 65,
          densityLevel:     crowdDensity,
          flowRate:         crowdFlow,
        },
        {
          platformId:       "P2",
          platformName:     "Platform 2",
          occupancyPercent: isOvercrowded ? 85 : 45,
          densityLevel:     isOvercrowded ? "OVERCROWDED" as const : "NORMAL" as const,
          flowRate:         isOvercrowded ? "SLOW"  as const       : "SMOOTH" as const,
        },
      ],
      stationDensityLevel:   crowdDensity,
      totalPassengersOnsite: passengersOnsite,
      bottleneckPlatformIds: bottleneckPlatforms,
      assessedAt: now,
    },
    route: {
      incidentId,
      affectedTrains: trainNumber.trim()
        ? [
            {
              trainNumber:               trainNumber.trim(),
              scheduledDeparture:        now,
              estimatedDelay:            effectiveDelay,
              impact:                    trainImpact,
              alternativeRouteAvailable: incidentType !== "FIRE" && incidentType !== "DERAILMENT",
            },
          ]
        : [],
      suggestedReroute:   null,
      impactedTrainCount: trainNumber.trim() ? 1 : 0,
      totalDelayMinutes:  effectiveDelay,
      assessedAt:         now,
    },
    resources: {
      incidentId,
      availableResources: [
        {
          resourceType:        "SECURITY_PERSONNEL" as const,
          availableUnits:       4,
          deployedUnits:        0,
          responseTimeMinutes: 10,
        },
        {
          resourceType:        "MEDICAL_TEAM" as const,
          availableUnits:      incidentType === "MEDICAL_EMERGENCY" ? 0 : 1,
          deployedUnits:        0,
          responseTimeMinutes: 8,
        },
      ],
      resourceGaps,
      nearbyStations: ["Dadar", "Bandra"],
      assessedAt: now,
    },
  };
}

// ─── Sub-components (passenger advisory display) ──────────────────────────────

function SafetyAlertBanner({ message }: { message: string }) {
  return (
    <motion.div
      initial={{ scale: 0.97, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className="flex items-start gap-3 p-4 rounded-2xl bg-[#450A0A] border-2 border-[#EF4444]"
    >
      <motion.span
        className="text-2xl shrink-0"
        animate={{ scale: [1, 1.15, 1] }}
        transition={{ duration: 1, repeat: Infinity }}
      >
        🚨
      </motion.span>
      <p className="text-[15px] font-bold text-white leading-snug">{message}</p>
    </motion.div>
  );
}

function ServiceCard({ service }: { service: AffectedServiceInfo }) {
  const cfg = IMPACT_CONFIG[service.impact];
  return (
    <div className="flex items-center gap-4 p-4 rounded-xl border border-[#E2E8F0] bg-white">
      <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: cfg.bg }}>
        <span className="text-[11px] font-bold" style={{ color: cfg.color }}>
          {service.impact === "ON_TIME" ? "✓" : service.impact === "DELAYED" ? "⏱" : service.impact === "CANCELLED" ? "✕" : "↗"}
        </span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-[14px] font-bold text-[#0F172A]">Train {service.trainNumber}</span>
          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md" style={{ color: cfg.color, background: cfg.bg }}>
            {cfg.label}
          </span>
        </div>
        {service.impact === "DELAYED" && (
          <p className="text-[13px] text-[#64748B]">Delayed by approximately {service.delayMinutes} minutes</p>
        )}
        {service.alternativeDetails && (
          <p className="text-[12px] text-[#22C55E] mt-0.5">↗ {service.alternativeDetails}</p>
        )}
      </div>
    </div>
  );
}

function PlatformCard({ platform, index }: { platform: PlatformGuidance; index: number }) {
  const cfg = PLATFORM_STATUS_CONFIG[platform.status];
  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.05 }}
      className="flex items-start gap-3 p-3.5 rounded-xl border"
      style={{ borderColor: cfg.color + "40", background: cfg.color + "08" }}
    >
      <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[13px] font-bold shrink-0" style={{ background: cfg.color }}>
        {cfg.icon}
      </div>
      <div>
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-[13px] font-bold text-[#0F172A]">{platform.platformName}</span>
          <span className="text-[10px] font-bold uppercase" style={{ color: cfg.color }}>{cfg.label}</span>
        </div>
        <p className="text-[12px] text-[#64748B] leading-snug">{platform.advice}</p>
      </div>
    </motion.div>
  );
}

function ResolutionCountdown({ estimatedAt }: { estimatedAt: string }) {
  const mins = Math.max(0, Math.round((new Date(estimatedAt).getTime() - Date.now()) / 60_000));
  return (
    <div className="flex items-center gap-3 p-4 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE]">
      <div className="w-10 h-10 rounded-xl bg-[#BFDBFE] flex items-center justify-center text-xl shrink-0">⏳</div>
      <div>
        <p className="text-[11px] text-[#2563EB] font-semibold uppercase tracking-wider">Est. Normal Service</p>
        <p className="text-[20px] font-bold text-[#1E40AF]">{mins > 0 ? `~${mins} min` : "Shortly"}</p>
      </div>
    </div>
  );
}

function PassengerAdvisoryDisplay({ view, isMock }: { view: PassengerView; isMock: boolean }) {
  const sev = SEVERITY_CONFIG[view.severity] ?? SEVERITY_CONFIG.DISRUPTION;
  return (
    <div className="flex flex-col gap-5">

      {isMock && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#FFFBEB] border border-[#FDE68A]">
          <span className="text-[10px] font-bold text-[#B45309] uppercase tracking-wider">Demo Mode</span>
          <span className="text-[11px] text-[#92400E]">AI unavailable — showing rule-based analysis</span>
        </div>
      )}

      {/* Safety alert */}
      <AnimatePresence>
        {view.safetyAlert && <SafetyAlertBanner message={view.safetyAlert} />}
      </AnimatePresence>

      {/* Severity banner */}
      <div
        className="flex items-center gap-3 p-4 rounded-2xl border-2"
        style={{ background: sev.bg, borderColor: sev.border }}
      >
        <div className="w-3 h-3 rounded-full shrink-0" style={{ background: sev.badge }} />
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-widest" style={{ color: sev.badge }}>{sev.label}</span>
            <span className="text-[13px] font-semibold" style={{ color: sev.text }}>{view.headline}</span>
          </div>
          <p className="text-[13px] leading-snug mt-1" style={{ color: sev.text }}>{view.currentSituation}</p>
        </div>
      </div>

      {/* Affected services */}
      {view.affectedServices.length > 0 && (
        <section>
          <h2 className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8] mb-3">
            Affected Services ({view.affectedServiceCount})
          </h2>
          <div className="flex flex-col gap-2">
            {view.affectedServices.map((s) => <ServiceCard key={s.trainNumber} service={s} />)}
          </div>
        </section>
      )}

      {/* Platform guidance */}
      {view.platformGuidance.length > 0 && (
        <section>
          <h2 className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8] mb-3">Platform Status</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {view.platformGuidance.map((p, i) => <PlatformCard key={p.platformId} platform={p} index={i} />)}
          </div>
        </section>
      )}

      {/* Instructions */}
      <section>
        <h2 className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8] mb-3">What To Do</h2>
        <div className="flex flex-col gap-2">
          {view.instructions.map((instr, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.06 }}
              className="flex items-start gap-3 p-3 rounded-xl bg-white border border-[#E2E8F0]"
            >
              <span className="w-6 h-6 rounded-full bg-[#EFF6FF] text-[#2563EB] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                {i + 1}
              </span>
              <p className="text-[13px] text-[#475569] leading-snug">{instr}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Rerouting */}
      {view.reroutingAdvice && (
        <section className="flex items-start gap-3 p-4 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0]">
          <span className="text-xl shrink-0">↗</span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#15803D] mb-0.5">Alternative Route Available</p>
            <p className="text-[13px] text-[#166534] leading-snug">{view.reroutingAdvice}</p>
          </div>
        </section>
      )}

      {/* Resolution + next update */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <ResolutionCountdown estimatedAt={view.estimatedNormalServiceAt} />
        <div className="flex items-center gap-3 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
          <span className="text-xl">🔔</span>
          <div>
            <p className="text-[11px] text-[#94A3B8] font-semibold uppercase tracking-wider">Next Update</p>
            <p className="text-[13px] font-semibold text-[#0F172A]">
              {new Date(view.nextUpdateExpectedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
            </p>
          </div>
        </div>
      </div>

      {/* Support */}
      {view.supportAvailable.length > 0 && (
        <section className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
          <h2 className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8] mb-2">Support Available</h2>
          <div className="flex flex-col gap-1.5">
            {view.supportAvailable.map((s, i) => (
              <p key={i} className="text-[13px] text-[#475569] flex items-start gap-2">
                <span className="text-[#22C55E] font-bold shrink-0">✓</span>{s}
              </p>
            ))}
          </div>
        </section>
      )}

      {/* Broadcast message */}
      <section>
        <h2 className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8] mb-2">Full Broadcast Message</h2>
        <pre className="text-[12px] text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 whitespace-pre-wrap font-sans leading-relaxed">
          {view.broadcastMessage}
        </pre>
      </section>
    </div>
  );
}

// ─── Report form ──────────────────────────────────────────────────────────────

interface ReportFormProps {
  onAdvisoryReady: (view: PassengerView, isMock: boolean, reportId: string) => void;
}

function ReportIncidentForm({ onAdvisoryReady }: ReportFormProps) {
  const { apiFetch } = useApiFetch();

  const [incidentType, setIncidentType] = useState<IncidentTypeValue>("DELAY");
  const [location,     setLocation]     = useState("");
  const [trainNumber,  setTrainNumber]  = useState("");
  const [delayMinutes, setDelayMinutes] = useState(30);
  const [description,  setDescription] = useState("");
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState<string | null>(null);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!location.trim()) { setError("Please enter the station or location."); return; }
    setError(null);
    setLoading(true);

    const payload = buildAgentPayload(
      incidentType,
      location.trim(),
      trainNumber,
      incidentType === "DELAY" ? delayMinutes : 0,
      description.trim(),
    );

    // POST /passenger/report — persists report + both agent views, returns reportId
    try {
      const res = await apiFetch("/passenger/report", {
        method: "POST",
        body:   JSON.stringify({
          incidentType,
          location:     location.trim(),
          trainNumber:  trainNumber.trim() || undefined,
          delayMinutes: incidentType === "DELAY" ? delayMinutes : undefined,
          description:  description.trim()  || undefined,
        }),
      });

      const body = await res.json();

      if (!res.ok) {
        setError(body?.message ?? body?.error?.message ?? `Request failed (${res.status})`);
        return;
      }

      // Response: { reportId, passengerView, isMock }
      const view: PassengerView = body.passengerView ?? body?.data?.passengerView;
      const isMock              = !!(body.isMock ?? body?.data?.isMock);
      const reportId: string    = body.reportId ?? body?.data?.reportId ?? "";
      onAdvisoryReady(view, isMock, reportId);
    } catch {
      setError("Network error — unable to reach the server.");
    } finally {
      setLoading(false);
    }
  }, [apiFetch, incidentType, location, trainNumber, delayMinutes, description, onAdvisoryReady]);

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>

      {/* Incident type */}
      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] mb-2">
          Incident Type
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {INCIDENT_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setIncidentType(t.value)}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border-2 text-left transition-all ${
                incidentType === t.value
                  ? "border-[#2563EB] bg-[#EFF6FF]"
                  : "border-[#E2E8F0] bg-white hover:border-[#BFDBFE]"
              }`}
            >
              <span className="text-lg leading-none shrink-0">{t.icon}</span>
              <span className={`text-[12px] font-semibold leading-tight ${incidentType === t.value ? "text-[#1E40AF]" : "text-[#475569]"}`}>
                {t.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Location */}
      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] mb-1.5">
          Station / Location <span className="text-[#EF4444]">*</span>
        </label>
        <input
          type="text"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="e.g. Mumbai Central, Platform 3"
          required
          className="w-full h-11 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-[14px] text-[#0F172A] placeholder-[#CBD5E1] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 transition-all"
        />
      </div>

      {/* Train number */}
      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] mb-1.5">
          Train Number <span className="text-[#94A3B8] normal-case font-normal">(optional)</span>
        </label>
        <input
          type="text"
          value={trainNumber}
          onChange={(e) => setTrainNumber(e.target.value)}
          placeholder="e.g. 12951"
          className="w-full h-11 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-[14px] text-[#0F172A] placeholder-[#CBD5E1] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 transition-all"
        />
      </div>

      {/* Delay slider — only when type is DELAY */}
      <AnimatePresence>
        {incidentType === "DELAY" && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] mb-1.5">
              Estimated Delay
              <span className="ml-2 text-[#2563EB] normal-case font-semibold">{delayMinutes} min</span>
            </label>
            <input
              type="range"
              min={5} max={180} step={5}
              value={delayMinutes}
              onChange={(e) => setDelayMinutes(Number(e.target.value))}
              className="w-full"
            />
            <div className="flex justify-between text-[10px] text-[#CBD5E1] mt-1 font-medium">
              <span>5 min</span><span>180 min</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Description */}
      <div>
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] mb-1.5">
          Description <span className="text-[#94A3B8] normal-case font-normal">(optional)</span>
        </label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Briefly describe what you're seeing…"
          rows={3}
          className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-3 text-[14px] text-[#0F172A] placeholder-[#CBD5E1] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 transition-all resize-none"
        />
      </div>

      {/* Error */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA]"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" className="text-[#EF4444] shrink-0">
              <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.8"/>
              <path d="M12 8v4M12 16h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            </svg>
            <p className="text-[13px] text-[#DC2626]">{error}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Submit */}
      <button
        type="submit"
        disabled={loading || !location.trim()}
        className="h-11 w-full rounded-xl bg-[#2563EB] text-white text-[14px] font-semibold flex items-center justify-center gap-2 hover:bg-[#1D4ED8] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? (
          <>
            <motion.span
              animate={{ rotate: 360 }}
              transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
              className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full"
            />
            Analysing with AI…
          </>
        ) : (
          <>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path d="M13 10V3L4 14h7v7l9-11h-7z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            Get AI Advisory
          </>
        )}
      </button>
    </form>
  );
}

// ─── Page ──────────────────────────────────────────────────────────────────────

export default function PassengerPage() {
  const { user, isAuthenticated, isLoading: authLoading, logout } = useAuth();
  const { apiFetch } = useApiFetch();
  const router = useRouter();

  type PageTab = "report" | "advisory" | "announcements";
  const [tab,        setTab]        = useState<PageTab>("report");
  const [advisory,   setAdvisory]   = useState<PassengerView | null>(null);
  const [isMock,     setIsMock]     = useState(false);
  const [reportId,   setReportId]   = useState<string | null>(null);
  const [reportedAt, setReportedAt] = useState<Date | null>(null);

  // Announcements state
  const [announcements,    setAnnouncements]    = useState<Announcement[]>([]);
  const [announcementsErr, setAnnouncementsErr] = useState<string | null>(null);

  // Redirect unauthenticated users to login
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [authLoading, isAuthenticated, router]);

  // Fetch announcements whenever the tab is opened, then poll every 30 s
  useEffect(() => {
    if (tab !== "announcements") return;

    let cancelled = false;
    const load = async () => {
      try {
        const res  = await apiFetch("/passenger/announcements");
        const body = await res.json();
        if (!cancelled) {
          setAnnouncements(body?.data ?? body ?? []);
          setAnnouncementsErr(null);
        }
      } catch {
        if (!cancelled) setAnnouncementsErr("Could not load announcements.");
      }
    };

    load();
    const id = setInterval(load, 30_000);
    return () => { cancelled = true; clearInterval(id); };
  }, [tab, apiFetch]);

  const handleAdvisoryReady = useCallback(
    (view: PassengerView, mock: boolean, rid: string) => {
      setAdvisory(view);
      setIsMock(mock);
      setReportId(rid);
      setReportedAt(new Date());
      setTab("advisory");
    },
    [],
  );

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
          className="w-9 h-9 rounded-full border-2 border-[#0EA5E9] border-t-transparent"
        />
      </div>
    );
  }

  const roleConfig = user ? ROLE_CONFIG[user.role] : null;

  return (
    <div className="min-h-screen bg-[#F8FAFC]">

      {/* ── Header ── */}
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-40">
        <div className="max-w-2xl mx-auto px-5 h-14 flex items-center justify-between gap-4">

          <div className="flex items-center gap-2.5">
            <span className="text-xl">🚉</span>
            <span className="text-[15px] font-semibold text-[#0F172A]">RailSathi</span>
            <span className="text-[11px] font-medium text-[#64748B] hidden sm:inline">Passenger Portal</span>
          </div>

          <div className="flex items-center gap-2.5">
            {reportedAt && (
              <span className="text-[10px] text-[#94A3B8] font-mono hidden sm:inline">
                Reported {reportedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
            {user && (
              <div className="flex items-center gap-2">
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-[10px] font-bold shrink-0"
                  style={{ background: roleConfig?.badgeColor ?? "#0EA5E9" }}
                >
                  {user.avatar}
                </div>
                <span className="text-[12px] font-medium text-[#0F172A] hidden sm:inline">{user.name}</span>
              </div>
            )}
            <button
              onClick={logout}
              className="h-7 px-2.5 rounded-md border border-[#E2E8F0] text-[11px] font-medium text-[#475569] hover:bg-[#FEF2F2] hover:text-[#EF4444] hover:border-[#FECACA] transition-all"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-5 py-6">

        {/* ── Page title ── */}
        <div className="mb-6">
          <h1 className="text-[22px] font-semibold text-[#0F172A]">
            Welcome, {user?.name?.split(" ")[0] ?? "Passenger"}
          </h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            Report an incident and get an instant AI-generated advisory.
          </p>
        </div>

        {/* ── Tab bar ── */}
        <div className="flex items-center gap-1 bg-[#F1F5F9] rounded-xl p-1 mb-6">
          {/* Report tab */}
          <button
            onClick={() => setTab("report")}
            className={`relative flex-1 h-9 rounded-lg text-[12px] font-semibold transition-colors ${
              tab === "report"
                ? "bg-white text-[#0F172A] shadow-sm border border-[#E2E8F0]"
                : "text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            📋 Report
          </button>

          {/* Advisory tab — only enabled after a report is submitted */}
          <button
            onClick={() => setTab("advisory")}
            disabled={!advisory}
            className={`relative flex-1 h-9 rounded-lg text-[12px] font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
              tab === "advisory"
                ? "bg-white text-[#0F172A] shadow-sm border border-[#E2E8F0]"
                : "text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            🤖 Advisory
            {advisory && (
              <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#22C55E]" />
            )}
          </button>

          {/* Announcements tab */}
          <button
            onClick={() => setTab("announcements")}
            className={`relative flex-1 h-9 rounded-lg text-[12px] font-semibold transition-colors ${
              tab === "announcements"
                ? "bg-white text-[#0F172A] shadow-sm border border-[#E2E8F0]"
                : "text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            📢 Updates
          </button>
        </div>

        {/* ── Tab content ── */}
        <AnimatePresence mode="wait">

          {/* Report tab */}
          {tab === "report" && (
            <motion.div
              key="report"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
            >
              <ReportIncidentForm onAdvisoryReady={handleAdvisoryReady} />
            </motion.div>
          )}

          {/* Advisory tab */}
          {tab === "advisory" && advisory && (
            <motion.div
              key="advisory"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
            >
              <div className="flex items-center justify-between mb-5">
                <div>
                  <p className="text-[11px] text-[#94A3B8]">
                    Advisory generated at {reportedAt?.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                  </p>
                  {reportId && (
                    <p className="text-[10px] text-[#CBD5E1] font-mono mt-0.5">
                      Report ID: {reportId.slice(0, 8)}…
                    </p>
                  )}
                </div>
                <button
                  onClick={() => setTab("report")}
                  className="h-7 px-3 rounded-lg border border-[#E2E8F0] text-[11px] font-medium text-[#475569] hover:bg-[#F1F5F9] transition-colors"
                >
                  + New Report
                </button>
              </div>
              <PassengerAdvisoryDisplay view={advisory} isMock={isMock} />
            </motion.div>
          )}

          {/* Announcements tab */}
          {tab === "announcements" && (
            <motion.div
              key="announcements"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="flex flex-col gap-4"
            >
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">
                  Official Railway Updates
                </p>
                <span className="text-[10px] text-[#94A3B8]">Auto-refreshes every 30 s</span>
              </div>

              {announcementsErr && (
                <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA]">
                  <span className="text-[#EF4444] text-sm">⚠</span>
                  <p className="text-[13px] text-[#DC2626]">{announcementsErr}</p>
                </div>
              )}

              {announcements.length === 0 && !announcementsErr && (
                <div className="text-center py-12">
                  <div className="w-12 h-12 rounded-2xl bg-[#F1F5F9] flex items-center justify-center mx-auto mb-3 text-2xl">
                    📢
                  </div>
                  <p className="text-[14px] font-medium text-[#0F172A] mb-1">No announcements yet</p>
                  <p className="text-[13px] text-[#64748B]">
                    Official updates from railway authorities will appear here.
                  </p>
                </div>
              )}

              {announcements.map((ann) => (
                <motion.div
                  key={ann.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden"
                >
                  {/* Header */}
                  <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#F1F5F9] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-base">📢</span>
                      <p className="text-[13px] font-semibold text-[#0F172A]">{ann.title}</p>
                    </div>
                    <span className="text-[10px] text-[#94A3B8] font-mono shrink-0">
                      {new Date(ann.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                  {/* Context badge */}
                  <div className="px-4 pt-3 flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-[#EFF6FF] text-[#2563EB]">
                      {ann.report.incidentType.replace(/_/g, " ")}
                    </span>
                    <span className="text-[11px] text-[#64748B]">{ann.report.location}</span>
                    {ann.report.trainNumber && (
                      <span className="text-[11px] text-[#94A3B8]">· Train {ann.report.trainNumber}</span>
                    )}
                  </div>
                  {/* Body */}
                  <pre className="px-4 py-3 text-[12px] text-[#475569] whitespace-pre-wrap font-sans leading-relaxed">
                    {ann.body}
                  </pre>
                </motion.div>
              ))}
            </motion.div>
          )}

        </AnimatePresence>

        {/* ── Footer links ── */}
        <div className="mt-8 flex items-center gap-4">
          <Link href="/" className="inline-flex items-center gap-1.5 text-[12px] text-[#64748B] hover:text-[#0F172A] transition-colors">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
              <path d="M19 12H5M12 5l-7 7 7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            Home
          </Link>
        </div>
      </main>
    </div>
  );
}
