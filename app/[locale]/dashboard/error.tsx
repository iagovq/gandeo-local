"use client";

import { useParams } from "next/navigation";

import { DashboardErrorView } from "@/components/dashboard/DashboardErrorView";
import { defaultLocale, isLocale, type Locale } from "@/lib/i18n/config";
import es from "@/messages/es.json";
import gl from "@/messages/gl.json";

const messages = {
  es,
  gl,
};

function getLocaleFromParams(value: unknown): Locale {
  const locale = Array.isArray(value) ? value[0] : value;

  return typeof locale === "string" && isLocale(locale) ? locale : defaultLocale;
}

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const params = useParams();
  const locale = getLocaleFromParams(params.locale);

  return (
    <DashboardErrorView
      locale={locale}
      labels={messages[locale].dashboard.errorView}
      error={error}
      reset={reset}
    />
  );
}
