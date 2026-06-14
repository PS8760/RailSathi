/**
 * POST /api/passenger/verify
 * Authority verifies or dismisses a passenger complaint report.
 */
import { type NextRequest } from "next/server";
import { updateVerification, getReportById } from "../store";

export async function POST(request: NextRequest): Promise<Response> {
  let body: any;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }

  const { reportId, verificationStatus, verifiedBy } = body;
  if (!reportId || !verificationStatus || !verifiedBy) {
    return Response.json({ error: "reportId, verificationStatus, verifiedBy required" }, { status: 400 });
  }

  const valid = ["VERIFIED_TRUE", "DISMISSED_SPAM", "NEEDS_INVESTIGATION"];
  if (!valid.includes(verificationStatus)) {
    return Response.json({ error: "Invalid verificationStatus" }, { status: 400 });
  }

  updateVerification(reportId, verificationStatus, verifiedBy);
  const updated = getReportById(reportId);
  return Response.json({ success: true, report: updated }, { status: 200 });
}
