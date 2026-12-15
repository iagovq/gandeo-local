'use client';

import { useState } from 'react';

import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { BirthOffspring } from '@/lib/domain/reproduction/reproduction.types';
import type { Messages } from '@/lib/i18n/request';

type BirthLabels = Messages['dashboard']['breedingModule'];
type CalfDraft = {
  animalId?: string;
  earTag: string;
  name: string;
  sex: 'female' | 'male' | 'unknown';
  outcome: 'live' | 'stillborn';
  weightKg: string;
  sucklingStatus: 'alone' | 'needs_help' | 'not_suckling' | 'unknown';
  notes: string;
};

const inputClass = 'h-11 w-full min-w-0 rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25';
const textareaClass = 'w-full min-w-0 rounded-2xl border border-border bg-background px-3 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25';
const maxCalves = 8;

function toDraft(calf?: BirthOffspring): CalfDraft {
  return {
    animalId: calf?.animalId,
    earTag: calf?.animal?.earTag ?? '',
    name: calf?.animal?.name ?? '',
    sex: calf?.sex === 'female' || calf?.sex === 'male' ? calf.sex : 'unknown',
    outcome: calf?.outcome ?? 'live',
    weightKg: calf?.weightKg == null ? '' : String(calf.weightKg),
    sucklingStatus: calf?.sucklingStatus ?? 'unknown',
    notes: calf?.notes ?? '',
  };
}

export function BirthOffspringFields({
  labels,
  initial = [],
  editing = false,
}: {
  labels: BirthLabels;
  initial?: BirthOffspring[];
  editing?: boolean;
}) {
  const [calves, setCalves] = useState<CalfDraft[]>(() => {
    if (initial.length > 0) return initial.map((calf) => toDraft(calf));
    return editing ? [] : [toDraft()];
  });
  const fields = labels.birthFields;

  function updateCalf(index: number, patch: Partial<CalfDraft>) {
    setCalves((current) => current.map((calf, calfIndex) => calfIndex === index ? { ...calf, ...patch } : calf));
  }

  return (
    <section className="space-y-3 md:col-span-2" aria-labelledby="birth-calves-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 id="birth-calves-heading" className="text-sm font-semibold text-foreground">{fields.calvesTitle}</h4>
        {calves.length < maxCalves ? (
          <button
            type="button"
            onClick={() => setCalves((current) => [...current, toDraft()])}
            className="gandeo-touch-target rounded-xl border border-border px-3 py-2 text-sm font-semibold text-primary hover:bg-muted"
          >
            {fields.addCalf}
          </button>
        ) : null}
      </div>
      <input type="hidden" name="offspring" value={JSON.stringify(calves)} />
      {calves.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">{fields.pendingTagHelp}</p>
      ) : null}
      {calves.map((calf, index) => (
        <fieldset key={calf.animalId ?? index} className="grid min-w-0 gap-3 rounded-2xl border border-border bg-background p-3 md:grid-cols-2">
          <legend className="px-1 text-xs font-semibold text-muted-foreground">{fields.calfTitle.replace('{number}', String(index + 1))}</legend>
          {calf.animalId ? <input type="hidden" name={`offspringAnimalId${index}`} value={calf.animalId} /> : null}
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-foreground">{fields.calfTag}</span>
            <input
              value={calf.earTag}
              onChange={(event) => updateCalf(index, { earTag: event.target.value.toLocaleUpperCase() })}
              placeholder={fields.calfTagPlaceholder}
              className={inputClass}
            />
            {!calf.earTag.trim() ? <span className="mt-1 block text-xs font-medium text-warning">{fields.pendingTagHelp}</span> : null}
          </label>
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-foreground">{fields.sex}</span>
            <SearchableSelect value={calf.sex} onValueChange={(value) => updateCalf(index, { sex: value as CalfDraft['sex'] })} className={inputClass}>
              {Object.entries(labels.calvesSexLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </SearchableSelect>
          </label>
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-foreground">{fields.outcome}</span>
            <SearchableSelect value={calf.outcome} onValueChange={(value) => updateCalf(index, { outcome: value as CalfDraft['outcome'], sucklingStatus: value === 'stillborn' ? 'unknown' : calf.sucklingStatus })} className={inputClass}>
              {Object.entries(labels.calvesOutcomeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </SearchableSelect>
          </label>
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-foreground">{fields.weight}</span>
            <input type="number" min="0.1" max="200" step="0.1" value={calf.weightKg} onChange={(event) => updateCalf(index, { weightKg: event.target.value })} className={inputClass} />
          </label>
          <details className="rounded-xl border border-border p-3 md:col-span-2" open={Boolean(calf.name || calf.notes || calf.sucklingStatus !== 'unknown')}>
            <summary className="cursor-pointer text-sm font-semibold text-foreground">{labels.optionalDetails}</summary>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-foreground">{fields.calfName}</span>
            <input value={calf.name} onChange={(event) => updateCalf(index, { name: event.target.value })} className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-foreground">{fields.suckling}</span>
            <SearchableSelect value={calf.sucklingStatus} disabled={calf.outcome === 'stillborn'} onValueChange={(value) => updateCalf(index, { sucklingStatus: value as CalfDraft['sucklingStatus'] })} className={inputClass}>
              {Object.entries(labels.sucklingLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </SearchableSelect>
          </label>
          <label className="block md:col-span-2">
            <span className="mb-2 block text-sm font-medium text-foreground">{fields.calfNotes}</span>
            <textarea value={calf.notes} onChange={(event) => updateCalf(index, { notes: event.target.value })} rows={2} className={textareaClass} />
          </label>
            </div>
          </details>
          {!calf.animalId && calves.length > (editing ? 0 : 1) ? (
            <button type="button" onClick={() => setCalves((current) => current.filter((_, calfIndex) => calfIndex !== index))} className="gandeo-touch-target justify-self-start rounded-lg px-2 py-1 text-sm font-semibold text-danger hover:bg-danger-muted md:col-span-2">
              {fields.removeCalf}
            </button>
          ) : null}
        </fieldset>
      ))}
    </section>
  );
}
