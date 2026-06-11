/**
 * incident-metrics.ts
 *
 * SINGLE SOURCE OF TRUTH for all derived incident metrics.
 *
 * Every calculation for the five core fields is defined exactly once here
 * and re-used across:
 *   - GeminiService (mock response + dashboard metadata)
 *   - ResponseAgentService (priority normalisation)
 *   - AuthorityCommunicationGenerator (priority normalisation + resolution estimate)
 *
 * Rules:
 *   - No NestJS decorators — this is a pure utility module.
 *   - No external dependencies beyond the agent output types.
 *   - Every exported function is a pure function (same input → same output, no side effects).
 */

import type {
  SafetyAgentOutput,
  CrowdAgentOutput,
  RouteAgentOutput,
  ResourceAgentOutput,
} from "./types/agent-outputs.types";

// ─── Re-export PriorityLevel so callers don't need a second import ────────────
export type { PriorityLevel } from "./priority-engine";
import type { PriorityLevel } from "./priority-engine";

// ─── 1. Priority — normalisation helpers ─────────────────────────────────────

/**
 * Convert SafetyAgentOutput to a 0–100 risk score for the PriorityEngine.
 *
 * Rules:
 *   - evacuationRequired forces 100 regardless of riskLevel
 *   - LOW=20, MODERATE=50, HIGH=80, CRITICAL=100
 *   - avgHazardConfidence < 0.5 penalises score by up to 15 pts
 */
export function normaliseSafetyRisk(safety: SafetyAgentOutput): number {
  if (safety.evacuationRequired) return 100;

  const base: Record<SafetyAgentOutput["riskLevel"], number> = {
    LOW:      20,
    MODERATE: 50,
    HIGH:     80,
    CRITICAL: 100,
  };
  let score = base[safety.riskLevel];

  if (safety.hazards.length > 0) {
    const avgConf =
      safety.hazards.reduce((s, h) => s + h.confidence, 0) / safety.hazards.length;
    if (avgConf < 0.5) score = Math.max(score - 15, 0);
  }

  return clamp(score, 0, 100);
}

/**
 * Convert CrowdAgentOutput to a 0–100 crowd risk score.
 *
 * SPARSE=0, NORMAL=25, DENSE=65, OVERCROWDED=100
 * Each bottleneck platform adds 5 pts (capped at 100).
 */
export function normaliseCrowdRisk(crowd: CrowdAgentOutput): number {
  const base: Record<CrowdAgentOutput["stationDensityLevel"], number> = {
    SPARSE:      0,
    NORMAL:     25,
    DENSE:      65,
    OVERCROWDED:100,
  };
  const bottleneckBonus = crowd.bottleneckPlatformIds.length * 5;
  return clamp(base[crowd.stationDensityLevel] + bottleneckBonus, 0, 100);
}

/**
 * Convert RouteAgentOutput to a 0–100 route impact score.
 *
 * trainScore = min((impactedTrainCount / 5) × 50, 50)   — 5 trains = full saturation
 * delayScore = min((totalDelayMinutes / 120) × 50, 50)  — 120 min  = full saturation
 */
export function normaliseRouteImpact(route: RouteAgentOutput): number {
  const trainScore = Math.min((route.impactedTrainCount / 5) * 50, 50);
  const delayScore = Math.min((route.totalDelayMinutes / 120) * 50, 50);
  return clamp(Math.round(trainScore + delayScore), 0, 100);
}

/**
 * Convert ResourceAgentOutput to a 0–100 resource stress score.
 *
 * 6 possible resource types. Each gap = 1/6 of max stress.
 */
export function normaliseResourceStress(resources: ResourceAgentOutput): number {
  const MAX_RESOURCE_TYPES = 6;
  return clamp(
    Math.round((resources.resourceGaps.length / MAX_RESOURCE_TYPES) * 100),
    0,
    100,
  );
}

// ─── 2. Confidence score ──────────────────────────────────────────────────────

/**
 * Breakdown of each factor contributing to the confidence score.
 * Exposed so callers can log, display, or debug the score.
 */
