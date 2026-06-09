"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth, ROLE_CONFIG } from "../context/AuthContext";
import PageTransition from "../components/PageTransition";

/* ── Animated counter ── */
function AnimNum({ value }: { value: string }) {
  const [display, setDisplay] = useState("0");
  useEffect(() => {
    const num = parseFloat(value.replace(/[^0-9.]/g, ""));
    if (isNaN(num)) { setDisplay(value); return; }
    const suffix = value.replace(/[0-9.]/g, "");
    const steps  = 24;
    let i = 0;
    const id = setInterval(() => {
      i++;
      const v = (num * (1 - Math.pow(1 - i / steps, 3)));
      setDisplay((Number.isInteger(num) ? Math.round(v) : v.toFixed(1)) + suffix);
      if (i >= steps) clearInterval(id);
    }, 40);
    return () => clearInterval(id);
  }, [value]);
  return <>{display}</>;
}

/* ── Role cards data ── */
const CARDS = {
  operations_officer: [
    { label: "Active Incidents",    value: "07",    sub: "2 critical",         color: "#EF4444", icon: "M12 9v2m0 4h.01M12 2L2 19h20L12 2z" },
    { label: "Affected Passengers", value: "12.5K", sub: "+1.2K pending",      color: "#F59E0B", icon: "M17 20h5v-2a3 3 0 0 0-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 0 1 5.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 0 1 9.288 0M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" },
    { label: "Agent Response Time", value: "65 s",  sub: "avg. this shift",    color: "#2563EB", icon: "M13 10V3L4 14h7v7l9-11h-7z" },
    { label: "System Health",       value: "99.6%", sub: "all systems nominal",color: "#22C55E", icon: "M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" },
  ],
  admin: [
    { label: "Total Users",     value: "142",    sub: "across all stations", color: "#7C3AED", icon: "M12 4.354a4 4 0 1 1 0 5.292M15 21H3v-1a6 6 0 0 1 12 0v1zm0 0h6v-1a6 6 0 0 0-9-5.197M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z" },
    { label: "Active Sessions", value: "38",     sub: "online now",          color: "#2563EB", icon: "M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2v-4M9 21H5a2 2 0 0 0-2-2v-4m0 0h18" },
    { label: "Stations Online", value: "24/24",  sub: "full coverage",       color: "#22C55E", icon: "M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3V7z" },
    { label: "System Uptime",   value: "99.6%",  sub: "30-day average",      color: "#22C55E", icon: "M9 19v-6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2zm0 0V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v10m-6 0a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2m0 0V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z" },
  ],
  station_manager: [
    { label: "Platform Status",    value: "4/5",   sub: "1 congested",    color: "#F59E0B", icon: "M4 5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5zM4 13a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-6zM16 13a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1v-6z" },
    { label: "Avg Occupancy",      value: "61%",   sub: "platform avg.",  color: "#F59E0B", icon: "M9 19v-6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2zm0 0V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v10m-6 0a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2m0 0V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z" },
    { label: "Active Staff",       value: "18",    sub: "on duty now",    color: "#2563EB", icon: "M17 20h5v-2a3 3 0 0 0-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 0 1 5.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 0 1 9.288 0M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" },
    { label: "Incidents Today",    value: "02",    sub: "1 resolved",     color: "#22C55E", icon: "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2M9 12l2 2 4-4" },
  ],
  passenger: [],
};

const RECENT_ACTIONS = [
  { time: "09:41", text: "Agent flow dispatched for Train 12951 delay",     type: "alert"   },
  { time: "09:38", text: "Platform 3 occupancy threshold breached — 92%",   type: "warning" },
  { time: "09:30", text: "4 security personnel deployed to Platform 3",      type: "action"  },
  { time: "09:22", text: "PA announcement queued — diversion to Platform 5", type: "action"  },
  { time: "08:55", text: "Train 22119 arrived on schedule — Platform 1",     type: "ok"      },
];

const typeColors: Record<string, string> = {
  alert: "#EF4444", warning: "#F59E0B", action: "#2563EB", ok: "#22C55E",
};

