import { NextRequest, NextResponse } from "next/server";
import { assessSafetyIncident, SafetyAgentError, RATE_LIMIT_CONFIG, CACHE_CONFIG, AGENT_NAME, MAX_INCIDENT_LENGTH } from "@/agents/safety";
import type { Language } from "@/agents/safety";

const ipRequestCounts = new Map<string, { count: number; resetAt: number }>();
const responseCache = new Map<string, { data: any; expiresAt: number }>();

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return "127.0.0.1";
}

function checkRateLimit(ip: string): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  const entry = ipRequestCounts.get(ip);

  if (!entry || now > entry.resetAt) {
    ipRequestCounts.set(ip, {
      count: 1,
      resetAt: now + RATE_LIMIT_CONFIG.WINDOW_MS,
    });
    return {
      allowed: true,
      remaining: RATE_LIMIT_CONFIG.MAX_REQUESTS - 1,
      resetAt: now + RATE_LIMIT_CONFIG.WINDOW_MS,
    };
  }

  if (entry.count >= RATE_LIMIT_CONFIG.MAX_REQUESTS) {
    return { allowed: false, remaining: 0, resetAt: entry.resetAt };
  }

  entry.count++;
  return {
    allowed: true,
    remaining: RATE_LIMIT_CONFIG.MAX_REQUESTS - entry.count,
    resetAt: entry.resetAt,
  };
}

function getFromCache(key: string): any | null {
  const cached = responseCache.get(key);
  if (!cached) return null;
  if (Date.now() > cached.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return cached.data;
}

function setCache(key: string, data: any): void {
  responseCache.set(key, {
    data,
    expiresAt: Date.now() + CACHE_CONFIG.TTL_MS,
  });
}

export async function POST(request: NextRequest) {
  const startTime = performance.now();
  const requestId = `req-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
  const ip = getClientIp(request);

  const rateLimit = checkRateLimit(ip);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        success: false,
        error: { code: "RATE_LIMITED", message: "Too many requests. Please wait before trying again." },
      },
      {
        status: 429,
        headers: {
          "X-Request-Id": requestId,
          "X-RateLimit-Remaining": "0",
          "Retry-After": String(Math.ceil((rateLimit.resetAt - Date.now()) / 1000)),
        },
      }
    );
  }

  try {
    const body = await request.json();
    const { incident, image, language = "en" } = body;

    if (!incident || typeof incident !== "string" || incident.trim().length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "INVALID_INPUT", message: "Incident description is required" },
        },
        { status: 400 }
      );
    }

    if (incident.length > MAX_INCIDENT_LENGTH) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "INVALID_INPUT", message: `Incident description must not exceed ${MAX_INCIDENT_LENGTH} characters` },
        },
        { status: 400 }
      );
    }

    if (language && !["en", "hi", "mr"].includes(language)) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "INVALID_INPUT", message: "Language must be one of: en, hi, mr" },
        },
        { status: 400 }
      );
    }

    const cacheKey = `safety:${incident.trim().toLowerCase().substring(0, 200)}:${language}${image ? `:img:${image.slice(0, 40)}` : ""}`;
    const cached = getFromCache(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          "X-Request-Id": requestId,
          "X-Cache": "HIT",
          "X-RateLimit-Remaining": String(rateLimit.remaining),
        },
      });
    }

    const result = await assessSafetyIncident({
      incident: incident.trim(),
      image: image || undefined,
      language: language as Language,
    });

    const latencyMs = Math.round(performance.now() - startTime);
    console.log(
      `[${AGENT_NAME}] ${requestId} | status=${result.success ? "ok" : "fail"} | ` +
      `latency=${latencyMs}ms | lang=${language} | ` +
      `tokens=${result.executionInfo?.tokenUsage.total ?? "?"} | ` +
      `attempts=${result.executionInfo?.attemptCount ?? "?"}`
    );

    const responseBody = {
      success: result.success,
      data: result.success ? result.data : undefined,
      error: !result.success
        ? {
            code: result.validationErrors?.[0]?.includes("API key")
              ? "CONFIG_ERROR"
              : "ASSESSMENT_FAILED",
            message: result.validationErrors?.[0] ?? "Assessment failed",
          }
        : undefined,
      executionInfo: result.executionInfo,
      ruleOverridesApplied: result.ruleOverridesApplied,
    };

    if (result.success) {
      setCache(cacheKey, responseBody);
    }

    const statusCode = result.success ? 200 : 422;

    return NextResponse.json(responseBody, {
      status: statusCode,
      headers: {
        "X-Request-Id": requestId,
        "X-Latency-Ms": String(latencyMs),
        "X-Cache": "MISS",
        "X-RateLimit-Remaining": String(rateLimit.remaining),
      },
    });
  } catch (err) {
    const latencyMs = Math.round(performance.now() - startTime);
    const message = err instanceof Error ? err.message : "Internal server error";
    console.error(`[${AGENT_NAME}] ${requestId} error: ${message}`);

    return NextResponse.json(
      {
        success: false,
        error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred while processing the request" },
      },
      {
        status: 500,
        headers: {
          "X-Request-Id": requestId,
          "X-Latency-Ms": String(latencyMs),
        },
      }
    );
  }
}

export async function OPTIONS() {
  return NextResponse.json(
    {},
    {
      headers: {
        "Allow": "POST, OPTIONS",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      },
    }
  );
}
