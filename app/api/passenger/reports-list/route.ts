import { getReports } from "../store";

export async function GET(): Promise<Response> {
  const reports = getReports().map(r => ({
    id: r.id,
    reporterName: r.reporterName,
    incidentType: r.incidentType,
    location: r.location,
    trainNumber: r.trainNumber,
    status: r.status,
    createdAt: r.createdAt,
    announcement: r.announcement,
  }));
  return Response.json(reports, { status: 200 });
}
