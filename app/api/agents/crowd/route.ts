import { type NextRequest } from "next/server";
import { crowdInputSchema, passengerSearchSchema } from "@/agents/crowd/schemas";
import { analyzeCrowd, DEMO_CROWD_DATA } from "@/agents/crowd";
import { searchPassengerRoute } from "@/agents/crowd/passenger-service";
import { getLiveCrowdData } from "@/agents/crowd/station-data";
import type { CrowdApiResponse } from "@/agents/crowd/types";

export async function POST(request: NextRequest): Promise<Response> {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { success: false, error: { code: "INVALID_JSON", message: "Request body must be valid JSON" } },
        { status: 400 }
      );
    }

    // Detect request type by presence of "from"/"to" (passenger search) vs "platform"/"capacity" (platform analysis)
    const b = body as Record<string, unknown>;

    if ("from" in b || "to" in b) {
      // ── Passenger route search ──────────────────────────────────────────
      const validation = passengerSearchSchema.safeParse(body);
      if (!validation.success) {
        return Response.json(
          {
            success: false,
            error: {
              code: "VALIDATION_ERROR",
              message: validation.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join("; "),
            },
          },
          { status: 400 }
        );
      }

      const result = searchPassengerRoute(validation.data as { from: any; to: any });
      return Response.json({ success: true, data: result, type: "passenger" }, { status: 200 });
    }

    // ── Platform crowd analysis ─────────────────────────────────────────
    const validation = crowdInputSchema.safeParse(body);
    if (!validation.success) {
      return Response.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: validation.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join("; "),
          },
        },
        { status: 400 }
      );
    }

    const result = analyzeCrowd(validation.data);
    const response: CrowdApiResponse = { success: true, data: result };
    return Response.json(response, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal server error";
    return Response.json({ success: false, error: { code: "INTERNAL_ERROR", message } }, { status: 500 });
  }
}

/** GET — returns all live platform crowd data + demo analysis */
export async function GET(): Promise<Response> {
  try {
    const crowdData = getLiveCrowdData();
    const demo = analyzeCrowd(DEMO_CROWD_DATA);
    return Response.json({ success: true, crowdData, demo }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal server error";
    return Response.json({ success: false, error: { code: "INTERNAL_ERROR", message } }, { status: 500 });
  }
}
