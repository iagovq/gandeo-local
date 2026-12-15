'use client';

import { useState } from 'react';

type OfficialBookDownloadButtonProps = {
  action: string;
  label: string;
  fallbackFilename: string;
  pendingLabel: string;
  errorLabel: string;
};

function getDownloadFilename(contentDisposition: string | null, fallbackFilename: string) {
  const encodedFilename = contentDisposition?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];

  if (encodedFilename) {
    try {
      return decodeURIComponent(encodedFilename);
    } catch {
      return fallbackFilename;
    }
  }

  const filename = contentDisposition?.match(/filename="?([^";]+)"?/i)?.[1]?.trim();
  return filename || fallbackFilename;
}

export function OfficialBookDownloadButton({
  action,
  label,
  fallbackFilename,
  pendingLabel,
  errorLabel,
}: OfficialBookDownloadButtonProps) {
  const [pending, setPending] = useState(false);
  const [hasError, setHasError] = useState(false);

  async function handleDownload() {
    if (pending) {
      return;
    }

    setPending(true);
    setHasError(false);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 60_000);

    try {
      const response = await fetch(action, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/pdf' },
        signal: controller.signal,
      });
      const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';

      if (!response.ok || !contentType.includes('application/pdf')) {
        throw new Error('official_book_download_failed');
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = getDownloadFilename(
        response.headers.get('content-disposition'),
        fallbackFilename,
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);
    } catch {
      setHasError(true);
    } finally {
      window.clearTimeout(timeoutId);
      setPending(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <button
        type="button"
        data-action-feedback="off"
        aria-busy={pending || undefined}
        disabled={pending}
        onClick={() => void handleDownload()}
        className="inline-flex min-h-10 min-w-0 items-center justify-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-sm font-bold text-primary transition hover:bg-muted disabled:cursor-wait disabled:opacity-65"
      >
        <span className="min-w-0 truncate">{pending ? pendingLabel : label}</span>
        {pending ? (
          <span
            className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current/25 border-t-current"
            aria-hidden="true"
          />
        ) : null}
      </button>
      {hasError ? (
        <span role="alert" className="text-xs font-semibold text-danger">
          {errorLabel}
        </span>
      ) : null}
    </div>
  );
}
