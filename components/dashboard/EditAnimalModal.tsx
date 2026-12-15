'use client';

import { updateAnimalAction, retireAnimalAction } from '@/app/dashboard/actions';
import { X } from 'lucide-react';
import { AnimalFormFields } from '@/components/dashboard/AnimalFormFields';
import { ModalDialog } from '@/components/ui/ModalPortal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { Animal } from '@/lib/domain/animals/animal.types';
import type { Lot } from '@/lib/domain/lots/lot.types';
import type { Locale } from '@/lib/i18n/config';
import { getTodayInputValue } from '@/lib/i18n/date';
import type { Messages } from '@/lib/i18n/request';

type EditAnimalModalProps = {
  locale: Locale;
  farmId: string;
  animal: Animal;
  labels: Messages['dashboard']['animals'];
  lots: Lot[];
  canUseLots?: boolean;
  onClose: () => void;
};

export function EditAnimalModal({ locale, farmId, animal, labels, lots, canUseLots = true, onClose }: EditAnimalModalProps) {
  const fieldClass = 'h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25';
  const textareaClass = 'w-full rounded-2xl border border-border bg-card px-3 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25';

  return (
    <ModalDialog
      labelledBy="edit-animal-title"
      onClose={onClose}
      panelClassName="max-w-2xl"
    >
        <header className="flex items-start justify-between gap-4 border-b border-border p-5">
          <div>
            <p className="text-xs font-semibold uppercase text-primary">{labels.title}</p>
            <h3 id="edit-animal-title" className="mt-1 text-2xl font-bold text-foreground">
              {labels.edit} {animal.earTag}
            </h3>
          </div>
            <button
              type="button"
              onClick={onClose}
              className="gandeo-touch-target group flex h-11 w-11 items-center justify-center rounded-full bg-muted/50 text-muted-foreground transition-all hover:bg-danger-muted hover:text-danger focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <X className="h-4 w-4 transition-transform group-hover:rotate-90 group-hover:scale-110" />
            <span className="sr-only">{labels.close}</span>
          </button>
        </header>

        <div className="p-5">
          <form action={updateAnimalAction} className="grid gap-5 md:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="farmId" value={farmId} />
            <input type="hidden" name="animalId" value={animal.id} />
            
            <AnimalFormFields locale={locale} labels={labels} lots={lots} animal={animal} includeExitDate canUseLots={canUseLots} />

            <div className="flex flex-wrap gap-2 md:col-span-2 mt-2">
              <button className="h-11 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">
                {labels.saveChanges}
              </button>
              <button type="button" onClick={onClose} className="h-11 rounded-full border border-border bg-card px-6 text-sm font-semibold text-foreground hover:bg-muted">
                {labels.cancel}
              </button>
            </div>
          </form>

          {animal.status === 'active' ? (
            <div className="mt-8 pt-6 border-t border-border">
              <h4 className="mb-4 text-lg font-bold text-danger">{labels.retireTitle}</h4>
              <form action={retireAnimalAction} className="grid gap-5 md:grid-cols-2">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="farmId" value={farmId} />
                <input type="hidden" name="animalId" value={animal.id} />
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.retire.reason}</span>
                  <SearchableSelect name="reason" className={fieldClass}>
                    <option value="sold">{labels.retire.reasons.sold}</option>
                    <option value="dead">{labels.retire.reasons.dead}</option>
                    <option value="slaughtered">{labels.retire.reasons.slaughtered}</option>
                    <option value="exported">{labels.retire.reasons.exported}</option>
                    <option value="other">{labels.retire.reasons.other}</option>
                  </SearchableSelect>
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.retire.date}</span>
                  <input required type="date" name="date" defaultValue={getTodayInputValue()} className={fieldClass} />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.retire.destination}</span>
                  <input name="destination" className={fieldClass} />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.retire.price}</span>
                  <input name="price" inputMode="decimal" className={fieldClass} />
                </label>
                <label className="block md:col-span-2">
                  <span className="mb-2 block text-sm font-medium text-foreground">{labels.notes}</span>
                  <textarea name="notes" rows={2} className={textareaClass} />
                </label>
                <div className="md:col-span-2">
                  <button className="h-11 rounded-full border border-danger/25 bg-danger-muted px-6 text-sm font-semibold text-danger hover:bg-danger/10">
                    {labels.retire.submit}
                  </button>
                </div>
              </form>
            </div>
          ) : null}
        </div>
    </ModalDialog>
  );
}
