import type { NextConfig } from "next";

/**
 * Two modes:
 *
 * - Development / `next start`: the browser only talks to this Next.js origin. API and Sanctum calls are
 *   proxied to the Laravel backend, so session cookies stay first-party and no backend URL or secret is
 *   exposed to client code. BACKEND_URL is a server-side variable (never NEXT_PUBLIC_*).
 *
 * - Production (STATIC_EXPORT=1, see .github/workflows/deploy.yml): a static site in out/. There is no Node
 *   server; Apache serves the files and sends /api and /sanctum to Laravel on the same origin, and sets the
 *   security headers (see .github/deploy/htaccess.tmpl).
 */
const backend = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";
const staticExport = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = staticExport
  ? {
      output: "export",
      trailingSlash: true,
      images: { unoptimized: true },
      poweredByHeader: false,
    }
  : {
      poweredByHeader: false,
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
