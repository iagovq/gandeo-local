'use client';

import type { Animal } from '@/lib/domain/animals/animal.types';
import type { Lot } from '@/lib/domain/lots/lot.types';
import type { Locale } from '@/lib/i18n/config';
import { getTodayInputValue } from '@/lib/i18n/date';
import type { Messages } from '@/lib/i18n/request';
import { useAnimalMessages } from '@/components/dashboard/AnimalMessagesContext';
import { SearchableSelect } from '@/components/ui/SearchableSelect';

type AnimalFormFieldsProps = {
  labels: Messages['dashboard']['animals'];
  locale: Locale;
  lots: Lot[];
  animal?: Animal;
  includeExitDate?: boolean;
  canUseLots?: boolean;
};

export function AnimalFormFields({
  labels,
  lots,
  animal,
  includeExitDate = false,
  canUseLots = true,
}: AnimalFormFieldsProps) {
  const breedOptions = useAnimalMessages().breedingModule.sireBreedOptions;

  return (
    <>
      {canUseLots ? (
        <label className="block">
          <span className="mb-2 block text-sm font-medium text-foreground">{labels.lot}</span>
          <SearchableSelect
            name="lotId"
            defaultValue={animal?.lotId ?? ''}
            className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
          >
            <option value="">{labels.noLot}</option>
            {lots.map((lot) => (
              <option key={lot.id} value={lot.id}>{lot.name}</option>
            ))}
          </SearchableSelect>
        </label>
      ) : null}
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-foreground">{labels.earTag}</span>
        {animal && !animal.earTag ? <span className="mb-2 block rounded-xl border border-warning/30 bg-warning-muted px-3 py-2 text-xs leading-5 text-warning">{labels.pendingEarTagHelp}</span> : null}
        <input
          required
          name="earTag"
          defaultValue={animal?.earTag ?? ''}
          placeholder={labels.earTagPlaceholder}
          className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
        />
      </label>
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-foreground">{labels.name}</span>
        <input
          name="name"
          defaultValue={animal?.name ?? ''}
          className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
        />
      </label>
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-foreground">{labels.sex}</span>
        <SearchableSelect
          name="sex"
          defaultValue={animal?.sex ?? 'unknown'}
          className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
        >
          <option value="unknown">{labels.sexLabels.unknown}</option>
          <option value="female">{labels.sexLabels.female}</option>
          <option value="male">{labels.sexLabels.male}</option>
        </SearchableSelect>
      </label>
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-foreground">{labels.status}</span>
        <SearchableSelect
          name="status"
          defaultValue={animal?.status ?? 'active'}
          className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
        >
          <option value="active">{labels.statusLabels.active}</option>
          <option value="sold">{labels.statusLabels.sold}</option>
          <option value="dead">{labels.statusLabels.dead}</option>
          <option value="missing">{labels.statusLabels.missing}</option>
          <option value="archived">{labels.statusLabels.archived}</option>
        </SearchableSelect>
      </label>
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-foreground">{labels.birthDate}</span>
        <input
          type="date"
          name="birthDate"
          defaultValue={animal?.birthDate ?? ''}
          className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
        />
      </label>
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-foreground">{labels.entryDate}</span>
        <input
          type="date"
          name="entryDate"
          defaultValue={animal?.entryDate ?? (animal ? '' : getTodayInputValue())}
          className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
        />
      </label>
      {includeExitDate ? (
        <label className="block">
          <span className="mb-2 block text-sm font-medium text-foreground">{labels.exitDate}</span>
          <input
            type="date"
            name="exitDate"
            defaultValue={animal?.exitDate ?? ''}
            className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
          />
        </label>
      ) : null}
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-foreground">{labels.breed}</span>
        <SearchableSelect
          name="breed"
          defaultValue={animal?.breed ?? ''}
          placeholder={labels.breedPlaceholder}
          allowCustomValue
          className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
        >
          <option value="">{labels.breedUnspecified}</option>
          {Object.entries(breedOptions)
            .filter(([value]) => value !== 'No consta')
            .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SearchableSelect>
        <span className="mt-1 block text-xs leading-5 text-muted-foreground">{labels.breedHelp}</span>
      </label>
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-foreground">{labels.origin}</span>
        <input
          name="origin"
          defaultValue={animal?.origin ?? ''}
          className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
        />
      </label>
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-foreground">{labels.motherEarTag}</span>
        <input
          name="motherEarTag"
          defaultValue={animal?.motherEarTag ?? ''}
          className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
        />
      </label>
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-foreground">{labels.ixpStatus}</span>
        <SearchableSelect
          name="ixpStatus"
          defaultValue={animal?.ixpStatus ?? 'none'}
          className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
        >
          <option value="none">{labels.ixpStatuses.none}</option>
          <option value="pending">{labels.ixpStatuses.pending}</option>
          <option value="inscribed">{labels.ixpStatuses.inscribed}</option>
          <option value="rejected">{labels.ixpStatuses.rejected}</option>
        </SearchableSelect>
      </label>
      <label className="block md:col-span-1">
        <span className="mb-2 block text-sm font-medium text-foreground">{labels.ixpDate}</span>
        <input
          type="date"
          name="ixpDate"
          defaultValue={animal?.ixpDate ?? ''}
          className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
        />
      </label>
      <label className="block md:col-span-2">
        <span className="mb-2 block text-sm font-medium text-foreground">{labels.notes}</span>
        <textarea
          name="notes"
          defaultValue={animal?.notes ?? ''}
          rows={3}
          className="w-full rounded-2xl border border-border bg-card px-3 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
        />
      </label>
    </>
  );
}
