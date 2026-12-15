const ALLOWED_AUTH_HOSTS = new Set([
  "app.gandeo.com",
  "gandeo.com",
  "www.gandeo.com",
]);

export function getSafeRedirectPath(value: FormDataEntryValue | string | null) {
  if (typeof value !== "string" || !value.startsWith("/")) {
    return "/dashboard";
  }

  if (value.startsWith("//") || value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) {
    return "/dashboard";
  }

  try {
    const parsed = new URL(value, "https://app.gandeo.com");
    if (parsed.origin !== "https://app.gandeo.com") {
      return "/dashboard";
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/dashboard";
  }
}

type RequestHeaders = {
  get(name: string): string | null;
};

function removeTrailingSlash(value: string) {
  return value.replace(/\/$/, "");
}

function isLocalHost(host: string | null) {
  return Boolean(
    host?.startsWith("localhost:") ||
      host?.startsWith("127.0.0.1:") ||
      host === "localhost" ||
      host === "127.0.0.1",
  );
}

function isAllowedHost(host: string | null) {
  if (!host) return false;
  const normalized = host.trim().toLowerCase();
  if (isLocalHost(normalized)) return true;
  return ALLOWED_AUTH_HOSTS.has(normalized);
}

export function getAuthRedirectOrigin(headersList: RequestHeaders) {
  const configuredOrigin =
    process.env.NEXT_PUBLIC_APP_URL ?? process.env.NEXT_PUBLIC_SITE_URL;

  if (configuredOrigin) {
    return removeTrailingSlash(configuredOrigin);
  }

  const host = headersList.get("x-forwarded-host") ?? headersList.get("host");
  const protocol = headersList.get("x-forwarded-proto") ?? "http";

  if (isLocalHost(host)) {
    return `${protocol}://${host}`;
  }

  const origin = headersList.get("origin");
  if (origin) {
    try {
      const parsed = new URL(origin);
      if (isAllowedHost(parsed.host)) {
        return removeTrailingSlash(parsed.origin);
      }
    } catch {
      // Ignore malformed origin header
    }
  }

  return isAllowedHost(host) ? `https://${host}` : null;
}
