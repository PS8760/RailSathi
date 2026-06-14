"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PassengerDashboardView from "../components/PassengerDashboardView";

const DEMO_PNRS = [
  { label: "Vande Bharat",   sub: "Delayed 3h · Incident",  pnr: "4521309876", status: "DELAYED"   },
  { label: "Deccan Express", sub: "Delayed 2h · OHE fault", pnr: "8834621047", status: "DELAYED"   },
  { label: "Sahyadri Exp",   sub: "Running on time",         pnr: "2198754320", status: "ON_TIME"   },
  { label: "Shatabdi",       sub: "12 min delay",            pnr: "6672830194", status: "DELAYED"   },
  { label: "Rajdhani Exp",   sub: "Departs 5:05 PM",         pnr: "3345678901", status: "ON_TIME"   },
  { label: "Cancelled",      sub: "Full refund processing",  pnr: "5511223344", status: "CANCELLED" },
];

const STATUS_DOT: Record<string, string> = {
  ON_TIME: "bg-[#22C55E]", DELAYED: "bg-[#F59E0B]", CANCELLED: "bg-[#EF4444]",
};

export default function PassengerPage() {
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const router = useRouter();
  const [pnrInput, setPnrInput] = useState("");
  const [activePNR, setActivePNR] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/login");
  }, [isLoading, isAuthenticated, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <motion.div animate={{ rotate: 360 }} transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
          className="w-9 h-9 rounded-full border-2 border-[#0EA5E9] border-t-transparent" />
      </div>
    );
  }

  const handleLookup = () => {
    const clean = pnrInput.replace(/\s/g, "");
    if (clean.length < 8) { setError("Please enter a valid 10-digit PNR number."); return; }
    setError("");
    setActivePNR(clean);
  };

  if (activePNR) {
    return (
      <PassengerDashboardView
        pnr={activePNR}
        onBack={() => { setActivePNR(null); setPnrInput(""); }}
        userName={user?.name ?? "Passenger"}
        onLogout={logout}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Header */}
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-40">
        <div className="max-w-lg mx-auto px-5 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="text-xl">🚉</span>
            <span className="text-[15px] font-semibold text-[#0F172A]">RailSathi</span>
            <span className="text-[11px] font-medium text-[#64748B] hidden sm:inline">Passenger Portal</span>
          </div>
          <div className="flex items-center gap-2">
            {user && (
              <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-[#0EA5E9] text-white text-[10px] font-bold">
                {user.avatar}
              </div>
            )}
            <button onClick={logout}
              className="h-7 px-2.5 rounded-md border border-[#E2E8F0] text-[11px] font-medium text-[#475569] hover:bg-[#FEF2F2] hover:text-[#EF4444] transition-all">
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-5 py-8 space-y-6">
        {/* Welcome */}
        <div>
          <h1 className="text-[22px] font-bold text-[#0F172A]">
            Welcome, {user?.name?.split(" ")[0] ?? "Passenger"} 👋
          </h1>
          <p className="text-[13px] text-[#64748B] mt-1">
            Enter your PNR to track your train live, view your journey details, and report emergencies.
          </p>
        </div>

        {/* PNR input */}
        <div className="rounded-2xl border-2 border-[#E2E8F0] bg-white p-5 space-y-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] mb-2">
              PNR Number
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={pnrInput}
                onChange={e => { setPnrInput(e.target.value.replace(/\D/g, "").slice(0, 10)); setError(""); }}
                onKeyDown={e => e.key === "Enter" && handleLookup()}
                placeholder="Enter 10-digit PNR"
                maxLength={10}
                className="flex-1 h-12 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 text-[16px] font-mono text-[#0F172A] placeholder-[#CBD5E1] outline-none focus:border-[#0EA5E9] focus:bg-white transition-all"
              />
              <button onClick={handleLookup}
                disabled={pnrInput.length < 8}
                className="h-12 px-5 rounded-xl bg-[#0EA5E9] text-white text-[13px] font-bold hover:bg-[#0284C7] transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap">
                Track Train
              </button>
            </div>
            {error && (
              <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                className="text-[12px] text-[#EF4444] mt-1.5">{error}</motion.p>
            )}
          </div>

          {/* Divider */}
          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-[#F1F5F9]" />
            <span className="text-[10px] text-[#94A3B8] uppercase tracking-wider font-semibold">Demo PNRs</span>
            <div className="flex-1 h-px bg-[#F1F5F9]" />
          </div>

          {/* Demo PNR grid */}
          <div className="grid grid-cols-2 gap-2">
            {DEMO_PNRS.map(d => (
              <motion.button key={d.pnr} whileTap={{ scale: 0.98 }}
                onClick={() => { setPnrInput(d.pnr); setError(""); setActivePNR(d.pnr); }}
                className="text-left p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#0EA5E9] hover:bg-[#F0F9FF] transition-all">
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className={"w-1.5 h-1.5 rounded-full flex-shrink-0 " + (STATUS_DOT[d.status] ?? "bg-[#94A3B8]")} />
                  <span className="text-[11px] font-bold text-[#0F172A] truncate">{d.label}</span>
                </div>
                <p className="text-[10px] text-[#64748B] truncate">{d.sub}</p>
                <p className="text-[9px] font-mono text-[#CBD5E1] mt-0.5">{d.pnr}</p>
              </motion.button>
            ))}
          </div>
        </div>

        {/* What you get */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">What you get</p>
          {[
            { icon: "🗺️", label: "Live route map",       sub: "SVG map showing exactly where your train is" },
            { icon: "⏱",  label: "Stop-by-stop timeline", sub: "Live delays, platform numbers, actual times" },
            { icon: "🚨",  label: "Emergency complaint",   sub: "Voice/text in Hindi, Marathi or English · AI verified" },
            { icon: "📢",  label: "Official updates",      sub: "Authority advisories pushed to you instantly" },
          ].map(f => (
            <div key={f.label} className="flex items-start gap-3">
              <span className="text-xl leading-none mt-0.5">{f.icon}</span>
              <div>
                <p className="text-[12px] font-semibold text-[#0F172A]">{f.label}</p>
                <p className="text-[11px] text-[#64748B]">{f.sub}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-4">
          <Link href="/" className="inline-flex items-center gap-1.5 text-[12px] text-[#64748B] hover:text-[#0F172A] transition-colors">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
              <path d="M19 12H5M12 5l-7 7 7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            Home
          </Link>
        </div>
      </main>
    </div>
  );
}
