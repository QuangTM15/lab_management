import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  const production = process.env.NODE_ENV === "production";
  const nonce = randomBytes(18).toString("base64");
  const api = process.env.NEXT_PUBLIC_API_URL || (production ? "/api" : "http://localhost:3001/api");
  const apiOrigin = api.startsWith("/") ? "" : new URL(api).origin;
  if (apiOrigin && !/^https?:\/\//.test(apiOrigin)) throw new Error("Invalid public API origin");
  const csp = [
    "default-src 'self'",
    production ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'` : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    ["connect-src 'self'", apiOrigin, production ? "" : "ws: http://localhost:3001"].filter(Boolean).join(" "),
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join("; ");
  // Next.js uses the incoming CSP nonce for its generated scripts.
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", csp);
  headers.set("x-nonce", nonce);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|icon.svg|robot.svg|robots.txt).*)"],
};
