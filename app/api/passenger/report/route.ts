import { type NextRequest } from "next/server";
import { GroqService } from "@/agents/response/gemini/groq.service";
import { addReport } from "../store";

export async function POST(request: NextRequest): Promise<Response> {
  let body: any;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }

  const { incidentType, location, trainNumber, trainName, coachNumber, delayMinutes, description, reporterName, reporterEmail, aiAnalysis } = body;
  if (!incidentType || !location) {
    return Response.json({ error: "incidentType and location are required" }, { status: 400 });
  }

  const now = new Date().toISOString();
  const incidentId = crypto.randomUUID();
  const isOvercrowded = incidentType === "OVERCROWDING";
  const evacuationRequired = incidentType === "DERAILMENT" || incidentType === "FIRE";
  const effectiveDelay = incidentType === "DELAY" ? (delayMinutes ?? 30) : 0;
  const riskLevel = evacuationRequired ? "CRITICAL" : ["SECURITY_THREAT", "MEDICAL_EMERGENCY", "SIGNAL_FAILURE"].includes(incidentType) ? "HIGH" : "MODERATE";

  const payload = {
    incidentId,
    safety: {
      incidentId, riskLevel,
      hazards: [{ code: isOvercrowded ? "CROWD_SURGE" : incidentType, description: description ?? `${incidentType} at ${location}`, confidence: 0.90 }],
      evacuationRequired, affectedPassengerCount: isOvercrowded ? 3000 : 500, assessedAt: now,
    },
    crowd: {
      incidentId,
      platforms: [
        { platformId: "P1", platformName: "Platform 1", occupancyPercent: isOvercrowded ? 98 : 65, densityLevel: isOvercrowded ? "OVERCROWDED" : "DENSE", flowRate: isOvercrowded ? "BLOCKED" : "SLOW" },
        { platformId: "P2", platformName: "Platform 2", occupancyPercent: isOvercrowded ? 85 : 45, densityLevel: isOvercrowded ? "OVERCROWDED" : "NORMAL", flowRate: isOvercrowded ? "SLOW" : "SMOOTH" },
      ],
      stationDensityLevel: isOvercrowded ? "OVERCROWDED" : "DENSE",
      totalPassengersOnsite: isOvercrowded ? 5000 : 2000,
      bottleneckPlatformIds: isOvercrowded ? ["P1", "P3"] : [],
      assessedAt: now,
    },
    route: {
      incidentId,
      affectedTrains: trainNumber ? [{ trainNumber, scheduledDeparture: now, estimatedDelay: effectiveDelay, impact: evacuationRequired ? "CANCELLED" : effectiveDelay > 0 ? "MAJOR_DELAY" : "NONE", alternativeRouteAvailable: !evacuationRequired }] : [],
      suggestedReroute: null,
      impactedTrainCount: trainNumber ? 1 : 0,
      totalDelayMinutes: effectiveDelay,
      assessedAt: now,
    },
    resources: {
      incidentId,
      availableResources: [
        { resourceType: "SECURITY_PERSONNEL", availableUnits: 4, deployedUnits: 0, responseTimeMinutes: 10 },
        { resourceType: "MEDICAL_TEAM", availableUnits: incidentType === "MEDICAL_EMERGENCY" ? 0 : 1, deployedUnits: 0, responseTimeMinutes: 8 },
      ],
      resourceGaps: incidentType === "FIRE" ? ["EMERGENCY_SERVICES"] : incidentType === "MEDICAL_EMERGENCY" ? ["MEDICAL_TEAM"] : [],
      nearbyStations: ["Dadar", "Bandra"],
      assessedAt: now,
    },
  };

  try {
    const apiKey = process.env.GROQ_API_KEY ?? "";
    const svc = new GroqService({ groqApiKey: apiKey } as any);
    const analysis = await svc.analyzeIncident(payload as any);

    // Save to shared store so authority Reports tab can see it immediately
    addReport({
      id: incidentId,
      reporterName: reporterName ?? "Anonymous Passenger",
      reporterEmail: reporterEmail ?? "",
      incidentType,
      location,
      trainNumber: trainNumber ?? null,
      trainName: trainName ?? null,
      coachNumber: coachNumber ?? null,
      description: description ?? null,
      aiAnalysis: aiAnalysis ?? null,
      passengerView: analysis.passengerView,
      authorityView: analysis.authorityView,
      isMock: analysis.isMockResponse ?? false,
      status: "PENDING",
      verificationStatus: "UNVERIFIED",
      verifiedBy: null,
      verifiedAt: null,
      createdAt: now,
      announcement: null,
    });

    return Response.json({
      reportId: incidentId,
      passengerView: analysis.passengerView,
      authorityView: analysis.authorityView,
      isMock: analysis.isMockResponse ?? false,
    }, { status: 200 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Analysis failed";
    return Response.json({ error: msg }, { status: 500 });
  }
}
