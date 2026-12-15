import type { NextConfig } from "next";
import { securityHeaders } from "./lib/config/security-headers.ts";

const nextConfig: NextConfig = {
  ...(process.env.GANDEO_BUNDLE === '1' ? {output: 'standalone' as const, images:{unoptimized:true}, cacheMaxMemorySize:4*1024*1024,
    outputFileTracingExcludes:{'/*':['./installer/**','./desktop/dist/**','./desktop/build/**','./.qa/**']}} : {}),
  serverExternalPackages: ["pdf-parse", "@napi-rs/canvas"],
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion", "recharts"],
    serverActions: {
      bodySizeLimit: "12mb",
    },
  },
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        ...securityHeaders.map(header => process.env.GANDEO_LOCAL === '1' && header.key === 'Content-Security-Policy'
          ? { ...header, value: header.value.replaceAll('blob: https:', 'blob: http://127.0.0.1:3168 http://127.0.0.1:3268 https:').replace('upgrade-insecure-requests', '') }
          : header),
        { key: "Vary", value: "Accept" },
      ],
    }, {
      source: "/api/reports/preview",
      headers: [
        { key: "Content-Security-Policy", value: "base-uri 'self'; frame-ancestors 'self'; object-src 'self'; upgrade-insecure-requests" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
      ],
    }];
  },
};

export default nextConfig;
