import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from "@nestjs/common";
import { FastifyReply, FastifyRequest } from "fastify";

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<FastifyRequest>();

    const isHttpException = exception instanceof HttpException;
    const status = isHttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const exceptionResponse = isHttpException ? exception.getResponse() : null;
    const message = isHttpException ? exception.message : "Internal server error";

    // exceptionResponse may be a string or a structured object (e.g. from ZodValidationPipe)
    const structuredBody = typeof exceptionResponse === "object" && exceptionResponse !== null
      ? exceptionResponse as Record<string, unknown>
      : null;

    if (isHttpException) {
      this.logger.warn(
        `HttpException [${status}] ${request.method} ${request.url} — ${message}`,
        JSON.stringify(exceptionResponse),
      );
    } else {
      // Unexpected error — log everything for debugging, return nothing sensitive to client
      const err = exception as Error;
      this.logger.error("Unexpected exception caught by global filter");
      this.logger.error(`Name:    ${err?.name ?? typeof exception}`);
      this.logger.error(`Message: ${err?.message ?? String(exception)}`);
      this.logger.error(`Route:   ${request.method} ${request.url}`);
      if (err?.stack) {
        this.logger.error(`Stack:\n${err.stack}`);
      }
    }

    const responseMessage = structuredBody?.message
      ? String(structuredBody.message)
      : (typeof message === "string" ? message : JSON.stringify(message));

    const errorPayload: Record<string, unknown> = {
      code: HttpStatus[status] ?? "INTERNAL_SERVER_ERROR",
      message: responseMessage,
    };

    // Surface structured validation errors (e.g. from ZodValidationPipe) to the client
    if (structuredBody?.errors) {
      errorPayload.errors = structuredBody.errors;
    }

    response.status(status).send({
      success: false,
      error: errorPayload,
    });
  }
}
