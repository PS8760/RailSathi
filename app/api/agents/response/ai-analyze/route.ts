/**
 * Next.js route: POST /api/agents/response/ai-analyze
 *
 * Accepts the same ResponseAgentRequestSchema payload used by the updated
 * project and returns { passengerView, authorityView, isMockResponse }.
 * Runs GroqService directly (no NestJS backend needed).
 */
import { type NextRequest } from "next/server";
import { GroqService } from "@/agents/response/gemini/groq.service";

export async function POST(request: NextRequest): Promise<Response> {
  let body: any;
  try { body = await request.json(); }
  catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }

  try {
    const apiKey = process.env.GROQ_API_KEY ?? "";
    const configProxy = { groqApiKey: apiKey } as any;
    const svc = new GroqService(configProxy);
    const analysis = await svc.analyzeIncident(body);
    return Response.json({
      data: {
        passengerView:  analysis.passengerView,
        authorityView:  analysis.authorityView,
        isMockResponse: analysis.isMockResponse ?? false,
        generatedAt:    new Date().toISOString(),
        model:          "groq",
        latencyMs:      0,
      },
    }, { status: 200 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Analysis failed";
    return Response.json({ error: msg }, { status: 500 });
  }
}