export interface ConfidenceBreakdown {
  /** 0–1. Average confidence across all reported hazards. Default 0.60 when no hazards. */
  hazardConfidence: number;
  /** 0–1. Inverse of resource gap ratio — 0 gaps = 1.0, all 6 types missing = 0.0. */
  resourceCompleteness: number;
  /** 0–1. Cross-agent timestamp alignment — degrades when assessedAt values diverge. */
  agentConsistency: number;
  /** 0–1. Route situation clarity — penalised when trains are affected but no reroute exists. */
  rerouteCertainty: number;
  /** 0–1. Passenger estimate reliability — penalised at extremes (0 or >10,000). */
  passengerEstimateQuality: number;
  /** Final weighted composite score (0–1, 2dp). */
  score: number;
}

/**
 * Compute a 0–1 confidence score reflecting how reliable the combined
 * agent assessment is. Returns both the score and a per-factor breakdown.
 *
 * Formula (weights sum to 1.0):
 *   hazardConfidence          × 0.30
 *   resourceCompleteness      × 0.20
 *   agentConsistency          × 0.20
 *   rerouteCertainty          × 0.15
 *   passengerEstimateQuality  × 0.15
 *
 * Factor definitions:
 *
 *   hazardConfidence — average of safety.hazards[].confidence (0–1 per hazard).
 *     Default 0.60 when no hazards reported (absence of evidence ≠ evidence of absence).
 *
 *   resourceCompleteness — inverse gap fraction: 1 − (gaps / 6).
 *     Each missing resource type reduces confidence that the response
 *     plan can be executed as recommended.
 *
 *   agentConsistency — penalises stale data by measuring the spread of the
 *     four assessedAt timestamps. Full score (1.0) when all are within 5 minutes.
 *     Degrades linearly to 0 at a 30-minute spread.
 *     Also penalises cross-agent incidentId conflicts (−0.3 per mismatch).
 *
 *   rerouteCertainty — measures route outcome clarity.
 *     No trains affected → 1.0 (nothing to reroute).
 *     Trains affected with a reroute plan → 0.85 (plan exists but may change).
 *     Trains affected with no reroute → 0.40 (outcome highly uncertain).
 *     Cancelled trains with no alternative → 0.20 (worst-case uncertainty).
 *
 *   passengerEstimateQuality — penalises implausible values.
 *     0 passengers reported at a station with DENSE/OVERCROWDED crowd → 0.30.
 *     >10,000 passengers reported → 0.60 (possible but unverified).
 *     Otherwise → 1.0.
 */
export function computeConfidenceScore(
  safety: SafetyAgentOutput,
  crowd: CrowdAgentOutput,
  route: RouteAgentOutput,
  resources: ResourceAgentOutput,
): number {
  return computeConfidenceBreakdown(safety, crowd, route, resources).score;
}

/**
 * Full confidence computation with per-factor breakdown.
 * Use this for logging and debugging; use computeConfidenceScore() for the
 * scalar value.
 */
