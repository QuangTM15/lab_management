import assert from "node:assert/strict";
import { test } from "node:test";

// Start both applications before running npm run test:smoke.
const webUrl = process.env.SMOKE_WEB_URL ?? "http://localhost:3000";
const apiUrl = process.env.SMOKE_API_URL ?? "http://localhost:3001/api";
const healthUrl = `${apiUrl.replace(/\/+$/, "")}/health`;

test("frontend serves the initialization homepage", { timeout: 35000 }, async () => {
  const response = await fetch(webUrl, { signal: AbortSignal.timeout(30000) });
  assert.equal(response.status, 200);
  const html = await response.text();
  for (const text of [
    "AI Robotics Lab Management System",
    "Version 0.1.0",
    "Development Environment",
  ]) {
    assert.ok(html.includes(text), `Homepage must contain: ${text}`);
  }
});

test("API health returns the contract and allows the frontend origin", async () => {
  const origin = new URL(webUrl).origin;
  const response = await fetch(healthUrl, {
    headers: { Origin: origin },
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: "ok",
    service: "lab-management-api",
  });
  assert.equal(response.headers.get("access-control-allow-origin"), origin);
});

test("API CORS does not grant an unrelated origin access", async () => {
  const origin = "http://unrelated.invalid";
  const response = await fetch(healthUrl, {
    headers: { Origin: origin },
    signal: AbortSignal.timeout(5000),
  });
  const allowedOrigin = response.headers.get("access-control-allow-origin");
  assert.notEqual(allowedOrigin, "*");
  assert.notEqual(allowedOrigin, origin);
});
