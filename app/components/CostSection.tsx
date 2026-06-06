"use client";

import { useRef } from "react";
import { motion, useInView } from "framer-motion";

const traditional = [
  { label: "Incident Occurs",           time: "0 min",  icon: "M12 9v2m0 4h.01M12 2L2 19h20L12 2z" },
  { label: "Manual Assessment",         time: "18 min", icon: "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2" },
  { label: "Department Coordination",   time: "12 min", icon: "M17 20h5v-2a3 3 0 0 0-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 0 1 5.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 0 1 9.288 0M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" },
  { label: "Resource Allocation",       time: "7 min",  icon: "M21 13.255A23.931 23.931 0 0 1 12 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2m4 6h.01M5 20h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2z" },
  { label: "Response Initiated",        time: "14 min", icon: "M13 10V3L4 14h7v7l9-11h-7z" },
];

const railsathi = [
  { label: "Incident Analysis",         time: "45 sec", icon: "M9 19v-6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2zm0 0V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v10m-6 0a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2m0 0V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z" },
  { label: "Impact Prediction",         time: "10 sec", icon: "M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4z" },
  { label: "Resource Recommendation",   time: "5 sec",  icon: "M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" },
  { label: "Action Plan Generated",     time: "5 sec",  icon: "M13 2L3 14h9l-1 8 10-12h-9l1-8z" },
];

function Step({
  step, index, total, accent, inView,
}: {
  step: { label: string; time: string; icon: string };
  index: number;
  total: number;
  accent: boolean;
  inView: boolean;
}) {
  const isLast = index === total - 1;
  return (
    <div className="flex flex-col items-center flex-1 min-w-0">
      <div className="flex items-center w-full">
        {/* Circle */}
        <motion.div
          initial={{ scale: 0.7, opacity: 0 }}
          animate={inView ? { scale: 1, opacity: 1 } : {}}
          transition={{ duration: 0.4, delay: 0.2 + index * 0.1, type: "spring", stiffness: 260 }}
          className={`w-9 h-9 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
            accent ? "border-[#2563EB] bg-[#EFF6FF]" : "border-[#CBD5E1] bg-white"
          }`}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={accent ? "#2563EB" : "#94A3B8"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d={step.icon} />
          </svg>
        </motion.div>
        {/* Connector */}
        {!isLast && (
          <div className="flex-1 h-px mx-1.5 overflow-hidden">
            <motion.div
              className={`h-full ${accent ? "bg-[#BFDBFE]" : "bg-[#E2E8F0]"}`}
              initial={{ scaleX: 0, originX: 0 }}
              animate={inView ? { scaleX: 1 } : {}}
              transition={{ duration: 0.4, delay: 0.35 + index * 0.1 }}
            />
          </div>
        )}
      </div>
      <div className="text-center mt-2 px-1">
        <p className={`text-[10px] font-medium leading-tight ${accent ? "text-[#0F172A]" : "text-[#475569]"}`}>
          {step.label}
        </p>
        <p className={`text-[10px] font-bold mt-0.5 ${accent ? "text-[#2563EB]" : "text-[#94A3B8]"}`}>
          {step.time}
        </p>
      </div>
    </div>
  );
}

export default function CostSection() {
  const ref    = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });

  return (
    <section id="system" className="bg-white border-t border-b border-[#E2E8F0] py-20" ref={ref}>
      <div className="max-w-7xl mx-auto px-5 sm:px-6">

        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mb-14"
        >
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#2563EB] mb-3">Operational Comparison</p>
          <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-[#0F172A] mb-3">
            The Cost of Reactive Operations
          </h2>
          <p className="text-[15px] text-[#64748B] max-w-lg leading-relaxed">
            Delays in decision-making lead to compounding consequences. Every minute
            without intelligence is a minute of avoidable disruption.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

          {/* Traditional */}
          <motion.div
            initial={{ opacity: 0, x: -16 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6"
          >
            <div className="flex items-center justify-between mb-6">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-1">Traditional Response</p>
                <p className="text-[13px] text-[#475569]">Manual · Siloed · Reactive</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-[#94A3B8] uppercase tracking-wider mb-1">Total Time</p>
                <motion.div
                  animate={inView ? { scale: [1, 1.06, 1] } : {}}
                  transition={{ duration: 0.5, delay: 0.7 }}
                >
                  <span className="text-3xl font-bold text-[#EF4444]">51</span>
                  <span className="text-[14px] font-semibold text-[#EF4444] ml-1">min</span>
                </motion.div>
              </div>
            </div>
            <div className="flex items-start gap-0">
              {traditional.map((s, i) => (
                <Step key={s.label} step={s} index={i} total={traditional.length} accent={false} inView={inView} />
              ))}
            </div>
          </motion.div>

          {/* RailSathi */}
          <motion.div
            initial={{ opacity: 0, x: 16 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.08 }}
            className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-6"
          >
            <div className="flex items-center justify-between mb-6">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#2563EB] mb-1">With RailSathi</p>
                <p className="text-[13px] text-[#475569]">Autonomous · Predictive · Intelligent</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-[#94A3B8] uppercase tracking-wider mb-1">Total Time</p>
                <motion.div
                  animate={inView ? { scale: [1, 1.08, 1] } : {}}
                  transition={{ duration: 0.5, delay: 0.9 }}
                >
                  <span className="text-3xl font-bold text-[#22C55E]">65</span>
                  <span className="text-[14px] font-semibold text-[#22C55E] ml-1">sec</span>
                </motion.div>
              </div>
            </div>
            <div className="flex items-start gap-0">
              {railsathi.map((s, i) => (
                <Step key={s.label} step={s} index={i} total={railsathi.length} accent={true} inView={inView} />
              ))}
            </div>
          </motion.div>
        </div>

        {/* Bottom stat bar */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4"
        >
          {[
            { value: "98%",    label: "Faster response time",     color: "#22C55E", bg: "#F0FDF4", border: "#BBF7D0" },
            { value: "47x",    label: "Speed advantage",          color: "#2563EB", bg: "#EFF6FF", border: "#BFDBFE" },
            { value: "1000s",  label: "Passenger-hours saved daily", color: "#F59E0B", bg: "#FFFBEB", border: "#FDE68A" },
          ].map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: 0.3 + i * 0.08 }}
              className="flex items-center gap-4 rounded-xl border px-5 py-4"
              style={{ background: stat.bg, borderColor: stat.border }}
            >
              <p className="text-2xl font-bold" style={{ color: stat.color }}>{stat.value}</p>
              <p className="text-[13px] font-medium" style={{ color: stat.color }}>{stat.label}</p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