export function computeConfidenceBreakdown(
  safety: SafetyAgentOutput,
  crowd: CrowdAgentOutput,
  route: RouteAgentOutput,
  resources: ResourceAgentOutput,
): ConfidenceBreakdown {
  // ── Factor 1 (30%): Hazard confidence ───────────────────────────────────────
  // Average of per-hazard detection confidence values.
  // 0.60 default: when no hazards are reported, we have moderate confidence
  // that the situation is genuinely low-hazard (not just undetected).
  const hazardConfidence =
    safety.hazards.length > 0
      ? clamp(
          safety.hazards.reduce((sum, h) => sum + h.confidence, 0) / safety.hazards.length,
          0, 1,
        )
      : 0.6;

  // ── Factor 2 (20%): Resource completeness ────────────────────────────────────
  // Each resource gap means the recommended response plan assumes resources
  // that aren't confirmed available. More gaps = less reliable plan.
  // 6 = total possible ResourceType values.
  const MAX_RESOURCE_TYPES = 6;
  const resourceCompleteness = clamp(
    1 - resources.resourceGaps.length / MAX_RESOURCE_TYPES,
    0, 1,
  );

  // ── Factor 3 (20%): Agent output consistency ─────────────────────────────────
  // Two sub-checks:
  //   a) Timestamp alignment: all four assessedAt values should be recent and close together.
  //      Full score if spread ≤ 5 min. Linear decay to 0 at 30 min spread.
  //   b) IncidentId consistency: all four agent outputs must reference the same incident.
  //      Each mismatch reduces score by 0.3 (hard penalty — indicates data corruption).

  const timestamps = [
    safety.assessedAt,
    crowd.assessedAt,
    route.assessedAt,
    resources.assessedAt,
  ].map((t) => new Date(t).getTime()).filter((t) => !isNaN(t));

  let timestampScore = 1;
  if (timestamps.length >= 2) {
    const spreadMs = Math.max(...timestamps) - Math.min(...timestamps);
    const FIVE_MIN_MS    = 5  * 60 * 1000;
    const THIRTY_MIN_MS  = 30 * 60 * 1000;
    if (spreadMs <= FIVE_MIN_MS) {
      timestampScore = 1;
    } else if (spreadMs >= THIRTY_MIN_MS) {
      timestampScore = 0;
    } else {
      timestampScore = 1 - (spreadMs - FIVE_MIN_MS) / (THIRTY_MIN_MS - FIVE_MIN_MS);
    }
  }

  // Count incidentId mismatches across all four agents
  const ids = [safety.incidentId, crowd.incidentId, route.incidentId, resources.incidentId];
  const rootId = safety.incidentId;
  const mismatchCount = ids.filter((id) => id !== rootId).length;
  const idPenalty = clamp(mismatchCount * 0.3, 0, 0.9); // max penalty 0.9

  const agentConsistency = clamp(timestampScore - idPenalty, 0, 1);

  // ── Factor 4 (15%): Reroute certainty ────────────────────────────────────────
  // Measures how well the route situation is understood and resolved.
  let rerouteCertainty: number;
  if (route.impactedTrainCount === 0) {
    // No trains affected — nothing to reroute, high certainty
    rerouteCertainty = 1.0;
  } else if (route.suggestedReroute) {
    // Trains affected AND a specific reroute plan exists
    rerouteCertainty = 0.85;
  } else {
    // Trains affected but no reroute identified
    const hasCancelledWithNoAlt = route.affectedTrains.some(
      (t) => t.impact === "CANCELLED" && !t.alternativeRouteAvailable,
    );
    rerouteCertainty = hasCancelledWithNoAlt ? 0.20 : 0.40;
  }

  // ── Factor 5 (15%): Passenger estimate quality ───────────────────────────────
  // Two implausibility checks:
  //   a) Zero passengers at a clearly busy station (density DENSE or OVERCROWDED)
  //      suggests the Safety Agent's estimate was not properly populated.
  //   b) Implausibly high count (> 10,000 at a single station) may be an input error.
  let passengerEstimateQuality: number;
  const passengerCount = safety.affectedPassengerCount;
  const stationIsCrowded =
    crowd.stationDensityLevel === "DENSE" || crowd.stationDensityLevel === "OVERCROWDED";

  if (passengerCount === 0 && stationIsCrowded) {
    // Crowded station but zero passengers at risk — likely missing data
    passengerEstimateQuality = 0.30;
  } else if (passengerCount > 10_000) {
    // Plausible for very large terminals but hard to verify
    passengerEstimateQuality = 0.60;
  } else if (passengerCount === 0 && !stationIsCrowded) {
    // Sparse/normal station with zero at risk — plausible
    passengerEstimateQuality = 0.90;
  } else {
    // Normal range — full quality
    passengerEstimateQuality = 1.0;
  }

  // ── Weighted composite ────────────────────────────────────────────────────────
  const score = parseFloat((
    hazardConfidence         * 0.30 +
    resourceCompleteness     * 0.20 +
    agentConsistency         * 0.20 +
    rerouteCertainty         * 0.15 +
    passengerEstimateQuality * 0.15
  ).toFixed(2));

  return {
    hazardConfidence,
    resourceCompleteness,
    agentConsistency,
    rerouteCertainty,
    passengerEstimateQuality,
    score: clamp(score, 0, 1),
  };
}

