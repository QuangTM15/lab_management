import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  async rewrites() {
    const target = process.env.API_PROXY_TARGET;
    if (!target) return [];
    const url = new URL(target);
    if (url.protocol !== "https:" || url.origin !== target) throw new Error("API_PROXY_TARGET must be an HTTPS origin");
    return [{ source: "/api/:path*", destination: target + "/api/:path*" }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          ...(process.env.NODE_ENV === "production"
            ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]
            : []),
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
  reactStrictMode: true,
  devIndicators: false,
};

export default nextConfig;
