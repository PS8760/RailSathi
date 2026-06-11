export const CROWD_RISK_LEVELS = ["LOW", "MODERATE", "HIGH", "CRITICAL"] as const;
export type CrowdRiskLevel = (typeof CROWD_RISK_LEVELS)[number];

export const CROWD_STATUS_LABELS: Record<CrowdRiskLevel, string> = {
  LOW: "Low",
  MODERATE: "Moderate",
  HIGH: "High",
  CRITICAL: "Critical",
};

export const ALERT_SEVERITIES = ["INFO", "WARNING", "HIGH", "CRITICAL"] as const;
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];

export interface CrowdMetricInput {
  platform: string;
  capacity: number;
  currentCrowd: number;
  incomingPassengers?: number;
  delayedTrains?: number;
}

export interface CrowdPrediction {
  min15: number;
  min30: number;
  min60: number;
}

export interface CrowdAlert {
  severity: AlertSeverity;
  message: string;
  timestamp: string;
}

export interface CrowdRecommendation {
  action: string;
  priority: number;
}

export interface CrowdAnalysisResult {
  platform: string;
  capacity: number;
  passengerCount: number;
  occupancyPercent: number;
  riskLevel: CrowdRiskLevel;
  prediction: CrowdPrediction;
  alerts: CrowdAlert[];
  recommendations: string[];
  workflowSteps: WorkflowStep[];
}

export interface WorkflowStep {
  id: string;
  label: string;
  description: string;
  status: "pending" | "active" | "done";
}

export interface CrowdApiResponse {
  success: boolean;
  data?: CrowdAnalysisResult;
  error?: {
    code: string;
    message: string;
  };
}

/** Demo snapshot used when no real vision model is connected */
export const DEMO_CROWD_DATA: CrowdMetricInput = {
  platform: "Platform 3",
  capacity: 1000,
  currentCrowd: 780,
  incomingPassengers: 270,
  delayedTrains: 1,
};

// ─── Passenger search types (re-exported for API/UI use) ─────────────────────
export type { PassengerSearchInput, PassengerSearchResult, PlatformOption, AIRecommendation } from "./passenger-service";
export type { Station } from "./station-data";
export { STATIONS } from "./station-data";
