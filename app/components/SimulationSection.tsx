"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

type SimResult = {
  occupancy: number;
  riskScore: number;
  riskLevel: "Low" | "Moderate" | "High" | "Critical";
  staff: { security: number; medical: number };
  announcements: number;
  dispersionTime: number;
  recommendation: string;
};

function computeResult(delay: number, passengers: number, platform: number): SimResult {
  const baseOccupancy = [45, 63, 61, 38, 28];
  const base = baseOccupancy[platform - 1] ?? 50;
  const extra = (passengers / 1200) * (delay / 90) * 35;
  const occupancy = Math.min(Math.round(base + extra), 100);
  const riskScore = Math.min(Math.round((occupancy / 100) * 10), 10);

  let riskLevel: SimResult["riskLevel"] = "Low";
  if (riskScore >= 9) riskLevel = "Critical";
  else if (riskScore >= 7) riskLevel = "High";
  else if (riskScore >= 5) riskLevel = "Moderate";

  const security = Math.max(2, Math.round((occupancy / 100) * 6));
  const medical = occupancy > 80 ? 1 : 0;
  const announcements = Math.ceil(delay / 30);
  const dispersionTime = Math.round((passengers / 1200) * 45);

  const recommendation =
    occupancy > 80
      ? `Redirect passengers to Platform ${platform === 5 ? 1 : platform + 1} and deploy additional security.`
      : "Monitor situation. Deploy standard crowd management protocols.";

  return {
    occupancy,
    riskScore,
    riskLevel,
    staff: { security, medical },
    announcements,
    dispersionTime,
    recommendation,
  };
}

const riskColors: Record<SimResult["riskLevel"], { text: string; bg: string; border: string }> = {
  Low: { text: "#22C55E", bg: "#F0FDF4", border: "#BBF7D0" },
  Moderate: { text: "#F59E0B", bg: "#FFFBEB", border: "#FDE68A" },
  High: { text: "#EF4444", bg: "#FEF2F2", border: "#FECACA" },
  Critical: { text: "#DC2626", bg: "#FEE2E2", border: "#FCA5A5" },
};

