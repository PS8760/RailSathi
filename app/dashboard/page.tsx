"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { useAuth, ROLE_CONFIG } from "../context/AuthContext";

const ROLE_CARDS = {
  operations_officer: [
    { label: "Active Incidents", value: "07", sub: "2 critical", color: "#EF4444" },
    { label: "Affected Passengers", value: "12.5K", sub: "+1.2K pending", color: "#F59E0B" },
    { label: "Agent Response", value: "65 sec", sub: "avg. this shift", color: "#2563EB" },
    { label: "System Health", value: "99.6%", sub: "all systems nominal", color: "#22C55E" },
  ],
  admin: [
    { label: "Total Users", value: "142", sub: "across all stations", color: "#7C3AED" },
    { label: "Active Sessions", value: "38", sub: "online now", color: "#2563EB" },
    { label: "Stations Online", value: "24 / 24", sub: "full coverage", color: "#22C55E" },
    { label: "System Uptime", value: "99.6%", sub: "30-day average", color: "#22C55E" },
  ],
  station_manager: [
    { label: "Platform Status", value: "4 / 5", sub: "operational", color: "#22C55E" },
    { label: "Current Occupancy", value: "61%", sub: "platform avg.", color: "#F59E0B" },
    { label: "Active Staff", value: "18", sub: "on duty", color: "#2563EB" },
    { label: "Incidents Today", value: "02", sub: "1 resolved", color: "#F59E0B" },
  ],
  passenger: [],
};

export default function DashboardPage() {
  const { user, isAuthenticated, isLoading, logout, roleConfig } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isLoading, isAuthenticated, router]);

  if (isLoading || !user || !roleConfig) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#2563EB] border-t-transparent animate-spin" />
      </div>
    );
  }

  // Passenger redirect
  if (user.role === "passenger") {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-6">
        <div className="max-w-sm w-full text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#FEF2F2] flex items-center justify-center mx-auto mb-4">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="text-[#EF4444]">
              <path d="M12 2L2 19h20L12 2z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/>
              <path d="M12 9v5M12 16.5v.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            </svg>
          </div>
          <h2 className="text-[20px] font-semibold text-[#0F172A] mb-2">No dashboard access</h2>
          <p className="text-[14px] text-[#64748B] mb-6">
            Passenger accounts don&apos;t have access to the operations dashboard.
            Contact your station for operational inquiries.
          </p>
          <button
            onClick={logout}
            className="w-full h-10 rounded-lg bg-[#0F172A] text-white text-[13px] font-medium hover:bg-[#1E293B] transition-colors"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  const cards = ROLE_CARDS[user.role] ?? [];

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Top bar */}
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Image src="/RailSathi_logo.png" alt="RailSathi" width={28} height={28} className="rounded-lg" />
            <span className="text-[14px] font-semibold text-[#0F172A]">RailSathi</span>
            <span className="hidden sm:block text-[#CBD5E1] mx-1">·</span>
            <span className="hidden sm:block text-[12px] text-[#64748B]">
              {user.station ?? "Command Center"}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[11px] font-bold"
                style={{ background: roleConfig.badgeColor }}
              >
                {user.avatar}
              </div>
              <div className="hidden sm:block">
                <p className="text-[12px] font-medium text-[#0F172A] leading-tight">{user.name}</p>
                <p className="text-[10px] text-[#94A3B8] leading-tight">{roleConfig.label}</p>
              </div>
            </div>
            <button
              onClick={logout}
              className="h-8 px-3 rounded-md border border-[#E2E8F0] text-[12px] font-medium text-[#475569] hover:bg-[#F8FAFC] hover:text-[#EF4444] hover:border-[#FECACA] transition-all"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-10">
        {/* Welcome */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="mb-8"
        >
          <div className="flex items-center gap-2 mb-2">
            <span
              className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded"
              style={{ color: roleConfig.badgeColor, background: roleConfig.badgeColor + "18" }}
            >
              {roleConfig.badge} · {roleConfig.priority} Priority
            </span>
          </div>
          <h1 className="text-[28px] font-semibold tracking-tight text-[#0F172A]">
            Welcome back, {user.name.split(" ")[0]}
          </h1>
          <p className="text-[14px] text-[#64748B] mt-1">
            {user.station ? `${user.station} · ` : ""}
            {roleConfig.description}
          </p>
        </motion.div>

        {/* Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {cards.map((card, i) => (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: i * 0.07 }}
              className="rounded-xl border border-[#E2E8F0] bg-white p-5"
            >
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-2">
                {card.label}
              </p>
              <p className="text-[26px] font-bold leading-none" style={{ color: card.color }}>
                {card.value}
              </p>
              <p className="text-[11px] text-[#94A3B8] mt-1.5">{card.sub}</p>
            </motion.div>
          ))}
        </div>

        {/* Access level notice */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.3 }}
          className="rounded-xl border border-[#E2E8F0] bg-white p-6 mb-8"
        >
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-2">
                Your access level
              </p>
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-[13px]"
                  style={{ background: roleConfig.badgeColor }}
                >
                  {roleConfig.badge}
                </div>
                <div>
                  <p className="text-[15px] font-semibold text-[#0F172A]">{roleConfig.label}</p>
                  <p className="text-[12px] text-[#64748B]">{roleConfig.description}</p>
                </div>
              </div>
            </div>
            <span
              className="px-3 py-1.5 rounded-lg text-[12px] font-semibold uppercase tracking-wider"
              style={{ color: roleConfig.badgeColor, background: roleConfig.badgeColor + "15" }}
            >
              {roleConfig.uiAccess === "full"
                ? "Full Access"
                : roleConfig.uiAccess === "limited"
                ? "Limited Access"
                : "View Only"}
            </span>
          </div>
        </motion.div>

        {/* CTA back to landing */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, delay: 0.4 }}
          className="flex items-center gap-3"
        >
          <Link
            href="/"
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg border border-[#E2E8F0] bg-white text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] transition-colors"
          >
            ← Back to landing page
          </Link>
          <Link
            href="/#command-center"
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#2563EB] text-white text-[13px] font-medium hover:bg-[#1D4ED8] transition-colors"
          >
            Open Command Center →
          </Link>
        </motion.div>
      </main>
    </div>
  );
}
