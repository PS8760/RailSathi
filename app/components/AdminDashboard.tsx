"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import Image from "next/image";
import { useIncidentStore, useActiveIncidents } from "../context/IncidentStore";
import { DEMO_USERS, ROLE_CONFIG, type UserRole } from "../context/AuthContext";

interface AdminDashboardProps {
  user: { name: string; avatar: string; station?: string; employeeId?: string };
  roleConfig: { badge: string; badgeColor: string; label: string };
  logout: () => void;
}

// ─── Live Clock ───────────────────────────────────────────────────────────────

function LiveClock() {
  const [time, setTime] = useState("");
  useEffect(() => {
    const tick = () => setTime(
      new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
    );
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return <span className="font-mono text-[12px] text-[#94A3B8] tabular-nums">{time}</span>;
}

// ─── Agent Health Card ────────────────────────────────────────────────────────

const AGENTS_STATUS = [
  { name: "Safety Agent",   accuracy: 94, uptime: 99.8, calls: 142, icon: "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z", color: "#F59E0B" },
  { name: "Crowd Agent",    accuracy: 91, uptime: 99.6, calls: 318, icon: "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 7a4 4 0 108 0 4 4 0 00-8 0M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75", color: "#8B5CF6" },
  { name: "Route Agent",    accuracy: 88, uptime: 99.4, calls: 76,  icon: "M3 12h18M3 6h18M3 18h18", color: "#0EA5E9" },
  { name: "Resource Agent", accuracy: 96, uptime: 100,  calls: 64,  icon: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z", color: "#22C55E" },
  { name: "Response Agent", accuracy: 89, uptime: 99.9, calls: 58,  icon: "M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z", color: "#EF4444" },
];

function AgentHealthPanel() {
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Agent Health</p>
        <span className="text-[10px] font-semibold text-[#22C55E] flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
          All agents nominal
        </span>
      </div>
      <div className="divide-y divide-[#F1F5F9]">
        {AGENTS_STATUS.map((agent, i) => (
          <motion.div
            key={agent.name}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.06 }}
            className="flex items-center gap-4 px-5 py-3.5 hover:bg-[#F8FAFC] transition-colors"
          >
            <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: agent.color + "18" }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={agent.color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d={agent.icon}/>
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-semibold text-[#0F172A]">{agent.name}</p>
              <div className="flex items-center gap-3 mt-0.5">
                <span className="text-[10px] text-[#64748B]">{agent.calls} calls today</span>
                <span className="text-[#E2E8F0]">·</span>
                <span className="text-[10px] text-[#64748B]">{agent.uptime}% uptime</span>
              </div>
            </div>
            {/* Accuracy bar */}
            <div className="flex items-center gap-3 flex-shrink-0">
              <div className="w-24">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[9px] text-[#94A3B8]">Accuracy</span>
                  <span className="text-[10px] font-bold" style={{ color: agent.accuracy >= 90 ? "#22C55E" : "#F59E0B" }}>
                    {agent.accuracy}%
                  </span>
                </div>
                <div className="h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: agent.accuracy >= 90 ? "#22C55E" : "#F59E0B" }}
                    initial={{ width: 0 }}
                    animate={{ width: `${agent.accuracy}%` }}
                    transition={{ duration: 0.8, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
              </div>
              <div className="w-2 h-2 rounded-full bg-[#22C55E]" />
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ─── User Directory ───────────────────────────────────────────────────────────

const ROLE_ORDER: UserRole[] = ["admin", "operations_officer", "station_manager", "passenger"];

function UserDirectory() {
  const [filter, setFilter] = useState<UserRole | "all">("all");
  const [search, setSearch] = useState("");

  const filtered = DEMO_USERS.filter(u => {
    const matchRole = filter === "all" || u.role === filter;
    const matchSearch = !search ||
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase());
    return matchRole && matchSearch;
  });

  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
        <div className="flex items-center justify-between mb-3">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">User Directory</p>
          <span className="text-[10px] text-[#64748B]">{filtered.length} users</span>
        </div>
        {/* Search */}
        <div className="relative mb-3">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
          </svg>
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search name or email…"
            className="w-full h-8 pl-8 pr-3 rounded-lg border border-[#E2E8F0] text-[12px] text-[#0F172A] placeholder-[#CBD5E1] focus:outline-none focus:border-[#7C3AED] transition-colors bg-white"
          />
        </div>
        {/* Role filter */}
        <div className="flex gap-1.5 flex-wrap">
          {(["all", ...ROLE_ORDER] as const).map(r => (
            <button
              key={r}
              onClick={() => setFilter(r)}
              className={`h-6 px-2.5 rounded-md text-[9px] font-bold uppercase tracking-wider transition-all ${
                filter === r
                  ? "text-white"
                  : "text-[#94A3B8] bg-[#F1F5F9] hover:bg-[#E2E8F0]"
              }`}
              style={filter === r ? {
                background: r === "all" ? "#7C3AED"
                  : ROLE_CONFIG[r as UserRole]?.badgeColor ?? "#7C3AED"
              } : {}}
            >
              {r === "all" ? "All" : ROLE_CONFIG[r as UserRole]?.badge ?? r}
            </button>
          ))}
        </div>
      </div>
      <div className="divide-y divide-[#F1F5F9]">
        {filtered.map((u, i) => {
          const rc = ROLE_CONFIG[u.role];
          return (
            <motion.div
              key={u.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: i * 0.04 }}
              className="flex items-center gap-3 px-5 py-3 hover:bg-[#F8FAFC] transition-colors"
            >
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0"
                style={{ background: rc.badgeColor }}
              >
                {u.avatar}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-semibold text-[#0F172A]">{u.name}</p>
                <p className="text-[10px] text-[#94A3B8] font-mono">{u.email}</p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                {u.station && (
                  <span className="text-[10px] text-[#64748B] hidden sm:inline">{u.station}</span>
                )}
                <span
                  className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md"
                  style={{ color: rc.badgeColor, background: rc.badgeColor + "18" }}
                >
                  {rc.badge}
                </span>
                <div className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" title="Active" />
              </div>
            </motion.div>
          );
        })}
        {filtered.length === 0 && (
          <div className="px-5 py-8 text-center">
            <p className="text-[13px] text-[#94A3B8]">No users match your search</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Audit Log ────────────────────────────────────────────────────────────────
// Every decision traceable — non-negotiable for railways.

const AUDIT_LOG = [
  { time: "10:14:32", actor: "Arjun Mehta",   action: "Broadcast PA",      target: "INC-2840", type: "broadcast" },
  { time: "10:12:08", actor: "Arjun Mehta",   action: "Confirmed Dispatch", target: "INC-2840", type: "action"    },
  { time: "10:11:45", actor: "Arjun Mehta",   action: "Approved Route",    target: "INC-2840", type: "action"    },
  { time: "10:09:12", actor: "Ravi Kulkarni",  action: "Filed Report",      target: "INC-2840", type: "report"    },
  { time: "10:08:55", actor: "Safety Agent",   action: "VERIFIED incident", target: "INC-2840", type: "agent"     },
  { time: "09:58:00", actor: "Arjun Mehta",   action: "Broadcast PA",      target: "INC-2841", type: "broadcast" },
  { time: "09:55:41", actor: "Arjun Mehta",   action: "Confirmed Dispatch", target: "INC-2841", type: "action"    },
  { time: "09:54:20", actor: "Safety Agent",   action: "VERIFIED incident", target: "INC-2841", type: "agent"     },
  { time: "09:50:00", actor: "Priya Sharma",   action: "Created user",      target: "u005",     type: "admin"     },
];

const AUDIT_TYPE_COLOR: Record<string, { color: string; bg: string }> = {
  broadcast: { color: "#EF4444", bg: "#FEF2F2" },
  action:    { color: "#2563EB", bg: "#EFF6FF" },
  report:    { color: "#F59E0B", bg: "#FFFBEB" },
  agent:     { color: "#22C55E", bg: "#F0FDF4" },
  admin:     { color: "#7C3AED", bg: "#F5F3FF" },
};

function AuditLog() {
  const { auditLog } = useIncidentStore();
  const entries = auditLog && auditLog.length > 0 ? auditLog : AUDIT_LOG;
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Audit Log</p>
        <span className="text-[10px] text-[#64748B]">Every decision timestamped</span>
      </div>
      <div className="divide-y divide-[#F1F5F9]">
        {entries.map((entry, i) => {
          const tc = AUDIT_TYPE_COLOR[entry.type] ?? AUDIT_TYPE_COLOR.action;
          return (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.04 }}
              className="flex items-center gap-3 px-5 py-3 hover:bg-[#F8FAFC] transition-colors"
            >
              <span className="text-[10px] font-mono text-[#94A3B8] flex-shrink-0 w-16 tabular-nums">{entry.time}</span>
              <div className="flex-1 min-w-0">
                <p className="text-[12px] text-[#0F172A] truncate">
                  <span className="font-semibold">{entry.actor}</span>
                  <span className="text-[#64748B]"> → </span>
                  <span>{entry.action}</span>
                </p>
                <p className="text-[10px] font-mono text-[#94A3B8]">{entry.target}</p>
              </div>
              <span
                className="text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md flex-shrink-0"
                style={{ color: tc.color, background: tc.bg }}
              >
                {entry.type}
              </span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Division Overview ────────────────────────────────────────────────────────

const DIVISIONS = [
  { name: "Pune–Kalyan",    incidents: 2, resources: 20, status: "active",  risk: "HIGH"   },
  { name: "Mumbai–Thane",   incidents: 0, resources: 14, status: "clear",   risk: "LOW"    },
  { name: "Kalyan–Nashik",  incidents: 1, resources: 8,  status: "monitor", risk: "MEDIUM" },
  { name: "Lonavala–Pune",  incidents: 0, resources: 6,  status: "clear",   risk: "LOW"    },
];

const RISK_COLOR: Record<string, { color: string; bg: string; border: string }> = {
  HIGH:   { color: "#EF4444", bg: "#FEF2F2", border: "#FECACA" },
  MEDIUM: { color: "#F59E0B", bg: "#FFFBEB", border: "#FDE68A" },
  LOW:    { color: "#22C55E", bg: "#F0FDF4", border: "#BBF7D0" },
};

function DivisionOverview() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {DIVISIONS.map((div, i) => {
        const rc = RISK_COLOR[div.risk] ?? RISK_COLOR.LOW;
        return (
          <motion.div
            key={div.name}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.07 }}
            className="rounded-2xl border-2 p-4"
            style={{ background: rc.bg, borderColor: rc.border }}
          >
            <div className="flex items-start justify-between mb-3">
              <div>
                <p className="text-[13px] font-bold text-[#0F172A]">{div.name}</p>
                <p className="text-[10px] text-[#64748B] mt-0.5">Division</p>
              </div>
              <span
                className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
                style={{ color: rc.color, background: rc.color + "20" }}
              >
                {div.risk}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-[9px] text-[#94A3B8] uppercase tracking-wider font-semibold mb-0.5">Incidents</p>
                <p className="text-[20px] font-black leading-none" style={{ color: div.incidents > 0 ? rc.color : "#22C55E" }}>
                  {div.incidents}
                </p>
              </div>
              <div>
                <p className="text-[9px] text-[#94A3B8] uppercase tracking-wider font-semibold mb-0.5">Resources</p>
                <p className="text-[20px] font-black leading-none text-[#0F172A]">{div.resources}</p>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <div
                className="w-2 h-2 rounded-full flex-shrink-0"
                style={{ background: div.incidents > 0 ? rc.color : "#22C55E" }}
              />
              <span className="text-[10px] capitalize font-medium" style={{ color: div.incidents > 0 ? rc.color : "#22C55E" }}>
                {div.status === "active" ? "Active incident" : div.status === "monitor" ? "Monitoring" : "All clear"}
              </span>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

// ─── System Health KPIs ───────────────────────────────────────────────────────

function SystemHealthStrip() {
  const activeIncidents = useActiveIncidents();
  const { lastUpdated } = useIncidentStore();

  const kpis = [
    { label: "Total Users",      value: DEMO_USERS.length.toString(), sub: "registered accounts",   color: "#7C3AED" },
    { label: "Active Incidents", value: activeIncidents.length.toString(), sub: "across all divisions", color: activeIncidents.length > 0 ? "#EF4444" : "#22C55E" },
    { label: "API Uptime",       value: "99.8%",  sub: "last 30 days",          color: "#22C55E" },
    { label: "Agents Online",    value: "5/5",    sub: "all nominal",            color: "#22C55E" },
    { label: "DB Queries",       value: "1.2K",   sub: "today",                  color: "#2563EB" },
    { label: "Avg Pipeline",     value: "65s",    sub: "end-to-end",             color: "#F59E0B" },
  ];

  return (
    <div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-3">
        {kpis.map((k, i) => (
          <motion.div
            key={k.label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className="rounded-2xl border border-[#E2E8F0] bg-white p-4"
          >
            <p className="text-[9px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-2">{k.label}</p>
            <p className="text-[22px] font-black leading-none" style={{ color: k.color }}>{k.value}</p>
            <p className="text-[9px] text-[#94A3B8] mt-1">{k.sub}</p>
          </motion.div>
        ))}
      </div>
      {lastUpdated && (
        <p className="text-[10px] text-[#CBD5E1] font-mono">
          Polling every 4s · {lastUpdated.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
        </p>
      )}
    </div>
  );
}

// ─── Main Admin Dashboard ─────────────────────────────────────────────────────

export default function AdminDashboard({ user, roleConfig, logout }: AdminDashboardProps) {
  const [tab, setTab] = useState<"overview" | "users" | "agents" | "audit">("overview");

  return (
    <div className="min-h-screen bg-[#F8FAFC]">

      {/* Header */}
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-5 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/">
              <Image src="/RailSathi_logo.png" alt="RailSathi" width={28} height={28} className="rounded-lg flex-shrink-0" />
            </Link>
            <div className="hidden sm:flex items-center gap-2">
              <span className="text-[14px] font-semibold text-[#0F172A]">RailSathi</span>
              <span className="text-[#CBD5E1]">·</span>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md text-[#7C3AED] bg-[#7C3AED]/10">
                Central HQ
              </span>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex items-center gap-1 bg-[#F8FAFC] rounded-lg p-1 border border-[#E2E8F0]">
            {([
              { id: "overview", label: "Overview" },
              { id: "users",    label: "Users"    },
              { id: "agents",   label: "Agents"   },
              { id: "audit",    label: "Audit Log" },
            ] as const).map(t => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`relative h-7 px-3 rounded-md text-[11px] font-semibold transition-colors ${
                  tab === t.id ? "text-[#0F172A]" : "text-[#94A3B8] hover:text-[#475569]"
                }`}
              >
                {tab === t.id && (
                  <motion.span
                    layoutId="admin-tab"
                    className="absolute inset-0 rounded-md bg-white border border-[#E2E8F0] shadow-sm"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
                <span className="relative">{t.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <LiveClock />
            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[10px] font-bold" style={{ background: roleConfig.badgeColor }}>
              {user.avatar}
            </div>
            <div className="hidden sm:block">
              <p className="text-[12px] font-medium text-[#0F172A] leading-tight">{user.name}</p>
              <p className="text-[10px] text-[#94A3B8] font-mono leading-tight">{user.employeeId ?? "ADM"}</p>
            </div>
            <button onClick={logout} className="h-7 px-2.5 rounded-md border border-[#E2E8F0] text-[11px] font-medium text-[#475569] hover:bg-[#FEF2F2] hover:text-[#EF4444] hover:border-[#FECACA] transition-all">
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-5 py-6">
        <AnimatePresence mode="wait">

          {/* ── Overview ── */}
          {tab === "overview" && (
            <motion.div key="overview" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}
              className="space-y-5">
              <SystemHealthStrip />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-3">Division Status</p>
                  <DivisionOverview />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-3">Recent Audit Events</p>
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                    <div className="divide-y divide-[#F1F5F9]">
                      {AUDIT_LOG.slice(0, 5).map((entry, i) => {
                        const tc = AUDIT_TYPE_COLOR[entry.type] ?? AUDIT_TYPE_COLOR.action;
                        return (
                          <div key={i} className="flex items-center gap-3 px-4 py-2.5">
                            <span className="text-[10px] font-mono text-[#94A3B8] flex-shrink-0 w-14 tabular-nums">{entry.time}</span>
                            <p className="text-[11px] text-[#475569] flex-1 truncate">
                              <span className="font-semibold text-[#0F172A]">{entry.actor}</span> · {entry.action} · {entry.target}
                            </p>
                            <span className="text-[8px] font-bold uppercase px-1.5 py-0.5 rounded flex-shrink-0" style={{ color: tc.color, background: tc.bg }}>
                              {entry.type}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="px-4 py-2.5 border-t border-[#F1F5F9]">
                      <button onClick={() => setTab("audit")} className="text-[11px] text-[#7C3AED] font-semibold hover:underline">
                        View full audit log →
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* ── Users ── */}
          {tab === "users" && (
            <motion.div key="users" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}>
              <div className="mb-4 flex items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-1">User & Access Management</p>
                  <p className="text-[12px] text-[#64748B]">All registered accounts across divisions. Every action here is audit-logged.</p>
                </div>
                <button className="h-9 px-4 rounded-xl bg-[#7C3AED] text-white text-[12px] font-semibold flex items-center gap-2 hover:bg-[#6D28D9] transition-colors flex-shrink-0">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 5v14M5 12h14"/>
                  </svg>
                  Add User
                </button>
              </div>
              <UserDirectory />
            </motion.div>
          )}

          {/* ── Agents ── */}
          {tab === "agents" && (
            <motion.div key="agents" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}
              className="space-y-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-1">Agent Performance</p>
                <p className="text-[12px] text-[#64748B]">Accuracy, uptime and call volume for each agent in the pipeline.</p>
              </div>
              <AgentHealthPanel />

              {/* Threshold config */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Agent Thresholds</p>
                  <p className="text-[10px] text-[#64748B] mt-0.5">Configure when agents trigger alerts and escalations</p>
                </div>
                <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    { label: "Stampede Alert Threshold",      value: 75,  unit: "% occupancy", color: "#F59E0B" },
                    { label: "Critical Occupancy Threshold",  value: 90,  unit: "% occupancy", color: "#EF4444" },
                    { label: "Medical Dispatch Threshold",    value: 75,  unit: "% occupancy", color: "#22C55E" },
                    { label: "Escalation Severity Threshold", value: 7,   unit: "/ 10",        color: "#EF4444" },
                  ].map(cfg => (
                    <div key={cfg.label} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-[11px] font-semibold text-[#0F172A]">{cfg.label}</p>
                        <span className="text-[14px] font-black" style={{ color: cfg.color }}>
                          {cfg.value}<span className="text-[10px] font-normal text-[#94A3B8] ml-0.5">{cfg.unit}</span>
                        </span>
                      </div>
                      <div className="h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${cfg.value}%`, background: cfg.color }} />
                      </div>
                      <p className="text-[9px] text-[#94A3B8] mt-1.5">Contact system administrator to modify</p>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {/* ── Audit Log ── */}
          {tab === "audit" && (
            <motion.div key="audit" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}>
              <div className="mb-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-1">Complete Audit Trail</p>
                <p className="text-[12px] text-[#64748B]">Every decision made in RailSathi is timestamped and traceable. Mandatory for Railway Board compliance.</p>
              </div>
              <AuditLog />
            </motion.div>
          )}

        </AnimatePresence>
      </main>
    </div>
  );
}
