"use client";

import { motion } from "framer-motion";
import CrowdDashboard from "@/app/components/CrowdDashboard";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";

export default function CrowdPage() {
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
              <div className="w-8 h-8 rounded-lg bg-[#8B5CF6]/10 flex items-center justify-center">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#8B5CF6"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </div>
              <h1 className="text-[22px] font-bold text-[#0F172A]">Crowd Agent</h1>
            </div>
            <p className="text-[13px] text-[#64748B] max-w-2xl">
              RailSathi&apos;s Crowd Intelligence Engine. Find the least congested platform for your journey,
              monitor real-time passenger density, predict congestion at T+15/30/60 minutes, and receive
              AI-powered recommendations — all in one place.
            </p>
          </motion.div>
        </div>
        <CrowdDashboard />
      </div>
      <Footer />
    </main>
  );
}