export default function DashboardPage() {
  const { user, isAuthenticated, isLoading, logout, roleConfig } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<"overview" | "incidents" | "activity">("overview");
  const [entryAnim, setEntryAnim] = useState(true);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/login");
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    const t = setTimeout(() => setEntryAnim(false), 650);
    return () => clearTimeout(t);
  }, []);

  /* ── Loading ── */
  if (entryAnim || isLoading || !user || !roleConfig) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
          className="w-9 h-9 rounded-full border-2 border-primary border-t-transparent"
        />
      </div>
    );
  }

  /* ── Passenger dashboard ── */
  if (user.role === "passenger") {
    return <PassengerDashboard user={user} roleConfig={roleConfig} logout={logout} />;
  }

  const cards = CARDS[user.role] ?? [];

  return (
    <PageTransition>
    <div className="min-h-screen bg-bg">

      {/* ── Top bar ── */}
      <motion.header
        initial={{ y: -8, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.4 }}
        className="bg-card-bg border-b border-border sticky top-0 z-40 safe-top"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/">
              <Image src="/RailSathi_logo.png" alt="RailSathi" width={28} height={28} className="rounded-lg flex-shrink-0" />
            </Link>
            <div className="hidden sm:flex items-center gap-2 min-w-0">
              <span className="text-[14px] font-semibold text-fg">RailSathi</span>
              <span className="text-border">·</span>
              <span className="text-[12px] text-muted truncate">{user.station ?? "Command Center"}</span>
            </div>
          </div>

          {/* Tab bar */}
          <div className="flex items-center gap-1 bg-bg rounded-lg p-1 border border-border overflow-x-auto flex-shrink min-w-0">
            {(["overview", "incidents", "activity"] as const).map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`relative h-7 px-2.5 sm:px-3 rounded-md text-[10px] sm:text-[11px] font-semibold capitalize whitespace-nowrap transition-colors ${
                  tab === t ? "text-fg" : "text-subtle hover:text-muted"
                }`}
              >
                {tab === t && (
                  <motion.span
                    layoutId="tab-bg"
                    className="absolute inset-0 rounded-md bg-card-bg border border-border shadow-sm"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
                <span className="relative">{t}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0"
              style={{ background: roleConfig.badgeColor }}
            >
              {user.avatar}
            </div>
            <div className="hidden sm:block">
              <p className="text-[12px] font-medium text-fg leading-tight">{user.name}</p>
              <p className="text-[10px] text-subtle leading-tight">{roleConfig.label}</p>
            </div>
            <button
              onClick={logout}
              className="h-7 px-2.5 rounded-md border border-border text-[11px] font-medium text-muted hover:bg-[#FEF2F2] dark:hover:bg-red-bg hover:text-red hover:border-[#FECACA] dark:hover:border-red-border transition-all ml-1"
            >
              Sign out
            </button>
          </div>
        </div>
      </motion.header>

      {/* ── Main ── */}
      <main className="max-w-7xl mx-auto px-5 sm:px-6 py-8">

        {/* Welcome banner */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8"
        >
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span
                className="text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-md"
                style={{ color: roleConfig.badgeColor, background: roleConfig.badgeColor + "18" }}
              >
                {roleConfig.badge} · {roleConfig.priority} Priority
              </span>
              <span className="flex items-center gap-1 text-[10px] text-green font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-green" />
                Live
              </span>
            </div>
            <h1 className="text-[26px] font-semibold tracking-tight text-fg">
              Welcome back, {user.name.split(" ")[0]}
            </h1>
            <p className="text-[13px] text-muted mt-0.5">
              {user.station ? `${user.station} · ` : ""}{roleConfig.description}
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-shrink-0">
            <Link
              href="/#command-center"
              className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-primary text-white text-[12px] font-medium hover:bg-primary-hover transition-colors"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                <rect x="3" y="3" width="7" height="7" rx="1" stroke="currentColor" strokeWidth="1.8"/>
                <rect x="14" y="3" width="7" height="7" rx="1" stroke="currentColor" strokeWidth="1.8"/>
                <rect x="3" y="14" width="7" height="7" rx="1" stroke="currentColor" strokeWidth="1.8"/>
                <rect x="14" y="14" width="7" height="7" rx="1" stroke="currentColor" strokeWidth="1.8"/>
              </svg>
              Command Center
            </Link>
          </div>
        </motion.div>

        {/* ── Tab content ── */}
        <AnimatePresence mode="wait">

          {/* Overview */}
          {tab === "overview" && (
            <motion.div
              key="overview"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
            >
              {/* KPI grid */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                {cards.map((card, i) => (
                  <motion.div
                    key={card.label}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: i * 0.07 }}
                    className="rounded-2xl border border-border bg-card-bg p-5 hover:shadow-sm transition-shadow"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-subtle">{card.label}</p>
                      <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: card.color + "18" }}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={card.color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d={card.icon} />
                        </svg>
                      </div>
                    </div>
                    <p className="text-[28px] font-bold leading-none" style={{ color: card.color }}>
                      <AnimNum value={card.value} />
                    </p>
                    <p className="text-[11px] text-subtle mt-1.5">{card.sub}</p>
                  </motion.div>
                ))}
              </div>

              {/* Access level + quick actions row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Access card */}
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.3 }}
                  className="rounded-2xl border border-border bg-card-bg p-5"
                >
                  <p className="text-[10px] font-bold uppercase tracking-widest text-subtle mb-4">Access Level</p>
                  <div className="flex items-center gap-3 mb-4">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center text-white font-bold text-[13px]"
                      style={{ background: roleConfig.badgeColor }}
                    >
                      {roleConfig.badge}
                    </div>
                    <div>
                      <p className="text-[15px] font-semibold text-fg">{roleConfig.label}</p>
                      <p className="text-[12px] text-muted">{roleConfig.description}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(roleConfig.uiAccess === "full"
                      ? ["Command Center", "Agent Flow", "Simulation", "Analytics", "Settings"]
                      : roleConfig.uiAccess === "limited"
                      ? ["Platform View", "Incident Reports", "Staff Roster"]
                      : []
                    ).map(f => (
                      <span key={f} className="text-[10px] font-medium px-2 py-1 rounded-md bg-hover-bg text-muted">
                        {f}
                      </span>
                    ))}
                  </div>
                </motion.div>

                {/* Recent activity mini feed */}
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.38 }}
                  className="rounded-2xl border border-border bg-card-bg p-5"
                >
                  <p className="text-[10px] font-bold uppercase tracking-widest text-subtle mb-4">Recent Activity</p>
                  <div className="flex flex-col gap-2.5">
                    {RECENT_ACTIONS.slice(0, 4).map((a, i) => (
                      <div key={i} className="flex items-start gap-2.5">
                        <span className="w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0" style={{ background: typeColors[a.type] }} />
                        <div className="min-w-0">
                          <p className="text-[12px] text-muted leading-tight truncate">{a.text}</p>
                          <p className="text-[10px] text-subtle mt-0.5 font-mono">{a.time}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              </div>
            </motion.div>
          )}

          {/* Incidents tab */}
          {tab === "incidents" && (
            <motion.div
              key="incidents"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="rounded-2xl border border-border bg-card-bg overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-border bg-bg flex items-center justify-between">
                <p className="text-[12px] font-bold uppercase tracking-widest text-subtle">Active Incidents</p>
                <span className="text-[11px] text-red font-semibold flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-red animate-pulse" />
                  2 critical
                </span>
              </div>
              {[
                { id: "INC-001", title: "Train 12951 — 90 min delay", platform: "Platform 3", risk: "High",     time: "09:41", passengers: "+1,200", status: "Active"   },
                { id: "INC-002", title: "Platform 2 crowd density",   platform: "Platform 2", risk: "Moderate", time: "08:32", passengers: "+350",   status: "Monitoring"},
                { id: "INC-003", title: "Signal fault — Line 4",      platform: "Line 4",     risk: "Resolved", time: "07:55", passengers: "N/A",    status: "Closed"   },
              ].map((inc, i) => {
                const c = inc.risk === "High" ? "#EF4444" : inc.risk === "Moderate" ? "#F59E0B" : "#22C55E";
                return (
                  <motion.div
                    key={inc.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.06 }}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-hover-bg last:border-0 hover:bg-hover-bg transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5" style={{ background: c + "15" }}>
                        <span className="w-2 h-2 rounded-full" style={{ background: c }} />
                      </div>
                      <div>
                        <p className="text-[13px] font-semibold text-fg">{inc.title}</p>
                        <p className="text-[11px] text-muted">{inc.platform} · {inc.time}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 ml-11 sm:ml-0">
                      <span className="text-[11px] text-muted">Impact: <span className="font-semibold text-fg">{inc.passengers}</span></span>
                      <span
                        className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md"
                        style={{ color: c, background: c + "15" }}
                      >
                        {inc.risk}
                      </span>
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          )}

          {/* Activity tab */}
          {tab === "activity" && (
            <motion.div
              key="activity"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="rounded-2xl border border-border bg-card-bg overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-border bg-bg">
                <p className="text-[12px] font-bold uppercase tracking-widest text-subtle">Activity Log</p>
              </div>
              <div className="divide-y divide-hover-bg">
                {RECENT_ACTIONS.map((a, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="flex items-start gap-4 px-5 py-3.5 hover:bg-hover-bg transition-colors"
                  >
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5" style={{ background: typeColors[a.type] + "18" }}>
                      <span className="w-2 h-2 rounded-full" style={{ background: typeColors[a.type] }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] text-fg leading-tight">{a.text}</p>
                    </div>
                    <span className="text-[11px] text-subtle font-mono flex-shrink-0">{a.time}</span>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Back to landing */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="mt-8 flex items-center gap-3"
        >
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-fg transition-colors"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
              <path d="M19 12H5M12 5l-7 7 7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            Back to landing page
          </Link>
        </motion.div>
      </main>
    </div>
    </PageTransition>
  );
}

/* ── Dynamic Passenger Dashboard ── */
interface AssessmentData {
  id: string; severity: number; riskCategory: string; urgency: string; confidence: number; createdAt: string;
  incident: { title: string; incidentType: string; locationDescription: string; severity: number; station: { name: string; stationCode: string; city: string } };
}
interface IncidentData {
  id: string; title: string; description: string; incidentType: string; status: string; severity: number; riskCategory: string | null; urgency: string | null; locationDescription: string; affectedPassengers: number; reportedAt: string;
  station: { name: string; stationCode: string; city: string };
  safetyAnalyses: { id: string; severity: number; riskCategory: string; urgency: string; confidence: number; createdAt: string }[];
}
interface StationData {
  id: string; name: string; stationCode: string; city: string; state: string; isActive: boolean;
  incidents: { id: string; title: string; incidentType: string; status: string; severity: number; riskCategory: string | null; urgency: string | null; reportedAt: string }[];
  _count: { incidents: number };
}

function PassengerDashboard({ user, roleConfig, logout }: { user: any; roleConfig: any; logout: () => void }) {
  const [assessments, setAssessments] = useState<AssessmentData[]>([]);
  const [incidents, setIncidents] = useState<IncidentData[]>([]);
  const [stations, setStations] = useState<StationData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [assessRes, incRes, stationRes] = await Promise.all([
        fetch("/api/safety-assessments"),
        fetch("/api/incidents"),
        fetch("/api/stations"),
      ]);
      if (!assessRes.ok || !incRes.ok || !stationRes.ok) throw new Error("Failed to fetch data");
      const [assessJson, incJson, stationJson] = await Promise.all([
        assessRes.json(), incRes.json(), stationRes.json(),
      ]);
      if (assessJson.success) setAssessments(assessJson.data);
      if (incJson.success) setIncidents(incJson.data);
      if (stationJson.success) setStations(stationJson.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const severityColor = (s: number) => s >= 8 ? "#EF4444" : s >= 5 ? "#F59E0B" : "#22C55E";
  const riskColor: Record<string, string> = { CRITICAL: "#EF4444", HIGH: "#F59E0B", MEDIUM: "#2563EB", LOW: "#22C55E" };
  const urgencColor: Record<string, string> = { IMMEDIATE: "#EF4444", HIGH: "#F59E0B", MODERATE: "#2563EB", LOW: "#22C55E" };
  const statusColor: Record<string, string> = { REPORTED: "#F59E0B", UNDER_REVIEW: "#F59E0B", ANALYZING: "#2563EB", ACTION_GENERATED: "#2563EB", IN_PROGRESS: "#EF4444", RESOLVED: "#22C55E", CLOSED: "#94A3B8" };
  const fmtTime = (iso: string) => { const d = new Date(iso); return d.toLocaleDateString("en-IN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }); };

  return (
    <PageTransition>
    <div className="min-h-screen bg-bg">
      <motion.header
        initial={{ y: -8, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.4 }}
        className="bg-card-bg border-b border-border sticky top-0 z-40"
      >
        <div className="max-w-5xl mx-auto px-5 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/">
              <Image src="/RailSathi_logo.png" alt="RailSathi" width={28} height={28} className="rounded-lg flex-shrink-0" />
            </Link>
            <span className="text-[14px] font-semibold text-fg">RailSathi</span>
            <span className="text-border">·</span>
            <span className="text-[12px] text-muted">{user.station ?? "Passenger Portal"}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[10px] font-bold" style={{ background: roleConfig.badgeColor }}>
              {user.avatar}
            </div>
            <button onClick={logout} className="h-7 px-2.5 rounded-md border border-border text-[11px] font-medium text-muted hover:bg-[#FEF2F2] dark:hover:bg-red-bg hover:text-red transition-all">
              Sign out
            </button>
          </div>
        </div>
      </motion.header>

      <main className="max-w-5xl mx-auto px-5 py-8">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-md" style={{ color: roleConfig.badgeColor, background: roleConfig.badgeColor + "18" }}>
              {roleConfig.badge} · Passenger
            </span>
          </div>
          <h1 className="text-[26px] font-semibold tracking-tight text-fg">
            Welcome, {user.name.split(" ")[0]}
          </h1>
          <p className="text-[13px] text-muted mt-0.5">
            Live railway safety feed · {assessments.length} assessments · {incidents.length} incidents across {stations.length} stations
          </p>
        </motion.div>

        {loading && (
          <div className="mt-16 flex justify-center">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
              className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent"
            />
          </div>
        )}

        {error && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-6 rounded-2xl border border-[#FECACA] dark:border-red-border bg-[#FEF2F2] dark:bg-red-bg p-4 flex items-center justify-between"
          >
            <div className="flex items-center gap-2.5">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--red)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 9v2m0 4h.01M12 2L2 19h20L12 2z" /></svg>
              <span className="text-[13px] text-[#991B1B] dark:text-red">{error}</span>
            </div>
            <button onClick={fetchAll} className="text-[12px] font-medium text-red hover:text-[#DC2626]">Retry</button>
          </motion.div>
        )}

        {!loading && !error && (
          <>
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.1 }}
              className="mt-6 flex flex-wrap gap-2.5"
            >
              <Link href="/safety" className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-primary text-white text-[12px] font-medium hover:bg-primary-hover transition-colors">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 9v2m0 4h.01M12 2L2 19h20L12 2z" /></svg>
                Report an incident
              </Link>
              <Link href="/" className="inline-flex items-center gap-2 h-9 px-4 rounded-xl border border-border text-[12px] font-medium text-muted hover:bg-hover-bg transition-colors">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
                Stations overview
              </Link>
            </motion.div>

            <motion.section
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.15 }}
              className="mt-8"
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[12px] font-bold uppercase tracking-widest text-subtle">Safety Assessments</h2>
                <span className="text-[11px] text-muted">{assessments.length} recent</span>
              </div>
              <div className="space-y-3">
                {assessments.length === 0 && (
                  <div className="rounded-2xl border border-border bg-card-bg p-6 text-center">
                    <p className="text-[13px] text-subtle">No safety assessments available yet</p>
                  </div>
                )}
                {assessments.slice(0, 5).map((a, i) => (
                  <motion.div
                    key={a.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.04 }}
                    className="rounded-2xl border border-border bg-card-bg p-4 hover:shadow-sm transition-shadow"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[12px] font-semibold text-fg truncate">{a.incident.title}</span>
                          <div className="flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full" style={{ background: riskColor[a.riskCategory] ?? "#94A3B8" }} />
                            <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: riskColor[a.riskCategory] ?? "#94A3B8" }}>{a.riskCategory}</span>
                          </div>
                        </div>
                        <p className="text-[11px] text-muted">
                          {a.incident.station.name} · {a.incident.incidentType.replace(/_/g, " ")}
                        </p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="flex items-center gap-2 justify-end mb-0.5">
                          <span className="text-[11px] font-semibold" style={{ color: urgencColor[a.urgency] ?? "#94A3B8" }}>{a.urgency}</span>
                          <span className="text-[11px] text-muted">sev {a.severity}</span>
                        </div>
                        <p className="text-[10px] text-subtle font-mono">{fmtTime(a.createdAt)}</p>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center gap-3">
                      <div className="flex-1 h-1.5 rounded-full bg-hover-bg overflow-hidden">
                        <div className="h-full rounded-full transition-all" style={{ width: `${a.confidence * 100}%`, background: severityColor(a.severity) }} />
                      </div>
                      <span className="text-[10px] text-muted font-medium">{Math.round(a.confidence * 100)}% confidence</span>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.section>

            <motion.section
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.25 }}
              className="mt-10"
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[12px] font-bold uppercase tracking-widest text-subtle">Active Incidents</h2>
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-red animate-pulse" />
                  <span className="text-[11px] text-red font-semibold">{incidents.filter(i => !["RESOLVED", "CLOSED"].includes(i.status)).length} active</span>
                </div>
              </div>
              <div className="rounded-2xl border border-border bg-card-bg divide-y divide-hover-bg">
                {incidents.length === 0 && (
                  <div className="p-6 text-center">
                    <p className="text-[13px] text-subtle">No incidents reported</p>
                  </div>
                )}
                {incidents.slice(0, 8).map((inc, i) => (
                  <motion.div
                    key={inc.id}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.03 }}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3.5 hover:bg-hover-bg transition-colors cursor-default"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5" style={{ background: severityColor(inc.severity) + "15" }}>
                        <span className="w-2 h-2 rounded-full" style={{ background: severityColor(inc.severity) }} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-fg truncate">{inc.title}</p>
                        <p className="text-[11px] text-muted flex items-center gap-1.5 flex-wrap">
                          <span>{inc.station.name}</span>
                          <span className="text-border">·</span>
                          <span className="truncate">{inc.locationDescription}</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 ml-11 sm:ml-0">
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md" style={{ color: statusColor[inc.status] ?? "#94A3B8", background: (statusColor[inc.status] ?? "#94A3B8") + "15" }}>
                        {inc.status.replace(/_/g, " ")}
                      </span>
                      {inc.riskCategory && (
                        <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded" style={{ color: riskColor[inc.riskCategory] ?? "#94A3B8", background: (riskColor[inc.riskCategory] ?? "#94A3B8") + "12" }}>
                          {inc.riskCategory}
                        </span>
                      )}
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.section>

            <motion.section
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.35 }}
              className="mt-10"
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[12px] font-bold uppercase tracking-widest text-subtle">Station Status</h2>
                <span className="text-[11px] text-muted">{stations.filter(s => s._count.incidents > 0).length} with active alerts</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {stations.length === 0 && (
                  <div className="col-span-full rounded-2xl border border-border bg-card-bg p-6 text-center">
                    <p className="text-[13px] text-subtle">No station data available</p>
                  </div>
                )}
                {stations.map((s, i) => (
                  <motion.div
                    key={s.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.03 }}
                    className="rounded-2xl border border-border bg-card-bg p-4 hover:shadow-sm transition-shadow"
                  >
                    <div className="flex items-start justify-between mb-2.5">
                      <div>
                        <p className="text-[13px] font-semibold text-fg">{s.name}</p>
                        <p className="text-[11px] text-muted">{s.city}, {s.state} · {s.stationCode}</p>
                      </div>
                      <div className={`flex items-center gap-1.5 text-[11px] font-semibold ${s._count.incidents > 0 ? "text-red" : "text-green"}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${s._count.incidents > 0 ? "bg-red animate-pulse" : "bg-green"}`} />
                        {s._count.incidents > 0 ? `${s._count.incidents} alert${s._count.incidents !== 1 ? "s" : ""}` : "Clear"}
                      </div>
                    </div>
                    {s.incidents.length > 0 && (
                      <div className="space-y-1.5">
                        {s.incidents.map(inc => (
                          <div key={inc.id} className="flex items-center gap-2 text-[11px] text-muted">
                            <span className="w-1 h-1 rounded-full flex-shrink-0" style={{ background: severityColor(inc.severity) }} />
                            <span className="truncate">{inc.title}</span>
                            <span className="text-[9px] font-medium px-1 py-0.5 rounded flex-shrink-0 ml-auto" style={{ color: statusColor[inc.status] ?? "#94A3B8", background: (statusColor[inc.status] ?? "#94A3B8") + "12" }}>
                              {inc.incidentType.replace(/_/g, " ")}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    {s.incidents.length === 0 && (
                      <p className="text-[11px] text-subtle">No active incidents</p>
                    )}
                  </motion.div>
                ))}
              </div>
            </motion.section>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
              className="mt-10 flex items-center justify-between gap-3"
            >
              <Link href="/" className="inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-fg transition-colors">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M12 5l-7 7 7 7" /></svg>
                Back to home
              </Link>
              <button onClick={fetchAll} className="inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-primary transition-colors">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M1 4v6h6M23 20v-6h-6" /><path d="M20.49 9A9 9 0 005.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 013.51 15" /></svg>
                Refresh
              </button>
            </motion.div>
          </>
        )}
      </main>
    </div>
    </PageTransition>
  );
}