// ─── 3. Escalation ────────────────────────────────────────────────────────────

export type EscalationLevel = "NONE" | "STATION" | "DIVISION" | "EMERGENCY_SERVICES";

export interface EscalationAssessment {
  required: boolean;
  level: EscalationLevel;
}

/**
 * Determine the escalation level from agent inputs.
 *
 * Rules (evaluated in priority order):
 *   CRITICAL risk OR evacuationRequired         → EMERGENCY_SERVICES
 *   HIGH risk AND (>2 trains OR resource gaps)  → DIVISION
 *   MODERATE risk                               → STATION (monitoring only, not required)
 *   LOW risk                                    → NONE
 */
export function computeEscalation(
  safety: SafetyAgentOutput,
  route: RouteAgentOutput,
  resources: ResourceAgentOutput,
): EscalationAssessment {
  if (safety.riskLevel === "CRITICAL" || safety.evacuationRequired) {
    return { required: true,  level: "EMERGENCY_SERVICES" };
  }
  if (
    safety.riskLevel === "HIGH" &&
    (route.impactedTrainCount > 2 || resources.resourceGaps.length > 0)
  ) {
    return { required: true,  level: "DIVISION" };
  }
  if (safety.riskLevel === "MODERATE") {
    return { required: false, level: "STATION" };
  }
  return { required: false, level: "NONE" };
}

// ─── 4. Incident status ───────────────────────────────────────────────────────

export type IncidentStatus = "ACTIVE" | "CONTAINED" | "RESOLVED";

/**
 * Classify the current lifecycle status of the incident.
 *
 * Rules:
 *   ACTIVE     — CRITICAL or HIGH risk, OR any train is CANCELLED or MAJOR_DELAY
 *   CONTAINED  — MODERATE risk AND no resource gaps
 *   RESOLVED   — LOW risk AND no trains impacted
 *   ACTIVE     — fallback (catches MODERATE with resource gaps)
 */
export function computeIncidentStatus(
  safety: SafetyAgentOutput,
  route: RouteAgentOutput,
  resources: ResourceAgentOutput,
): IncidentStatus {
  const hasSevereTrainImpact = route.affectedTrains.some(
    (t) => t.impact === "CANCELLED" || t.impact === "MAJOR_DELAY",
  );

  if (
    safety.riskLevel === "CRITICAL" ||
    safety.riskLevel === "HIGH" ||
    hasSevereTrainImpact
  ) {
    return "ACTIVE";
  }
  if (safety.riskLevel === "MODERATE" && resources.resourceGaps.length === 0) {
    return "CONTAINED";
  }
  if (safety.riskLevel === "LOW" && route.impactedTrainCount === 0) {
    return "RESOLVED";
  }
  return "ACTIVE";
}

// ─── 5. Estimated resolution time ────────────────────────────────────────────

/**
 * Estimated resolution time breakdown — returned alongside the scalar for
 * debugging and audit purposes.
 */
export interface ResolutionBreakdown {
  /** Minutes from incident type base time table. */
  incidentTypeBase: number;
  /** Minutes added by risk level on top of the incident type base. */
  riskLevelAdder: number;
  /** Minutes from route data (max single-train delay or avg delay). */
  trainDelayContribution: number;
  /** Minutes added per resource gap (scaled by whether nearby support exists). */
  resourceGapPenalty: number;
  /** Minutes added based on passenger count above thresholds. */
  passengerCountPenalty: number;
  /** Minutes added if evacuationRequired = true. */
  evacuationPenalty: number;
  /** Final total (sum of all components). */
  total: number;
}

/**
 * Estimate minutes until normal operations resume.
 * Returns the scalar total. For the full breakdown use computeResolutionBreakdown().
 */
export function computeEstimatedResolutionMinutes(
  safety: SafetyAgentOutput,
  route: RouteAgentOutput,
  resources: ResourceAgentOutput,
): number {
  return computeResolutionBreakdown(safety, route, resources).total;
}

