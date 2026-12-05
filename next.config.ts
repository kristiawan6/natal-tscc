import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone", // Docker image runs .next/standalone/server.js (see Dockerfile)
  // Dev: /api/* -> the Hono API. Production: Caddy routes /api/* to the API before it reaches Next.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${process.env.API_URL ?? "http://localhost:3001"}/:path*` }];
  },
};

export default nextConfig;
