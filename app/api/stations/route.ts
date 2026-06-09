import { NextResponse } from "next/server";
import { prisma } from "@/app/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const stations = await prisma.station.findMany({
      orderBy: { name: "asc" },
      include: {
        incidents: {
          where: { status: { notIn: ["RESOLVED", "CLOSED"] } },
          orderBy: { reportedAt: "desc" },
          take: 3,
          select: {
            id: true,
            title: true,
            incidentType: true,
            status: true,
            severity: true,
            riskCategory: true,
            urgency: true,
            reportedAt: true,
          },
        },
        _count: {
          select: {
            incidents: {
              where: { status: { notIn: ["RESOLVED", "CLOSED"] } },
            },
          },
        },
      },
    });

    return NextResponse.json({ success: true, data: stations });
  } catch (error) {
    console.error("GET /api/stations error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch stations" },
      { status: 500 }
    );
  }
}
