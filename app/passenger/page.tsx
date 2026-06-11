"use client";

/**
 * Passenger App — Public Incident Status Screen
 *
 * Shows the passenger-safe view of an incident:
 *   - Severity banner + safety alert
 *   - Affected services with delay/cancellation status
 *   - Platform guidance (open/congested/avoid)
 *   - Instructions (ordered steps)
 *   - Rerouting advice
 *   - Support available
 *   - Estimated resolution time + next update countdown
 *
 * Data source: POST /api/agents/response/passenger-view
 * Role required: STATION_MANAGER+ (this page is triggered by station staff)
 * Refresh: every 60 seconds automatically
 *
 * This screen is designed to be displayed on:
 *   - Station concourse display boards (large screen mode)
 *   - Passenger mobile app
 *   - PA control panel for staff
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useIncidentAnalysis } from "../hooks/useIncidentAnalysis";
import type { PassengerView, AffectedServiceInfo, PlatformGuidance } from "../../agents/response/types/passenger-view.types";

// ─── Demo incident input (replace with real incident from /api/incidents) ─────
const DEMO_INPUT = {
  incidentId: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568",
  safety: {
    incidentId: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568",
    riskLevel: "HIGH", hazards: [{ code: "SIGNAL_FAILURE", description: "Signal failure at Platform 3", confidence: 0.95 }],
    evacuationRequired: false, affectedPassengerCount: 1200, assessedAt: new Date().toISOString(),
  },
  crowd: {
    incidentId: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568",
    platforms: [
      { platformId: "P3", platformName: "Platform 3", occupancyPercent: 92, densityLevel: "OVERCROWDED", flowRate: "SLOW" },
      { platformId: "P5", platformName: "Platform 5", occupancyPercent: 28, densityLevel: "SPARSE", flowRate: "SMOOTH" },
    ],
    stationDensityLevel: "DENSE", totalPassengersOnsite: 8500, bottleneckPlatformIds: ["P3"],
    assessedAt: new Date().toISOString(),
  },
  route: {
    incidentId: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568",
    affectedTrains: [
      { trainNumber: "12951", scheduledDeparture: new Date().toISOString(), estimatedDelay: 90, impact: "MAJOR_DELAY", alternativeRouteAvailable: true },
      { trainNumber: "12952", scheduledDeparture: new Date().toISOString(), estimatedDelay: 90, impact: "REROUTED", alternativeRouteAvailable: true },
    ],
    suggestedReroute: "Divert via Platform 5 using Loop Line",
    impactedTrainCount: 3, totalDelayMinutes: 270, assessedAt: new Date().toISOString(),
  },
  resources: {
    incidentId: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568",
    availableResources: [
      { resourceType: "SECURITY_PERSONNEL", availableUnits: 12, deployedUnits: 4, responseTimeMinutes: 5 },
      { resourceType: "MEDICAL_TEAM", availableUnits: 0, deployedUnits: 0, responseTimeMinutes: 10 },
    ],
    resourceGaps: ["MEDICAL_TEAM"], nearbyStations: ["Dadar", "Bandra"],
    assessedAt: new Date().toISOString(),
  },
};

// ─── Severity config ──────────────────────────────────────────────────────────
const SEVERITY_CONFIG = {
  NORMAL:           { bg: "#F0FDF4", border: "#BBF7D0", text: "#15803D", badge: "#22C55E", label: "Normal Operations" },
  DISRUPTION:       { bg: "#FFFBEB", border: "#FDE68A", text: "#B45309", badge: "#F59E0B", label: "Service Disruption" },
  MAJOR_DISRUPTION: { bg: "#FEF2F2", border: "#FECACA", text: "#B91C1C", badge: "#EF4444", label: "Major Disruption"  },
  EMERGENCY:        { bg: "#450A0A", border: "#EF4444", text: "#FEF2F2", badge: "#EF4444", label: "Emergency"         },
};

const IMPACT_CONFIG = {
  ON_TIME:   { label: "On Time",    color: "#22C55E", bg: "#F0FDF4" },
  DELAYED:   { label: "Delayed",    color: "#F59E0B", bg: "#FFFBEB" },
  CANCELLED: { label: "Cancelled",  color: "#EF4444", bg: "#FEF2F2" },
  REROUTED:  { label: "Rerouted",   color: "#8B5CF6", bg: "#F5F3FF" },
};

const PLATFORM_STATUS_CONFIG = {
  OPEN:      { label: "Open",      color: "#22C55E", icon: "✓" },
  CONGESTED: { label: "Congested", color: "#F59E0B", icon: "⚠" },
  AVOID:     { label: "Avoid",     color: "#EF4444", icon: "✕" },
  CLOSED:    { label: "Closed",    color: "#6B7280", icon: "✕" },
};

// ─── Sub-components ───────────────────────────────────────────────────────────

function SafetyAlertBanner({ message }: { message: string }) {
  return (
    <motion.div
      initial={{ scale: 0.97, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className="flex items-start gap-3 p-4 rounded-2xl bg-[#450A0A] border-2 border-[#EF4444]"
    >
      <motion.span
        className="text-2xl flex-shrink-0"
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
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center gap-4 p-4 rounded-xl border border-[#E2E8F0] bg-white"
    >
      <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: cfg.bg }}>
        <span className="text-[11px] font-bold" style={{ color: cfg.color }}>{service.impact === "ON_TIME" ? "✓" : service.impact === "DELAYED" ? "⏱" : service.impact === "CANCELLED" ? "✕" : "↗"}</span>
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
    </motion.div>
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
      <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[13px] font-bold flex-shrink-0" style={{ background: cfg.color }}>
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
  const target = new Date(estimatedAt).getTime();
  const now    = Date.now();
  const mins   = Math.max(0, Math.round((target - now) / 60_000));
  return (
    <div className="flex items-center gap-3 p-4 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE]">
      <div className="w-10 h-10 rounded-xl bg-[#BFDBFE] flex items-center justify-center text-xl flex-shrink-0">⏳</div>
      <div>
        <p className="text-[11px] text-[#2563EB] font-semibold uppercase tracking-wider">Est. Normal Service</p>
        <p className="text-[20px] font-bold text-[#1E40AF]">{mins > 0 ? `~${mins} min` : "Shortly"}</p>
      </div>
    </div>
  );
}

// ─── Main passenger view screen ───────────────────────────────────────────────

function PassengerViewContent({ view }: { view: PassengerView }) {
  const sev = SEVERITY_CONFIG[view.severity];

  return (
    <div className="flex flex-col gap-5">

      {/* Safety alert — full width, always first */}
      <AnimatePresence>
        {view.safetyAlert && (
          <SafetyAlertBanner message={view.safetyAlert} />
        )}
      </AnimatePresence>

      {/* Severity banner */}
      <div className="flex items-center gap-3 p-4 rounded-2xl border-2" style={{ background: sev.bg, borderColor: sev.border }}>
        <motion.div
          className="w-3 h-3 rounded-full flex-shrink-0"
          style={{ background: sev.badge }}
          animate={{ scale: view.severity === "EMERGENCY" ? [1, 1.4, 1] : 1 }}
          transition={{ duration: 1, repeat: Infinity }}
        />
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
            {view.affectedServices.map((s) => (
              <ServiceCard key={s.trainNumber} service={s} />
            ))}
          </div>
        </section>
      )}

      {/* Platform guidance */}
      {view.platformGuidance.length > 0 && (
        <section>
          <h2 className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8] mb-3">Platform Status</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {view.platformGuidance.map((p, i) => (
              <PlatformCard key={p.platformId} platform={p} index={i} />
            ))}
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
              <span className="w-6 h-6 rounded-full bg-[#EFF6FF] text-[#2563EB] text-[11px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                {i + 1}
              </span>
              <p className="text-[13px] text-[#475569] leading-snug">{instr}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Rerouting advice */}
      {view.reroutingAdvice && (
        <section className="flex items-start gap-3 p-4 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0]">
          <span className="text-xl flex-shrink-0">↗</span>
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
                <span className="text-[#22C55E] font-bold flex-shrink-0">✓</span>{s}
              </p>
            ))}
          </div>
        </section>
      )}

      {/* Broadcast message (for PA/display board staff) */}
      <section>
        <h2 className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8] mb-2">Full Broadcast Message</h2>
        <pre className="text-[12px] text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 whitespace-pre-wrap font-sans leading-relaxed">
          {view.broadcastMessage}
        </pre>
      </section>
    </div>
  );
}

