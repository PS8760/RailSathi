import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from "@nestjs/common";
import { FastifyReply } from "fastify";

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<FastifyReply>();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const message = exception instanceof HttpException ? exception.message : "Internal server error";
    const error = exception instanceof HttpException ? exception.getResponse() : null;

    this.logger.error({ status, message, error, exception });

    response.status(status).send({
      success: false,
      error: {
        code: HttpStatus[status] ?? "INTERNAL_SERVER_ERROR",
        message: typeof message === "string" ? message : JSON.stringify(message),
      },
    });
  }
}
