import { Injectable } from "@nestjs/common";

// ─── Public input / output types ─────────────────────────────────────────────

/**
 * Normalised 0–100 risk signals produced by each specialist agent.
 * Callers are responsible for mapping raw agent data to this scale.
 */
export interface PriorityEngineInput {
  /** Safety Agent composite risk score  (0–100) */
  safetyRisk: number;
  /** Crowd Agent composite risk score   (0–100) */
  crowdRisk: number;
  /** Route Agent impact score           (0–100) */
  routeImpact: number;
  /** Resource Agent stress score        (0–100) */
  resourceStress: number;
}

/** Human-readable label returned alongside the numeric score. */
export type PriorityLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface PriorityEngineResult {
  /** Weighted composite score in [0, 100], rounded to 2 decimal places. */
  score: number;
  /** Categorical label derived from score thresholds. */
  level: PriorityLevel;
  /** Weighted contribution of each dimension to the final score. */
  breakdown: {
    safetyContribution: number;
    crowdContribution: number;
    routeContribution: number;
    resourceContribution: number;
  };
  /** One-line human-readable explanation. */
  rationale: string;
}

// ─── Threshold configuration ──────────────────────────────────────────────────

/**
 * Defines the minimum score (inclusive) required to reach a given level.
 * Evaluated from highest to lowest.
 */
interface ThresholdConfig {
  level: PriorityLevel;
  minScore: number;
}

const DEFAULT_THRESHOLDS: readonly ThresholdConfig[] = [
  { level: "CRITICAL", minScore: 75 },
  { level: "HIGH",     minScore: 50 },
  { level: "MEDIUM",   minScore: 25 },
  { level: "LOW",      minScore: 0  },
] as const;

// ─── Weight configuration ─────────────────────────────────────────────────────

const WEIGHTS = {
  safety:   0.4,
  crowd:    0.3,
  route:    0.2,
  resource: 0.1,
} as const;

// Sanity-check at module load: weights must sum to 1.0 (±floating-point epsilon)
const WEIGHT_SUM = WEIGHTS.safety + WEIGHTS.crowd + WEIGHTS.route + WEIGHTS.resource;
if (Math.abs(WEIGHT_SUM - 1) > 1e-9) {
  throw new Error(`PriorityEngine: weights must sum to 1.0, got ${WEIGHT_SUM}`);
}

// ─── Engine ───────────────────────────────────────────────────────────────────

@Injectable()
export class PriorityEngine {
  /**
   * Compute a weighted priority score and classify it into a PriorityLevel.
   *
   * Formula:
   *   score = 0.4 × safetyRisk
   *         + 0.3 × crowdRisk
   *         + 0.2 × routeImpact
   *         + 0.1 × resourceStress
   *
   * Thresholds:
   *   [75 – 100] → CRITICAL
   *   [50 –  74] → HIGH
   *   [25 –  49] → MEDIUM
   *   [ 0 –  24] → LOW
   */
  evaluate(input: PriorityEngineInput): PriorityEngineResult {
    this.validateInput(input);

    const safetyContribution   = round2(WEIGHTS.safety   * input.safetyRisk);
    const crowdContribution    = round2(WEIGHTS.crowd    * input.crowdRisk);
    const routeContribution    = round2(WEIGHTS.route    * input.routeImpact);
    const resourceContribution = round2(WEIGHTS.resource * input.resourceStress);

    const score = round2(
      safetyContribution +
      crowdContribution  +
      routeContribution  +
      resourceContribution,
    );

    const level    = this.classify(score);
    const rationale = this.buildRationale(input, score, level, {
      safetyContribution,
      crowdContribution,
      routeContribution,
      resourceContribution,
    });

    return {
      score,
      level,
      breakdown: {
        safetyContribution,
        crowdContribution,
        routeContribution,
        resourceContribution,
      },
      rationale,
    };
  }

  // ─── Classification ──────────────────────────────────────────────────────────

  /**
   * Map a numeric score to a PriorityLevel using the threshold table.
   * Thresholds are evaluated from highest to lowest so the first match wins.
   */
  private classify(score: number): PriorityLevel {
    for (const threshold of DEFAULT_THRESHOLDS) {
      if (score >= threshold.minScore) {
        return threshold.level;
      }
    }
    // Unreachable — LOW has minScore 0 and score is always ≥ 0 after clamping
    return "LOW";
  }

  // ─── Rationale ───────────────────────────────────────────────────────────────

  private buildRationale(
    input: PriorityEngineInput,
    score: number,
    level: PriorityLevel,
    breakdown: PriorityEngineResult["breakdown"],
  ): string {
    const dominant = this.dominantDimension(breakdown);
    return (
      `Priority ${level} (score ${score}/100). ` +
      `Weighted contributions — ` +
      `Safety: ${breakdown.safetyContribution} (raw ${input.safetyRisk}), ` +
      `Crowd: ${breakdown.crowdContribution} (raw ${input.crowdRisk}), ` +
      `Route: ${breakdown.routeContribution} (raw ${input.routeImpact}), ` +
      `Resources: ${breakdown.resourceContribution} (raw ${input.resourceStress}). ` +
      `Dominant factor: ${dominant}.`
    );
  }

  private dominantDimension(
    breakdown: PriorityEngineResult["breakdown"],
  ): string {
    const entries: [string, number][] = [
      ["Safety",    breakdown.safetyContribution],
      ["Crowd",     breakdown.crowdContribution],
      ["Route",     breakdown.routeContribution],
      ["Resources", breakdown.resourceContribution],
    ];
    return entries.reduce((max, cur) => (cur[1] > max[1] ? cur : max))[0];
  }

  // ─── Input validation ────────────────────────────────────────────────────────

  private validateInput(input: PriorityEngineInput): void {
    const fields: Array<[keyof PriorityEngineInput, number]> = [
      ["safetyRisk",     input.safetyRisk],
      ["crowdRisk",      input.crowdRisk],
      ["routeImpact",    input.routeImpact],
      ["resourceStress", input.resourceStress],
    ];

    for (const [field, value] of fields) {
      if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new TypeError(`PriorityEngine: "${field}" must be a finite number, got ${value}`);
      }
      if (value < 0 || value > 100) {
        throw new RangeError(
          `PriorityEngine: "${field}" must be in [0, 100], got ${value}`,
        );
      }
    }
  }
}

// ─── Helper ───────────────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