// ─── Page ──────────────────────────────────────────────────────────────────────

export default function PassengerPage() {
  const [submitted, setSubmitted] = useState(false);

  // Auto-fetch with 60s polling
  const { passengerView, isLoading, error, isMock, lastFetchedAt, refetch } =
    useIncidentAnalysis(submitted ? DEMO_INPUT : null, { refreshIntervalMs: 60_000 });

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Header */}
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-40">
        <div className="max-w-2xl mx-auto px-5 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="text-xl">🚉</span>
            <span className="text-[15px] font-semibold text-[#0F172A]">RailSathi</span>
            <span className="text-[11px] font-medium text-[#64748B] hidden sm:inline">Passenger Information</span>
          </div>
          <div className="flex items-center gap-3">
            {lastFetchedAt && (
              <span className="text-[10px] text-[#94A3B8] font-mono">
                Updated {lastFetchedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
            <button
              onClick={refetch}
              disabled={isLoading}
              className="h-7 px-3 rounded-lg bg-[#EFF6FF] text-[#2563EB] text-[11px] font-medium hover:bg-[#BFDBFE]/50 transition-colors disabled:opacity-50"
            >
              {isLoading ? "Loading…" : "Refresh"}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-5 py-8">
        {/* Mock badge */}
        {isMock && (
          <div className="mb-4 flex items-center gap-2 px-3 py-2 rounded-lg bg-[#FFFBEB] border border-[#FDE68A]">
            <span className="text-[10px] font-bold text-[#B45309] uppercase tracking-wider">Demo Mode</span>
            <span className="text-[11px] text-[#92400E]">AI unavailable — showing rule-based analysis</span>
          </div>
        )}

        {/* Initial state */}
        {!submitted && !isLoading && (
          <div className="text-center py-20">
            <div className="w-16 h-16 rounded-2xl bg-[#EFF6FF] flex items-center justify-center mx-auto mb-4 text-3xl">🚉</div>
            <h1 className="text-[22px] font-semibold text-[#0F172A] mb-2">Passenger Information</h1>
            <p className="text-[14px] text-[#64748B] mb-6 max-w-sm mx-auto">
              Get live service status, platform guidance, and delay information for your journey.
            </p>
            <button
              onClick={() => setSubmitted(true)}
              className="h-11 px-6 rounded-xl bg-[#2563EB] text-white text-[14px] font-semibold hover:bg-[#1D4ED8] transition-colors"
            >
              Check Live Status
            </button>
          </div>
        )}

        {/* Loading */}
        {isLoading && !passengerView && (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
              className="w-10 h-10 rounded-full border-2 border-[#2563EB] border-t-transparent"
            />
            <p className="text-[14px] text-[#64748B]">Checking live service status…</p>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="flex items-center gap-3 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA]">
            <span className="text-xl">⚠️</span>
            <p className="text-[13px] text-[#DC2626]">{error}</p>
          </div>
        )}

        {/* Passenger view */}
        {passengerView && <PassengerViewContent view={passengerView} />}
      </main>
    </div>
  );
}
