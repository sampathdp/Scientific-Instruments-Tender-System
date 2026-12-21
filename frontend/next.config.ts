import type { NextConfig } from "next";

/**
 * The browser only ever talks to this Next.js origin. API and Sanctum calls are proxied to the
 * Laravel backend, so session cookies stay first-party and no backend URL or secret is exposed
 * to client code. BACKEND_URL is a server-side variable (never NEXT_PUBLIC_*).
 */
const backend = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Self-contained server bundle for the cPanel/Passenger deploy (.github/workflows/deploy.yml).
  output: "standalone",
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${backend}/api/:path*` },
      { source: "/sanctum/:path*", destination: `${backend}/sanctum/:path*` },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
