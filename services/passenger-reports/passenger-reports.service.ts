import {
  Injectable,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import { PrismaService } from "../../lib/database/prisma.service";
import { GeminiService } from "../../agents/response/gemini/gemini.service";
import { Prisma } from "@prisma/client";
import type { SubmitReportDto } from "./dto/submit-report.dto";
import type { AnnounceDto }     from "./dto/announce.dto";

// ─── Incident-type → agent payload defaults ───────────────────────────────────

function buildAgentPayload(dto: SubmitReportDto, incidentId: string) {
  const now = new Date().toISOString();

  const riskLevel =
    dto.incidentType === "DERAILMENT"        ? "CRITICAL" :
    dto.incidentType === "FIRE"              ? "CRITICAL" :
    dto.incidentType === "SECURITY_THREAT"   ? "HIGH"     :
    dto.incidentType === "MEDICAL_EMERGENCY" ? "HIGH"     :
    dto.incidentType === "SIGNAL_FAILURE"    ? "HIGH"     :
    dto.incidentType === "WEATHER"           ? "HIGH"     :
    dto.incidentType === "OVERCROWDING"      ? "MODERATE" :
    dto.incidentType === "DELAY"             ? "MODERATE" : "MODERATE";

  const evacuationRequired =
    dto.incidentType === "DERAILMENT" || dto.incidentType === "FIRE";

  const affectedPassengerCount =
    dto.incidentType === "DERAILMENT"        ? 800  :
    dto.incidentType === "FIRE"              ? 1500 :
    dto.incidentType === "OVERCROWDING"      ? 3000 :
    dto.incidentType === "SECURITY_THREAT"   ? 1000 :
    dto.incidentType === "MEDICAL_EMERGENCY" ? 200  : 500;

  const hazardCode =
    dto.incidentType === "OVERCROWDING" ? "CROWD_SURGE" : dto.incidentType;

  const isOvercrowded   = dto.incidentType === "OVERCROWDING";
  const effectiveDelay  = dto.incidentType === "DELAY" ? (dto.delayMinutes ?? 30) : 0;

  const resourceGaps: string[] =
    dto.incidentType === "FIRE"              ? ["EMERGENCY_SERVICES"] :
    dto.incidentType === "DERAILMENT"        ? ["EMERGENCY_SERVICES", "MEDICAL_TEAM"] :
    dto.incidentType === "MEDICAL_EMERGENCY" ? ["MEDICAL_TEAM"] : [];

  return {
    incidentId,
    safety: {
      incidentId,
      riskLevel,
      hazards: [{
        code:        hazardCode,
        description: dto.description ?? `${dto.incidentType} at ${dto.location}`,
        confidence:  0.90,
      }],
      evacuationRequired,
      affectedPassengerCount,
      assessedAt: now,
    },
    crowd: {
      incidentId,
      platforms: [
        {
          platformId:       "P1",
          platformName:     "Platform 1",
          occupancyPercent: isOvercrowded ? 98 : 65,
          densityLevel:     (isOvercrowded ? "OVERCROWDED" : "DENSE") as "OVERCROWDED" | "DENSE",
          flowRate:         (isOvercrowded ? "BLOCKED"     : "SLOW")  as "BLOCKED"     | "SLOW",
        },
        {
          platformId:       "P2",
          platformName:     "Platform 2",
          occupancyPercent: isOvercrowded ? 85 : 45,
          densityLevel:     (isOvercrowded ? "OVERCROWDED" : "NORMAL") as "OVERCROWDED" | "NORMAL",
          flowRate:         (isOvercrowded ? "SLOW"        : "SMOOTH") as "SLOW"        | "SMOOTH",
        },
      ],
      stationDensityLevel:   (isOvercrowded ? "OVERCROWDED" : "DENSE") as "OVERCROWDED" | "DENSE",
      totalPassengersOnsite: isOvercrowded ? 5000 : 2000,
      bottleneckPlatformIds: isOvercrowded ? ["P1", "P3"] : [],
      assessedAt: now,
    },
    route: {
      incidentId,
      affectedTrains: dto.trainNumber
        ? [{
            trainNumber:               dto.trainNumber,
            scheduledDeparture:        now,
            estimatedDelay:            effectiveDelay,
            impact: (
              dto.incidentType === "DERAILMENT" || dto.incidentType === "FIRE"
                ? "CANCELLED"
                : effectiveDelay > 0 ? "MAJOR_DELAY" : "NONE"
            ) as "CANCELLED" | "MAJOR_DELAY" | "NONE",
            alternativeRouteAvailable:
              dto.incidentType !== "FIRE" && dto.incidentType !== "DERAILMENT",
          }]
        : [],
      suggestedReroute:   null,
      impactedTrainCount: dto.trainNumber ? 1 : 0,
      totalDelayMinutes:  effectiveDelay,
      assessedAt:         now,
    },
    resources: {
      incidentId,
      availableResources: [
        { resourceType: "SECURITY_PERSONNEL" as const, availableUnits: 4, deployedUnits: 0, responseTimeMinutes: 10 },
        {
          resourceType:        "MEDICAL_TEAM" as const,
          availableUnits:      dto.incidentType === "MEDICAL_EMERGENCY" ? 0 : 1,
          deployedUnits:        0,
          responseTimeMinutes: 8,
        },
      ],
      resourceGaps,
      nearbyStations: ["Dadar", "Bandra"],
      assessedAt:     now,
    },
  };
}

// ─── Service ──────────────────────────────────────────────────────────────────

@Injectable()
export class PassengerReportsService {
  constructor(
    private readonly prisma:   PrismaService,
    private readonly gemini:   GeminiService,
  ) {}

  // ── Submit report: run agent, persist both views ──────────────────────────

  async submit(
    dto:           SubmitReportDto,
    reporterName:  string,
    reporterEmail: string,
  ) {
    const { randomUUID } = await import("crypto");
    const incidentId     = randomUUID();
    const payload        = buildAgentPayload(dto, incidentId);

    // Run Response Agent — falls back to mock if Gemini is unavailable
    const analysis = await this.gemini.analyzeIncident(payload as any);

    const report = await this.prisma.passengerReport.create({
      data: {
        reporterName,
        reporterEmail,
        incidentType:  dto.incidentType,
        location:      dto.location,
        trainNumber:   dto.trainNumber   ?? null,
        description:   dto.description  ?? null,
        agentPayload:  payload           as unknown as Prisma.InputJsonValue,
        passengerView: analysis.passengerView as unknown as Prisma.InputJsonValue,
        authorityView: analysis.authorityView as unknown as Prisma.InputJsonValue,
        status:        "PENDING",
      },
    });

    return {
      reportId:      report.id,
      passengerView: analysis.passengerView,
      isMock:        analysis.isMockResponse ?? false,
    };
  }

  // ── List all reports (authority) ──────────────────────────────────────────

  async findAll() {
    return this.prisma.passengerReport.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id:            true,
        reporterName:  true,
        incidentType:  true,
        location:      true,
        trainNumber:   true,
        status:        true,
        createdAt:     true,
        announcement:  { select: { id: true, title: true, createdAt: true } },
      },
    });
  }

  // ── Single report with stored analysis ───────────────────────────────────

  async findOne(id: string) {
    const report = await this.prisma.passengerReport.findUnique({
      where:   { id },
      include: { announcement: true },
    });
    if (!report) throw new NotFoundException(`Report ${id} not found`);
    return report;
  }

  // ── Publish announcement linked to the report ─────────────────────────────

  async announce(reportId: string, dto: AnnounceDto, authorId: string) {
    const report = await this.prisma.passengerReport.findUnique({
      where: { id: reportId },
    });
    if (!report) throw new NotFoundException(`Report ${reportId} not found`);

    const existing = await this.prisma.announcement.findUnique({
      where: { reportId },
    });
    if (existing) {
      throw new ConflictException(
        `An announcement already exists for report ${reportId}`,
      );
    }

    const [announcement] = await this.prisma.$transaction([
      this.prisma.announcement.create({
        data: { reportId, authorId, title: dto.title, body: dto.body },
      }),
      this.prisma.passengerReport.update({
        where: { id: reportId },
        data:  { status: "ACTIONED" },
      }),
    ]);

    return announcement;
  }

  // ── Latest announcements (passenger feed) ────────────────────────────────

  async getAnnouncements() {
    return this.prisma.announcement.findMany({
      orderBy: { createdAt: "desc" },
      take:    20,
      select: {
        id:        true,
        title:     true,
        body:      true,
        createdAt: true,
        report: {
          select: {
            incidentType: true,
            location:     true,
            trainNumber:  true,
          },
        },
      },
    });
  }
}
