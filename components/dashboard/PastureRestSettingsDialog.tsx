'use client';

import { useState } from 'react';
import { Settings2, X } from 'lucide-react';

import { updatePastureRestSettingsAction } from '@/app/dashboard/actions';
import { ModalDialog } from '@/components/ui/ModalPortal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { pastureFieldClass, type PastureLabels } from '@/components/dashboard/PastureFormFields';
import type { Locale } from '@/lib/i18n/config';

const TARGET_OPTIONS = [16, 21, 30, 35, 45, 60, 90, 120];

type PastureRestSettingsDialogProps = {
  locale: Locale;
  farmId: string;
  labels: PastureLabels;
  currentTargetDays: number;
  canEdit: boolean;
};

export function PastureRestSettingsDialog({ locale, farmId, labels, currentTargetDays, canEdit }: PastureRestSettingsDialogProps) {
  const [isOpen, setIsOpen] = useState(false);

  if (!canEdit) return null;

  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 text-xs font-bold text-primary transition hover:bg-primary/15 focus:outline-none focus:ring-2 focus:ring-primary" aria-label={labels.mapRestSettings}>
        <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
        {labels.mapRestSettings}
      </button>
      {isOpen ? <ModalDialog labelledBy="pasture-rest-settings-title" onClose={() => setIsOpen(false)} panelClassName="max-w-xl">
        <header className="flex items-start justify-between gap-4 border-b border-border p-5">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><Settings2 className="h-5 w-5" aria-hidden="true" /></span>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">{labels.mapRestLegendTitle}</p>
              <h2 id="pasture-rest-settings-title" className="mt-1 text-xl font-bold text-foreground">{labels.mapRestSettingsTitle}</h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{labels.mapRestSettingsText}</p>
            </div>
          </div>
          <button type="button" onClick={() => setIsOpen(false)} className="gandeo-touch-target flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted/50 text-muted-foreground transition hover:bg-danger-muted hover:text-danger focus:outline-none focus:ring-2 focus:ring-primary" aria-label={labels.close}><X className="h-4 w-4" aria-hidden="true" /></button>
        </header>
        <form action={updatePastureRestSettingsAction} className="grid gap-4 p-5">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="farmId" value={farmId} />
          <label className="grid gap-2 text-sm font-medium text-foreground">
            <span>{labels.mapRestTargetDays}</span>
            <SearchableSelect name="targetDays" defaultValue={String(currentTargetDays)} className={pastureFieldClass}>
              {TARGET_OPTIONS.map((days) => <option key={days} value={days}>{days} {labels.mapDays}</option>)}
            </SearchableSelect>
            <span className="text-xs leading-5 text-muted-foreground">{labels.mapRestTargetHelp}</span>
          </label>
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            <button type="submit" className="h-11 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground transition hover:bg-primary/90">{labels.mapRestSave}</button>
            <button type="button" onClick={() => setIsOpen(false)} className="h-11 rounded-full border border-border bg-background px-6 text-sm font-semibold text-foreground transition hover:bg-muted">{labels.cancel}</button>
          </div>
        </form>
      </ModalDialog> : null}
    </>
  );
}
