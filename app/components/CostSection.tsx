"use client";

import { useRef } from "react";
import { motion, useInView } from "framer-motion";

const traditionalSteps = [
  { label: "Incident Occurs", time: "0 min" },
  { label: "Manual Assessment", time: "18 min" },
  { label: "Department Coordination", time: "12 min" },
  { label: "Resource Allocation", time: "7 min" },
  { label: "Response Initiated", time: "14 min" },
];

const railsathiSteps = [
  { label: "Incident Analysis", time: "45 sec" },
  { label: "Impact Prediction", time: "10 sec" },
  { label: "Resource Recommendation", time: "5 sec" },
  { label: "Action Plan Generated", time: "5 sec" },
];

function TimelineStep({
  label,
  time,
  index,
  accent,
}: {
  label: string;
  time: string;
  index: number;
  accent?: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.4, delay: index * 0.08 }}
      className="flex flex-col items-center gap-2 min-w-0"
    >
      <div
        className={`w-9 h-9 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
          accent
            ? "border-[#2563EB] bg-[#EFF6FF]"
            : "border-[#CBD5E1] bg-white"
        }`}
      >
        <span
          className={`text-[11px] font-bold ${
            accent ? "text-[#2563EB]" : "text-[#64748B]"
          }`}
        >
          {index + 1}
        </span>
      </div>
      <div className="text-center">
        <p
          className={`text-[11px] font-medium leading-tight ${
            accent ? "text-[#0F172A]" : "text-[#475569]"
          }`}
        >
          {label}
        </p>
        <p
          className={`text-[11px] font-semibold mt-0.5 ${
            accent ? "text-[#2563EB]" : "text-[#94A3B8]"
          }`}
        >
          {time}
        </p>
      </div>
    </motion.div>
  );
}

export default function CostSection() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-100px" });

  return (
    <section
      id="system"
      className="bg-white border-t border-b border-[#E2E8F0] py-20"
      ref={ref}
    >
      <div className="max-w-7xl mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mb-14"
        >
          <p className="text-[11px] font-semibold uppercase tracking-widest text-[#2563EB] mb-3">
            Operational Comparison
          </p>
          <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-[#0F172A] mb-3">
            The Cost of Reactive Operations
          </h2>
          <p className="text-[15px] text-[#64748B] max-w-lg">
            Delays in decision-making lead to compounding consequences. Every
            minute without intelligence is a minute of avoidable disruption.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Traditional */}
          <motion.div
            initial={{ opacity: 0, x: -16 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-6"
          >
            <div className="flex items-center justify-between mb-6">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#94A3B8] mb-1">
                  Traditional Response
                </p>
                <p className="text-[13px] text-[#475569]">
                  Manual, siloed, reactive
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-[#94A3B8] uppercase tracking-wider">
                  Total Time
                </p>
                <motion.p
                  animate={inView ? { scale: [1, 1.05, 1] } : {}}
                  transition={{ duration: 0.5, delay: 0.6 }}
                  className="text-3xl font-bold text-[#EF4444]"
                >
                  51
                  <span className="text-[15px] font-semibold ml-1">
                    Minutes
                  </span>
                </motion.p>
              </div>
            </div>

            {/* Steps */}
            <div className="relative flex items-start justify-between gap-2">
              {traditionalSteps.map((step, i) => (
                <div key={step.label} className="flex items-start flex-1 min-w-0">
                  <TimelineStep
                    label={step.label}
                    time={step.time}
                    index={i}
                    accent={false}
                  />
                  {i < traditionalSteps.length - 1 && (
                    <div className="flex-1 h-px bg-[#E2E8F0] mt-[18px] mx-1" />
                  )}
                </div>
              ))}
            </div>
          </motion.div>

          {/* RailSathi */}
          <motion.div
            initial={{ opacity: 0, x: 16 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-6"
          >
            <div className="flex items-center justify-between mb-6">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#2563EB] mb-1">
                  With RailSathi
                </p>
                <p className="text-[13px] text-[#475569]">
                  Autonomous, predictive, intelligent
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-[#94A3B8] uppercase tracking-wider">
                  Total Time
                </p>
                <motion.p
                  animate={inView ? { scale: [1, 1.08, 1] } : {}}
                  transition={{ duration: 0.5, delay: 0.8 }}
                  className="text-3xl font-bold text-[#22C55E]"
                >
                  65
                  <span className="text-[15px] font-semibold ml-1">
                    Seconds
                  </span>
                </motion.p>
              </div>
            </div>

            {/* Steps */}
            <div className="relative flex items-start justify-between gap-2">
              {railsathiSteps.map((step, i) => (
                <div key={step.label} className="flex items-start flex-1 min-w-0">
                  <TimelineStep
                    label={step.label}
                    time={step.time}
                    index={i}
                    accent={true}
                  />
                  {i < railsathiSteps.length - 1 && (
                    <div className="flex-1 h-px bg-[#BFDBFE] mt-[18px] mx-1" />
                  )}
                </div>
              ))}
            </div>
          </motion.div>
        </div>

        {/* Bottom callout */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="mt-10 flex items-center justify-center gap-3 py-5 px-6 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0]"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            className="text-[#22C55E] flex-shrink-0"
          >
            <path
              d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
          <p className="text-[13px] font-medium text-[#166534]">
            RailSathi reduces response time by{" "}
            <span className="font-bold">98%</span> and helps save thousands of
            passenger-hours every day.
          </p>
        </motion.div>
      </div>
    </section>
  );
}
