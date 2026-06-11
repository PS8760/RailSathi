import { ValidationPipe, Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, NestFastifyApplication } from "@nestjs/platform-fastify";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import { AppModule } from "./app.module";
import { HttpExceptionFilter } from "../lib/common/filters/http-exception.filter";
import { ResponseTransformInterceptor } from "../lib/common/interceptors/response.interceptor";
import { requestIdMiddleware } from "../lib/common/middleware/request-id.middleware";
import fastifyHelmet from "@fastify/helmet";
import fastifyCookie from "@fastify/cookie";
import fastifyCors from "@fastify/cors";

async function bootstrap() {
  const logger = new Logger("Bootstrap");
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: false })
  );

  app.setGlobalPrefix("api");
app.useGlobalPipes(
  new ValidationPipe({
    transform: true,
    whitelist: false,
    forbidNonWhitelisted: false
  })
);  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new ResponseTransformInterceptor());
  app.use(requestIdMiddleware);

  await app.register(fastifyHelmet as any, { contentSecurityPolicy: false });
  await app.register(fastifyCookie as any, { secret: process.env.COOKIE_SECRET || "railSathiSecret" });
  await app.register(fastifyCors as any, {
    origin: true,
    credentials: true,
  });

  const config = new DocumentBuilder()
    .setTitle("RailSathi AI API")
    .setDescription("Railway incident intelligence and simulation platform")
    .setVersion("1.0")
    .addBearerAuth({ type: "http", scheme: "bearer", bearerFormat: "JWT" }, "access-token")
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup("api/docs", app, document);

  const port = process.env.PORT ? Number(process.env.PORT) : 4000;
  await app.listen(port, "0.0.0.0");
  logger.log(`Application is running on: http://0.0.0.0:${port}/api`);
}

bootstrap().catch((error) => {
  const logger = new Logger("Bootstrap");
  logger.error(error);
  process.exit(1);
});