/**
 * Rule-based formula for estimating incident resolution time.
 *
 * The formula has six additive components:
 *
 * ── 1. Incident type base ────────────────────────────────────────────────────
 * Each incident type has a known minimum resolution time based on what
 * physically needs to happen before operations can resume:
 *
 *   SIGNAL_FAILURE    60 min  — engineers need to diagnose + repair signal equipment
 *   TRACK_OBSTRUCTION 45 min  — inspection, clearance, track check before movement
 *   FLOODING          90 min  — water must recede or be pumped to safe level
 *   FIRE              75 min  — fire brigade, safety inspection, ventilation
 *   POWER_FAILURE     50 min  — contact power supply unit, restore traction current
 *   SECURITY_THREAT   40 min  — police response, threat assessment, area search
 *   MEDICAL_EMERGENCY 20 min  — patient removed, area clear, trains proceed
 *   CROWD_SURGE       30 min  — crowd dispersal, platform normalisation
 *   TRAIN_DELAY        0 min  — no fixed minimum, driven entirely by delay data
 *   GENERAL           30 min  — unknown incident type, moderate default
 *
 * ── 2. Risk level adder ──────────────────────────────────────────────────────
 * Higher risk = more coordination, more resources to deploy, more checks before
 * clearing the incident. Added on top of the type base:
 *
 *   CRITICAL  +60 min
 *   HIGH      +30 min
 *   MODERATE  +10 min
 *   LOW        +0 min
 *
 * ── 3. Train delay contribution ──────────────────────────────────────────────
 * If route data shows delays, the single highest per-train delay is the
 * minimum time before that service can clear. We take max(maxSingleDelay, avgDelay)
 * to account for both worst-case and average scenarios.
 * Minimum floor of 0 (no contribution when no trains are delayed).
 *
 * ── 4. Resource gap penalty ──────────────────────────────────────────────────
 * Each missing resource type increases resolution time because work cannot
 * start until resources arrive:
 *   - With nearby station support: +10 min per gap (reinforcement can arrive)
 *   - Without any nearby support:  +25 min per gap (must wait for distant resources)
 *
 * ── 5. Passenger count penalty ───────────────────────────────────────────────
 * More passengers = harder crowd management, longer evacuation, more medical attention:
 *   > 5,000 passengers: +20 min
 *   > 2,000 passengers: +10 min
 *   > 500  passengers:  + 5 min
 *   ≤ 500  passengers:   +0 min
 *
 * ── 6. Evacuation penalty ────────────────────────────────────────────────────
 * An active evacuation order adds a fixed 25 minutes — the time needed to
 * clear the platform, account for all passengers, and declare the area safe.
 */
export function computeResolutionBreakdown(
  safety: SafetyAgentOutput,
  route: RouteAgentOutput,
  resources: ResourceAgentOutput,
): ResolutionBreakdown {
  // ── Component 1: Incident type base ─────────────────────────────────────────
  // Infer incident type from hazard codes (same logic as detectIncidentType).
  const incidentTypeBase = detectResolutionBase(safety);

  // ── Component 2: Risk level adder ───────────────────────────────────────────
  const riskLevelAdder =
    safety.riskLevel === "CRITICAL" ? 60
    : safety.riskLevel === "HIGH"   ? 30
    : safety.riskLevel === "MODERATE" ? 10
    : 0;

  // ── Component 3: Train delay contribution ────────────────────────────────────
  let trainDelayContribution = 0;
  if (route.totalDelayMinutes > 0 && route.affectedTrains.length > 0) {
    const maxDelay = route.affectedTrains.reduce(
      (m, t) => Math.max(m, t.estimatedDelay), 0,
    );
    const avgDelay = Math.ceil(route.totalDelayMinutes / Math.max(route.impactedTrainCount, 1));
    trainDelayContribution = Math.max(maxDelay, avgDelay);
  }

  // ── Component 4: Resource gap penalty ────────────────────────────────────────
  const hasNearbySupport = resources.nearbyStations.length > 0;
  const penaltyPerGap = hasNearbySupport ? 10 : 25;
  const resourceGapPenalty = resources.resourceGaps.length * penaltyPerGap;

  // ── Component 5: Passenger count penalty ─────────────────────────────────────
  const passengers = safety.affectedPassengerCount;
  const passengerCountPenalty =
    passengers > 5_000 ? 20
    : passengers > 2_000 ? 10
    : passengers > 500   ?  5
    : 0;

  // ── Component 6: Evacuation penalty ──────────────────────────────────────────
  const evacuationPenalty = safety.evacuationRequired ? 25 : 0;

  // ── Total ─────────────────────────────────────────────────────────────────────
  const total =
    incidentTypeBase +
    riskLevelAdder +
    trainDelayContribution +
    resourceGapPenalty +
    passengerCountPenalty +
    evacuationPenalty;

  return {
    incidentTypeBase,
    riskLevelAdder,
    trainDelayContribution,
    resourceGapPenalty,
    passengerCountPenalty,
    evacuationPenalty,
    total,
  };
}

