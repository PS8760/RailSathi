import { z } from "zod";

export const INCIDENT_TYPES = [
  "DELAY", "SIGNAL_FAILURE", "DERAILMENT", "WEATHER", "FIRE",
  "MEDICAL_EMERGENCY", "OVERCROWDING", "SECURITY_THREAT", "OTHER",
] as const;

export type IncidentTypeValue = (typeof INCIDENT_TYPES)[number];

export const submitReportSchema = z.object({
  incidentType: z.enum(INCIDENT_TYPES),
  location:     z.string().min(1).max(200),
  trainNumber:  z.string().optional(),
  delayMinutes: z.number().int().min(0).max(720).optional(),
  description:  z.string().max(1000).optional(),
});

export type SubmitReportDto = z.infer<typeof submitReportSchema>;
