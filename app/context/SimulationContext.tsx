"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import {
  RAILWAY_SCENARIOS,
  type RailwayScenario,
  type GroqAnalysis,
  type PassengerTransitProfile,
} from "./simulationData";

export interface PassengerUserProfile {
  name: string;
  role: "passenger";
}

interface SimulationContextValue {
  currentScenario: RailwayScenario;
  switchScenario: (scenarioId: string) => void;
  groqAnalysis: GroqAnalysis | null;
  updateGroqAnalysis: (analysis: GroqAnalysis) => void;
  isLoading: boolean;
  setIsLoading: (v: boolean) => void;
  /** Convenience accessors derived from currentScenario */
  activeIncident: boolean;
  stationPlatforms: RailwayScenario["stationPlatforms"];
  routeAgentPayload: RailwayScenario["routeAgentPayload"];
  responseAgentPayload: RailwayScenario["responseAgentPayload"];
  /** Passenger session profile ÔÇö set on signup / login */
  passengerProfile: PassengerUserProfile | null;
  assignedTransit: PassengerTransitProfile | null;
  initPassengerSession: (
    profile: PassengerUserProfile,
    transit: PassengerTransitProfile
  ) => void;
}

const SimulationContext = createContext<SimulationContextValue | null>(null);

export function SimulationProvider({ children }: { children: ReactNode }) {
  const [currentScenario, setCurrentScenario] = useState<RailwayScenario>(
    RAILWAY_SCENARIOS[0]
  );
  const [groqAnalysis, setGroqAnalysis] = useState<GroqAnalysis | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [passengerProfile, setPassengerProfile] =
    useState<PassengerUserProfile | null>(null);
  const [assignedTransit, setAssignedTransit] =
    useState<PassengerTransitProfile | null>(null);

  const switchScenario = useCallback((scenarioId: string) => {
    const found = RAILWAY_SCENARIOS.find((s) => s.scenarioId === scenarioId);
    if (!found) {
      console.warn(
        `[SimulationContext] No scenario found with ID "${scenarioId}". State unchanged.`
      );
      return;
    }
    setCurrentScenario(found);
  }, []);

  const updateGroqAnalysis = useCallback((analysis: GroqAnalysis) => {
    setGroqAnalysis(analysis);
  }, []);

  const initPassengerSession = useCallback(
    (profile: PassengerUserProfile, transit: PassengerTransitProfile) => {
      setPassengerProfile(profile);
      setAssignedTransit(transit);
    },
    []
  );

  return (
    <SimulationContext.Provider
      value={{
        currentScenario,
        switchScenario,
        groqAnalysis,
        updateGroqAnalysis,
        isLoading,
        setIsLoading,
        activeIncident: currentScenario.activeIncident,
        stationPlatforms: currentScenario.stationPlatforms,
        routeAgentPayload: currentScenario.routeAgentPayload,
        responseAgentPayload: currentScenario.responseAgentPayload,
        passengerProfile,
        assignedTransit,
        initPassengerSession,
      }}
    >
      {children}
    </SimulationContext.Provider>
  );
}

export function useSimulation(): SimulationContextValue {
  const ctx = useContext(SimulationContext);
  if (!ctx) {
    throw new Error("useSimulation must be used within a SimulationProvider");
  }
  return ctx;
}
