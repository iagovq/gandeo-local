'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { RotateCcw, Trash2, X } from 'lucide-react';

import { restoreFarmAction, trashFarmAction } from '@/app/dashboard/actions';
import { ModalPortal } from '@/components/ui/ModalPortal';
import type { CurrentUserFarm, DeletedFarm } from '@/lib/domain/farms/farm.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

type TrashLabels = Messages['dashboard']['farmSwitcher']['trash'];

type FarmTrashControlsProps = {
  locale: Locale;
  farm: CurrentUserFarm;
  ownedActiveFarmsCount: number;
  labels: TrashLabels;
};

export function FarmTrashControls({
  locale,
  farm,
  ownedActiveFarmsCount,
  labels,
}: FarmTrashControlsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [confirmationName, setConfirmationName] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const canTrash = farm.role === 'owner' && ownedActiveFarmsCount > 1;

  useEffect(() => {
    if (!isOpen) return;

    const trigger = triggerRef.current;
    inputRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      trigger?.focus();
    };
  }, [isOpen]);

  if (farm.role !== 'owner') return null;

  return (
    <div className="gandeo-control-surface border-t border-danger/15 bg-danger-muted/35 px-5 py-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-bold text-danger">{labels.dangerTitle}</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {canTrash ? labels.dangerDescription : labels.lastFarmDescription}
          </p>
        </div>
        <button
          ref={triggerRef}
          type="button"
          disabled={!canTrash}
          onClick={() => {
            setConfirmationName('');
            setIsOpen(true);
          }}
          className="gandeo-touch-target inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-danger/30 px-4 text-sm font-bold text-danger transition hover:bg-danger-muted disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {labels.trashButton}
        </button>
      </div>

      {isOpen ? (
        <ModalPortal>
          <div
            className="gandeo-modal-backdrop fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setIsOpen(false);
            }}
          >
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              className="gandeo-surface gandeo-safe-bottom max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-3xl border border-danger/25 bg-card p-5 shadow-2xl sm:p-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-danger">
                    {labels.eyebrow}
                  </p>
                  <h2 id={titleId} className="mt-2 text-2xl font-bold tracking-tight text-foreground">
                    {labels.trashTitle}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label={labels.close}
                  className="gandeo-touch-target grid min-h-11 min-w-11 place-items-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <p className="mt-4 text-sm leading-6 text-muted-foreground">{labels.trashDescription}</p>
              <p className="mt-3 rounded-2xl border border-warning/25 bg-warning-muted px-4 py-3 text-sm font-semibold text-warning">
                {labels.trashRetention}
              </p>

              <form action={trashFarmAction} className="mt-5">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="farmId" value={farm.id} />
                <label className="block">
                  <span className="text-sm font-semibold text-foreground">
                    {labels.trashConfirmLabel.replace('{name}', farm.name)}
                  </span>
                  <input
                    ref={inputRef}
                    name="confirmationName"
                    value={confirmationName}
                    onChange={(event) => setConfirmationName(event.target.value)}
                    autoComplete="off"
                    className="mt-2 h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-danger focus:ring-2 focus:ring-danger/20"
                  />
                </label>
                <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="gandeo-touch-target min-h-11 rounded-full border border-border px-5 text-sm font-bold text-foreground hover:bg-muted"
                  >
                    {labels.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={confirmationName !== farm.name}
                    className="gandeo-touch-target min-h-11 rounded-full bg-danger px-5 text-sm font-bold text-danger-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {labels.confirmTrash}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      ) : null}
    </div>
  );
}

export function FarmTrashList({
  locale,
  deletedFarms,
  labels,
  returnToTrash = false,
}: {
  locale: Locale;
  deletedFarms: DeletedFarm[];
  labels: TrashLabels;
  returnToTrash?: boolean;
}) {
  if (deletedFarms.length === 0) return null;

  const formatter = new Intl.DateTimeFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <section className="gandeo-surface gandeo-copy-safe rounded-2xl border border-border bg-muted/25 p-5">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">
        {labels.trashEyebrow}
      </p>
      <h3 className="mt-2 text-xl font-bold text-foreground">{labels.trashListTitle}</h3>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">{labels.trashListDescription}</p>
      <div className="mt-4 grid gap-3">
        {deletedFarms.map((farm) => (
          <div
            key={farm.id}
            className="gandeo-surface flex flex-col gap-3 rounded-xl border border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="font-bold text-foreground">{farm.name}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {labels.purgeDate.replace('{date}', formatter.format(new Date(farm.purgeAfter)))}
              </p>
            </div>
            <form action={restoreFarmAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="farmId" value={farm.id} />
              {returnToTrash ? <input type="hidden" name="returnTo" value="trash" /> : null}
              <button data-action-feedback-label={labels.restoreButton} className="gandeo-touch-target inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-primary/25 px-4 text-sm font-bold text-primary transition hover:bg-primary/10">
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {labels.restoreButton}
              </button>
            </form>
          </div>
        ))}
      </div>
    </section>
  );
}
