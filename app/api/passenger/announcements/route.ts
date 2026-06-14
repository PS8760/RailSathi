import { type NextRequest } from "next/server";
import { addAnnouncement, getAnnouncements, updateReportStatus } from "../store";

export async function GET(): Promise<Response> {
  return Response.json(getAnnouncements(), { status: 200 });
}

export async function POST(request: NextRequest): Promise<Response> {
  let body: any;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }

  const ann = {
    id: crypto.randomUUID(),
    title: body.title ?? "Service Update",
    body: body.body ?? "",
    createdAt: new Date().toISOString(),
    report: {
      incidentType: body.incidentType ?? "OTHER",
      location: body.location ?? "Station",
      trainNumber: body.trainNumber ?? null,
    },
  };

  addAnnouncement(ann);

  // Mark the source report as actioned if reportId provided
  if (body.reportId) {
    updateReportStatus(body.reportId, "ACTIONED", { id: ann.id, title: ann.title });
  }

  return Response.json(ann, { status: 201 });
}
