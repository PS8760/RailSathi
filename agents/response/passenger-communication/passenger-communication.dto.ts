import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { z } from "zod";

// ─── Shared enum values ───────────────────────────────────────────────────────

const INCIDENT_CATEGORIES = [
  "DELAY",
  "SIGNAL_FAILURE",
  "DERAILMENT",
  "WEATHER",
  "OTHER",
  "FLOOD",
  "FIRE",
  "SECURITY_THREAT",
  "MEDICAL_EMERGENCY",
  "STAMPEDE",
  "POWER_FAILURE",
  "TRACK_OBSTRUCTION",
] as const;

const AVAILABLE_SUPPORT_TYPES = [
  "STAFF_ON_PLATFORM",
  "MEDICAL_TEAM_PRESENT",
  "SECURITY_DEPLOYED",
  "HELPDESK_OPEN",
  "ALTERNATE_ROUTE_AVAILABLE",
  "BUS_REPLACEMENT_RUNNING",
  "EMERGENCY_SERVICES_ONSITE",
] as const;

// ─── Zod schema ───────────────────────────────────────────────────────────────

export const passengerCommunicationSchema = z.object({
  incidentType: z.enum(INCIDENT_CATEGORIES, {
    errorMap: () => ({
      message: `incidentType must be one of: ${INCIDENT_CATEGORIES.join(", ")}`,
    }),
  }),

  location: z
    .string({ required_error: "location is required" })
    .min(2, "location must be at least 2 characters")
    .max(120, "location must be 120 characters or fewer"),

  expectedDelayMinutes: z
    .number({ invalid_type_error: "expectedDelayMinutes must be a number or null" })
    .int("expectedDelayMinutes must be a whole number")
    .min(0, "expectedDelayMinutes must be 0 or greater")
    .nullable()
    .default(null),

  availableSupport: z
    .array(
      z.enum(AVAILABLE_SUPPORT_TYPES, {
        errorMap: () => ({
          message: `Each support type must be one of: ${AVAILABLE_SUPPORT_TYPES.join(", ")}`,
        }),
      }),
    )
    .default([]),
});

export type PassengerCommunicationSchema = z.infer<typeof passengerCommunicationSchema>;

// ─── DTO class (Swagger) ──────────────────────────────────────────────────────

export class PassengerCommunicationDto {
  @ApiProperty({
    enum: INCIDENT_CATEGORIES,
    example: "FLOOD",
    description: "Type of incident — determines which message template is used.",
  })
  incidentType!: string;

  @ApiProperty({
    example: "Mumbai Central – Platform 3",
    maxLength: 120,
    description:
      "Station or platform name as it should appear in the broadcast message.",
  })
  location!: string;

  @ApiPropertyOptional({
    type: Number,
    example: 45,
    nullable: true,
    description:
      "Expected delay in minutes. Pass null or omit for incidents where " +
      "delay is not applicable (e.g. FIRE, SECURITY_THREAT).",
  })
  expectedDelayMinutes?: number | null;

  @ApiPropertyOptional({
    enum: AVAILABLE_SUPPORT_TYPES,
    isArray: true,
    example: ["STAFF_ON_PLATFORM", "BUS_REPLACEMENT_RUNNING"],
    description:
      "Support currently available at the station. " +
      "Included as a reassuring note at the end of the message.",
  })
  availableSupport?: string[];
}
