import {
  getPlatformsForRoute,
  getCrowdForPlatform,
  crowdToRisk,
  CROWD_STATUS_TEXT,
  type Station,
  type PlatformRoute,
} from "./station-data";
import type { CrowdRiskLevel } from "./types";

// ─── Public types ─────────────────────────────────────────────────────────────

export interface PassengerSearchInput {
  from: Station;
  to: Station;
}

export interface PlatformOption {
  platformNo: number;
  trainType: string;
  travelMins: number;
  crowdPercent: number;
  predicted15: number;
  riskLevel: CrowdRiskLevel;
  crowdStatus: string;
  waitingMins: number;
  nextTrainTime: string;
  /** Computed score — lower is better */
  score: number;
}

export interface AIRecommendation {
  bestPlatform: PlatformOption;
  reason: string;
  alternativePlatform: PlatformOption | null;
  alternativeReason: string | null;
  avoidPlatforms: { platformNo: number; reason: string }[];
  workflowSteps: { id: string; label: string; description: string }[];
}

export interface PassengerSearchResult {
  from: Station;
  to: Station;
  options: PlatformOption[];
  recommendation: AIRecommendation;
}

// ─── Scoring ──────────────────────────────────────────────────────────────────

/**
 * Weighted score — lower is better.
 *
 * Priority 1 (70%): crowd percentage — always the dominant factor.
 * Priority 2 (20%): waiting time in minutes.
 * Priority 3 (10%): travel time in minutes (normalised by ÷10 to keep scale comparable).
 *
 * No bonuses for train type — crowd is king.
 * Tie-break: if crowd difference < 10%, waiting time decides.
 * Secondary tie-break: Fast Local over Slow Local (−1 from score).
 */
function computeScore(opt: Omit<PlatformOption, "score">): number {
  const crowdScore  = opt.crowdPercent  * 0.70;
  const waitScore   = opt.waitingMins   * 0.20;
  const travelScore = (opt.travelMins   * 0.10) / 10; // normalise travel mins
  // Small tie-breaker bonuses (do NOT override crowd)
  const fastBonus   = opt.trainType === "Fast Local" ? -0.5 : 0;
  const acBonus     = opt.trainType === "AC Local"   ? -0.3 : 0;
  return crowdScore + waitScore + travelScore + fastBonus + acBonus;
}

// ─── Reason builder ───────────────────────────────────────────────────────────

function buildReason(best: PlatformOption, all: PlatformOption[]): string {
  const others = all.filter((o) => o.platformNo !== best.platformNo);

  // Is this actually the lowest-crowd platform?
  const isLowestCrowd =
    others.length === 0 ||
    others.every((o) => o.crowdPercent >= best.crowdPercent);

  const parts: string[] = [];

  if (isLowestCrowd) {
    parts.push(
      `Platform ${best.platformNo} currently has the lowest crowd (${best.crowdPercent}%) among all available options`
    );
  } else {
    parts.push(
      `Platform ${best.platformNo} offers the best balance of crowd (${best.crowdPercent}%) and waiting time`
    );
  }

  parts.push(
    `The next train arrives in ${best.waitingMins} minute${best.waitingMins !== 1 ? "s" : ""}`
  );

  if (best.trainType === "Fast Local") {
    parts.push("This is a Fast Local — shorter travel time");
  } else if (best.trainType === "AC Local") {
    parts.push("This is an AC Local — most comfortable option available");
  }

  // Compare crowd correctly: diff = max-crowd-among-others MINUS best crowd
  if (others.length > 0) {
    const maxOtherCrowd = Math.max(...others.map((o) => o.crowdPercent));
    const diff = maxOtherCrowd - best.crowdPercent;
    if (diff >= 10) {
      parts.push(
        `${diff}% less crowded than the busiest alternative (Platform ${
          others.find((o) => o.crowdPercent === maxOtherCrowd)!.platformNo
        } at ${maxOtherCrowd}%)`
      );
    }
  }

  parts.push(
    "This platform provides the best boarding comfort and lowest congestion"
  );

  return parts.join(". ") + ".";
}

