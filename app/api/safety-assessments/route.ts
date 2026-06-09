import { NextResponse } from "next/server";
import { prisma } from "@/app/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const assessments = await prisma.safetyAnalysis.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
      include: {
        incident: {
          select: {
            title: true,
            incidentType: true,
            locationDescription: true,
            severity: true,
            station: {
              select: { name: true, stationCode: true, city: true },
            },
          },
        },
      },
    });

    return NextResponse.json({ success: true, data: assessments });
  } catch (error) {
    console.error("GET /api/safety-assessments error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch safety assessments" },
      { status: 500 }
    );
  }
}
