'use client';

import { useId, useState } from 'react';

import { ModalDialog } from '@/components/ui/ModalPortal';

type DocumentFileViewerProps = {
  filename: string;
  previewType: 'image' | 'pdf' | 'unsupported';
  previewUrl: string;
  openLabel: string;
  closeLabel: string;
  previewUnavailable: string;
};

export function DocumentFileViewer({
  filename,
  previewType,
  previewUrl,
  openLabel,
  closeLabel,
  previewUnavailable,
}: DocumentFileViewerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const titleId = `document-file-viewer-${useId().replace(/:/g, '')}`;

  return (
    <>
      <button
        type="button"
        data-document-file-viewer
        onClick={() => setIsOpen(true)}
        className="gandeo-touch-target inline-flex items-center rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-card"
      >
        {openLabel}
      </button>

      {isOpen ? (
        <ModalDialog
          labelledBy={titleId}
          onClose={() => setIsOpen(false)}
          fullScreen
          panelClassName="overflow-hidden"
        >
          <div className="flex h-full min-h-0 flex-col bg-background">
            <header className="flex shrink-0 items-center justify-between gap-4 border-b border-border bg-card px-4 py-3 sm:px-6">
              <h2 id={titleId} className="min-w-0 truncate text-sm font-bold text-foreground sm:text-base">
                {filename}
              </h2>
              <button
                type="button"
                aria-label={closeLabel}
                title={closeLabel}
                onClick={() => setIsOpen(false)}
                className="gandeo-touch-target group inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-card"
              >
                <svg
                  aria-hidden="true"
                  className="h-5 w-5 transition-transform group-hover:rotate-90"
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
            </header>

            <div className="min-h-0 flex-1 bg-muted/50 p-3 sm:p-6">
              {previewType === 'image' ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewUrl}
                  alt={filename}
                  className="h-full max-h-full w-full object-contain"
                />
              ) : null}
              {previewType === 'pdf' ? (
                <iframe
                  src={previewUrl}
                  title={filename}
                  className="h-full min-h-0 w-full rounded-xl border border-border bg-card"
                />
              ) : null}
              {previewType === 'unsupported' ? (
                <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">
                  {previewUnavailable}
                </div>
              ) : null}
            </div>
          </div>
        </ModalDialog>
      ) : null}
    </>
  );
}