/**
 * Infer a base resolution time from hazard codes.
 * Mirrors the incident type detection used by the mock action plan engine.
 * Returns minutes for the type-specific minimum resolution time.
 */
function detectResolutionBase(safety: SafetyAgentOutput): number {
  const codes = safety.hazards.map((h) => h.code.toUpperCase()).join(" ");

  if (codes.includes("SIGNAL"))                                   return 60;
  if (codes.includes("TRACK") || codes.includes("OBSTRUCTION"))  return 45;
  if (codes.includes("FLOOD") || codes.includes("WATER"))        return 90;
  if (codes.includes("FIRE")  || codes.includes("SMOKE"))        return 75;
  if (codes.includes("POWER") || codes.includes("TRACTION"))     return 50;
  if (codes.includes("SECURITY") || codes.includes("THREAT") || codes.includes("SUSPICIOUS")) return 40;
  if (codes.includes("MEDICAL") || codes.includes("INJURY"))     return 20;
  if (codes.includes("CROWD") || codes.includes("STAMPEDE"))     return 30;

  // No hazard codes — use risk level as the sole type signal
  return safety.riskLevel === "CRITICAL" ? 45
       : safety.riskLevel === "HIGH"     ? 30
       : 15;
}

// ─── 6. Priority level from agent inputs ─────────────────────────────────────

/**
 * Compute the composite priority level from all four agent outputs.
 * Uses the same formula and thresholds as PriorityEngine.evaluate() so that
 * mock responses, dashboard metadata, and the rule-based pipeline all agree.
 *
 * Formula:  score = 0.4×safetyRisk + 0.3×crowdRisk + 0.2×routeImpact + 0.1×resourceStress
 * Thresholds: ≥75 → CRITICAL | ≥50 → HIGH | ≥25 → MEDIUM | ≥0 → LOW
 *
 * Use this instead of riskLevelToPriorityLevel() anywhere the full agent
 * context is available, because safety.riskLevel alone does not capture
 * crowd surge, route disruption, or resource stress.
 */
export function computePriorityLevel(
  safety: SafetyAgentOutput,
  crowd: CrowdAgentOutput,
  route: RouteAgentOutput,
  resources: ResourceAgentOutput,
): "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" {
  const score =
    0.4 * normaliseSafetyRisk(safety) +
    0.3 * normaliseCrowdRisk(crowd) +
    0.2 * normaliseRouteImpact(route) +
    0.1 * normaliseResourceStress(resources);

  if (score >= 75) return "CRITICAL";
  if (score >= 50) return "HIGH";
  if (score >= 25) return "MEDIUM";
  return "LOW";
}

/**
 * Maps SafetyAgentOutput.riskLevel to a priority vocabulary string.
 *
 * Only use this when the full agent context is NOT available (e.g. in
 * advisory text labels). For all computed priorityLevel fields, use
 * computePriorityLevel() instead.
 *
 * Note: SafetyAgent uses "MODERATE" but PriorityEngine/Gemini use "MEDIUM".
 */
export function riskLevelToPriorityLevel(
  riskLevel: SafetyAgentOutput["riskLevel"],
): "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" {
  switch (riskLevel) {
    case "CRITICAL": return "CRITICAL";
    case "HIGH":     return "HIGH";
    case "MODERATE": return "MEDIUM";
    case "LOW":      return "LOW";
  }
}

// ─── Utility ──────────────────────────────────────────────────────────────────

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
