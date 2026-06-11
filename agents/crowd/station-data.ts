import type { CrowdRiskLevel } from "./types";

// ─── Train types ──────────────────────────────────────────────────────────────

export type TrainType = "Slow Local" | "Fast Local" | "AC Local" | "Express";

// ─── Core types ───────────────────────────────────────────────────────────────

export interface PlatformRoute {
  platformNo: number;
  destinations: string[];
  trainType: TrainType;
  /** travel time in minutes per destination (index-matched with destinations[]) */
  travelMins: number[];
}

export interface StationConfig {
  name: string;
  platforms: PlatformRoute[];
}

// ─── Master station→platform→destination config ───────────────────────────────
// Add a new entry here to support additional source stations — no UI changes needed.

export const STATION_CONFIG: StationConfig[] = [
  // ── Thane ─────────────────────────────────────────────────────────────────
  {
    name: "Thane",
    platforms: [
      { platformNo: 1,  destinations: ["CSMT"],                                          trainType: "Slow Local", travelMins: [60] },
      { platformNo: 2,  destinations: ["Kalyan", "Karjat", "Khopoli", "Asangaon", "Titwala"], trainType: "Slow Local", travelMins: [25, 70, 85, 95, 40] },
      { platformNo: 3,  destinations: ["Kalyan", "Karjat"],                              trainType: "Slow Local", travelMins: [25, 70] },
      { platformNo: 4,  destinations: ["CSMT"],                                          trainType: "Slow Local", travelMins: [60] },
      { platformNo: 5,  destinations: ["Kalyan", "Karjat", "Khopoli", "Asangaon", "Titwala"], trainType: "Fast Local", travelMins: [20, 60, 75, 85, 35] },
      { platformNo: 6,  destinations: ["CSMT"],                                          trainType: "Fast Local", travelMins: [45] },
      { platformNo: 7,  destinations: ["CSMT"],                                          trainType: "AC Local",   travelMins: [45] },
      { platformNo: 8,  destinations: ["Nashik", "Pune"],                                trainType: "Express",    travelMins: [180, 240] },
      { platformNo: 9,  destinations: ["Vashi"],                                         trainType: "Slow Local", travelMins: [30] },
      { platformNo: 10, destinations: ["Nerul", "Panvel"],                               trainType: "Slow Local", travelMins: [40, 55] },
    ],
  },

  // ── Kalyan ────────────────────────────────────────────────────────────────
  {
    name: "Kalyan",
    platforms: [
      { platformNo: 1, destinations: ["CSMT"],    trainType: "Slow Local", travelMins: [90] },
      { platformNo: 2, destinations: ["Thane"],   trainType: "Slow Local", travelMins: [25] },
      { platformNo: 3, destinations: ["Karjat"],  trainType: "Slow Local", travelMins: [45] },
      { platformNo: 4, destinations: ["Khopoli"], trainType: "Slow Local", travelMins: [60] },
      { platformNo: 5, destinations: ["Titwala"], trainType: "Slow Local", travelMins: [15] },
      { platformNo: 6, destinations: ["CSMT"],    trainType: "Fast Local", travelMins: [75] },
      { platformNo: 7, destinations: ["Thane"],   trainType: "Fast Local", travelMins: [20] },
      { platformNo: 8, destinations: ["Khopoli"], trainType: "Fast Local", travelMins: [50] },
    ],
  },

  // ── Panvel ────────────────────────────────────────────────────────────────
  {
    name: "Panvel",
    platforms: [
      { platformNo: 1,  destinations: ["CSMT"],     trainType: "Slow Local", travelMins: [80] },
      { platformNo: 2,  destinations: ["Goregaon"], trainType: "Slow Local", travelMins: [55] },
      { platformNo: 3,  destinations: ["Nerul"],    trainType: "Slow Local", travelMins: [15] },
      { platformNo: 4,  destinations: ["Juinagar"], trainType: "Slow Local", travelMins: [20] },
      { platformNo: 5,  destinations: ["Thane"],    trainType: "Slow Local", travelMins: [55] },
      { platformNo: 6,  destinations: ["CSMT"],     trainType: "Fast Local", travelMins: [65] },
      { platformNo: 7,  destinations: ["Goregaon"], trainType: "Fast Local", travelMins: [45] },
      { platformNo: 8,  destinations: ["Juinagar"], trainType: "Fast Local", travelMins: [15] },
      { platformNo: 9,  destinations: ["Thane"],    trainType: "Fast Local", travelMins: [45] },
      { platformNo: 10, destinations: ["Thane"],    trainType: "Slow Local", travelMins: [55] },
    ],
  },

  // ── Karjat ────────────────────────────────────────────────────────────────
  {
    name: "Karjat",
    platforms: [
      { platformNo: 1, destinations: ["Kalyan"], trainType: "Slow Local", travelMins: [45] },
      { platformNo: 2, destinations: ["Thane"],  trainType: "Slow Local", travelMins: [70] },
      { platformNo: 3, destinations: ["CSMT"],   trainType: "Slow Local", travelMins: [130] },
      { platformNo: 4, destinations: ["Parel"],  trainType: "Slow Local", travelMins: [120] },
      { platformNo: 5, destinations: ["Kalyan"], trainType: "Fast Local", travelMins: [38] },
      { platformNo: 6, destinations: ["Thane"],  trainType: "Fast Local", travelMins: [60] },
    ],
  },

  // ── Dombivli ──────────────────────────────────────────────────────────────
  {
    name: "Dombivli",
    platforms: [
      { platformNo: 1, destinations: ["CSMT"],    trainType: "Slow Local", travelMins: [65] },
      { platformNo: 2, destinations: ["Thane"],   trainType: "Slow Local", travelMins: [12] },
      { platformNo: 3, destinations: ["Karjat"],  trainType: "Slow Local", travelMins: [55] },
      { platformNo: 4, destinations: ["Khopoli"], trainType: "Slow Local", travelMins: [72] },
      { platformNo: 5, destinations: ["Titwala"], trainType: "Slow Local", travelMins: [28] },
      { platformNo: 6, destinations: ["CSMT"],    trainType: "Fast Local", travelMins: [52] },
      { platformNo: 7, destinations: ["Thane"],   trainType: "Fast Local", travelMins: [10] },
      { platformNo: 8, destinations: ["Khopoli"], trainType: "Fast Local", travelMins: [62] },
    ],
  },

  // ── Diva ──────────────────────────────────────────────────────────────────
  {
    name: "Diva",
    platforms: [
      { platformNo: 1, destinations: ["CSMT"],    trainType: "Slow Local", travelMins: [70] },
      { platformNo: 2, destinations: ["Thane"],   trainType: "Slow Local", travelMins: [8] },
      { platformNo: 3, destinations: ["Karjat"],  trainType: "Slow Local", travelMins: [60] },
      { platformNo: 4, destinations: ["Khopoli"], trainType: "Slow Local", travelMins: [78] },
      { platformNo: 5, destinations: ["Titwala"], trainType: "Slow Local", travelMins: [32] },
      { platformNo: 6, destinations: ["CSMT"],    trainType: "Fast Local", travelMins: [57] },
      { platformNo: 7, destinations: ["Thane"],   trainType: "Fast Local", travelMins: [6] },
      { platformNo: 8, destinations: ["Khopoli"], trainType: "Fast Local", travelMins: [68] },
    ],
  },

  // ── Thakurli ──────────────────────────────────────────────────────────────
  {
    name: "Thakurli",
    platforms: [
      { platformNo: 1, destinations: ["CSMT"],    trainType: "Slow Local", travelMins: [68] },
      { platformNo: 2, destinations: ["Thane"],   trainType: "Slow Local", travelMins: [10] },
      { platformNo: 3, destinations: ["Karjat"],  trainType: "Slow Local", travelMins: [57] },
      { platformNo: 4, destinations: ["Khopoli"], trainType: "Slow Local", travelMins: [74] },
      { platformNo: 5, destinations: ["Titwala"], trainType: "Slow Local", travelMins: [30] },
      { platformNo: 6, destinations: ["CSMT"],    trainType: "Fast Local", travelMins: [55] },
      { platformNo: 7, destinations: ["Thane"],   trainType: "Fast Local", travelMins: [8] },
      { platformNo: 8, destinations: ["Khopoli"], trainType: "Fast Local", travelMins: [64] },
    ],
  },

  // ── Dadar ─────────────────────────────────────────────────────────────────
  {
    name: "Dadar",
    platforms: [
      { platformNo: 1, destinations: ["CSMT"],    trainType: "Slow Local", travelMins: [12] },
      { platformNo: 2, destinations: ["Andheri"], trainType: "Slow Local", travelMins: [20] },
      { platformNo: 3, destinations: ["Karjat"],  trainType: "Slow Local", travelMins: [100] },
      { platformNo: 4, destinations: ["Khopoli"], trainType: "Slow Local", travelMins: [115] },
      { platformNo: 5, destinations: ["Titwala"], trainType: "Slow Local", travelMins: [70] },
      { platformNo: 6, destinations: ["CSMT"],    trainType: "Fast Local", travelMins: [10] },
      { platformNo: 7, destinations: ["Andheri"], trainType: "Fast Local", travelMins: [15] },
      { platformNo: 8, destinations: ["Khopoli"], trainType: "Fast Local", travelMins: [100] },
    ],
  },
];

