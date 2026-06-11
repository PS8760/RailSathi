import { z } from "zod";

export const configSchema = z.object({
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
  REDIS_HOST: z.string().default("127.0.0.1"),
  REDIS_PORT: z.string().default("6379"),
  CACHE_TTL: z.string().default("300"),
  RATE_LIMIT_TTL: z.string().default("60"),
  RATE_LIMIT_MAX: z.string().default("45"),
  COOKIE_SECRET: z.string().default("railsathi-cookie-secret"),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  /** Gemini API key — optional so the app starts without it; GeminiService warns on boot. */
  GEMINI_API_KEY: z.string().optional(),
});
