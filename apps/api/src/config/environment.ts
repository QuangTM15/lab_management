import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnvFile } from "node:process";

interface Environment {
  readonly port: number;
  readonly webOrigin: string;
}

export function loadEnvironment(): Environment {
  // This resolves to apps/api/.env from both src/config and dist/config.
  const envPath = resolve(__dirname, "../../.env");
  if (existsSync(envPath)) {
    loadEnvFile(envPath);
  }

  const dbPath = resolve(__dirname, "../../.env.catalog.local");
  if (existsSync(dbPath)) {
    loadEnvFile(dbPath);
  }

  const portValue = process.env.API_PORT ?? "3001";
  const port = Number(portValue);
  if (!/^\d+$/.test(portValue) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("API_PORT must be an integer between 1 and 65535");
  }

  const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000";
  let url: URL;
  try {
    url = new URL(webOrigin);
  } catch {
    throw new Error("WEB_ORIGIN must be a valid HTTP or HTTPS origin");
  }

  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("WEB_ORIGIN must contain only an HTTP or HTTPS origin");
  }

  return { port, webOrigin: url.origin };
}
