/**
 * GET /api/passenger/reports-stream
 *
 * Server-Sent Events stream for the authority dashboard.
 * Pushes a "new_report" event every time a passenger submits a report.
 * Authority Reports tab subscribes so it sees new submissions instantly.
 */
import { subscribeReports, getReports } from "../store";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      // Send all existing reports immediately on connect
      const existing = getReports().map(r => ({
        id: r.id,
        reporterName: r.reporterName,
        incidentType: r.incidentType,
        location: r.location,
        trainNumber: r.trainNumber,
        status: r.status,
        createdAt: r.createdAt,
        announcement: r.announcement,
      }));

      const initMsg = `event: init\ndata: ${JSON.stringify(existing)}\n\n`;
      controller.enqueue(encoder.encode(initMsg));

      // Heartbeat every 25s to keep connection alive
      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": heartbeat\n\n"));
        } catch {
          clearInterval(heartbeat);
        }
      }, 25_000);

      // Subscribe to new reports
      const unsubscribe = subscribeReports(report => {
        try {
          const summary = {
            id: report.id,
            reporterName: report.reporterName,
            incidentType: report.incidentType,
            location: report.location,
            trainNumber: report.trainNumber,
            status: report.status,
            createdAt: report.createdAt,
            announcement: report.announcement,
          };
          const msg = `event: new_report\ndata: ${JSON.stringify(summary)}\n\n`;
          controller.enqueue(encoder.encode(msg));
        } catch {
          // Client disconnected
        }
      });

      // Cleanup when client disconnects
      return () => {
        clearInterval(heartbeat);
        unsubscribe();
      };
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
