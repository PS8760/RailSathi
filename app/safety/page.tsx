"use client";

import type { Metadata } from "next";
import { motion } from "framer-motion";
import SafetyDashboard from "@/app/components/SafetyDashboard";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";

export default function SafetyPage() {
  return (
    <main className="min-h-screen bg-[#F8FAFC]">
      <Navbar />
      <div className="pt-24 pb-16 px-4">
        <div className="max-w-5xl mx-auto mb-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div className="flex items-center gap-3 mb-2">
              <div className="w-8 h-8 rounded-lg bg-[#2563EB]/10 flex items-center justify-center">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <h1 className="text-[22px] font-bold text-[#0F172A]">Safety Agent</h1>
            </div>
            <p className="text-[13px] text-[#64748B] max-w-2xl">
              RailSathi&apos;s Incident Intelligence Engine. Describe a railway incident and the Safety Agent will assess
              its severity, risk, impact, urgency, and whether escalation is required — using a hybrid of LLM reasoning
              and deterministic safety rules.
            </p>
          </motion.div>
        </div>
        <SafetyDashboard />
      </div>
      <Footer />
    </main>
  );
}
