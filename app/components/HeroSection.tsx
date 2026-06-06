"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { motion } from "framer-motion";

function CountUp({
  to,
  duration = 1500,
  suffix = "",
}: {
  to: number;
  duration?: number;
  suffix?: string;
}) {
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const started = useRef(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !started.current) {
          started.current = true;
          const start = Date.now();
          const tick = () => {
            const elapsed = Date.now() - start;
            const progress = Math.min(elapsed / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            setCount(Math.round(eased * to));
            if (progress < 1) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }
      },
      { threshold: 0.5 }
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, [to, duration]);

  return (
    <span ref={ref}>
      {count.toLocaleString()}
      {suffix}
    </span>
  );
}

const platforms = [
  { id: 1, occupancy: 45, status: "normal" },
  { id: 2, occupancy: 63, status: "normal" },
  { id: 3, occupancy: 92, status: "critical" },
  { id: 4, occupancy: 38, status: "normal" },
  { id: 5, occupancy: 28, status: "normal" },
];

function PlatformBar({
  platform,
}: {
  platform: (typeof platforms)[number];
}) {
  const isHighlighted = platform.status === "critical";
  const barColor = isHighlighted
    ? "bg-[#EF4444]"
    : platform.occupancy > 60
    ? "bg-[#F59E0B]"
    : "bg-[#22C55E]";

  return (
    <div
      className={`flex items-center gap-3 px-3 py-2 rounded-md ${
        isHighlighted ? "bg-red-50 border border-red-200" : "bg-white border border-[#E2E8F0]"
      }`}
    >
      <span
        className={`text-[11px] font-semibold w-5 ${
          isHighlighted ? "text-[#EF4444]" : "text-[#475569]"
        }`}
      >
        P{platform.id}
      </span>
      <div className="flex-1 h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
        <motion.div
          className={`h-full rounded-full ${barColor}`}
          initial={{ width: 0 }}
          animate={{ width: `${platform.occupancy}%` }}
          transition={{ duration: 1, delay: 0.2 * platform.id, ease: "easeOut" }}
        />
      </div>
      <span
        className={`text-[11px] font-semibold w-8 text-right ${
          isHighlighted ? "text-[#EF4444]" : "text-[#475569]"
        }`}
      >
        {platform.occupancy}%
      </span>
      {isHighlighted && (
        <span className="text-[9px] font-bold uppercase tracking-wider text-white bg-[#EF4444] px-1.5 py-0.5 rounded-sm">
          HIGH RISK
        </span>
      )}
    </div>
  );
}

