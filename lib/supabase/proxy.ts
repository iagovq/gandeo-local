import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { localizePath } from "@/lib/i18n/navigation";
import { isAuthSessionError } from "@/lib/auth/session-errors";
import { supabaseCookieOptions } from "@/lib/supabase/cookie-options";

const protectedRoutes = ["/dashboard", "/es/dashboard", "/gl/dashboard"];

function getLoginRedirectPath(pathname: string) {
  const [, maybeLocale] = pathname.split("/");
  const locale = isLocale(maybeLocale) ? maybeLocale : defaultLocale;
  return localizePath(locale, "/login");
}

function getNextPath(pathname: string) {
  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
    return localizePath(defaultLocale, pathname);
  }

  return pathname;
}

export function copyResponseCookies(source: NextResponse, target: NextResponse) {
  source.cookies.getAll().forEach((cookie) => {
    target.cookies.set(cookie);
  });
  return target;
}

export async function updateSession(request: NextRequest, requestHeaders = request.headers) {
  let supabaseResponse = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: supabaseCookieOptions,
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, responseHeaders) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          supabaseResponse = NextResponse.next({
            request: {
              headers: requestHeaders,
            },
          });

          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, options);
          });

          Object.entries(responseHeaders).forEach(([key, value]) => {
            supabaseResponse.headers.set(key, value);
          });
        },
      },
    },
  );

  const isProtectedRoute = protectedRoutes.some((route) =>
    request.nextUrl.pathname.startsWith(route),
  );

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if ((!user || userError) && isProtectedRoute) {
    if (isAuthSessionError(userError)) {
      await supabase.auth.signOut();
    }

    const url = request.nextUrl.clone();
    url.pathname = getLoginRedirectPath(request.nextUrl.pathname);
    url.searchParams.set("next", getNextPath(request.nextUrl.pathname));
    return copyResponseCookies(supabaseResponse, NextResponse.redirect(url));
  }

  return supabaseResponse;
}
