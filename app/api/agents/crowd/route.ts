import { type NextRequest } from "next/server";
import { spawn } from "child_process";
import path from "path";
import { z } from "zod";

// ── Input schema ─────────────────────────────────────────────────────────────

const crowdPlatformSchema = z.object({
  id:           z.string(),
  people_count: z.number().int().min(0),
  capacity:     z.number().int().min(1),
  status:       z.enum(["open", "maintenance", "closed"]),
});

const crowdInputSchema = z.object({
  station_id: z.string().min(1),
  platforms:  z.array(crowdPlatformSchema).min(1),
});

export type CrowdAgentRequest = z.infer<typeof crowdInputSchema>;

// ── Response types ────────────────────────────────────────────────────────────

export interface CrowdAgentApiResponse {
  success: boolean;
  data?: {
    station_id: string;
    summary: string;
    platforms: Record<
      string,
      {
        people_count: number;
        capacity: number;
        density: number;
        level: "LOW" | "MODERATE" | "HIGH" | "CRITICAL" | "UNAVAILABLE";
        status: string;
      }
    >;
    errors: string[];
  };
  error?: { code: string; message: string };
}

// ── Python runner ─────────────────────────────────────────────────────────────

const AGENT_SCRIPT = path.join(
  process.cwd(),
  "agents", "crowd", "crowd_agent_api.py"
);

function runPythonAgent(inputJson: string): Promise<string> {
  return new Promise((resolve, reject) => {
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
      const res: CrowdAgentApiResponse = {
        success: false,
        error: { code: "INVALID_JSON", message: "Request body must be valid JSON" },
      };
      return Response.json(res, { status: 400 });
    }

    const validation = crowdInputSchema.safeParse(body);
    if (!validation.success) {
      const res: CrowdAgentApiResponse = {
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

    const res: CrowdAgentApiResponse = { success: true, data: parsed };
    return Response.json(res, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal server error";
    const res: CrowdAgentApiResponse = {
      success: false,
      error: { code: "AGENT_ERROR", message },
    };
    return Response.json(res, { status: 500 });
  }
}