// ─── Derived lookups ──────────────────────────────────────────────────────────

/** All source station names */
export const STATIONS = STATION_CONFIG.map((s) => s.name);
export type Station = string;

/** Given a source station name, return sorted unique destination names */
export function getDestinations(fromStation: string): string[] {
  const cfg = STATION_CONFIG.find((s) => s.name === fromStation);
  if (!cfg) return [];
  const dests = new Set<string>();
  cfg.platforms.forEach((p) => p.destinations.forEach((d) => dests.add(d)));
  return [...dests].sort();
}

/** Given source + destination, return the matching platform routes */
export function getPlatformsForRoute(
  fromStation: string,
  toStation: string
): PlatformRoute[] {
  const cfg = STATION_CONFIG.find((s) => s.name === fromStation);
  if (!cfg) return [];
  return cfg.platforms.filter((p) => p.destinations.includes(toStation));
}

// ─── Live crowd data ──────────────────────────────────────────────────────────

export interface LivePlatformCrowd {
  platformNo: number;
  crowdPercent: number;
  riskLevel: CrowdRiskLevel;
  waitingMins: number;
  nextTrainTime: string;
  predicted15: number;
}

/**
 * Deterministic seeded crowd values for a given station + platform combo.
 * Same inputs always return the same output.
 * Uses LCG-style pseudo-random so each station+platform combination
 * produces a unique but stable crowd snapshot.
 */
