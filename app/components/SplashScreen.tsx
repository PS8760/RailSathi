"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";

/* ── Animated train track SVG ── */
function TrainTrack({ progress }: { progress: number }) {
  return (
    <div className="relative w-64 h-8">
      {/* Track */}
      <svg viewBox="0 0 256 32" className="absolute inset-0 w-full h-full" fill="none">
        {/* Rail ties */}
        {Array.from({ length: 13 }).map((_, i) => (
          <motion.rect
            key={i}
            x={i * 20 + 8}
            y={12}
            width={4}
            height={8}
            rx={1}
            fill="#334155"
            initial={{ opacity: 0 }}
            animate={{ opacity: progress > (i / 13) * 100 ? 1 : 0.15 }}
            transition={{ duration: 0.2 }}
          />
        ))}
        {/* Top rail */}
        <line x1="0" y1="12" x2="256" y2="12" stroke="#1E293B" strokeWidth="2" strokeLinecap="round" />
        {/* Bottom rail */}
        <line x1="0" y1="20" x2="256" y2="20" stroke="#1E293B" strokeWidth="2" strokeLinecap="round" />
        {/* Filled progress */}
        <motion.line
          x1="0" y1="12" x2="256" y2="12"
          stroke="#2563EB"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="256"
          initial={{ strokeDashoffset: 256 }}
          animate={{ strokeDashoffset: 256 - (progress / 100) * 256 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
        />
        <motion.line
          x1="0" y1="20" x2="256" y2="20"
          stroke="#2563EB"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="256"
          initial={{ strokeDashoffset: 256 }}
          animate={{ strokeDashoffset: 256 - (progress / 100) * 256 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
        />
      </svg>

      {/* Train */}
      <motion.div
        className="absolute top-0"
        animate={{ left: `${(progress / 100) * 228}px` }}
        transition={{ duration: 0.4, ease: "easeOut" }}
      >
        <svg viewBox="0 0 28 32" width="28" height="32" fill="none">
          {/* Body */}
          <rect x="2" y="4" width="24" height="18" rx="3" fill="#1E293B" stroke="#334155" strokeWidth="1"/>
          {/* Window strip */}
          <rect x="5" y="7" width="18" height="7" rx="1.5" fill="#2563EB" opacity="0.9"/>
          {/* Cab windows */}
          <rect x="6" y="8" width="5" height="4" rx="1" fill="#60A5FA" opacity="0.7"/>
          <rect x="14" y="8" width="5" height="4" rx="1" fill="#60A5FA" opacity="0.7"/>
          {/* Headlights */}
          <circle cx="5"  cy="17" r="1.5" fill="#FDE68A" opacity="0.9"/>
          <circle cx="23" cy="17" r="1.5" fill="#FDE68A" opacity="0.9"/>
          {/* Wheels */}
          <circle cx="8"  cy="23" r="3" fill="#0F172A" stroke="#475569" strokeWidth="1"/>
          <circle cx="8"  cy="23" r="1.2" fill="#334155"/>
          <circle cx="20" cy="23" r="3" fill="#0F172A" stroke="#475569" strokeWidth="1"/>
          <circle cx="20" cy="23" r="1.2" fill="#334155"/>
          {/* Connector */}
          <rect x="1" y="19" width="3" height="3" rx="0.5" fill="#475569"/>
          <rect x="24" y="19" width="3" height="3" rx="0.5" fill="#475569"/>
          {/* Speed lines */}
          <motion.g
            animate={{ opacity: [0, 0.6, 0] }}
            transition={{ duration: 0.5, repeat: Infinity, ease: "linear" }}
          >
            <line x1="-4" y1="9"  x2="-10" y2="9"  stroke="#2563EB" strokeWidth="1" strokeLinecap="round"/>
            <line x1="-4" y1="13" x2="-8"  y2="13" stroke="#2563EB" strokeWidth="1" strokeLinecap="round"/>
            <line x1="-4" y1="17" x2="-12" y2="17" stroke="#2563EB" strokeWidth="1" strokeLinecap="round"/>
          </motion.g>
        </svg>
      </motion.div>
    </div>
  );
}

/* ── Boot messages ── */
const BOOT_MSGS = [
  { text: "Initialising RailSathi AI…",        delay: 0    },
  { text: "Connecting to operations network…",  delay: 420  },
  { text: "Loading agent intelligence…",        delay: 900  },
  { text: "Syncing incident feed…",             delay: 1380 },
  { text: "Calibrating prediction models…",    delay: 1760 },
  { text: "System ready.",                       delay: 2100 },
];

interface SplashScreenProps {
  /** Called when the splash has fully hidden */
  onDone: () => void;
}

export default function SplashScreen({ onDone }: SplashScreenProps) {
  const [progress,   setProgress]   = useState(0);
  const [msgIndex,   setMsgIndex]   = useState(0);
  const [hiding,     setHiding]     = useState(false);

  /* Drive progress bar */
  useEffect(() => {
    const targets = [18, 38, 58, 76, 90, 100];
    const timings = [300, 720, 1180, 1600, 1980, 2380];

    timings.forEach((ms, i) => {
      setTimeout(() => setProgress(targets[i]), ms);
    });

    // Trigger exit after fill completes
    setTimeout(() => {
      setHiding(true);
      sessionStorage.setItem("railsathi_splash_shown", "1");
      setTimeout(onDone, 680);
    }, 2700);
  }, [onDone]);

  /* Cycle boot messages */
  useEffect(() => {
    BOOT_MSGS.forEach((m, i) => {
      if (i === 0) return;
      setTimeout(() => setMsgIndex(i), m.delay);
    });
  }, []);

  return (
    <AnimatePresence>
      {!hiding && (
        <motion.div
          key="splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.015 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[200] bg-[#080E1A] flex flex-col items-center justify-center px-6"
        >
          {/* Dot-grid */}
          <div
            className="absolute inset-0 opacity-[0.04] pointer-events-none"
            style={{
              backgroundImage: "radial-gradient(#fff 1px, transparent 1px)",
              backgroundSize: "28px 28px",
            }}
          />

          {/* Top-left glow */}
          <div className="absolute -top-48 -left-48 w-[600px] h-[600px] rounded-full bg-[#2563EB]/10 blur-3xl pointer-events-none" />
          {/* Bottom-right glow */}
          <div className="absolute -bottom-48 -right-48 w-[500px] h-[500px] rounded-full bg-[#2563EB]/6 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col items-center gap-8 max-w-xs w-full">

            {/* Logo */}
            <motion.div
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col items-center gap-4"
            >
              <div className="relative">
                {/* Pulsing ring */}
                <motion.div
                  className="absolute inset-0 rounded-2xl border border-[#2563EB]/30"
                  animate={{ scale: [1, 1.18, 1], opacity: [0.4, 0, 0.4] }}
                  transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                />
                <div className="w-16 h-16 rounded-2xl bg-[#1E293B] border border-[#334155] flex items-center justify-center shadow-lg">
                  <Image
                    src="/RailSathi_logo.png"
                    alt="RailSathi"
                    width={40}
                    height={40}
                    className="rounded-xl"
                    priority
                  />
                </div>
              </div>

              <div className="text-center">
                <motion.h1
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.2 }}
                  className="text-[22px] font-semibold text-white tracking-tight"
                >
                  RailSathi
                </motion.h1>
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.5, delay: 0.35 }}
                  className="text-[11px] text-[#475569] uppercase tracking-widest font-medium mt-0.5"
                >
                  Intelligent Railway Operations
                </motion.p>
              </div>
            </motion.div>

            {/* Train track animation */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3, duration: 0.4 }}
            >
              <TrainTrack progress={progress} />
            </motion.div>

            {/* Progress + message */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4, duration: 0.4 }}
              className="w-full flex flex-col gap-3"
            >
              {/* Percent */}
              <div className="flex items-center justify-between">
                <AnimatePresence mode="wait">
                  <motion.span
                    key={msgIndex}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.22 }}
                    className="text-[11px] text-[#475569] font-mono"
                  >
                    {BOOT_MSGS[msgIndex].text}
                  </motion.span>
                </AnimatePresence>
                <motion.span
                  className="text-[11px] font-bold text-[#2563EB] tabular-nums font-mono"
                  animate={{ opacity: [0.6, 1, 0.6] }}
                  transition={{ duration: 1.2, repeat: Infinity }}
                >
                  {progress}%
                </motion.span>
              </div>

              {/* Bar */}
              <div className="h-1 bg-[#1E293B] rounded-full overflow-hidden">
                <motion.div
                  className="h-full rounded-full"
                  style={{
                    background: "linear-gradient(90deg, #1D4ED8, #2563EB, #60A5FA)",
                    backgroundSize: "200% 100%",
                  }}
                  animate={{
                    width: `${progress}%`,
                    backgroundPosition: ["0% 0%", "100% 0%", "0% 0%"],
                  }}
                  transition={{
                    width: { duration: 0.4, ease: "easeOut" },
                    backgroundPosition: { duration: 1.8, repeat: Infinity, ease: "linear" },
                  }}
                />
              </div>
            </motion.div>

            {/* System status dots */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.6 }}
              className="flex items-center gap-4"
            >
              {[
                { label: "Network", delay: 0.5   },
                { label: "Agents",  delay: 1.0   },
                { label: "Feed",    delay: 1.5   },
              ].map((s) => (
                <motion.div
                  key={s.label}
                  className="flex items-center gap-1.5"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: s.delay }}
                >
                  <motion.span
                    className="w-1.5 h-1.5 rounded-full bg-[#22C55E]"
                    animate={{ opacity: [0.3, 1, 0.3] }}
                    transition={{ duration: 1.5, delay: s.delay, repeat: Infinity }}
                  />
                  <span className="text-[10px] text-[#334155] font-medium">{s.label}</span>
                </motion.div>
              ))}
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
