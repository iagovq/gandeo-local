'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Pencil, Save, X } from 'lucide-react';
import { useFormStatus } from 'react-dom';

import { changeFarmProductionTypeAction, updateFarmAction } from '@/app/dashboard/actions';
import { FarmProductionTypePicker } from '@/components/dashboard/FarmProductionTypePicker';
import { ModalPortal } from '@/components/ui/ModalPortal';
import type { CurrentUserFarm } from '@/lib/domain/farms/farm.types';
import type { FarmProductionSettings } from '@/lib/domain/production-profile/production-profile.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

type EditLabels = Messages['dashboard']['farmSwitcher']['edit'];

function SubmitButton({ labels }: { labels: EditLabels }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
    >
      <Save className="h-4 w-4" aria-hidden="true" />
      {pending ? labels.saving : labels.save}
    </button>
  );
}

function ProductionSubmitButton({
  labels,
}: {
  labels: Messages['dashboard']['productionProfile']['change'];
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
    >
      {pending ? labels.saving : labels.save}
    </button>
  );
}

export function FarmEditForm({
  locale,
  farm,
  labels,
  productionSettings,
  productionLabels,
}: {
  locale: Locale;
  farm: CurrentUserFarm;
  labels: EditLabels;
  productionSettings: FarmProductionSettings;
  productionLabels: Messages['dashboard']['productionProfile'];
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const trigger = triggerRef.current;
    nameRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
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

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(true)}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border bg-background px-4 text-sm font-bold text-foreground transition hover:border-primary/35 hover:bg-muted"
      >
        <Pencil className="h-4 w-4 text-primary" aria-hidden="true" />
        {labels.trigger}
      </button>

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
                  className="max-h-[calc(100dvh-2rem)] w-full max-w-xl overflow-y-auto rounded-3xl border border-border bg-card p-5 shadow-2xl sm:p-6"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">{labels.eyebrow}</p>
                      <h2 id={titleId} className="mt-2 text-2xl font-bold tracking-tight text-foreground">{labels.title}</h2>
                      <p className="mt-2 text-sm leading-6 text-muted-foreground">{labels.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      aria-label={labels.close}
                      className="shrink-0 rounded-full p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                    >
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </div>

                  <form action={updateFarmAction} className="mt-6 grid gap-4 sm:grid-cols-2">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="farmId" value={farm.id} />
                    <label className="sm:col-span-2">
                      <span className="text-sm font-semibold text-foreground">{labels.name}</span>
                      <input ref={nameRef} required maxLength={120} name="name" defaultValue={farm.name} className="mt-2 h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
                    </label>
                    <label>
                      <span className="text-sm font-semibold text-foreground">{labels.province}</span>
                      <input maxLength={120} name="province" defaultValue={farm.province ?? ''} className="mt-2 h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
                    </label>
                    <label>
                      <span className="text-sm font-semibold text-foreground">{labels.municipality}</span>
                      <input maxLength={120} name="municipality" defaultValue={farm.municipality ?? ''} className="mt-2 h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
                    </label>
                    <label className="sm:col-span-2">
                      <span className="text-sm font-semibold text-foreground">{labels.rega}</span>
                      <input required maxLength={40} name="rega" defaultValue={farm.rega ?? ''} className="mt-2 h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
                    </label>
                    <div className="mt-2 flex flex-col-reverse gap-2 sm:col-span-2 sm:flex-row sm:justify-end">
                      <button type="button" onClick={() => setIsOpen(false)} className="h-11 rounded-full border border-border px-5 text-sm font-bold text-foreground hover:bg-muted">{labels.cancel}</button>
                      <SubmitButton labels={labels} />
                    </div>
                  </form>

                  {farm.role === 'owner' ? (
                    <form action={changeFarmProductionTypeAction} className="mt-6 border-t border-border pt-6">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="farmId" value={farm.id} />
                      <h3 className="text-base font-bold text-foreground">{productionLabels.change.title}</h3>
                      <p className="mt-1 text-sm leading-6 text-muted-foreground">{productionLabels.change.description}</p>
                      <div className="mt-4">
                        <FarmProductionTypePicker
                          labels={productionLabels}
                          defaultType={farm.farmType}
                          defaultProcessingEnabled={productionSettings.dairyProcessingEnabled}
                        />
                      </div>
                      <label className="mt-4 flex min-h-[44px] items-start gap-3 rounded-2xl border border-border bg-background p-4 focus-within:ring-2 focus-within:ring-ring">
                        <input required type="checkbox" name="impactConfirmed" className="h-4 w-4 accent-primary" />
                        <span className="text-sm leading-5 text-foreground">{productionLabels.change.impact}</span>
                      </label>
                      <div className="mt-4 flex justify-end">
                        <ProductionSubmitButton labels={productionLabels.change} />
                      </div>
                    </form>
                  ) : null}
                </div>
              </div>
            </ModalPortal>
          ) : null}
    </>
  );
}
