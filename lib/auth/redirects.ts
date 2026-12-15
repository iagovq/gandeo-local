export function getSafeRedirectPath(value: FormDataEntryValue | string | null) {
  if (typeof value !== "string" || !value.startsWith("/")) {
    return "/dashboard";
  }

  if (value.startsWith("//")) {
    return "/dashboard";
  }

  return value;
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
    return removeTrailingSlash(origin);
  }

  return host ? `${protocol}://${host}` : null;
}
