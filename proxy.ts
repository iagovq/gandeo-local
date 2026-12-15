import { NextResponse, type NextRequest } from "next/server";

import { shouldExposeAppManifest } from "@/lib/pwa/installability";
import { updateSession } from "@/lib/supabase/proxy";
import { getLocaleFromPathname } from "@/lib/i18n/request-locale";

export async function proxy(request: NextRequest) {
  const desktop = process.env.GANDEO_DESKTOP_TOKEN;
  if (desktop && request.nextUrl.pathname === "/api/desktop/ready") {
    return new NextResponse(process.env.GANDEO_READY_NONCE, {headers: {"Cache-Control": "no-store"}});
  }
  // The desktop panel still requires its private window token. Native MCP clients
  // authenticate separately on this single loopback route, never with cookies.
  if (desktop && process.env.GANDEO_LOCAL === '1' && request.nextUrl.pathname === '/api/mcp') {
    if (request.headers.get('host') !== '127.0.0.1:3267' || request.headers.has('origin') ||
        (request.headers.get('sec-fetch-site') ?? 'none') !== 'none' || !['GET','POST'].includes(request.method)) {
      return new NextResponse(null, {status:403});
    }
    if (!/^Bearer gandeo_mcp_[a-f0-9]{64}$/.test(request.headers.get('authorization') ?? '')) {
      return new NextResponse(null, {status:401,headers:{'Cache-Control':'no-store'}});
    }
    return NextResponse.next();
  }
  if (desktop && request.headers.get("x-gandeo-desktop") !== desktop) {
    return new NextResponse(null, {status: 403});
  }
  if (process.env.GANDEO_LOCAL !== "1" || request.headers.get("host") !== (desktop ? "127.0.0.1:3267" : "127.0.0.1:3167")) {
    return new NextResponse(null, { status: 403 });
  }
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-gandeo-pathname", request.nextUrl.pathname);
  requestHeaders.set(
    "x-gandeo-locale",
    getLocaleFromPathname(request.nextUrl.pathname),
  );
  requestHeaders.set(
    "x-gandeo-app-manifest",
    shouldExposeAppManifest({
      host: request.headers.get("host"),
      pathname: request.nextUrl.pathname,
    })
      ? "1"
      : "0",
  );

  const requiresSessionRefresh =
    request.nextUrl.pathname.includes("/dashboard") ||
    request.nextUrl.pathname === "/admin" ||
    request.nextUrl.pathname.startsWith("/admin/") ||
    /^\/(es|gl)\/admin(\/|$)/.test(request.nextUrl.pathname) ||
    /^\/(es|gl)\/documents(\/|$)/.test(request.nextUrl.pathname);

  if (!requiresSessionRefresh) {
    const response = NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
    return response;
  }

  return updateSession(request, requestHeaders);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
