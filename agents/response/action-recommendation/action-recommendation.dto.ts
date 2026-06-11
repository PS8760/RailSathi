import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { z } from "zod";
import type { ResourceType } from "../types/agent-outputs.types";

// ─── Zod schema ───────────────────────────────────────────────────────────────

const PRIORITY_LEVELS = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;

const INCIDENT_CATEGORIES = [
  // Prisma IncidentType values
  "DELAY",
  "SIGNAL_FAILURE",
  "DERAILMENT",
  "WEATHER",
  "OTHER",
  // Extended
  "FLOOD",
  "FIRE",
  "SECURITY_THREAT",
  "MEDICAL_EMERGENCY",
  "STAMPEDE",
  "POWER_FAILURE",
  "TRACK_OBSTRUCTION",
] as const;

const RESOURCE_TYPES = [
  "SECURITY_PERSONNEL",
  "MEDICAL_TEAM",
  "MAINTENANCE_CREW",
  "CROWD_MANAGEMENT",
  "EMERGENCY_SERVICES",
  "ANNOUNCEMENT_SYSTEM",
] as const;

const availableResourcesSchema = z
  .record(z.enum(RESOURCE_TYPES), z.number().int().min(0))
  .optional()
  .default({});

export const actionRecommendationSchema = z.object({
  priorityLevel: z.enum(PRIORITY_LEVELS, {
    errorMap: () => ({
      message: `priorityLevel must be one of: ${PRIORITY_LEVELS.join(", ")}`,
    }),
  }),

  incidentType: z.enum(INCIDENT_CATEGORIES, {
    errorMap: () => ({
      message: `incidentType must be one of: ${INCIDENT_CATEGORIES.join(", ")}`,
    }),
  }),

  crowdScore: z
    .number({ invalid_type_error: "crowdScore must be a number" })
    .min(0, "crowdScore must be ≥ 0")
    .max(100, "crowdScore must be ≤ 100"),

  availableResources: availableResourcesSchema,
});

export type ActionRecommendationSchema = z.infer<typeof actionRecommendationSchema>;

// ─── DTO class (Swagger) ──────────────────────────────────────────────────────

export class ActionRecommendationDto {
  @ApiProperty({
    enum: PRIORITY_LEVELS,
    example: "HIGH",
    description: "Priority level from the Priority Engine.",
  })
  priorityLevel!: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

  @ApiProperty({
    enum: INCIDENT_CATEGORIES,
    example: "DERAILMENT",
    description: "Type of incident being handled.",
  })
  incidentType!: string;

  @ApiProperty({
    minimum: 0,
    maximum: 100,
    example: 72,
    description: "Normalised 0–100 crowd risk score from the Crowd Agent.",
  })
  crowdScore!: number;

  @ApiPropertyOptional({
    type: "object",
    example: {
      SECURITY_PERSONNEL: 4,
      MEDICAL_TEAM: 2,
      MAINTENANCE_CREW: 3,
      CROWD_MANAGEMENT: 5,
      EMERGENCY_SERVICES: 1,
      ANNOUNCEMENT_SYSTEM: 1,
    },
    description:
      "Available (free, not yet deployed) units per resource type. " +
      "Omit a type or set to 0 to indicate the resource is unavailable.",
  })
  availableResources?: Partial<Record<ResourceType, number>>;
}
