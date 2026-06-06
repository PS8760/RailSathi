import { Injectable, NestMiddleware } from "@nestjs/common";
import { v4 as uuid } from "uuid";
import type { FastifyRequest, FastifyReply } from "fastify";

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: FastifyRequest, res: FastifyReply, next: () => void) {
    const requestId = (req.headers["x-request-id"] as string | undefined) ?? uuid();
    res.header("x-request-id", requestId);
    next();
  }
}
