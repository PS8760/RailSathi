"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";

export default function RouteProgress() {
  const pathname    = usePathname();
  const [active,    setActive]    = useState(false);
  const [progress,  setProgress]  = useState(0);
  const timerRef    = useRef<ReturnType<typeof setInterval> | null>(null);
  const prevPath    = useRef(pathname);

  const clear = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  };

  const start = () => {
    clear();
    setProgress(0);
    setActive(true);

    // Quickly jump to ~70%, then slow crawl to 90%
    let p = 0;
    timerRef.current = setInterval(() => {
      p = p < 65 ? p + 12 : p < 85 ? p + 1.5 : p + 0.4;
      if (p >= 92) { clear(); return; }
      setProgress(Math.min(p, 92));
    }, 80);
  };

  const finish = () => {
    clear();
    setProgress(100);
    setTimeout(() => {
      setActive(false);
      setProgress(0);
    }, 500);
  };

  useEffect(() => {
    if (pathname !== prevPath.current) {
      prevPath.current = pathname;
      finish();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Kick off on first mount to show the initial page load
  useEffect(() => {
    start();
    return clear;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key="route-progress"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed top-0 left-0 right-0 z-[100] h-[2px] pointer-events-none"
        >
          <motion.div
            className="h-full rounded-full"
            style={{
              width: `${progress}%`,
              background: "linear-gradient(90deg, #1D4ED8, #2563EB 40%, #60A5FA)",
              boxShadow: "0 0 8px rgba(37,99,235,0.6)",
            }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: progress === 100 ? 0.25 : 0.4, ease: "easeOut" }}
          />
          {/* Glow dot at the leading edge */}
          <motion.div
            className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#60A5FA]"
            style={{
              left: `calc(${progress}% - 6px)`,
              boxShadow: "0 0 10px 3px rgba(96,165,250,0.5)",
              opacity: progress > 0 && progress < 100 ? 1 : 0,
            }}
            animate={{ left: `calc(${progress}% - 6px)` }}
            transition={{ duration: 0.4, ease: "easeOut" }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
