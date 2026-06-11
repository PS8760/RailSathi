import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { z } from "zod";

// ─── Re-usable sub-schemas ────────────────────────────────────────────────────

const isoDateString = z.string().datetime({ message: "Must be an ISO-8601 datetime string" });

// Safety
const safetyHazardSchema = z.object({
  code: z.string().min(1),
  description: z.string().min(1),
  confidence: z.number().min(0).max(1),
});

const safetyAgentOutputSchema = z.object({
  incidentId: z.string().uuid(),
  riskLevel: z.enum(["LOW", "MODERATE", "HIGH", "CRITICAL"]),
  hazards: z.array(safetyHazardSchema),
  evacuationRequired: z.boolean(),
  affectedPassengerCount: z.number().int().min(0),
  assessedAt: isoDateString,
});

// Crowd
const platformCrowdStatusSchema = z.object({
  platformId: z.string().min(1),
  platformName: z.string().min(1),
  occupancyPercent: z.number().min(0).max(100),
  densityLevel: z.enum(["SPARSE", "NORMAL", "DENSE", "OVERCROWDED"]),
  flowRate: z.enum(["SMOOTH", "SLOW", "BLOCKED"]),
});

const crowdAgentOutputSchema = z.object({
  incidentId: z.string().uuid(),
  platforms: z.array(platformCrowdStatusSchema),
  stationDensityLevel: z.enum(["SPARSE", "NORMAL", "DENSE", "OVERCROWDED"]),
  totalPassengersOnsite: z.number().int().min(0),
  bottleneckPlatformIds: z.array(z.string()),
  assessedAt: isoDateString,
});

// Route
const affectedTrainSchema = z.object({
  trainNumber: z.string().min(1),
  scheduledDeparture: isoDateString,
  estimatedDelay: z.number().int().min(0),
  impact: z.enum(["NONE", "MINOR_DELAY", "MAJOR_DELAY", "CANCELLED", "REROUTED"]),
  alternativeRouteAvailable: z.boolean(),
});

const routeAgentOutputSchema = z.object({
  incidentId: z.string().uuid(),
  affectedTrains: z.array(affectedTrainSchema),
  suggestedReroute: z.string().nullable(),
  impactedTrainCount: z.number().int().min(0),
  totalDelayMinutes: z.number().int().min(0),
  assessedAt: isoDateString,
});

// Resource
const availableResourceSchema = z.object({
  resourceType: z.enum([
    "SECURITY_PERSONNEL",
    "MEDICAL_TEAM",
    "MAINTENANCE_CREW",
    "CROWD_MANAGEMENT",
    "EMERGENCY_SERVICES",
    "ANNOUNCEMENT_SYSTEM",
  ]),
  availableUnits: z.number().int().min(0),
  deployedUnits: z.number().int().min(0),
  responseTimeMinutes: z.number().int().min(0),
});

const resourceAgentOutputSchema = z.object({
  incidentId: z.string().uuid(),
  availableResources: z.array(availableResourceSchema),
  resourceGaps: z.array(
    z.enum([
      "SECURITY_PERSONNEL",
      "MEDICAL_TEAM",
      "MAINTENANCE_CREW",
      "CROWD_MANAGEMENT",
      "EMERGENCY_SERVICES",
      "ANNOUNCEMENT_SYSTEM",
    ])
  ),
  nearbyStations: z.array(z.string()),
  assessedAt: isoDateString,
});

// ─── Top-level request schema ─────────────────────────────────────────────────

export const responseAgentRequestSchema = z.object({
  incidentId: z.string().uuid(),
  safety: safetyAgentOutputSchema,
  crowd: crowdAgentOutputSchema,
  route: routeAgentOutputSchema,
  resources: resourceAgentOutputSchema,
});

export type ResponseAgentRequestSchema = z.infer<typeof responseAgentRequestSchema>;

// ─── DTO class (for Swagger documentation) ───────────────────────────────────

class SafetyHazardDto {
  @ApiProperty({ example: "TRACK_OBSTRUCTION" })
  code!: string;

  @ApiProperty({ example: "Debris detected on Track 3" })
  description!: string;

  @ApiProperty({ example: 0.92, minimum: 0, maximum: 1 })
  confidence!: number;
}