function buildAlternativeReason(
  alt: PlatformOption,
  best: PlatformOption
): string {
  const crowdDiff  = alt.crowdPercent - best.crowdPercent;
  const travelDiff = alt.travelMins   - best.travelMins;
  const parts: string[] = [];

  if (alt.trainType !== best.trainType) {
    parts.push(`${alt.trainType} service`);
  }
  if (crowdDiff !== 0) {
    parts.push(
      `crowd: ${alt.crowdPercent}% (${crowdDiff > 0 ? "+" : ""}${crowdDiff}% vs recommended)`
    );
  }
  if (travelDiff !== 0) {
    parts.push(
      `travel time: ${travelDiff > 0 ? "+" : ""}${travelDiff} min`
    );
  }

  return (
    `Second-best option if Platform ${best.platformNo} is unavailable. ` +
    (parts.length > 0 ? parts.join(", ") + "." : "")
  );
}

// ─── Main service ─────────────────────────────────────────────────────────────

export function searchPassengerRoute(
  input: PassengerSearchInput
): PassengerSearchResult {
  const { from, to } = input;

  // All platforms serving this route from the config
  const matchingRoutes: PlatformRoute[] = getPlatformsForRoute(from, to);

  // Build options with deterministic crowd data + computed score
  const options: PlatformOption[] = matchingRoutes.map((route) => {
    const destIdx    = route.destinations.indexOf(to);
    const travelMins = route.travelMins[destIdx] ?? 60;
    const crowd      = getCrowdForPlatform(from, route.platformNo);

    const base: Omit<PlatformOption, "score"> = {
      platformNo:    route.platformNo,
      trainType:     route.trainType,
      travelMins,
      crowdPercent:  crowd.crowdPercent,
      predicted15:   crowd.predicted15,
      riskLevel:     crowd.riskLevel,
      crowdStatus:   CROWD_STATUS_TEXT[crowd.riskLevel],
      waitingMins:   crowd.waitingMins,
      nextTrainTime: crowd.nextTrainTime,
    };

    return { ...base, score: computeScore(base) };
  });

  // Sort ascending by score — lowest score = best platform
  const sorted = [...options].sort((a, b) => a.score - b.score);

  const best   = sorted[0];
  const second = sorted[1] ?? null;

  // Platforms to avoid: CRITICAL crowd or predicted to hit CRITICAL in 15 min
  const avoidPlatforms = options
    .filter(
      (o) =>
        o.platformNo !== best?.platformNo &&
        (o.riskLevel === "CRITICAL" ||
          crowdToRisk(o.predicted15) === "CRITICAL")
    )
    .map((o) => ({
      platformNo: o.platformNo,
      reason: `${o.crowdPercent}% crowd — predicted ${o.predicted15}% in 15 min`,
    }));

  const recommendation: AIRecommendation = {
    bestPlatform: best,
    reason: best
      ? buildReason(best, options)
      : "No platforms available for this route.",
    alternativePlatform:
      second && second.platformNo !== best?.platformNo ? second : null,
    alternativeReason:
      second && second.platformNo !== best?.platformNo
        ? buildAlternativeReason(second, best)
        : null,
    avoidPlatforms,
    workflowSteps: [
      {
        id: "observe",
        label: "Observe",
        description: "Read live crowd data for all platforms",
      },
      {
        id: "analyze",
        label: "Analyze",
        description: "Filter platforms serving your destination",
      },
      {
        id: "predict",
        label: "Predict",
        description: "Estimate crowd in next 10–15 minutes",
      },
      {
        id: "decide",
        label: "Decide",
        description: "Score & rank: crowd 70% · wait 20% · travel 10%",
      },
      {
        id: "recommend",
        label: "Recommend",
        description: "Present best route to passenger",
      },
    ],
  };

  return { from, to, options, recommendation };
}
