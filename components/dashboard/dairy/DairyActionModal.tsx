'use client';

import { useId, type ReactNode } from 'react';
import { X } from 'lucide-react';

import { ModalDialog } from '@/components/ui/ModalPortal';
import type { DairyBadgeTone } from '@/components/dashboard/dairy/dairy-formatters';

export {
  formatContractStatus,
  formatDairyCategory,
  formatDeliveryStatus,
  formatInhibitorStatus,
  formatMilkScope,
  formatPriceType,
  formatSampleContext,
} from '@/components/dashboard/dairy/dairy-formatters';

export function DairyActionModal({
  open,
  title,
  description,
  onClose,
  children,
  maxWidthClass = 'max-w-2xl',
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  maxWidthClass?: string;
}) {
  const titleId = useId();
  if (!open) return null;

  return (
    <ModalDialog
      labelledBy={titleId}
      onClose={onClose}
      scrollMode="panel"
      panelClassName={`relative w-full ${maxWidthClass} max-h-[90dvh] flex flex-col overflow-hidden rounded-[1.75rem] border border-border bg-card text-card-foreground shadow-2xl`}
    >
      <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border bg-muted/30 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h3 id={titleId} className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
            {title}
          </h3>
          {description ? (
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-full border border-border bg-background text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
        {children}
      </div>
    </ModalDialog>
  );
}

export function DairyStatusBadge({
  tone,
  children,
}: {
  tone: DairyBadgeTone;
  children: ReactNode;
}) {
  const palette =
    tone === 'success'
      ? 'border-primary/25 bg-primary/10 text-primary'
      : tone === 'warning'
        ? 'border-warning/30 bg-warning-muted text-warning'
        : tone === 'danger'
          ? 'border-danger/30 bg-danger-muted text-danger'
          : 'border-border bg-muted/60 text-muted-foreground';

  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${palette}`}>
      {children}
    </span>
  );
}
