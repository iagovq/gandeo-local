'use client';

import { useId, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { Check } from 'lucide-react';

import {
  createAlertAction,
  generateAutomaticAlertsAction,
  resolveAlertAction,
  updateAlertAction,
} from '@/app/dashboard/actions';
import { ModalDialog } from '@/components/ui/ModalPortal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { LiquidPill, LiquidSurface } from '@/components/ui/liquid';
import { DashboardPagination } from '@/components/dashboard/DashboardPagination';
import { useFarmAccess } from '@/components/dashboard/FarmAccessContext';
import type { Alert, AlertSummary } from '@/lib/domain/alerts/alerts.types';
import type { Locale } from '@/lib/i18n/config';
import { formatShortDate, getTodayInputValue } from '@/lib/i18n/date';
import type { Messages } from '@/lib/i18n/request';

type AlertLabels = Messages['dashboard']['alertsModule'];
const pageSize = 5;

function formatDate(dateStr: string | null, locale: Locale) {
  if (!dateStr) return '';
  return formatShortDate(dateStr, locale);
}

const priorityConfig: Record<string, string> = {
  urgent: 'bg-danger-muted border-danger/30 text-danger',
  high: 'bg-warning-muted border-warning/30 text-warning',
  medium: 'bg-warning-muted/70 border-warning/25 text-warning',
  low: 'bg-info/10 border-info/25 text-info',
};

export function AlertsPanel({
  locale,
  farmId,
  alerts,
  summary,
  labels,
  message,
  error,
}: {
  locale: Locale;
  farmId: string;
  alerts: Alert[];
  summary: AlertSummary;
  labels: AlertLabels;
  message?: string;
  error?: string;
}) {
  const { canEditFarmData } = useFarmAccess();
  const [modalAlert, setModalAlert] = useState<Alert | 'new' | null>(null);
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(alerts.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleAlerts = alerts.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <LiquidSurface className="gandeo-surface gandeo-copy-safe flex h-full min-h-[25rem] flex-col rounded-2xl border border-border bg-card p-4 shadow-sm md:p-5" interactive>
      <div className="flex flex-col gap-3 border-b border-border pb-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-foreground">{labels.title}</h3>
            <p className="mt-1 text-sm leading-5 text-muted-foreground">{labels.subtitle}</p>
          </div>
          {canEditFarmData ? <div className="grid min-w-0 gap-2 sm:grid-cols-2 lg:shrink">
            <form action={generateAutomaticAlertsAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="farmId" value={farmId} />
              <button className="gandeo-touch-target min-h-11 w-full rounded-full border border-border bg-background px-3 text-xs font-semibold text-primary transition hover:bg-muted">
                {labels.updateAutomatic}
              </button>
            </form>
            <button
              type="button"
              onClick={() => setModalAlert('new')}
              className="gandeo-touch-target min-h-11 min-w-0 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:opacity-90"
            >
              + {labels.addAlert}
            </button>
          </div> : null}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <LiquidPill tone="danger" className="justify-center rounded-xl px-3 py-3 text-center">
            <div data-gandeo-metric="alert-summary" className="flex items-baseline justify-center gap-2.5">
              <div className="gandeo-numeric text-xl font-extrabold text-danger">{summary.urgentCount}</div>
              <div className="gandeo-label-safe shrink-0 text-[10px] font-semibold uppercase tracking-[0.1em] text-danger">{labels.summary.urgent}</div>
            </div>
          </LiquidPill>
          <LiquidPill tone="muted" className="justify-center rounded-xl border-warning/25 bg-warning-muted/70 px-3 py-3 text-center">
            <div data-gandeo-metric="alert-summary" className="flex items-baseline justify-center gap-2.5">
              <div className="gandeo-numeric text-xl font-extrabold text-warning">{summary.highCount}</div>
              <div className="gandeo-label-safe shrink-0 text-[10px] font-semibold uppercase tracking-[0.1em] text-warning">{labels.summary.high}</div>
            </div>
          </LiquidPill>
          <LiquidPill tone="muted" className="justify-center rounded-xl bg-background px-3 py-3 text-center">
            <div data-gandeo-metric="alert-summary" className="flex items-baseline justify-center gap-2.5">
              <div className="gandeo-numeric text-xl font-extrabold text-foreground">{summary.totalUnresolved}</div>
              <div className="gandeo-label-safe shrink-0 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">{labels.summary.total}</div>
            </div>
          </LiquidPill>
        </div>
      </div>

      {message ? (
        <p className="mt-4 rounded-xl border border-primary/20 bg-primary/10 px-3 py-2 text-sm text-primary">
          {labels.messages[message as keyof typeof labels.messages] ?? message}
        </p>
      ) : null}
      {error ? (
        <p className="mt-4 rounded-xl border border-danger/25 bg-danger-muted px-3 py-2 text-sm text-danger">
          {labels.errors[error as keyof typeof labels.errors] ?? labels.errors.alertCreateError}
        </p>
      ) : null}

      <div className="mt-4 flex min-h-0 min-w-0 flex-1 flex-col gap-2">
        {alerts.length === 0 ? (
          <p className="text-sm text-muted-foreground">{labels.empty}</p>
          ) : (
            <>
              <div key={`alerts-page-${safePage}`} className="gandeo-pagination-page flex min-h-0 flex-col gap-2">
                {visibleAlerts.map((alert) => (
                  <AlertRow
                    key={alert.id}
                    alert={alert}
                    locale={locale}
                    farmId={farmId}
                    labels={labels}
                    onEdit={() => setModalAlert(alert)}
                    canEdit={canEditFarmData}
                  />
                ))}
              </div>
              <DashboardPagination page={safePage} totalPages={totalPages} onPageChange={setPage} labels={labels.pagination} className="mt-auto" />
            </>
          )}
      </div>

      {canEditFarmData && modalAlert ? (
        <Modal title={labels.newAlertTitle} closeLabel={labels.close} onClose={() => setModalAlert(null)}>
          <form action={modalAlert === 'new' ? createAlertAction : updateAlertAction} className="grid gap-4">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="farmId" value={farmId} />
            {modalAlert !== 'new' ? <input type="hidden" name="alertId" value={modalAlert.id} /> : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1 text-sm font-medium text-foreground">
                {labels.fields.type}
                <SearchableSelect required name="type" defaultValue={modalAlert !== 'new' ? modalAlert.type : 'custom'} className={inputClass}>
                  {Object.entries(labels.typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </SearchableSelect>
              </label>
              <label className="grid gap-1 text-sm font-medium text-foreground">
                {labels.fields.category}
                <SearchableSelect required name="category" defaultValue={modalAlert !== 'new' ? modalAlert.category : 'other'} className={inputClass}>
                  {Object.entries(labels.categoryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </SearchableSelect>
              </label>
            </div>
            <label className="grid gap-1 text-sm font-medium text-foreground">
              {labels.fields.title}
              <input required name="title" defaultValue={modalAlert !== 'new' ? modalAlert.title : ''} className={inputClass} />
            </label>
            <label className="grid gap-1 text-sm font-medium text-foreground">
              {labels.fields.description}
              <textarea name="description" rows={3} defaultValue={modalAlert !== 'new' ? modalAlert.description ?? '' : ''} className={textareaClass} />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1 text-sm font-medium text-foreground">
                {labels.fields.dueDate}
                <input type="date" name="dueDate" defaultValue={modalAlert !== 'new' ? modalAlert.dueDate ?? getTodayInputValue() : getTodayInputValue()} className={inputClass} />
              </label>
              <label className="grid gap-1 text-sm font-medium text-foreground">
                {labels.fields.priority}
                <SearchableSelect name="priority" defaultValue={modalAlert !== 'new' ? modalAlert.priority : 'medium'} className={inputClass}>
                  {Object.entries(labels.priorityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </SearchableSelect>
              </label>
            </div>
            {modalAlert !== 'new' ? (
              <label className="flex items-center gap-3 rounded-xl border border-border bg-background px-3 py-3 text-sm font-semibold text-foreground">
                <input name="resolved" type="checkbox" defaultChecked={Boolean(modalAlert.resolvedAt)} className="h-4 w-4 rounded border-border accent-[var(--primary)]" />
                {labels.resolveAlert}
              </label>
            ) : null}
            <button className="h-11 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:opacity-90">
              {labels.saveAlert}
            </button>
          </form>
        </Modal>
      ) : null}
    </LiquidSurface>
  );
}

const inputClass = 'h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25';
const textareaClass = 'rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25';

function AlertRow({
  alert,
  locale,
  farmId,
  labels,
  onEdit,
  canEdit,
}: {
  alert: Alert;
  locale: Locale;
  farmId: string;
  labels: AlertLabels;
  onEdit: () => void;
  canEdit: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const startX = useRef<number | null>(null);
  const [dragX, setDragX] = useState(0);
  const [isResolving, setIsResolving] = useState(false);
  const className = priorityConfig[alert.priority] ?? priorityConfig.medium;
  const clampedDragX = Math.max(-110, Math.min(0, dragX));

  function resolve() {
    if (isResolving || !canEdit) return;
    setIsResolving(true);
    formRef.current?.requestSubmit();
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    startX.current = event.touches[0]?.clientX ?? null;
  }

  function handleTouchMove(event: TouchEvent<HTMLDivElement>) {
    if (startX.current == null) return;
    const currentX = event.touches[0]?.clientX ?? startX.current;
    const deltaX = currentX - startX.current;
    setDragX(deltaX < 0 ? deltaX : 0);
  }

  function handleTouchEnd() {
    if (clampedDragX <= -72) {
      resolve();
    } else {
      setDragX(0);
    }
    startX.current = null;
  }

  return (
    <div className="relative overflow-hidden rounded-xl">
      <div className="absolute inset-y-0 right-0 flex w-28 items-center justify-center bg-primary text-primary-foreground md:hidden">
        <Check className="h-5 w-5" aria-hidden="true" />
        <span className="sr-only">{labels.resolveAlert}</span>
      </div>
      <div
        className={`relative flex w-full items-stretch rounded-xl border text-left transition hover:-translate-y-0.5 hover:shadow-sm ${className} ${isResolving ? 'opacity-55' : ''}`}
        style={{ transform: `translateX(${clampedDragX}px)` }}
        onTouchStart={canEdit ? handleTouchStart : undefined}
        onTouchMove={canEdit ? handleTouchMove : undefined}
        onTouchEnd={canEdit ? handleTouchEnd : undefined}
        onTouchCancel={canEdit ? handleTouchEnd : undefined}
      >
        <button type="button" onClick={canEdit ? onEdit : undefined} className="min-w-0 flex-1 p-3 text-left">
          <div className="flex items-start gap-3">
            <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold">{alert.title}</p>
                <span className="rounded-full bg-foreground/5 px-2 py-0.5 text-[10px] font-bold opacity-80">
                  {labels.typeLabels[alert.type as keyof typeof labels.typeLabels] ?? alert.type}
                </span>
              </div>
              {alert.description ? <p className="mt-0.5 text-xs opacity-80">{alert.description}</p> : null}
              {alert.dueDate ? (
                <p className="mt-1 text-[10px] opacity-70">
                  {labels.fields.dueDate}: {formatDate(alert.dueDate, locale)}
                </p>
              ) : null}
            </div>
          </div>
        </button>
        {canEdit ? <form ref={formRef} action={resolveAlertAction} className="hidden shrink-0 items-stretch border-l border-current/15 md:flex">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="farmId" value={farmId} />
          <input type="hidden" name="alertId" value={alert.id} />
          <ResolveButton label={labels.resolveAlert} />
        </form> : null}
      </div>
    </div>
  );
}

function ResolveButton({ label }: { label: string }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="flex w-12 items-center justify-center text-current/80 transition hover:bg-foreground/5 hover:text-current disabled:opacity-50"
      aria-label={label}
      title={label}
    >
      <Check className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

function Modal({ title, children, onClose, closeLabel }: { title: string; children: ReactNode; onClose: () => void; closeLabel: string }) {
  const headingId = useId();

  return (
    <ModalDialog labelledBy={headingId} onClose={onClose} panelClassName="max-w-xl p-5">
      <div className="mb-5 flex items-center justify-between gap-4">
        <h3 id={headingId} className="text-lg font-bold text-foreground">{title}</h3>
        <button type="button" onClick={onClose} className="gandeo-touch-target grid min-h-11 min-w-11 place-items-center rounded-full border border-border text-lg text-muted-foreground transition hover:bg-muted hover:text-foreground sm:min-h-9 sm:min-w-9" aria-label={closeLabel}>×</button>
      </div>
      {children}
    </ModalDialog>
  );
}
