import { z } from "zod";
import { INCIDENT_TYPES, RISK_CATEGORIES, IMPACTS, URGENCY_LEVELS, LANGUAGES } from "./types";

export const incidentTypeSchema = z.enum(INCIDENT_TYPES);

export const riskCategorySchema = z.enum(RISK_CATEGORIES);

export const impactSchema = z.enum(IMPACTS);

export const urgencyLevelSchema = z.enum(URGENCY_LEVELS);

export const languageSchema = z.enum(LANGUAGES).default("en");

const alertChannelSchema = z.object({
  role: z.string().min(1, "Alert channel role is required"),
  reason: z.string().min(1, "Alert reason must explain why this role is needed"),
  priority: z.enum(["IMMEDIATE", "HIGH", "NORMAL"]),
});

const narrativeAnalysisSchema = z.string()
  .min(10, "Narrative analysis must be at least 10 characters of substantive expert assessment")
  .max(2000, "Narrative analysis must not exceed 2000 characters");

const locationDetailsSchema = z.string();

export const safetyReportSchema = z.object({
  incidentType: incidentTypeSchema,
  severity: z.number().int().min(1).max(10),
  riskCategory: riskCategorySchema,
  impact: impactSchema,
  urgency: urgencyLevelSchema,
  confidence: z.number().min(0).max(1),
  escalationRequired: z.boolean(),
  requiresHumanReview: z.boolean(),
  narrativeAnalysis: narrativeAnalysisSchema,
  affectedPassengers: z.number().int().min(0, "Affected passengers must be 0 or more"),
  locationDetails: locationDetailsSchema,
  alertChannels: z.array(alertChannelSchema),
  specificActions: z.array(z.string().min(1)),
});

export const safetyInputSchema = z.object({
  incident: z.string().min(1, "Incident description is required").max(10000),
  image: z.string().optional(),
  language: languageSchema,
});

export const safetyApiResponseSchema = z.object({
  success: z.literal(true),
  data: safetyReportSchema,
});

export type SafetyReportValidated = z.infer<typeof safetyReportSchema>;
export type SafetyInputValidated = z.infer<typeof safetyInputSchema>;
export type LanguageValidated = z.infer<typeof languageSchema>;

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
