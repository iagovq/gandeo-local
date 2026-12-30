import type { NextConfig } from "next";
import { securityHeaders } from "./lib/config/security-headers.ts";

const nextConfig: NextConfig = {
  ...(process.env.GANDEO_BUNDLE === '1' ? {output: 'standalone' as const, images:{unoptimized:true}, cacheMaxMemorySize:32*1024*1024,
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
          ? {
              ...header,
              value: header.value
                .replace("form-action 'self' https://checkout.stripe.com https://*.stripe.com;", "form-action 'self';")
                .replace("script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob: https://www.googletagmanager.com https://js.stripe.com https://cdn.jsdelivr.net;", "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob: http://127.0.0.1:3168 http://127.0.0.1:3268;")
                .replace("frame-src 'self' https://checkout.stripe.com https://js.stripe.com https://hooks.stripe.com https://billing.stripe.com;", "frame-src 'self';")
                .replaceAll('blob: https:', 'blob: http://127.0.0.1:3168 http://127.0.0.1:3268 https:')
                .replace('upgrade-insecure-requests', ''),
            }
          : header),
        { key: "Vary", value: "Accept" },
      ],
    }, {
      source: "/vendor/tinyasr/:path*",
      headers: [
        { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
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
