"use client";

import Link from "next/link";
import { useEffect } from "react";

import type { Locale } from "@/lib/i18n/config";
import { localizePath } from "@/lib/i18n/navigation";
import type { Messages } from "@/lib/i18n/request";

type DashboardErrorViewProps = {
  locale: Locale;
  labels: Messages["dashboard"]["errorView"];
  error?: Error & { digest?: string };
  reset?: () => void;
  mode?: "error" | "notFound";
  backHref?: string;
  backLabel?: string;
};

export function DashboardErrorView({
  locale,
  labels,
  error,
  reset,
  mode = "error",
  backHref,
  backLabel,
}: DashboardErrorViewProps) {
  useEffect(() => {
    if (!error || process.env.NODE_ENV !== "development") {
      return;
    }

    console.error("[gandeo:dashboard-error]", {
      message: error.message,
      digest: error.digest,
    });
  }, [error]);

  const isNotFound = mode === "notFound";

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-10 text-foreground">
      <div className="mx-auto flex min-h-[70vh] w-full max-w-3xl items-center justify-center">
        <section className="w-full rounded-[2rem] border border-border bg-card p-8 text-center shadow-sm dark:shadow-none sm:p-10">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-lg font-bold text-primary">
            !
          </div>
          <p className="mt-6 text-sm font-semibold text-primary">
            {isNotFound ? labels.notFoundEyebrow : labels.eyebrow}
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">
            {isNotFound ? labels.notFoundTitle : labels.title}
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
            {isNotFound ? labels.notFoundText : labels.description}
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            {reset ? (
              <button
                type="button"
                onClick={reset}
                className="inline-flex h-11 w-full items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-card sm:w-auto"
              >
                {labels.retry}
              </button>
            ) : null}
            <Link
              href={backHref || localizePath(locale, "/dashboard")}
              className="inline-flex h-11 w-full items-center justify-center rounded-full border border-border bg-card px-5 text-sm font-semibold text-primary transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-card sm:w-auto"
            >
              {backLabel || labels.back}
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
