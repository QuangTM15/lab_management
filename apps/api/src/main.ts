import helmet from "helmet";
import { json, urlencoded } from "express";
import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { Mailer } from "./auth/mailer";
import { loadEnvironment } from "./config/environment";

async function bootstrap(): Promise<void> {
  const environment = loadEnvironment();
  // Validate before initializing the server; never silently use a local mail sink.
  new Mailer().assertConfigured();
  const app = await NestFactory.create(AppModule, { bodyParser: false });

  app.setGlobalPrefix("api");
  // Only this authenticated JSON route accepts a bounded base64 workbook.
  app.use("/api/data/import/preview", json({ limit: "3mb" }));
  app.use(json({ limit: "100kb" }));
  app.use(urlencoded({ extended: true, limit: "100kb" }));
  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.enableCors({
    origin: environment.webOrigin,
    credentials: true,
    allowedHeaders: ["Content-Type", "X-Lab-Request"],
  });
  app.enableShutdownHooks();

  await app.listen(environment.port, "127.0.0.1");
  Logger.log(`API listening on port ${environment.port}`, "Bootstrap");
}

bootstrap().catch((error: unknown) => {
  Logger.error(
    error instanceof Error ? error.message : "API startup failed",
    "Bootstrap",
  );
  process.exitCode = 1;
});
