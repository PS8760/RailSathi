import type {
  CrowdMetricInput,
  CrowdAnalysisResult,
  CrowdAlert,
  CrowdPrediction,
  CrowdRiskLevel,
  WorkflowStep,
} from "./types";
import {
  OCCUPANCY_THRESHOLDS,
  CROWD_GROWTH_RATES,
  ALERT_TEMPLATES,
  RECOMMENDATIONS,
} from "./constants";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function classifyRisk(occupancyPercent: number): CrowdRiskLevel {
  if (occupancyPercent <= OCCUPANCY_THRESHOLDS.LOW[1])      return "LOW";
  if (occupancyPercent <= OCCUPANCY_THRESHOLDS.MODERATE[1]) return "MODERATE";
  if (occupancyPercent <= OCCUPANCY_THRESHOLDS.HIGH[1])     return "HIGH";
  return "CRITICAL";
}

/**
 * Simple linear prediction model.
 * - Baseline growth from natural passenger flow.
 * - Burst from incoming train passengers distributed over 15 min.
 * - Negative growth from outgoing passengers after the peak.
 * Returns absolute passenger counts (capped at capacity * 1.2 for realism).
 */
function predictCrowd(input: CrowdMetricInput): CrowdPrediction {
  const {
    capacity,
    currentCrowd,
    incomingPassengers = 0,
    delayedTrains = 0,
  } = input;

  const maxRealistic = Math.round(capacity * 1.20);

  // Rate per minute
  const baseRate = CROWD_GROWTH_RATES.BASELINE_PER_MIN;
  const trainBurst =
    incomingPassengers / CROWD_GROWTH_RATES.INCOMING_SPREAD_WINDOW_MIN;
  const delayPressure =
    delayedTrains * CROWD_GROWTH_RATES.PER_DELAYED_TRAIN_PER_MIN;

  const growthRatePerMin = baseRate + trainBurst + delayPressure;

  const at15 = Math.min(
    Math.round(currentCrowd + growthRatePerMin * 15),
    maxRealistic
  );
  // After 15 min the burst starts to ease
  const at30 = Math.min(
    Math.round(at15 + (growthRatePerMin * 0.6) * 15),
    maxRealistic
  );
  // After 30 min dispersal kicks in
  const at60 = Math.max(
    Math.round(at30 - (growthRatePerMin * 0.5) * 30),
    0
  );

  return { min15: at15, min30: at30, min60: at60 };
}

function buildAlerts(riskLevel: CrowdRiskLevel): CrowdAlert[] {
  const templates = ALERT_TEMPLATES[riskLevel] ?? [];
  const now = new Date().toISOString();
  return templates.map((t) => ({ ...t, timestamp: now }));
}

function buildWorkflowSteps(riskLevel: CrowdRiskLevel): WorkflowStep[] {
  const steps: WorkflowStep[] = [
    {
      id: "observe",
      label: "Observe",
      description: "Ingest platform sensor data & image feeds",
      status: "done",
    },
    {
      id: "analyze",
      label: "Analyze",
      description: "Compute occupancy percentage and crowd density",
      status: "done",
    },
    {
      id: "predict",
      label: "Predict",
      description: "Forecast crowd levels at T+15, T+30, T+60 min",
      status: "done",
    },
    {
      id: "decide",
      label: "Decide",
      description: `Classify risk level as ${riskLevel}`,
      status: "done",
    },
    {
      id: "recommend",
      label: "Recommend",
      description: "Generate actionable recommendations for authorities",
      status: "done",
    },
  ];
  return steps;
}

// ─── Main export ─────────────────────────────────────────────────────────────

export function analyzeCrowd(input: CrowdMetricInput): CrowdAnalysisResult {
  const { platform, capacity, currentCrowd } = input;

  const occupancyPercent = Math.min(
    Math.round((currentCrowd / capacity) * 100 * 10) / 10,
    120 // allow over-capacity representation
  );

  const riskLevel = classifyRisk(occupancyPercent);
  const prediction = predictCrowd(input);
  const alerts = buildAlerts(riskLevel);
  const recommendations = RECOMMENDATIONS[riskLevel] ?? [];
  const workflowSteps = buildWorkflowSteps(riskLevel);

  return {
    platform,
    capacity,
    passengerCount: currentCrowd,
    occupancyPercent,
    riskLevel,
    prediction,
    alerts,
    recommendations,
    workflowSteps,
  };
}
