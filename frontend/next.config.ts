import type { NextConfig } from "next";

/**
 * RelayForge frontend — local dev proxy.
 *
 * All /api/v1/* browser requests are rewritten to the Django backend
 * (default: docker-compose.staging.yml `web` service on loopback 8020),
 * so the HttpOnly session cookie (__Host-rf_session) stays first-party:
 * no CORS, no cross-origin cookie loss, no credentials in JS.
 *
 * RF_BACKEND_ORIGIN can override the upstream (e.g. http://127.0.0.1:8020).
 */
const backend = process.env.RF_BACKEND_ORIGIN ?? "http://127.0.0.1:8020";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${backend}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
