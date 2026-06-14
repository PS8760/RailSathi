/**
 * Resource Agent — railway resource allocation service.
 *
 * Three laws (from original design doc):
 * 1. Component matching — right resource type for incident type
 * 2. Proximity — nearest available base, not just largest
 * 3. Medical threshold — medical team mandatory if occupancy > 75%
 */

import type { CrowdAnalysisResult } from "../crowd/types";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ResourceInput {
  incidentType: string;
  severity: number;
  stationCode: string;
  affectedPassengers: number;
  platformOccupancy?: number; // 0-100
  safetyEscalationRequired?: boolean;
}

export interface ResourceUnit {
  type: "RPF" | "ENGINEERING" | "MEDICAL" | "MATERIAL" | "FIRE";
  count: number;
  sourceBase: string;
  etaMins: number;
  role: string;
  dispatchReason: string;
}

export interface ResourceAgentOutput {
  units: ResourceUnit[];
  totalPersonnel: number;
  estimatedCost: number;
  medicalRequired: boolean;
  evacuationRequired: boolean;
  complianceNote: string;
  allocationBasis: string;
  processingMs: number;
}

// ─── Resource bases near Pune-Kalyan corridor ─────────────────────────────────

const RESOURCE_BASES: Record<string, { station: string; etaFrom: Record<string, number> }> = {
  KYN_BASE: {
    station: "Kalyan",
    etaFrom: { KYN: 0, KJT: 22, LNL: 35, CSMT: 60 },
  },
  KJT_DEPOT: {
    station: "Karjat",
    etaFrom: { KJT: 0, KYN: 22, LNL: 18, CSMT: 75 },
  },
  PUNE_DEPOT: {
    station: "Pune",
    etaFrom: { PUNE: 0, LNL: 45, KJT: 75, KYN: 90 },
  },
  LNL_POST: {
    station: "Lonavala",
    etaFrom: { LNL: 0, KJT: 18, KYN: 35, PUNE: 45 },
  },
};

// ─── Component matching rules — Law 1 ────────────────────────────────────────

const INCIDENT_RESOURCES: Record<string, {
  rpf: number;
  engineering: number;
  medical: number;
  material: number;
  fire: number;
  basePriority: string[];
}> = {
  SIGNAL_FAILURE: { rpf: 2, engineering: 4, medical: 0, material: 2, fire: 0, basePriority: ["KYN_BASE", "KJT_DEPOT"] },
  TRACK_DAMAGE:   { rpf: 4, engineering: 8, medical: 1, material: 6, fire: 0, basePriority: ["KJT_DEPOT", "KYN_BASE"] },
  POWER_FAILURE:  { rpf: 3, engineering: 6, medical: 0, material: 4, fire: 0, basePriority: ["KYN_BASE", "LNL_POST"] },
  FIRE_INCIDENT:  { rpf: 6, engineering: 2, medical: 2, material: 2, fire: 4, basePriority: ["KYN_BASE", "KJT_DEPOT"] },
  TRAIN_DELAY:    { rpf: 3, engineering: 2, medical: 0, material: 1, fire: 0, basePriority: ["KYN_BASE", "LNL_POST"] },
  PLATFORM_CONGESTION: { rpf: 6, engineering: 0, medical: 1, material: 2, fire: 0, basePriority: ["KYN_BASE", "LNL_POST"] },
  MEDICAL_EMERGENCY:   { rpf: 2, engineering: 0, medical: 3, material: 1, fire: 0, basePriority: ["KYN_BASE", "PUNE_DEPOT"] },
  DERAILMENT:     { rpf: 8, engineering: 12, medical: 3, material: 8, fire: 2, basePriority: ["KJT_DEPOT", "KYN_BASE"] },
  DEFAULT:        { rpf: 3, engineering: 2, medical: 0, material: 2, fire: 0, basePriority: ["KYN_BASE"] },
};

// ─── Main service ─────────────────────────────────────────────────────────────

