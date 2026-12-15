import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { shouldExposeAppManifest } from "@/lib/pwa/installability";

function getRefererPathname(referer: string | null) {
  if (!referer) return null;
  try {
    return new URL(referer).pathname;
  } catch {
    return null;
  }
}

export async function GET() {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host");
  const requestPathname = requestHeaders.get("x-gandeo-pathname");
  const refererPathname = getRefererPathname(requestHeaders.get("referer"));

  if (
    !shouldExposeAppManifest({ host, pathname: requestPathname }) &&
    !shouldExposeAppManifest({ host, pathname: refererPathname })
  ) {
    return new NextResponse(null, { status: 404 });
  }

  return NextResponse.json(
    {
      name: "Gandeo App",
      short_name: "Gandeo",
      description: "Tu ganadería, ordenada.",
      start_url: "/es/dashboard",
      scope: "/",
      display: "standalone",
      theme_color: "#1F4D3A",
      background_color: "#F2E8D7",
      icons: [
        {
          src: "/android-chrome-192x192.png",
          sizes: "192x192",
          type: "image/png",
        },
        {
          src: "/android-chrome-512x512.png",
          sizes: "512x512",
          type: "image/png",
        },
        {
          src: "/android-chrome-512x512-maskable.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
      ],
    },
    {
      headers: {
        "content-type": "application/manifest+json",
      },
    },
  );
}
