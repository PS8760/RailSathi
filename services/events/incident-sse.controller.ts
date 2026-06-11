/**
 * IncidentSseController
 *
 * Server-Sent Events endpoints for real-time incident updates.
 *
 * Why SSE instead of WebSockets?
 *   - Works with existing @nestjs/platform-fastify — no new packages needed
 *   - One-way server → client push is all we need (clients don't send back)
 *   - Automatic reconnection built into every browser
 *   - Works through proxies and load balancers that block WebSocket upgrades
 *   - Simpler than WebSocket for this use case
 *
 * Two role-separated streams:
 *
 *   GET /api/incidents/:id/stream/passenger
 *     → Public stream. Role: STATION_MANAGER+
 *     → Sends: headline, severity, affectedServices, instructions, safetyAlert, rerouting
 *     → NO action plans, NO escalation decisions, NO confidence scores
 *
 *   GET /api/incidents/:id/stream/authority
 *     → Restricted stream. Role: ADMIN, OPERATIONS_OFFICER
 *     → Sends: full authorityView — actionPlan, escalation, resources, timeline, confidence
 *     → NEVER sends passenger-visible content mixed in
 *
 * SSE message format (text/event-stream):
 *   event: incident.analysis.ready
 *   data: {"channel":"PASSENGER","event":"incident.analysis.ready","data":{...},"timestamp":"..."}
 *
 * Heartbeat: sent every 25 seconds to keep the connection alive through proxies.
 */

import {
  Controller,
  Get,
  Param,
  Req,
  Res,
  UseGuards,
  Logger,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { UserRole } from "@prisma/client";
import type { FastifyRequest, FastifyReply } from "fastify";
import { Subscription } from "rxjs";
import { RolesGuard } from "../../lib/common/guards/roles.guard";
import { Roles } from "../../lib/common/decorators/roles.decorator";
import { IncidentBrokerService } from "./incident-broker.service";

const HEARTBEAT_INTERVAL_MS = 25_000;

@ApiTags("Incident Streams")
@ApiBearerAuth("access-token")
@UseGuards(AuthGuard("jwt"), RolesGuard)
@Controller("incidents")
export class IncidentSseController {
  private readonly logger = new Logger(IncidentSseController.name);

  constructor(private readonly broker: IncidentBrokerService) {}

  /**
   * GET /api/incidents/:id/stream/passenger
   *
   * Passenger-safe SSE stream.
   * Delivers: severity, headline, affectedServices, instructions, safetyAlert,
   *           platformGuidance, reroutingAdvice, broadcastMessage.
   *
   * Safe to relay to display boards, PA systems, and the passenger mobile app.
   */
  @Get(":id/stream/passenger")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER, UserRole.STATION_MANAGER)
  @ApiOperation({
    summary: "Passenger SSE stream for a specific incident",
    description: "Real-time Server-Sent Events stream delivering passenger-safe updates. " +
                 "Does not contain action plans, escalation decisions, or confidence scores.",
  })
  streamPassenger(
    @Param("id") id: string,
    @Req()  req: FastifyRequest,
    @Res()  res: FastifyReply,
  ): void {
    this.openStream(id, "PASSENGER", req, res);
  }

  /**
   * GET /api/incidents/:id/stream/authority
   *
   * Authority-only SSE stream.
   * Delivers: priorityLevel, responseLevel, actionPlan, escalationDecision,
   *           resourceRecommendations, confidenceScore, incidentTimeline, authorityAdvisory.
   *
   * RESTRICTED to ADMIN and OPERATIONS_OFFICER.
   */
  @Get(":id/stream/authority")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER)
  @ApiOperation({
    summary: "Authority SSE stream for a specific incident",
    description: "Real-time Server-Sent Events stream delivering full operational intelligence. " +
                 "RESTRICTED to ADMIN and OPERATIONS_OFFICER roles.",
  })
  streamAuthority(
    @Param("id") id: string,
    @Req()  req: FastifyRequest,
    @Res()  res: FastifyReply,
  ): void {
    this.openStream(id, "AUTHORITY", req, res);
  }

  // ─── Shared SSE connection handler ────────────────────────────────────────

  private openStream(
    incidentId: string,
    channel: "PASSENGER" | "AUTHORITY",
    req: FastifyRequest,
    res: FastifyReply,
  ): void {
    // Set SSE headers
    res.raw.writeHead(200, {
      "Content-Type":  "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection":    "keep-alive",
      "X-Accel-Buffering": "no",       // disable nginx buffering
    });

    this.logger.log(`SSE client connected: incident=${incidentId} channel=${channel}`);

    // Send initial connection acknowledgement
    this.writeSseEvent(res, "connected", {
      incidentId,
      channel,
      message: `Connected to ${channel} stream for incident ${incidentId}`,
      timestamp: new Date().toISOString(),
    });

    // Subscribe to the broker stream
    const subscription: Subscription = this.broker
      .getStream(incidentId, channel)
      .subscribe({
        next: (message) => {
          this.writeSseEvent(res, message.event, message);
        },
        error: (err) => {
          this.logger.error(`Stream error for incident ${incidentId}: ${err.message}`);
          this.writeSseEvent(res, "error", { message: "Stream error. Please reconnect." });
          res.raw.end();
        },
        complete: () => {
          this.writeSseEvent(res, "stream-closed", { message: "Incident stream closed." });
          res.raw.end();
        },
      });

    // Heartbeat to keep connection alive through proxies
    const heartbeat = setInterval(() => {
      this.broker.sendHeartbeat(incidentId);
    }, HEARTBEAT_INTERVAL_MS);

    // Clean up on client disconnect
    req.raw.on("close", () => {
      this.logger.log(`SSE client disconnected: incident=${incidentId} channel=${channel}`);
      clearInterval(heartbeat);
      subscription.unsubscribe();
    });
  }

  private writeSseEvent(res: FastifyReply, event: string, data: unknown): void {
    try {
      res.raw.write(`event: ${event}\n`);
      res.raw.write(`data: ${JSON.stringify(data)}\n\n`);
    } catch {
      // Client already disconnected — silently ignore
    }
  }
}
