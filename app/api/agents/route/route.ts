import { type NextRequest } from "next/server";
import { spawn } from "child_process";
import path from "path";
import { z } from "zod";

// ── Input schema ─────────────────────────────────────────────────────────────

const platformSchema = z.object({
  id:         z.string(),
  crowd:      z.number().int().min(0),
  capacity:   z.number().int().min(1),
  status:     z.enum(["open", "maintenance", "closed"]),
  length_m:   z.number().int().min(0),
  type:       z.enum(["main", "suburban", "goods"]),
});

const trainSchema = z.object({
  id:                 z.string(),
  type:               z.enum(["express", "suburban", "goods"]),
  length_m:           z.number().int().min(0),
  passengers:         z.number().int().min(0),
  arrival_eta_min:    z.number().int().min(0),
  status:             z.enum(["scheduled", "delayed", "at_platform", "departed"]).optional(),
  assigned_platform:  z.string().nullable().optional(),
});

const crowdPlatformDataSchema = z.object({
  people_count: z.number().int().min(0),
  capacity:     z.number().int().min(1),
  density:      z.number().min(0),
  level:        z.enum(["LOW", "MODERATE", "HIGH", "CRITICAL", "UNAVAILABLE"]),
  status:       z.string(),
});

const routeInputSchema = z.object({
  station_id:  z.string().min(1),
  platforms:   z.array(platformSchema).min(1),
  connectors:  z.record(z.string(), z.array(z.string())),
  trains:      z.array(trainSchema),
  // Optional Crowd Agent output — passed when the frontend runs Crowd Agent first
  crowd_data:  z.record(z.string(), crowdPlatformDataSchema).optional(),
});

export type RouteAgentRequest = z.infer<typeof routeInputSchema>;

// ── Response types ────────────────────────────────────────────────────────────

export interface RouteAgentApiResponse {
  success: boolean;
  data?: {
    station_id: string;
    assignments: {
      train_id: string;
      platform_id: string;
      score: number;
      reasons: string[];
      is_fallback: boolean;
      confidence: number;
      recommendation_reasons: string[];
    }[];
    congestion_alerts: {
      platform_id: string;
      density: number;
      level: "WARNING" | "CRITICAL";
      crowd: number;
      capacity: number;
      message: string;
    }[];
    path_recommendations: {
      from_platform: string;
      to_platform: string;
      path: string[];
      max_density_on_path: number;
      hops: number;
    }[];
    unassigned_trains: string[];
    summary: string;
    rule_overrides: string[];
    errors: string[];
  };
  error?: { code: string; message: string };
}

// ── Python runner ─────────────────────────────────────────────────────────────

const AGENT_SCRIPT = path.join(
  process.cwd(),
  "agents", "route", "route_agent_api.py"
);

function runPythonAgent(inputJson: string): Promise<string> {
  return new Promise((resolve, reject) => {
    // Try python3 first, fall back to python
    const pythonCmd = process.platform === "win32" ? "python" : "python3";
    const proc = spawn(pythonCmd, [AGENT_SCRIPT], {
      env: { ...process.env },
    });

    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (chunk: Buffer) => { stdout += chunk.toString(); });
    proc.stderr.on("data", (chunk: Buffer) => { stderr += chunk.toString(); });
    proc.stdin.write(inputJson);
    proc.stdin.end();

    proc.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(`Python agent exited with code ${code}: ${stderr}`));
      } else {
        resolve(stdout);
      }
    });

    proc.on("error", (err) => {
      reject(new Error(`Failed to start Python process: ${err.message}`));
    });
  });
}

// ── Route handler ─────────────────────────────────────────────────────────────

export async function POST(request: NextRequest): Promise<Response> {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      const res: RouteAgentApiResponse = {
        success: false,
        error: { code: "INVALID_JSON", message: "Request body must be valid JSON" },
      };
      return Response.json(res, { status: 400 });
    }

    const validation = routeInputSchema.safeParse(body);
    if (!validation.success) {
      const res: RouteAgentApiResponse = {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: validation.error.errors
            .map((e) => `${e.path.join(".")}: ${e.message}`)
            .join("; "),
        },
      };
      return Response.json(res, { status: 400 });
    }

    const rawOutput = await runPythonAgent(JSON.stringify(validation.data));
    const parsed = JSON.parse(rawOutput);

    const res: RouteAgentApiResponse = { success: true, data: parsed };
    return Response.json(res, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal server error";
    const res: RouteAgentApiResponse = {
      success: false,
      error: { code: "AGENT_ERROR", message },
    };
    return Response.json(res, { status: 500 });
  }
}
