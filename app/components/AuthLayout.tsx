"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { type ReactNode } from "react";

const stats = [
  { value: "98%", label: "Faster response" },
  { value: "12.5K", label: "Passengers protected daily" },
  { value: "99.6%", label: "System uptime" },
];

export default function AuthLayout({
  children,
  title,
  subtitle,
}: {
  children: ReactNode;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F8FAFC]">
      {/* ── Left panel — brand / visual ── */}
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="hidden lg:flex lg:w-[52%] xl:w-[55%] relative bg-[#0F172A] flex-col justify-between p-12 overflow-hidden"
      >
        {/* Subtle grid */}
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: `linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)`,
            backgroundSize: "48px 48px",
          }}
        />

        {/* Top glow */}
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-[#2563EB]/10 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-80 h-80 rounded-full bg-[#2563EB]/5 blur-3xl pointer-events-none" />

        {/* Logo */}
        <div className="relative z-10 flex items-center gap-3">
          <Image
            src="/RailSathi_logo.png"
            alt="RailSathi"
            width={38}
            height={38}
            className="rounded-xl"
            priority
          />
          <div>
            <p className="text-[15px] font-semibold text-white tracking-tight">
              RailSathi
            </p>
            <p className="text-[10px] text-[#475569] uppercase tracking-widest font-medium">
              Intelligent Railway Operations
            </p>
          </div>
        </div>

        {/* Centre copy */}
        <div className="relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.25 }}
          >
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#2563EB] mb-4">
              Autonomous Incident Intelligence
            </p>
            <h2 className="text-4xl xl:text-5xl font-semibold text-white leading-[1.1] tracking-tight mb-6">
              From reactive
              <br />
              <span className="text-[#2563EB]">to proactive</span>
              <br />
              operations.
            </h2>
            <p className="text-[14px] text-[#64748B] leading-relaxed max-w-sm">
              RailSathi gives railway authorities autonomous intelligence to
              detect incidents, predict congestion, and generate action plans —
              in seconds.
            </p>
          </motion.div>

          {/* Stats row */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.45 }}
            className="mt-10 grid grid-cols-3 gap-6"
          >
            {stats.map((s) => (
              <div key={s.label}>
                <p className="text-2xl font-bold text-white mb-0.5">{s.value}</p>
                <p className="text-[11px] text-[#475569] leading-tight">{s.label}</p>
              </div>
            ))}
          </motion.div>

          {/* Live status chip */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.6 }}
            className="mt-8 inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#1E293B] border border-[#334155]"
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#22C55E] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#22C55E]" />
            </span>
            <span className="text-[11px] text-[#94A3B8] font-medium">
              Mumbai Central · All systems operational
            </span>
          </motion.div>
        </div>

        {/* Operational brief card */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.5 }}
          className="relative z-10 rounded-xl border border-[#1E293B] bg-[#1E293B]/60 backdrop-blur-sm p-4"
        >
          <div className="flex items-center gap-2 mb-3">
            <span className="relative flex h-1.5 w-1.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#EF4444] opacity-75" />
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#EF4444]" />
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-widest text-[#EF4444]">
              Active Incident
            </span>
          </div>
          <p className="text-[13px] font-semibold text-white mb-3">
            Train 12951 — 90 min delay · Platform 3
          </p>
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Impact", value: "+1,200", color: "#2563EB" },
              { label: "Occupancy", value: "92%", color: "#EF4444" },
              { label: "Risk", value: "HIGH", color: "#F59E0B" },
            ].map((m) => (
              <div key={m.label} className="rounded-lg bg-[#0F172A]/60 p-2.5">
                <p className="text-[9px] text-[#475569] uppercase tracking-wider mb-1">
                  {m.label}
                </p>
                <p
                  className="text-[14px] font-bold"
                  style={{ color: m.color }}
                >
                  {m.value}
                </p>
              </div>
            ))}
          </div>
        </motion.div>
      </motion.div>

      {/* ── Right panel — form ── */}
      <div className="flex-1 flex flex-col justify-center items-center px-6 py-12 lg:px-12">
        {/* Mobile logo */}
        <div className="lg:hidden flex items-center gap-3 mb-10">
          <Image src="/RailSathi_logo.png" alt="RailSathi" width={32} height={32} className="rounded-lg" />
          <span className="text-[15px] font-semibold text-[#0F172A]">RailSathi</span>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="w-full max-w-[420px]"
        >
          {/* Back to home */}
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[12px] text-[#64748B] hover:text-[#0F172A] transition-colors mb-8"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path
                d="M19 12H5M12 5l-7 7 7 7"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Back to home
          </Link>

          {/* Title */}
          <div className="mb-8">
            <h1 className="text-[26px] font-semibold tracking-tight text-[#0F172A] mb-1.5">
              {title}
            </h1>
            <p className="text-[14px] text-[#64748B]">{subtitle}</p>
          </div>

          {children}
        </motion.div>
      </div>
    </div>
  );
}
