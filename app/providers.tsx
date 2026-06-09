"use client";

import { useState, useEffect, type ReactNode } from "react";
import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import SplashScreen from "./components/SplashScreen";
import RouteProgress from "./components/RouteProgress";

export default function Providers({ children }: { children: ReactNode }) {
  // Both start true so server and client hydration always match.
  // After mount, if this is a first visit, we kick the splash screen.
  const [skipSplash, setSkipSplash] = useState(true);
  const [splashDone, setSplashDone] = useState(true);

  useEffect(() => {
    const hasSeen = sessionStorage.getItem("rs_splash") === "done";
    if (!hasSeen) {
      setSkipSplash(false);
      setSplashDone(false);
    }
  }, []);

  const handleSplashDone = () => {
    sessionStorage.setItem("rs_splash", "done");
    setSplashDone(true);
  };

  return (
    <AuthProvider>
      <ThemeProvider>
        {/* Global route-change progress bar */}
        <RouteProgress />

        {/* Splash — only on first load this session */}
        {!skipSplash && !splashDone && (
          <SplashScreen onDone={handleSplashDone} />
        )}

        {/* Page content — rendered behind splash then revealed */}
        <div
          style={{
            opacity:    splashDone ? "1" : "0",
            transition: "opacity 0.35s ease",
          }}
        >
          {children}
        </div>
      </ThemeProvider>
    </AuthProvider>
  );
}
