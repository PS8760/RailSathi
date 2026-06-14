"use client";

import { useState, useEffect, type ReactNode } from "react";
import { AuthProvider } from "./context/AuthContext";
import { SimulationProvider } from "./context/SimulationContext";
import { IncidentStoreProvider } from "./context/IncidentStore";
import SplashScreen from "./components/SplashScreen";
import RouteProgress from "./components/RouteProgress";

export default function Providers({ children }: { children: ReactNode }) {
  const [splashDone, setSplashDone] = useState(false);
  const [skipSplash, setSkipSplash] = useState(false);

  useEffect(() => {
    const alreadyShown = sessionStorage.getItem("rs_splash") === "done";
    if (alreadyShown) {
      setSkipSplash(true);
      setSplashDone(true);
    }
  }, []);

  const handleSplashDone = () => {
    sessionStorage.setItem("rs_splash", "done");
    setSplashDone(true);
  };

  const showSplash = !skipSplash && !splashDone;

  return (
    <AuthProvider>
      <SimulationProvider>
        <IncidentStoreProvider>
          <RouteProgress />
          {showSplash && <SplashScreen onDone={handleSplashDone} />}
          <div
            style={{
              opacity: splashDone ? 1 : 0,
              transition: splashDone ? "opacity 0.35s ease" : "none",
              pointerEvents: splashDone ? "auto" : "none",
            }}
          >
            {children}
          </div>
        </IncidentStoreProvider>
      </SimulationProvider>
    </AuthProvider>
  );
}
