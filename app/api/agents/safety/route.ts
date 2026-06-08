import { type NextRequest } from "next/server";
import { safetyInputSchema } from "@/agents/safety/schemas";
import { assessIncident } from "@/agents/safety/service";
import type { SafetyApiResponse } from "@/agents/safety/types";

export async function POST(request: NextRequest): Promise<Response> {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      const response: SafetyApiResponse = {
        success: false,
        error: { code: "INVALID_JSON", message: "Request body must be valid JSON" },
      };
      return Response.json(response, { status: 400 });
    }

    const inputValidation = safetyInputSchema.safeParse(body);
    if (!inputValidation.success) {
      const response: SafetyApiResponse = {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: inputValidation.error.errors
            .map((e) => `${e.path.join(".")}: ${e.message}`)
            .join("; "),
        },
      };
      return Response.json(response, { status: 400 });
    }

    const { incident, image } = inputValidation.data;

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      const response: SafetyApiResponse = {
        success: false,
        error: { code: "CONFIG_ERROR", message: "OpenAI API key is not configured" },
      };
      return Response.json(response, { status: 500 });
    }

    const result = await assessIncident(incident, apiKey, {
      imageBase64: image,
    });

    if (!result.success || result.data === undefined) {
      const response: SafetyApiResponse = {
        success: false,
        error: { code: "ASSESSMENT_FAILED", message: "Incident assessment failed" },
      };
      return Response.json(response, { status: 500 });
    }

    const response: SafetyApiResponse = {
      success: true,
      data: result.data,
    };

    return Response.json(response, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal server error";
    const response: SafetyApiResponse = {
      success: false,
      error: { code: "INTERNAL_ERROR", message },
    };
    return Response.json(response, { status: 500 });
  }
}
