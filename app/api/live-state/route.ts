import { type NextRequest } from "next/server";
import { ServerStore } from "./store";

export async function GET(): Promise<Response> {
  return Response.json(ServerStore.getState(), { status: 200 });
}

export async function POST(request: NextRequest): Promise<Response> {
  let body: any;
  try { body = await request.json(); }
  catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }

  const { action, ...payload } = body;

  switch (action) {
    case "fileReport":
      return Response.json({ success: true, incident: ServerStore.fileReport(payload) });
    case "applyPipeline":
      ServerStore.applyPipelineResult(payload.incidentId, payload.pipeline, payload.operatorName);
      return Response.json({ success: true });
    case "approveRoute":
      ServerStore.approveRoute(payload.incidentId, payload.operatorName);
      return Response.json({ success: true });
    case "confirmDispatch":
      ServerStore.confirmDispatch(payload.incidentId, payload.operatorName);
      return Response.json({ success: true });
    case "broadcastPA":
      ServerStore.broadcastPA(payload.incidentId, payload.operatorName);
      return Response.json({ success: true });
    default:
      return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
  }
}
