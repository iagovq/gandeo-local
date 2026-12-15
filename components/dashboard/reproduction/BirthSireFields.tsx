'use client';

import { useState } from 'react';

import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { Animal } from '@/lib/domain/animals/animal.types';
import type { Messages } from '@/lib/i18n/request';

type Labels = Messages['dashboard']['breedingModule'];

const inputClass = 'h-11 w-full min-w-0 rounded-2xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/25';

export function BirthSireFields({
  animals,
  labels,
  initialSireId = '',
  initialSireName = '',
  initialUnknown = true,
}: {
  animals: Animal[];
  labels: Labels;
  initialSireId?: string;
  initialSireName?: string;
  initialUnknown?: boolean;
}) {
  const [sireId, setSireId] = useState(initialSireId);
  const [sireName, setSireName] = useState(initialSireName);
  const [unknown, setUnknown] = useState(initialUnknown);

  function chooseSire(value: string) {
    setSireId(value);
    if (value) {
      setSireName('');
      setUnknown(false);
    }
  }

  function enterExternalSire(value: string) {
    setSireName(value);
    if (value.trim()) {
      setSireId('');
      setUnknown(false);
    }
  }

  function markUnknown(checked: boolean) {
    setUnknown(checked);
    if (checked) {
      setSireId('');
      setSireName('');
    }
  }

  return (
    <>
      <label className="block min-w-0">
        <span className="mb-2 block text-sm font-medium text-foreground">{labels.birthFields.sire}</span>
        <SearchableSelect name="sireId" value={sireId} onValueChange={chooseSire} className={inputClass}>
          <option value="">{labels.fields.selectSire}</option>
          {animals.filter((animal) => animal.sex === 'male' && (animal.status === 'active' || animal.id === initialSireId)).map((animal) => (
            <option key={animal.id} value={animal.id}>{animal.earTag ?? labels.birthFields.pendingTag}{animal.name ? ` · ${animal.name}` : ''}</option>
          ))}
        </SearchableSelect>
      </label>
      <label className="block min-w-0">
        <span className="mb-2 block text-sm font-medium text-foreground">{labels.birthFields.externalSire}</span>
        <input name="sireName" value={sireName} onChange={(event) => enterExternalSire(event.target.value)} maxLength={160} className={inputClass} />
      </label>
      <label className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3 text-sm text-foreground md:col-span-2">
        <input type="checkbox" name="sireUnknown" value="true" checked={unknown} onChange={(event) => markUnknown(event.target.checked)} className="h-4 w-4 accent-primary" />
        {labels.birthFields.sireUnknown}
      </label>
      <p className="text-xs text-muted-foreground md:col-span-2">{labels.birthFields.sireHelp}</p>
    </>
  );
}