class SafetyAgentOutputDto {
  @ApiProperty({ example: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568" })
  incidentId!: string;

  @ApiProperty({ enum: ["LOW", "MODERATE", "HIGH", "CRITICAL"], example: "HIGH" })
  riskLevel!: string;

  @ApiProperty({ type: [SafetyHazardDto] })
  hazards!: SafetyHazardDto[];

  @ApiProperty({ example: false })
  evacuationRequired!: boolean;

  @ApiProperty({ example: 1200 })
  affectedPassengerCount!: number;

  @ApiProperty({ example: "2025-06-08T09:41:00.000Z" })
  assessedAt!: string;
}

class PlatformCrowdStatusDto {
  @ApiProperty({ example: "P3" })
  platformId!: string;

  @ApiProperty({ example: "Platform 3" })
  platformName!: string;

  @ApiProperty({ example: 92, minimum: 0, maximum: 100 })
  occupancyPercent!: number;

  @ApiProperty({ enum: ["SPARSE", "NORMAL", "DENSE", "OVERCROWDED"], example: "OVERCROWDED" })
  densityLevel!: string;

  @ApiProperty({ enum: ["SMOOTH", "SLOW", "BLOCKED"], example: "SLOW" })
  flowRate!: string;
}

class CrowdAgentOutputDto {
  @ApiProperty({ example: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568" })
  incidentId!: string;

  @ApiProperty({ type: [PlatformCrowdStatusDto] })
  platforms!: PlatformCrowdStatusDto[];

  @ApiProperty({ enum: ["SPARSE", "NORMAL", "DENSE", "OVERCROWDED"], example: "DENSE" })
  stationDensityLevel!: string;

  @ApiProperty({ example: 8500 })
  totalPassengersOnsite!: number;

  @ApiProperty({ example: ["P3", "P5"] })
  bottleneckPlatformIds!: string[];

  @ApiProperty({ example: "2025-06-08T09:41:00.000Z" })
  assessedAt!: string;
}

class AffectedTrainDto {
  @ApiProperty({ example: "12951" })
  trainNumber!: string;

  @ApiProperty({ example: "2025-06-08T10:15:00.000Z" })
  scheduledDeparture!: string;

  @ApiProperty({ example: 90 })
  estimatedDelay!: number;

  @ApiProperty({ enum: ["NONE", "MINOR_DELAY", "MAJOR_DELAY", "CANCELLED", "REROUTED"], example: "MAJOR_DELAY" })
  impact!: string;

  @ApiProperty({ example: true })
  alternativeRouteAvailable!: boolean;
}

class RouteAgentOutputDto {
  @ApiProperty({ example: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568" })
  incidentId!: string;

  @ApiProperty({ type: [AffectedTrainDto] })
  affectedTrains!: AffectedTrainDto[];

  @ApiPropertyOptional({ example: "Divert via Platform 5 using Loop Line" })
  suggestedReroute!: string | null;

  @ApiProperty({ example: 3 })
  impactedTrainCount!: number;

  @ApiProperty({ example: 270 })
  totalDelayMinutes!: number;

  @ApiProperty({ example: "2025-06-08T09:41:00.000Z" })
  assessedAt!: string;
}

class AvailableResourceDto {
  @ApiProperty({
    enum: [
      "SECURITY_PERSONNEL",
      "MEDICAL_TEAM",
      "MAINTENANCE_CREW",
      "CROWD_MANAGEMENT",
      "EMERGENCY_SERVICES",
      "ANNOUNCEMENT_SYSTEM",
    ],
    example: "SECURITY_PERSONNEL",
  })
  resourceType!: string;

  @ApiProperty({ example: 12 })
  availableUnits!: number;

  @ApiProperty({ example: 4 })
  deployedUnits!: number;

  @ApiProperty({ example: 5 })
  responseTimeMinutes!: number;
}

class ResourceAgentOutputDto {
  @ApiProperty({ example: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568" })
  incidentId!: string;

  @ApiProperty({ type: [AvailableResourceDto] })
  availableResources!: AvailableResourceDto[];

  @ApiProperty({ example: ["MEDICAL_TEAM"] })
  resourceGaps!: string[];

  @ApiProperty({ example: ["Dadar", "Bandra"] })
  nearbyStations!: string[];

  @ApiProperty({ example: "2025-06-08T09:41:00.000Z" })
  assessedAt!: string;
}

export class ResponseAgentRequestDto {
  @ApiProperty({ example: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568" })
  incidentId!: string;

  @ApiProperty({ type: SafetyAgentOutputDto })
  safety!: SafetyAgentOutputDto;

  @ApiProperty({ type: CrowdAgentOutputDto })
  crowd!: CrowdAgentOutputDto;

  @ApiProperty({ type: RouteAgentOutputDto })
  route!: RouteAgentOutputDto;

  @ApiProperty({ type: ResourceAgentOutputDto })
  resources!: ResourceAgentOutputDto;
}
