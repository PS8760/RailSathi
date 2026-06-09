"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface ThemeTransitionProps {
  active: boolean;
  onComplete: () => void;
}

function SteamLocomotive({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 48" fill="none">
      {/* Main boiler */}
      <rect x="8" y="14" width="40" height="18" rx="3" className="text-primary" stroke="currentColor" strokeWidth="1.5" fill="none" />
      {/* Boiler bands */}
      <rect x="18" y="14" width="2" height="18" className="text-primary/40" fill="currentColor" />
      <rect x="28" y="14" width="2" height="18" className="text-primary/40" fill="currentColor" />
      <rect x="38" y="14" width="2" height="18" className="text-primary/40" fill="currentColor" />
      {/* Smokestack */}
      <rect x="10" y="6" width="6" height="8" rx="1" className="text-primary" stroke="currentColor" strokeWidth="1.2" fill="none" />
      <rect x="9" y="5" width="8" height="2" rx="0.8" className="text-primary" stroke="currentColor" strokeWidth="1" fill="none" />
      {/* Steam dome */}
      <rect x="24" y="10" width="6" height="4" rx="1.5" className="text-primary" stroke="currentColor" strokeWidth="1" fill="none" />
      {/* Sand dome */}
      <rect x="34" y="11" width="4" height="3" rx="1" className="text-primary" stroke="currentColor" strokeWidth="1" fill="none" />
      {/* Cab */}
      <rect x="48" y="8" width="18" height="24" rx="2" className="text-primary" stroke="currentColor" strokeWidth="1.5" fill="none" />
      {/* Cab roof */}
      <rect x="46" y="6" width="22" height="3" rx="1.2" className="text-primary" stroke="currentColor" strokeWidth="1" fill="none" />
      {/* Cab window */}
      <rect x="52" y="12" width="10" height="6" rx="1" className="text-primary/20" fill="currentColor" />
      {/* Cowcatcher */}
      <polygon points="4,32 8,26 8,32" className="text-primary" stroke="currentColor" strokeWidth="1" fill="none" />
      {/* Base plate */}
      <rect x="4" y="30" width="64" height="2" rx="0.5" className="text-primary/60" fill="currentColor" />
      {/* Drive wheels */}
      <circle cx="18" cy="36" r="5" className="text-primary" stroke="currentColor" strokeWidth="1.5" fill="none" />
      <circle cx="18" cy="36" r="2" className="text-primary/40" fill="currentColor" />
      <circle cx="34" cy="36" r="5" className="text-primary" stroke="currentColor" strokeWidth="1.5" fill="none" />
      <circle cx="34" cy="36" r="2" className="text-primary/40" fill="currentColor" />
      {/* Small front wheel */}
      <circle cx="52" cy="36" r="3.5" className="text-primary" stroke="currentColor" strokeWidth="1.5" fill="none" />
      <circle cx="52" cy="36" r="1.5" className="text-primary/40" fill="currentColor" />
      {/* Connecting rod */}
      <line x1="13" y1="36" x2="39" y2="36" className="text-primary/60" stroke="currentColor" strokeWidth="1" />
      {/* Headlight */}
      <circle cx="8" cy="20" r="2" className="text-amber" fill="currentColor" />
    </svg>
  );
}

function SteamPuff({ delay, offset }: { delay: number; offset: number }) {
  return (
    <motion.div
      initial={{ x: 0, y: 0, opacity: 0.7, scale: 0.3 }}
      animate={{ x: -10 - offset * 8, y: -20 - offset * 12, opacity: 0, scale: 1.2 + offset * 0.3 }}
      transition={{ duration: 0.9, delay: delay * 0.08, ease: "easeOut" }}
      className="absolute top-0 right-full rounded-full"
      style={{
        width: 8 + offset * 5,
        height: 8 + offset * 5,
        background: "var(--primary)",
        opacity: 0.25 - offset * 0.04,
      }}
    />
  );
}

function Spark({ index }: { index: number }) {
  const angle = (index / 14) * Math.PI * 2 + Math.random() * 0.3;
  const distance = 30 + Math.random() * 60;
  const x = Math.cos(angle) * distance;
  const y = Math.sin(angle) * distance;

  return (
    <motion.div
      initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
      animate={{ x, y, opacity: 0, scale: 0 }}
      transition={{ duration: 0.6 + Math.random() * 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="absolute rounded-full"
      style={{
        width: 2 + Math.random() * 3,
        height: 2 + Math.random() * 3,
        background: index % 3 === 0 ? "var(--amber)" : "var(--primary)",
        left: "50%",
        top: "50%",
        marginLeft: -2,
        marginTop: -2,
        filter: "blur(0.5px)",
      }}
    />
  );
}

export default function ThemeTransition({ active, onComplete }: ThemeTransitionProps) {
  const [showParticles, setShowParticles] = useState(false);

  useEffect(() => {
    if (active) {
      setShowParticles(true);
      const timer = setTimeout(() => {
        onComplete();
        setShowParticles(false);
      }, 750);
      return () => clearTimeout(timer);
    } else {
      setShowParticles(false);
    }
  }, [active, onComplete]);

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key="theme-transition"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[100] flex items-center justify-center pointer-events-none"
        >
          {/* Gradient flash */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.15, 0] }}
            transition={{ duration: 0.6, ease: "easeInOut" }}
            className="absolute inset-0 bg-primary"
          />

          {/* Track - sleepers */}
          <div className="absolute left-0 right-0 h-1 flex items-center justify-center" style={{ top: "50%", marginTop: -0.5 }}>
            <div className="w-full h-full opacity-30" style={{
              background: "repeating-linear-gradient(90deg, var(--primary) 0, var(--primary) 6px, transparent 6px, transparent 14px)",
            }} />
          </div>

          {/* Track - rails */}
          <div className="absolute left-0 right-0 flex items-center justify-center" style={{ top: "50%" }}>
            <div className="w-full" style={{ height: 1.5 }}>
              <div className="w-full h-full opacity-20" style={{
                background: "linear-gradient(90deg, transparent 0%, var(--fg) 15%, var(--fg) 85%, transparent 100%)",
              }} />
            </div>
          </div>

          {/* Train rides across */}
          <motion.div
            initial={{ x: "-30vw" }}
            animate={{ x: "130vw" }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="absolute flex items-center justify-center"
            style={{ top: "50%", marginTop: -32 }}
          >
            <div className="relative">
              {/* Wheels spin */}
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 0.3, repeat: 2, ease: "linear" }}
                className="absolute inset-0"
                style={{ display: "none" }}
              />
              <SteamLocomotive size={64} />

              {/* Steam trail */}
              {showParticles && Array.from({ length: 6 }).map((_, i) => (
                <SteamPuff key={`steam-${i}`} delay={i} offset={i} />
              ))}
            </div>
          </motion.div>

          {/* Spark burst */}
          {showParticles && (
            <div className="absolute" style={{ top: "50%", left: "50%" }}>
              {Array.from({ length: 14 }).map((_, i) => (
                <Spark key={`spark-${i}`} index={i} />
              ))}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
