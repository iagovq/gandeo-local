'use client';

import { useState } from 'react';
import { Search, Tags, X } from 'lucide-react';
import { createLotAction } from '@/app/dashboard/actions';
import { ModalDialog } from '@/components/ui/ModalPortal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { Animal } from '@/lib/domain/animals/animal.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

type CreateLotModalProps = {
  locale: Locale;
  farmId: string;
  animals: Animal[];
  labels: Messages['dashboard']['animals'];
  variant?: 'compact' | 'action';
};

export function CreateLotModal({ locale, farmId, animals, labels, variant = 'compact' }: CreateLotModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAnimalIds, setSelectedAnimalIds] = useState<string[]>([]);
  const visibleAnimals = animals.filter((animal) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return [
      animal.earTag,
      animal.name,
      animal.breed,
    ].some((value) => value?.toLowerCase().includes(query));
  });
  const selectedAnimalIdsValue = selectedAnimalIds.join(',');
  const isAction = variant === 'action';

  function toggleAnimal(animalId: string) {
    setSelectedAnimalIds((current) =>
      current.includes(animalId)
        ? current.filter((id) => id !== animalId)
        : [...current, animalId],
    );
  }

  function selectVisibleAnimals() {
    setSelectedAnimalIds((current) =>
      Array.from(new Set([...current, ...visibleAnimals.map((animal) => animal.id)])),
    );
  }

  function closeModal() {
    setIsOpen(false);
    setSearchQuery('');
    setSelectedAnimalIds([]);
  }

  return (
    <>
      <button 
        type="button" 
        onClick={() => setIsOpen(true)}
        className={isAction
          ? 'group/action-card flex min-h-32 w-full min-w-0 flex-col items-center justify-center gap-4 rounded-[1.5rem] border border-border bg-card p-5 text-center shadow-sm transition duration-200 hover:-translate-y-1 hover:border-primary/50 hover:bg-primary/5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary sm:min-h-36 sm:p-6'
          : 'group flex h-full min-h-24 flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card px-4 py-4 text-center shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring'}
      >
        <div className={isAction
          ? 'grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/10 transition duration-200 group-hover/action-card:scale-105 group-hover/action-card:bg-primary group-hover/action-card:text-primary-foreground'
          : 'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary'}>
          <Tags className={isAction ? 'h-7 w-7' : 'h-6 w-6'} />
        </div>
        <span className={isAction ? 'block text-base font-bold text-foreground sm:text-lg' : 'text-sm font-bold leading-5 text-foreground'}>
          {labels.lots.addButton}
        </span>
      </button>

      {isOpen ? (
        <ModalDialog
          labelledBy="create-lot-title"
          onClose={closeModal}
          panelClassName="max-w-3xl"
        >
            <header className="flex items-start justify-between gap-4 border-b border-border p-5">
              <div>
                <p className="text-xs font-semibold uppercase text-primary">{labels.title}</p>
                <h3 id="create-lot-title" className="mt-1 text-2xl font-bold text-foreground">
                  {labels.lots.addTitle}
                </h3>
                <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
                  {labels.lots.addText}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="gandeo-touch-target group flex h-11 w-11 items-center justify-center rounded-full bg-muted/50 text-muted-foreground transition-all hover:bg-danger-muted hover:text-danger focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <X className="h-4 w-4 transition-transform group-hover:rotate-90 group-hover:scale-110" />
                <span className="sr-only">{labels.close}</span>
              </button>
            </header>

            <div className="p-5">
              <form action={createLotAction} className="grid gap-5">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="farmId" value={farmId} />
                <input type="hidden" name="animalIds" value={selectedAnimalIdsValue} />
                
                <div className="grid gap-4 md:grid-cols-[1.2fr_0.8fr]">
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-foreground">{labels.lots.name}</span>
                    <input name="name" required className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-foreground">{labels.lots.purpose}</span>
                    <SearchableSelect name="purpose" className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25">
                      <option value="fattening">{labels.lots.purposeLabels.fattening}</option>
                      <option value="breeding">{labels.lots.purposeLabels.breeding}</option>
                      <option value="sales">{labels.lots.purposeLabels.sales}</option>
                      <option value="quarantine">{labels.lots.purposeLabels.quarantine}</option>
                      <option value="pasture">{labels.lots.purposeLabels.pasture}</option>
                      <option value="other">{labels.lots.purposeLabels.other}</option>
                    </SearchableSelect>
                  </label>
                </div>

                <div className="rounded-2xl border border-border bg-background p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-bold text-foreground">{labels.lots.selectAnimals}</p>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">{labels.lots.membershipHelp}</p>
                    </div>
                    <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
                      {selectedAnimalIds.length} {labels.lots.selectedAnimals}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                    <label className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(event) => setSearchQuery(event.target.value)}
                        placeholder={labels.lots.searchAnimals}
                        className="h-10 w-full rounded-full border border-border bg-card pl-9 pr-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
                      />
                    </label>
                    <div className="flex gap-2">
                      <button type="button" onClick={selectVisibleAnimals} className="h-10 rounded-full border border-border bg-card px-3 text-xs font-bold text-primary hover:bg-muted">
                        {labels.lots.selectAllVisible}
                      </button>
                      <button type="button" onClick={() => setSelectedAnimalIds([])} className="h-10 rounded-full border border-border bg-card px-3 text-xs font-bold text-muted-foreground hover:bg-muted">
                        {labels.lots.clearSelection}
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
                    {visibleAnimals.length > 0 ? visibleAnimals.map((animal) => (
                      <label key={animal.id} className="flex cursor-pointer items-center gap-3 rounded-2xl border border-border bg-card px-3 py-3 transition hover:border-primary/40 hover:bg-muted/40">
                        <input
                          type="checkbox"
                          checked={selectedAnimalIds.includes(animal.id)}
                          onChange={() => toggleAnimal(animal.id)}
                          className="h-4 w-4 rounded border-border accent-[var(--primary)]"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-foreground">{animal.earTag}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {[animal.name, labels.sexLabels[animal.sex], animal.breed].filter(Boolean).join(' · ')}
                          </span>
                        </span>
                        <span className="rounded-full bg-muted px-2 py-1 text-[11px] font-bold text-muted-foreground">
                          {labels.statusLabels[animal.status]}
                        </span>
                      </label>
                    )) : (
                      <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                        {labels.lots.noAnimals}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 mt-2">
                  <button className="h-11 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90">
                    {labels.lots.save}
                  </button>
                  <button type="button" onClick={closeModal} className="h-11 rounded-full border border-border bg-card px-6 text-sm font-semibold text-foreground hover:bg-muted">
                    {labels.lots.cancel}
                  </button>
                </div>
              </form>
            </div>
        </ModalDialog>
      ) : null}
    </>
  );
}
