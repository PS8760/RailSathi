/**
 * GET /api/passenger/announcements-stream
 *
 * Server-Sent Events stream for the passenger dashboard.
 * Pushes a "new_announcement" event the moment authority publishes an advisory.
 * Replaces the 30-second polling loop with instant push.
 */
import { subscribeAnnouncements, getAnnouncements } from "../store";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      // Send existing announcements on connect
      const existing = getAnnouncements();
      const initMsg = `event: init\ndata: ${JSON.stringify(existing)}\n\n`;
      controller.enqueue(encoder.encode(initMsg));

      // Heartbeat every 25s
      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": heartbeat\n\n"));
        } catch {
          clearInterval(heartbeat);
        }
      }, 25_000);

      // Subscribe to new announcements
      const unsubscribe = subscribeAnnouncements(ann => {
        try {
          const msg = `event: new_announcement\ndata: ${JSON.stringify(ann)}\n\n`;
          controller.enqueue(encoder.encode(msg));
        } catch {
          // Client disconnected
        }
      });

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
