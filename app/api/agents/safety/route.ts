/**
 * app/api/agents/safety/route.ts
 *
 * Thin Next.js proxy → Python FastAPI safety agent.
 *
 * The Python service runs at SAFETY_AGENT_URL (default: http://localhost:8001).
 * This route validates the incoming request, forwards it, and passes the
 * response back to the browser unchanged — including all X-* timing headers.
 *
 * If the Python service is unreachable, the route returns a clear 503 with
 * instructions so the developer knows exactly what to start.
 */

import { NextRequest, NextResponse } from "next/server";

const MAX_INCIDENT_LENGTH = 10000;

// ─────────────────────────────────────────────
// Config
// ─────────────────────────────────────────────

const PYTHON_AGENT_URL =
  (process.env.SAFETY_AGENT_URL ?? "http://localhost:8001").replace(/\/$/, "");

const PROXY_TIMEOUT_MS = 60_000; // 60 s — covers the full 4-pass LLM pipeline

// ─────────────────────────────────────────────
// POST /api/agents/safety
// ─────────────────────────────────────────────

export async function POST(request: NextRequest): Promise<NextResponse> {
  const requestId = `req-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;

  // ── 1. Parse & validate the incoming body ──
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: { code: "INVALID_JSON", message: "Request body must be valid JSON" } },
      { status: 400, headers: { "X-Request-Id": requestId } }
    );
  }

  const { incident, image, language = "en", modality = "text", modalityExtras = {}, currentTime } = body;

  // Basic field validation (keeps Python service from getting garbage)
  if (!incident || typeof incident !== "string" || !incident.trim()) {
    return NextResponse.json(
      { success: false, error: { code: "INVALID_INPUT", message: "Incident description is required" } },
      { status: 400, headers: { "X-Request-Id": requestId } }
    );
  }

  if ((incident as string).length > MAX_INCIDENT_LENGTH) {
    return NextResponse.json(
      { success: false, error: { code: "INVALID_INPUT", message: `Incident must not exceed ${MAX_INCIDENT_LENGTH} characters` } },
      { status: 400, headers: { "X-Request-Id": requestId } }
    );
  }

  if (!["en", "hi", "mr"].includes(language as string)) {
    return NextResponse.json(
      { success: false, error: { code: "INVALID_INPUT", message: "Language must be one of: en, hi, mr" } },
      { status: 400, headers: { "X-Request-Id": requestId } }
    );
  }

  if (!["text", "image", "audio", "video"].includes(modality as string)) {
    return NextResponse.json(
      { success: false, error: { code: "INVALID_INPUT", message: "Modality must be one of: text, image, audio, video" } },
      { status: 400, headers: { "X-Request-Id": requestId } }
    );
  }

  // ── 2. Forward to Python service ──
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PROXY_TIMEOUT_MS);

  const upstreamUrl = `${PYTHON_AGENT_URL}/assess`;

  try {
    const upstream = await fetch(upstreamUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Request-Id": requestId,
      },
      body: JSON.stringify({
        incident: (incident as string).trim(),
        image: image ?? null,
        language,
        modality,
        modalityExtras,
        currentTime: currentTime ?? new Date().toISOString(),
      }),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    const data = await upstream.json();

    // Forward relevant headers from Python service back to browser
    const headers: Record<string, string> = {
      "X-Request-Id": requestId,
      "X-Agent-Backend": "python",
    };
    for (const h of ["X-Cache", "X-Latency-Ms", "X-RateLimit-Remaining",
                      "X-Agent-Version", "X-Reasoning-Ms", "X-Synthesis-Ms"]) {
      const val = upstream.headers.get(h);
      if (val) headers[h] = val;
    }

    // Detect Groq rate-limit errors and expose in response
    if (!data.success && data.error?.message?.toLowerCase().includes("rate limit")) {
      data.error.code = "RATE_LIMITED";
    }

    return NextResponse.json(data, {
      status: 200,
      headers,
    });

  } catch (err) {
    clearTimeout(timeout);

    const isTimeout = (err instanceof Error && err.name === "AbortError");
    const isConnectionRefused =
      err instanceof Error && (
        err.message.includes("ECONNREFUSED") ||
        err.message.includes("fetch failed") ||
        err.message.includes("Failed to fetch")
      );

    if (isTimeout) {
      console.error(`[Safety Proxy] ${requestId} timed out after ${PROXY_TIMEOUT_MS}ms`);
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "TIMEOUT",
            message: "Safety agent took too long to respond. Please try again.",
          },
        },
        { status: 504, headers: { "X-Request-Id": requestId } }
      );
    }

    if (isConnectionRefused) {
      console.error(`[Safety Proxy] ${requestId} cannot reach Python agent at ${upstreamUrl}`);
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "AGENT_UNAVAILABLE",
            message:
              "Safety agent is offline. Start it with: " +
              "cd railsathi/agents/safety && uvicorn main:app --port 8001 --reload",
          },
        },
        { status: 503, headers: { "X-Request-Id": requestId, "X-Agent-Backend": "python" } }
      );
    }

    const message = err instanceof Error ? err.message : "Unknown proxy error";
    console.error(`[Safety Proxy] ${requestId} unexpected error: ${message}`);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred" } },
      { status: 500, headers: { "X-Request-Id": requestId } }
    );
  }
}

export async function OPTIONS(): Promise<NextResponse> {
  return NextResponse.json(
    {},
    {
      headers: {
        Allow: "POST, OPTIONS",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      },
    }
  );
}