export default function SimulationSection() {
  const [delay, setDelay] = useState(90);
  const [passengers, setPassengers] = useState(1200);
  const [platform, setPlatform] = useState(3);
  const [result, setResult] = useState<SimResult | null>(null);
  const [running, setRunning] = useState(false);

  const handleSimulate = () => {
    setRunning(true);
    setResult(null);
    setTimeout(() => {
      setResult(computeResult(delay, passengers, platform));
      setRunning(false);
    }, 1200);
  };

  const riskStyle = result ? riskColors[result.riskLevel] : null;

  return (
    <section
      id="simulation"
      className="bg-white border-t border-[#E2E8F0] py-20"
    >
      <div className="max-w-7xl mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mb-12"
        >
          <p className="text-[11px] font-semibold uppercase tracking-widest text-[#2563EB] mb-3">
            Interactive Scenario Modelling
          </p>
          <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-[#0F172A] mb-3">
            Simulation Engine
          </h2>
          <p className="text-[15px] text-[#64748B] max-w-md">
            Model different scenarios and see predicted outcomes in real-time.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Controls */}
          <motion.div
            initial={{ opacity: 0, x: -12 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-6"
          >
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-6">
              Simulation Parameters
            </p>

            {/* Delay slider */}
            <div className="mb-6">
              <div className="flex justify-between items-center mb-2">
                <label className="text-[13px] font-medium text-[#475569]">
                  Delay Duration
                </label>
                <span className="text-[13px] font-semibold text-[#0F172A]">
                  {delay} min
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={180}
                step={15}
                value={delay}
                onChange={(e) => setDelay(Number(e.target.value))}
                className="w-full h-1.5 accent-[#2563EB] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-[#94A3B8] mt-1">
                <span>15 min</span>
                <span>180 min</span>
              </div>
            </div>

            {/* Passengers slider */}
            <div className="mb-6">
              <div className="flex justify-between items-center mb-2">
                <label className="text-[13px] font-medium text-[#475569]">
                  Passenger Volume
                </label>
                <span className="text-[13px] font-semibold text-[#0F172A]">
                  {passengers.toLocaleString()}
                </span>
              </div>
              <input
                type="range"
                min={200}
                max={3000}
                step={100}
                value={passengers}
                onChange={(e) => setPassengers(Number(e.target.value))}
                className="w-full h-1.5 accent-[#2563EB] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-[#94A3B8] mt-1">
                <span>200</span>
                <span>3,000</span>
              </div>
            </div>

            {/* Platform select */}
            <div className="mb-8">
              <label className="text-[13px] font-medium text-[#475569] block mb-2">
                Affected Platform
              </label>
              <select
                value={platform}
                onChange={(e) => setPlatform(Number(e.target.value))}
                className="w-full h-9 rounded-md border border-[#E2E8F0] bg-white text-[13px] text-[#0F172A] px-3 outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]/30 cursor-pointer"
              >
                {[1, 2, 3, 4, 5].map((p) => (
                  <option key={p} value={p}>
                    Platform {p}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={handleSimulate}
              disabled={running}
              className="w-full h-10 rounded-md bg-[#2563EB] text-white text-[13px] font-medium hover:bg-[#1D4ED8] transition-colors duration-200 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {running ? (
                <>
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    className="animate-spin"
                  >
                    <path
                      d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                  Analysing...
                </>
              ) : (
                <>
                  Run Simulation
                  <svg width="14" height="14" viewBox="0 0 12 12" fill="none">
                    <path
                      d="M2 6h8M7 3l3 3-3 3"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </>
              )}
            </button>
          </motion.div>

          {/* Results */}
          <motion.div
            initial={{ opacity: 0, x: 12 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="lg:col-span-3 rounded-xl border border-[#E2E8F0] bg-white overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
              <p className="text-[12px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Simulation Result
              </p>
              {result && (
                <span className="text-[11px] text-[#94A3B8]">Just now</span>
              )}
            </div>

            <AnimatePresence mode="wait">
              {running ? (
                <motion.div
                  key="loading"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center justify-center py-20 gap-4"
                >
                  <div className="w-10 h-10 rounded-full border-2 border-[#2563EB] border-t-transparent animate-spin" />
                  <p className="text-[13px] text-[#64748B]">
                    Running multi-agent analysis...
                  </p>
                </motion.div>
              ) : result && riskStyle ? (
                <motion.div
                  key="result"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                  className="p-5"
                >
                  {/* Top metrics */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
                    {/* Occupancy */}
                    <div className="rounded-lg border border-[#E2E8F0] p-3">
                      <p className="text-[10px] uppercase tracking-wider text-[#94A3B8] font-medium mb-1">
                        Predicted Occupancy
                      </p>
                      <p
                        className="text-2xl font-bold"
                        style={{ color: riskStyle.text }}
                      >
                        {result.occupancy}%
                      </p>
                      <p className="text-[10px] text-[#94A3B8] mt-0.5">
                        Platform {platform}
                      </p>
                    </div>
                    {/* Risk */}
                    <div
                      className="rounded-lg border p-3"
                      style={{
                        background: riskStyle.bg,
                        borderColor: riskStyle.border,
                      }}
                    >
                      <p className="text-[10px] uppercase tracking-wider text-[#94A3B8] font-medium mb-1">
                        Crowd Risk Level
                      </p>
                      <p
                        className="text-[17px] font-bold"
                        style={{ color: riskStyle.text }}
                      >
                        {result.riskLevel}
                      </p>
                      <p className="text-[10px] mt-0.5" style={{ color: riskStyle.text }}>
                        Risk Score{" "}
                        <span className="font-bold">
                          {result.riskScore}/10
                        </span>
                      </p>
                    </div>
                    {/* Staff */}
                    <div className="rounded-lg border border-[#E2E8F0] p-3">
                      <p className="text-[10px] uppercase tracking-wider text-[#94A3B8] font-medium mb-1">
                        Required Staff
                      </p>
                      <p className="text-2xl font-bold text-[#0F172A]">
                        {result.staff.security}
                      </p>
                      <p className="text-[10px] text-[#94A3B8] mt-0.5">
                        Security
                      </p>
                      {result.staff.medical > 0 && (
                        <p className="text-[10px] text-[#94A3B8]">
                          +{result.staff.medical} Medical
                        </p>
                      )}
                    </div>
                    {/* Announcements */}
                    <div className="rounded-lg border border-[#E2E8F0] p-3">
                      <p className="text-[10px] uppercase tracking-wider text-[#94A3B8] font-medium mb-1">
                        Crowd Dispersion
                      </p>
                      <p className="text-2xl font-bold text-[#0F172A]">
                        {result.dispersionTime}
                        <span className="text-[13px] font-medium ml-1">
                          min
                        </span>
                      </p>
                      <p className="text-[10px] text-[#94A3B8] mt-0.5">
                        Est. after action
                      </p>
                    </div>
                  </div>

                  {/* Announcements */}
                  <div className="flex items-center gap-3 mb-4 p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      className="text-[#2563EB] flex-shrink-0"
                    >
                      <path
                        d="M11 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-5m-1.414-9.414a2 2 0 1 1 2.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <p className="text-[12px] text-[#475569]">
                      <span className="font-semibold text-[#0F172A]">
                        {result.announcements} PA Announcement
                        {result.announcements !== 1 ? "s" : ""}
                      </span>{" "}
                      recommended for passenger dispersal
                    </p>
                  </div>

                  {/* Recommendation */}
                  <div
                    className="flex items-start gap-3 p-3 rounded-lg border"
                    style={{
                      background: riskStyle.bg,
                      borderColor: riskStyle.border,
                    }}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      className="flex-shrink-0 mt-0.5"
                      style={{ color: riskStyle.text }}
                    >
                      <path
                        d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"
                        stroke="currentColor"
                        strokeWidth="1.8"
                      />
                      <path
                        d="M12 8v4M12 16h.01"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                    <p className="text-[12px]" style={{ color: riskStyle.text }}>
                      <span className="font-semibold">Recommendation:</span>{" "}
                      {result.recommendation}
                    </p>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="empty"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex flex-col items-center justify-center py-20 gap-3"
                >
                  <div className="w-12 h-12 rounded-full bg-[#F1F5F9] flex items-center justify-center">
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      className="text-[#94A3B8]"
                    >
                      <path
                        d="M5 3l14 9-14 9V3z"
                        fill="currentColor"
                      />
                    </svg>
                  </div>
                  <p className="text-[13px] text-[#94A3B8]">
                    Set parameters and run simulation
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
