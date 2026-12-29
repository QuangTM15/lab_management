import helmet from "helmet";
import { json } from "express";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Limits } from "./auth/limits";
import { PrismaService } from "./database/prisma.service";
import { importGate, requestBudget } from "./auth/http-security";
import "reflect-metadata";
import { ArgumentsHost, Catch, HttpException, Logger, type ExceptionFilter } from "@nestjs/common";
import type { ErrorRequestHandler, Response } from "express";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { Mailer } from "./auth/mailer";
import { loadEnvironment } from "./config/environment";

@Catch()
class SafeErrors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (response.headersSent) { response.end(); return; }
    if (error instanceof HttpException) {
      const status = error.getStatus();
      const result = error.getResponse();
      response.status(status).json(typeof result === "string" ? { message: result } : result);
      return;
    }
    // Express body-parser errors are not Nest HttpExceptions.
    const code = error && typeof error === "object" && "status" in error ? error.status : undefined;
    if (code === 400 || code === 413 || code === 415) {
      response.status(code).json({ message: "Dữ liệu yêu cầu không hợp lệ hoặc quá lớn." });
      return;
    }
    Logger.error("Unexpected API error (details withheld)", "Security");
    response.status(500).json({ message: "Máy chủ đang gặp sự cố." });
  }
}

async function bootstrap(): Promise<void> {
  const environment = loadEnvironment();
  // Validate before initializing the server; never silently use a local mail sink.
  new Mailer().assertConfigured();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });

  app.setGlobalPrefix("api");
  app.disable("x-powered-by");
  app.set("trust proxy", environment.trustProxy.length ? environment.trustProxy : false);
  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.enableCors({
    origin: environment.webOrigin,
    credentials: true,
    allowedHeaders: ["Content-Type", "X-Lab-Request"],
  });
  app.use(requestBudget(app.get(Limits)));
  // Workbook compression is checked independently; reject compressed HTTP bodies.
  app.use("/api/data/import/preview", importGate(app.get(PrismaService)), json({ limit: "3mb", inflate: false }));
  app.use(json({ limit: "100kb", inflate: false }));
  // Catch parser errors before Nest translates them into HttpExceptions whose
  // message can contain the malformed request body (including credentials).
  const bodyErrors: ErrorRequestHandler = (error: unknown, _req, res, next) => {
    if (res.headersSent) { next(error); return; }
    const status = error && typeof error === "object" && "status" in error ? error.status : undefined;
    if (status === 400 || status === 413 || status === 415) {
      res.status(status).json({ message: "Dữ liệu yêu cầu không hợp lệ hoặc quá lớn." });
      return;
    }
    next(error);
  };
  app.use(bodyErrors);
  app.useGlobalFilters(new SafeErrors());
  app.enableShutdownHooks();

  const server = await app.listen(environment.port, environment.host);
  server.requestTimeout = 30000;
  server.headersTimeout = 15000;
  server.keepAliveTimeout = 5000;
  Logger.log(`API listening on port ${environment.port}`, "Bootstrap");
}

bootstrap().catch((error: unknown) => {
  Logger.error(
    error instanceof Error ? error.message : "API startup failed",
    "Bootstrap",
  );
  process.exitCode = 1;
});
