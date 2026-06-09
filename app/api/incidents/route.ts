import { NextResponse } from "next/server";
import { prisma } from "@/app/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const incidents = await prisma.incident.findMany({
      orderBy: { reportedAt: "desc" },
      take: 20,
      include: {
        station: {
          select: { name: true, stationCode: true, city: true },
        },
        reportedBy: {
          select: { name: true, role: true },
        },
        safetyAnalyses: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            severity: true,
            riskCategory: true,
            urgency: true,
            confidence: true,
            createdAt: true,
          },
        },
      },
    });

    return NextResponse.json({ success: true, data: incidents });
  } catch (error) {
    console.error("GET /api/incidents error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch incidents" },
      { status: 500 }
    );
  }
}