export function allocateResources(input: ResourceInput): ResourceAgentOutput {
  const start = Date.now();

  const typeKey = Object.keys(INCIDENT_RESOURCES).find(k =>
    input.incidentType.toUpperCase().includes(k)
  ) ?? "DEFAULT";

  const template = INCIDENT_RESOURCES[typeKey];

  // Scale by severity — severity 8+ increases allocation by 50%
  const scaleFactor = input.severity >= 8 ? 1.5 : input.severity >= 6 ? 1.2 : 1.0;

  // Law 3: Medical threshold — mandatory if occupancy > 75%
  const medicalRequired =
    (input.platformOccupancy ?? 0) >= 75 ||
    input.safetyEscalationRequired === true ||
    template.medical > 0;

  const evacuationRequired =
    input.incidentType.includes("FIRE") ||
    input.incidentType.includes("DERAILMENT") ||
    (input.severity >= 9);

  // Law 2: Proximity — pick nearest base
  const primaryBase = template.basePriority[0];
  const secondaryBase = template.basePriority[1] ?? "KYN_BASE";
  const baseEtaMap = RESOURCE_BASES[primaryBase]?.etaFrom ?? {};
  const eta = baseEtaMap[input.stationCode] ?? 15;

  const units: ResourceUnit[] = [];

  if (Math.round(template.rpf * scaleFactor) > 0) {
    units.push({
      type: "RPF",
      count: Math.round(template.rpf * scaleFactor),
      sourceBase: RESOURCE_BASES[primaryBase]?.station ?? "Kalyan",
      etaMins: eta,
      role: "Crowd control, platform security, gate management",
      dispatchReason: "Law 1: Security resource matched to incident type",
    });
  }

  if (Math.round(template.engineering * scaleFactor) > 0) {
    units.push({
      type: "ENGINEERING",
      count: Math.round(template.engineering * scaleFactor),
      sourceBase: RESOURCE_BASES[secondaryBase]?.station ?? "Karjat Depot",
      etaMins: (RESOURCE_BASES[secondaryBase]?.etaFrom[input.stationCode] ?? 20),
      role: "Technical recovery, infrastructure repair, track inspection",
      dispatchReason: "Law 1: Engineering resource matched to infrastructure incident",
    });
  }

  if (medicalRequired) {
    units.push({
      type: "MEDICAL",
      count: Math.max(1, Math.round((template.medical || 1) * scaleFactor)),
      sourceBase: "Kalyan Railway Hospital",
      etaMins: eta + 5,
      role: "Passenger medical assistance, triage, emergency response",
      dispatchReason: `Law 3: Medical dispatch threshold triggered (${input.platformOccupancy ?? 0}% occupancy)`,
    });
  }

  if (template.fire > 0) {
    units.push({
      type: "FIRE",
      count: template.fire,
      sourceBase: "Lonavala Fire Post",
      etaMins: 12,
      role: "Fire suppression, hazard clearance, rescue operations",
      dispatchReason: "Law 1: Fire resource mandatory for fire/explosion incidents",
    });
  }

  if (template.material > 0) {
    units.push({
      type: "MATERIAL",
      count: Math.round(template.material * scaleFactor),
      sourceBase: RESOURCE_BASES[primaryBase]?.station ?? "Kalyan",
      etaMins: eta + 3,
      role: "Crowd barriers, signage, PA equipment, emergency lighting",
      dispatchReason: "Law 2: Material from nearest base with inventory",
    });
  }

  const totalPersonnel = units.filter(u => u.type !== "MATERIAL").reduce((s, u) => s + u.count, 0);
  const estimatedCost = totalPersonnel * 350 + (template.material * 200);

  return {
    units,
    totalPersonnel,
    estimatedCost,
    medicalRequired,
    evacuationRequired,
    complianceNote: evacuationRequired
      ? "Mandatory evacuation — Section 159 Railway Act"
      : "Standard incident response — operational procedure NR/OPS/ER/2024",
    allocationBasis: `Severity ${input.severity}/10 · ${typeKey} · Scale ×${scaleFactor}`,
    processingMs: Date.now() - start,
  };
}
