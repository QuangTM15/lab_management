import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnvFile } from "node:process";

interface Environment {
  readonly port: number;
  readonly webOrigin: string;
  readonly host: string;
  readonly trustProxy: string[];
}

export function loadEnvironment(): Environment {
  // This resolves to apps/api/.env from both src/config and dist/config.
  const envPath = resolve(__dirname, "../../.env");
  if (existsSync(envPath)) {
    loadEnvFile(envPath);
  }

  const dbPath = resolve(__dirname, "../../.env.catalog.local");
  if (process.env.NODE_ENV !== "production" && existsSync(dbPath)) {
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

  if (process.env.NODE_ENV === "production" && url.protocol !== "https:")
    throw new Error("Production WEB_ORIGIN must use HTTPS");
  const host = process.env.API_HOST ?? "127.0.0.1";
  if (!["127.0.0.1", "0.0.0.0", "::1", "::"].includes(host))
    throw new Error("API_HOST must be an explicit IPv4/IPv6 listen address");
  // Empty by default. Configure only known proxy addresses or CIDRs.
  const trustProxy = (process.env.TRUST_PROXY ?? "").split(",").map(v => v.trim()).filter(Boolean);
  if (trustProxy.some(v => /^(?:true|false|\d+|0\.0\.0\.0\/0|::\/0)$/i.test(v)))
    throw new Error("TRUST_PROXY must contain trusted addresses or CIDRs, not a blanket trust or hop count");
  return { port, webOrigin: url.origin, host, trustProxy };
}
