'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { createAnimalAction } from '@/app/dashboard/actions';
import { AnimalFormFields } from '@/components/dashboard/AnimalFormFields';
import { ModalDialog } from '@/components/ui/ModalPortal';
import type { Lot } from '@/lib/domain/lots/lot.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

type CreateAnimalModalProps = {
  locale: Locale;
  farmId: string;
  labels: Messages['dashboard']['animals'];
  lots: Lot[];
  canUseLots?: boolean;
  variant?: 'compact' | 'action';
};

export function CreateAnimalModal({ locale, farmId, labels, lots, canUseLots = true, variant = 'compact' }: CreateAnimalModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const isAction = variant === 'action';

  return (
    <>
      <button 
        type="button" 
        onClick={() => setIsOpen(true)}
        className={isAction
          ? 'group/action-card flex min-h-32 w-full min-w-0 flex-col items-center justify-center gap-4 rounded-[1.5rem] border border-primary/25 bg-primary p-5 text-center text-primary-foreground shadow-sm shadow-primary/15 transition duration-200 hover:-translate-y-1 hover:border-primary/50 hover:bg-primary/95 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary sm:min-h-36 sm:p-6'
          : 'group flex h-full min-h-24 flex-col items-center justify-center gap-3 rounded-2xl border border-primary/25 bg-primary px-4 py-4 text-center text-primary-foreground shadow-sm shadow-primary/15 transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-ring'}
      >
        <div className={isAction
          ? 'grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-primary-foreground/15 transition duration-200 group-hover/action-card:scale-105 group-hover/action-card:bg-primary-foreground/25'
          : 'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-foreground/15'}>
          <Plus className={isAction ? 'h-7 w-7' : 'h-6 w-6'} />
        </div>
        <span className={isAction ? 'block text-base font-bold sm:text-lg' : 'text-sm font-bold leading-5'}>
          {labels.addButton}
        </span>
      </button>

      {isOpen ? (
        <ModalDialog
          labelledBy="create-animal-title"
          onClose={() => setIsOpen(false)}
          panelClassName="max-w-2xl"
        >
            <header className="flex items-start justify-between gap-4 border-b border-border p-5">
              <div>
                <p className="text-xs font-semibold uppercase text-primary">{labels.title}</p>
                <h3 id="create-animal-title" className="mt-1 text-2xl font-bold text-foreground">
                  {labels.addTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="gandeo-touch-target group flex h-11 w-11 items-center justify-center rounded-full bg-muted/50 text-muted-foreground transition-all hover:bg-danger-muted hover:text-danger focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <X className="h-4 w-4 transition-transform group-hover:rotate-90 group-hover:scale-110" />
                <span className="sr-only">{labels.close}</span>
              </button>
            </header>

            <div className="p-5">
              <form action={createAnimalAction} className="grid gap-5 md:grid-cols-2">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="farmId" value={farmId} />
                
                <AnimalFormFields locale={locale} labels={labels} lots={lots} canUseLots={canUseLots} />

                <div className="flex flex-wrap gap-2 md:col-span-2 mt-2">
                  <button className="h-11 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">
                    {labels.save}
                  </button>
                  <button type="button" onClick={() => setIsOpen(false)} className="h-11 rounded-full border border-border bg-card px-6 text-sm font-semibold text-foreground hover:bg-muted">
                    {labels.cancel}
                  </button>
                </div>
              </form>
            </div>
        </ModalDialog>
      ) : null}
    </>
  );
}
