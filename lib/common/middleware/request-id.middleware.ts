import { Injectable, NestMiddleware } from "@nestjs/common";
import { v4 as uuid } from "uuid";
import type { FastifyRequest } from "fastify";
import type { ServerResponse } from "http";

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: FastifyRequest["raw"], res: ServerResponse, next: () => void) {
    requestIdMiddleware(req, res, next);
  }
}

/**
 * Plain function form — safe to pass to app.use() with Fastify.
 *
 * When registered via app.use(), NestJS/Fastify passes the raw Node.js
 * IncomingMessage and ServerResponse objects — NOT FastifyRequest/FastifyReply.
 * Use res.setHeader() (Node.js API), not res.header() (Fastify API).
 */
export function requestIdMiddleware(req: FastifyRequest["raw"], res: ServerResponse, next: () => void) {
  const requestId = (req.headers["x-request-id"] as string | undefined) ?? uuid();
  res.setHeader("x-request-id", requestId);
  next();
}