export default function HeroSection() {
  return (
    <section
      id="mission"
      className="relative min-h-screen bg-[#F8FAFC] pt-16 overflow-hidden"
    >
      {/* Subtle grid background */}
      <div
        className="absolute inset-0 opacity-[0.025]"
        style={{
          backgroundImage: `linear-gradient(#0F172A 1px, transparent 1px), linear-gradient(90deg, #0F172A 1px, transparent 1px)`,
          backgroundSize: "40px 40px",
        }}
      />

      <div className="relative max-w-7xl mx-auto px-6 pt-16 pb-24">
        {/* Live brief badge */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="flex items-center gap-2 mb-8"
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#22C55E] opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#22C55E]"></span>
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-widest text-[#22C55E]">
            Live Operational Brief
          </span>
          <span className="text-[11px] text-[#94A3B8] ml-2">
            Mumbai Central Station · 09:41 AM · 24 May 2025
          </span>
        </motion.div>

        {/* Main layout: left content + right image */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
          {/* Left: Operational briefing */}
          <div>
            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="text-4xl md:text-5xl lg:text-[52px] font-semibold leading-[1.1] tracking-tight text-[#0F172A] mb-5"
            >
              Real-time intelligence.
              <br />
              <span className="text-[#2563EB]">Smarter railway</span>
              <br />
              operations.
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.35 }}
              className="text-[15px] text-[#64748B] leading-relaxed max-w-md mb-8"
            >
              RailSathi predicts disruptions, assesses impact and recommends
              actions—before situations escalate.
            </motion.p>

            {/* Active Incident Card */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.45 }}
              className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden mb-6 shadow-sm"
            >
              {/* Incident Header */}
              <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 flex items-center gap-2.5">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="text-[#F59E0B] flex-shrink-0"
                >
                  <path
                    d="M12 2L2 19h20L12 2z"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M12 9v5M12 16.5v.5"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
                <span className="text-[11px] font-semibold uppercase tracking-widest text-[#92400E]">
                  Active Incident
                </span>
              </div>
              <div className="px-4 py-4">
                <p className="text-[15px] font-semibold text-[#0F172A] mb-4">
                  Train 12951 Delayed by 90 Minutes
                </p>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-wider text-[#94A3B8] mb-1">
                      Expected Impact
                    </p>
                    <p className="text-2xl font-bold text-[#2563EB] leading-none">
                      +<CountUp to={1200} />
                    </p>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      Passengers
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-wider text-[#94A3B8] mb-1">
                      Occupancy (Platform 3)
                    </p>
                    <p className="text-[15px] font-semibold text-[#0F172A] leading-none mt-1">
                      61%{" "}
                      <span className="text-[#94A3B8] font-normal">→</span>{" "}
                      <span className="text-[#EF4444]">92%</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-medium uppercase tracking-wider text-[#94A3B8] mb-1">
                      Operational Risk
                    </p>
                    <p className="text-[15px] font-bold text-[#EF4444] mt-1 uppercase tracking-wide">
                      HIGH
                    </p>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-[#F1F5F9]">
                  <a
                    href="#simulation"
                    className="text-[12px] font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors flex items-center gap-1"
                  >
                    View Incident Details
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 12 12"
                      fill="none"
                    >
                      <path
                        d="M2 6h8M7 3l3 3-3 3"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </a>
                </div>
              </div>
            </motion.div>

            {/* System status badge */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.6 }}
              className="flex items-center gap-2"
            >
              <span className="text-[11px] text-[#94A3B8] uppercase tracking-wider font-medium">
                System Status
              </span>
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#22C55E]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                All Systems Operational
              </span>
            </motion.div>
          </div>

          {/* Right: Isometric Station Visualization */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.7, delay: 0.4 }}
            className="relative"
          >
            {/* Platform occupancy overlay panel */}
            <div className="absolute top-4 left-4 z-10 bg-white/90 backdrop-blur-sm border border-[#E2E8F0] rounded-xl p-4 shadow-sm w-52">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-[#94A3B8] mb-3">
                Platform Occupancy
              </p>
              <div className="flex flex-col gap-2">
                {platforms.map((p) => (
                  <PlatformBar key={p.id} platform={p} />
                ))}
              </div>
            </div>

            {/* Main isometric image */}
            <div className="relative rounded-2xl overflow-hidden border border-[#E2E8F0] shadow-xl aspect-[16/10]">
              <Image
                src="/hero_section.png"
                alt="RailSathi — Isometric Railway Station Operations"
                fill
                className="object-cover"
                priority
                sizes="(max-width: 768px) 100vw, 50vw"
              />

              {/* Heat zone overlay for Platform 3 */}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "radial-gradient(ellipse 30% 18% at 55% 50%, rgba(239,68,68,0.22) 0%, rgba(239,68,68,0.08) 60%, transparent 100%)",
                }}
              />

              {/* Platform 3 indicator pin */}
              <motion.div
                animate={{ scale: [1, 1.15, 1] }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                className="absolute"
                style={{ top: "44%", left: "52%" }}
              >
                <div className="relative">
                  <div className="w-3 h-3 rounded-full bg-[#EF4444] border-2 border-white shadow-lg" />
                  <div className="absolute -top-0.5 -left-0.5 w-4 h-4 rounded-full bg-[#EF4444] opacity-30 animate-ping" />
                </div>
              </motion.div>

              {/* P3 Label */}
              <div
                className="absolute bg-[#EF4444] text-white text-[10px] font-bold px-2 py-0.5 rounded shadow-md"
                style={{ top: "36%", left: "55%" }}
              >
                P3 · 92% · HIGH RISK
              </div>

              {/* Intelligence overlay bars */}
              <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-white/60 to-transparent h-20" />
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
                <span className="text-[10px] font-medium text-[#475569] bg-white/80 px-2 py-1 rounded-md border border-[#E2E8F0]">
                  Mumbai Central · Live View
                </span>
                <span className="text-[10px] font-semibold text-[#22C55E] bg-white/80 px-2 py-1 rounded-md border border-[#E2E8F0] flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
                  Real-time
                </span>
              </div>
            </div>

            {/* Stats strip below image */}
            <div className="mt-4 grid grid-cols-3 gap-3">
              {[
                { label: "Avg Response Time", value: "17 min", sub: "traditional" },
                { label: "RailSathi Response", value: "65 sec", sub: "98% faster", accent: true },
                { label: "System Health", value: "99.6%", sub: "uptime" },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className={`rounded-lg border px-3 py-3 ${
                    stat.accent
                      ? "bg-[#EFF6FF] border-[#BFDBFE]"
                      : "bg-white border-[#E2E8F0]"
                  }`}
                >
                  <p className="text-[10px] text-[#94A3B8] uppercase tracking-wider font-medium mb-1">
                    {stat.label}
                  </p>
                  <p
                    className={`text-[18px] font-bold leading-none ${
                      stat.accent ? "text-[#2563EB]" : "text-[#0F172A]"
                    }`}
                  >
                    {stat.value}
                  </p>
                  <p className="text-[10px] text-[#64748B] mt-0.5">{stat.sub}</p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