function seeded(seed: number, min: number, max: number): number {
  const s = Math.abs(Math.sin(seed) * 99991);
  return Math.round(min + (s - Math.floor(s)) * (max - min));
}

function stationSeed(station: string): number {
  return station.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
}

export function getCrowdForPlatform(
  station: string,
  platformNo: number
): LivePlatformCrowd {
  const base = stationSeed(station) + platformNo * 137;
  const crowdPercent = seeded(base,      8,  98);
  const waitingMins  = seeded(base + 1,  1,  14);
  const predicted15  = Math.min(100, crowdPercent + seeded(base + 2, -5, 15));

  // Build a realistic next-train time offset from a base hour
  const baseHour = 12;
  const totalMins = baseHour * 60 + seeded(base + 3, 0, 59);
  const hh = Math.floor(totalMins / 60) % 24;
  const mm = totalMins % 60;
  const ampm = hh >= 12 ? "PM" : "AM";
  const displayH = hh % 12 === 0 ? 12 : hh % 12;
  const nextTrainTime = `${displayH}:${mm.toString().padStart(2, "0")} ${ampm}`;

  return {
    platformNo,
    crowdPercent,
    riskLevel: crowdToRisk(crowdPercent),
    waitingMins,
    nextTrainTime,
    predicted15,
  };
}

/** Returns crowd data for all platforms of a station */
export function getLiveCrowdData(station = "Thane"): LivePlatformCrowd[] {
  const cfg = STATION_CONFIG.find((s) => s.name === station);
  if (!cfg) return [];
  return cfg.platforms.map((p) => getCrowdForPlatform(station, p.platformNo));
}

export function crowdToRisk(pct: number): CrowdRiskLevel {
  if (pct <= 40) return "LOW";
  if (pct <= 70) return "MODERATE";
  if (pct <= 90) return "HIGH";
  return "CRITICAL";
}

export const CROWD_STATUS_TEXT: Record<CrowdRiskLevel, string> = {
  LOW:      "Low",
  MODERATE: "Moderate",
  HIGH:     "High",
  CRITICAL: "Very Crowded",
};
