"use client";

import { useState, useEffect, type ReactNode } from "react";
import { AuthProvider } from "./context/AuthContext";
import SplashScreen from "./components/SplashScreen";
import RouteProgress from "./components/RouteProgress";

export default function Providers({ children }: { children: ReactNode }) {
  // Read sessionStorage synchronously on first render so we never
  // flash the splash on PWA resume / back-forward navigation.
  const [skipSplash] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return sessionStorage.getItem("rs_splash") === "done";
  });

  const [splashDone, setSplashDone] = useState(skipSplash);

  const handleSplashDone = () => {
    sessionStorage.setItem("rs_splash", "done");
    setSplashDone(true);
  };

  return (
    <AuthProvider>
      {/* Global route-change progress bar */}
      <RouteProgress />

      {/* Splash — only on first load this session */}
      {!skipSplash && !splashDone && (
        <SplashScreen onDone={handleSplashDone} />
      )}

      {/* Page content — rendered behind splash then revealed */}
      <div
        style={{
          opacity:       splashDone ? 1 : 0,
          transition:    "opacity 0.35s ease",
          pointerEvents: splashDone ? "auto" : "none",
        }}
      >
        {children}
      </div>
    </AuthProvider>
  );
}
