import { type NextRequest } from "next/server";
import { getReportById } from "../../store";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } },
): Promise<Response> {
  const report = getReportById(params.id);
  if (!report) {
    return Response.json({ error: "Report not found" }, { status: 404 });
  }
  return Response.json(report, { status: 200 });
}
