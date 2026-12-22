import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self' https://challenges.cloudflare.com",
      "frame-src https://challenges.cloudflare.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join("; "),
  },
];

// Next compares allowed origins against the Origin host only (no scheme), so
// these entries are hostnames. The preview proxies forward a different host
// than the browser origin, which makes server actions fail without this list.
const previewActionOrigins = [
  "*.freebuff.site",
  "*.agent37.app",
  "localhost:3000",
  "127.0.0.1:3000",
  ...(process.env.SERVER_ACTION_ORIGINS?.split(",") ?? [])
    .map((origin) => origin.trim().replace(/^https?:\/\//, ""))
    .filter(Boolean),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The workspace preview runs the dev server behind a proxy host. Allow that
  // host so client scripts and hot reload work in the preview panel.
  allowedDevOrigins: ["*.freebuff.site", "*.agent37.app", "localhost", "127.0.0.1"],
  serverExternalPackages: ["pg", "pg-cloudflare"],
  experimental: {
    // Keep recently visited pages in the client router cache so back and
    // repeat navigation feel instant.
    staleTimes: { dynamic: 30, static: 180 },
    serverActions: { allowedOrigins: previewActionOrigins },
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
