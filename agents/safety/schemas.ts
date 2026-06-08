import { z } from "zod";
import { INCIDENT_TYPES, RISK_CATEGORIES, IMPACTS, URGENCY_LEVELS } from "./types";

export const incidentTypeSchema = z.enum(INCIDENT_TYPES);

export const riskCategorySchema = z.enum(RISK_CATEGORIES);

export const impactSchema = z.enum(IMPACTS);

export const urgencyLevelSchema = z.enum(URGENCY_LEVELS);

export const safetyReportSchema = z.object({
  incidentType: incidentTypeSchema,
  severity: z.number().int().min(1).max(10),
  riskCategory: riskCategorySchema,
  impact: impactSchema,
  urgency: urgencyLevelSchema,
  confidence: z.number().min(0).max(1),
  escalationRequired: z.boolean(),
  requiresHumanReview: z.boolean(),
});

export const safetyInputSchema = z.object({
  incident: z.string().min(1, "Incident description is required").max(10000),
  image: z.string().optional(),
});

export const safetyApiResponseSchema = z.object({
  success: z.literal(true),
  data: safetyReportSchema,
});

export type SafetyReportValidated = z.infer<typeof safetyReportSchema>;
export type SafetyInputValidated = z.infer<typeof safetyInputSchema>;

export function validateSafetyReport(
  input: unknown
): { success: true; data: SafetyReportValidated } | { success: false; error: z.ZodError } {
  const result = safetyReportSchema.safeParse(input);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return { success: false, error: result.error };
}

export function validateSafetyInput(
  input: unknown
): { success: true; data: SafetyInputValidated } | { success: false; error: z.ZodError } {
  const result = safetyInputSchema.safeParse(input);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return { success: false, error: result.error };
}
