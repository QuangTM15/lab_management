import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { loadEnvironment } from "./config/environment";

async function bootstrap(): Promise<void> {
  const environment = loadEnvironment();
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix("api");
  app.enableCors({ origin: environment.webOrigin });
  app.enableShutdownHooks();

  // Phase 01 exposes demo data locally until authentication is added.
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
