"use client";

import { useState, type ReactNode } from "react";

import type { Messages } from "@/lib/i18n/request";

type DocumentPreviewProps = {
  filename: string;
  previewType: "image" | "pdf" | "unsupported";
  previewUrl: string;
  actions?: ReactNode;
  labels: Pick<
    Messages["dashboard"]["documentDetail"],
    "preview" | "previewUnavailable" | "closePreview"
  >;
};

export function DocumentPreview({
  filename,
  previewType,
  previewUrl,
  actions,
  labels,
}: DocumentPreviewProps) {
  const [isOpen, setIsOpen] = useState(true);

  if (!isOpen) {
    return (
      <section className="rounded-[1.75rem] border border-border bg-card p-4 shadow-sm dark:shadow-none sm:p-6">
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="flex w-full items-center justify-between gap-3 text-left text-lg font-semibold text-primary focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-card"
        >
          <span>{labels.preview}</span>
          <svg
            aria-hidden="true"
            className="h-5 w-5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </section>
    );
  }

  return (
    <section className="rounded-[1.75rem] border border-border bg-card p-4 shadow-sm dark:shadow-none sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-primary">{labels.preview}</h2>
        <div className="flex shrink-0 items-center gap-2">
          {actions}
          <button
            type="button"
            aria-label={labels.closePreview}
            title={labels.closePreview}
            onClick={() => setIsOpen(false)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-card"
          >
            <svg
              aria-hidden="true"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-muted">
        {previewType === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={previewUrl}
            alt={filename}
            className="max-h-[min(58vh,32rem)] w-full object-contain"
          />
        ) : null}
        {previewType === "pdf" ? (
          <iframe
            src={previewUrl}
            title={filename}
            className="h-[min(58vh,32rem)] min-h-[22rem] w-full"
          />
        ) : null}
        {previewType === "unsupported" ? (
          <div className="p-5 text-sm text-muted-foreground">
            {labels.previewUnavailable}
          </div>
        ) : null}
      </div>
    </section>
  );
}
