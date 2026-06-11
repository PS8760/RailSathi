import type { CrowdRiskLevel } from "./types";

/** Occupancy thresholds that define each risk band */
export const OCCUPANCY_THRESHOLDS: Record<CrowdRiskLevel, [number, number]> = {
  LOW:      [0,   40],
  MODERATE: [41,  70],
  HIGH:     [71,  90],
  CRITICAL: [91, 100],
};

/** Growth rate assumptions (passengers per minute) used for simple linear prediction */
export const CROWD_GROWTH_RATES = {
  /** Natural dispersal/arrival when no disruption */
  BASELINE_PER_MIN: 2,
  /** Extra passengers per delayed train */
  PER_DELAYED_TRAIN_PER_MIN: 5,
  /** Extra passengers from incoming train load (spread over 15-min window) */
  INCOMING_SPREAD_WINDOW_MIN: 15,
};

export const CROWD_AGENT_NAME = "CrowdAgent/v1";

/** Recommendation sets keyed by risk level */
export const RECOMMENDATIONS: Record<CrowdRiskLevel, string[]> = {
  LOW: [
    "Continue standard monitoring",
    "Maintain current staffing levels",
  ],
  MODERATE: [
    "Continue monitoring — crowd approaching moderate density",
    "Alert station supervisor",
    "Prepare to open additional entry/exit gates",
  ],
  HIGH: [
    "Open additional entry/exit gates immediately",
    "Increase station staff on platform",
    "Activate PA announcement for crowd management",
    "Alert security team",
  ],
  CRITICAL: [
    "Deploy security personnel to platform immediately",
    "Redirect passengers to alternate platform",
    "Broadcast crowd-control announcements",
    "Close entry gates temporarily to control inflow",
    "Notify emergency services",
  ],
};

/** Alert messages keyed by risk level */
export const ALERT_TEMPLATES: Record<CrowdRiskLevel, { severity: "INFO" | "WARNING" | "HIGH" | "CRITICAL"; message: string }[]> = {
  LOW: [
    { severity: "INFO", message: "Crowd density within normal range — no action required." },
  ],
  MODERATE: [
    { severity: "WARNING", message: "Platform density approaching moderate threshold. Monitor closely." },
  ],
  HIGH: [
    { severity: "HIGH", message: "High crowd density detected — platform near capacity." },
    { severity: "WARNING", message: "Predicted critical congestion within 30 minutes." },
  ],
  CRITICAL: [
    { severity: "CRITICAL", message: "Critical congestion risk — immediate action required." },
    { severity: "HIGH",     message: "Platform at or above capacity. Entry restriction advised." },
  ],
};
