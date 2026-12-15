'use client';

import { useState, useEffect } from 'react';
import { CalendarPlus, Check, Copy, ExternalLink, RefreshCw, X } from 'lucide-react';
import { getCalendarSyncToken } from '@/app/dashboard/calendar.actions';
import { ModalPortal } from '@/components/ui/ModalPortal';

type CalendarActionsProps = {
  farmId: string;
  labels: {
    syncCalendar: string;
    sync: {
      title: string;
      description: string;
      googleButton: string;
      appleButton: string;
      copyButton: string;
      copied: string;
      close: string;
    };
  };
};

export function CalendarActions({ farmId, labels }: CalendarActionsProps) {
  const [isSyncModalOpen, setSyncModalOpen] = useState(false);
  const [syncToken, setSyncToken] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (isSyncModalOpen && !syncToken) {
      getCalendarSyncToken(farmId).then((token) => {
        if (token) setSyncToken(token);
      });
    }
  }, [isSyncModalOpen, farmId, syncToken]);

  const getFeedUrl = () => {
    if (!syncToken || typeof window === 'undefined') return '';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';

    return `${origin}/api/calendar/feed/${syncToken}`;
  };

  const handleCopyLink = () => {
    const url = getFeedUrl();

    if (!url) return;

    navigator.clipboard.writeText(url).then(() => {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    });
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSyncModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-primary hover:bg-muted"
        >
          <RefreshCw className="h-4 w-4" />
          {labels.syncCalendar}
        </button>
      </div>

      {/* Sync Modal */}
      {isSyncModalOpen && (
        <ModalPortal>
        <div
          className="fixed inset-0 z-[120] overflow-y-auto bg-background/80 px-4 py-6 backdrop-blur-sm"
          onClick={() => setSyncModalOpen(false)}
        >
          <div
            className="mx-auto w-full max-w-md rounded-[1.75rem] border border-border bg-card shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border p-5">
              <h2 className="text-xl font-bold">{labels.sync.title}</h2>
              <button
                type="button"
                onClick={() => setSyncModalOpen(false)}
                className="rounded-full p-2 hover:bg-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5">
              <p className="mb-4 text-sm leading-6 text-muted-foreground">
                {labels.sync.description}
              </p>
              
              {syncToken ? (
                <div className="space-y-3">
                  <a
                    href={`https://calendar.google.com/calendar/u/0/r/settings/addbyurl?cid=${encodeURIComponent(getFeedUrl())}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-between rounded-2xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
                  >
                    <span className="inline-flex items-center gap-2">
                      <CalendarPlus className="h-4 w-4" />
                      {labels.sync.googleButton}
                    </span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                  <a
                    href={getFeedUrl().replace(/^https?:\/\//, 'webcal://')}
                    className="flex w-full items-center justify-between rounded-2xl border border-border bg-card px-4 py-3 text-sm font-bold text-primary transition-colors hover:bg-muted"
                  >
                    <span className="inline-flex items-center gap-2">
                      <CalendarPlus className="h-4 w-4" />
                      {labels.sync.appleButton}
                    </span>
                    <ExternalLink className="h-4 w-4" />
                  </a>

                  <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/50 p-2">
                    <div className="flex-1 truncate px-2 text-xs text-foreground opacity-80">
                      {getFeedUrl()}
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="flex shrink-0 items-center gap-2 rounded-lg bg-card px-3 py-1.5 text-xs font-semibold text-primary shadow-sm hover:bg-muted"
                    >
                      {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {isCopied ? labels.sync.copied : labels.sync.copyButton}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="animate-pulse h-10 w-full rounded-xl bg-muted" />
              )}

              <div className="mt-6 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSyncModalOpen(false)}
                  className="rounded-full bg-primary px-6 py-2 text-sm font-bold text-primary-foreground hover:opacity-90"
                >
                  {labels.sync.close}
                </button>
              </div>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}
    </>
  );
}
