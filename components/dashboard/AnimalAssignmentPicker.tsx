'use client';

import { useId, useMemo, useState } from 'react';
import { Search } from 'lucide-react';

import type { Animal } from '@/lib/domain/animals/animal.types';
import { getAnimalSearchOptions } from '@/lib/ui/animal-search';
import { filterSearchableOptions } from '@/lib/ui/searchable-options';

type AnimalAssignmentPickerProps = {
  animals: Array<Pick<Animal, 'id' | 'earTag' | 'name'>>;
  selectedAnimalIds: string[];
  fieldName?: string;
  searchPlaceholder: string;
  noMatchesLabel: string;
  noNameLabel: string;
};

function availableSelectedIds(
  animals: Array<Pick<Animal, 'id' | 'earTag' | 'name'>>,
  selectedAnimalIds: string[],
) {
  const availableIds = new Set(animals.map((animal) => animal.id));
  return Array.from(new Set(selectedAnimalIds.filter((animalId) => availableIds.has(animalId))));
}

export function AnimalAssignmentPicker({
  animals,
  selectedAnimalIds,
  fieldName = 'animalIds',
  searchPlaceholder,
  noMatchesLabel,
  noNameLabel,
}: AnimalAssignmentPickerProps) {
  const searchId = useId();
  const options = useMemo(() => getAnimalSearchOptions(animals), [animals]);
  const animalsById = useMemo(() => new Map(animals.map((animal) => [animal.id, animal])), [animals]);
  const [query, setQuery] = useState('');
  const [checkedAnimalIds, setCheckedAnimalIds] = useState(() => availableSelectedIds(animals, selectedAnimalIds));
  const filteredOptions = useMemo(() => filterSearchableOptions(options, query), [options, query]);

  function toggleAnimal(animalId: string) {
    setCheckedAnimalIds((current) => (
      current.includes(animalId)
        ? current.filter((id) => id !== animalId)
        : [...current, animalId]
    ));
  }

  return (
    <div className="grid gap-3">
      <label htmlFor={searchId} className="sr-only">
        {searchPlaceholder}
      </label>
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={searchPlaceholder}
          autoComplete="off"
          className="h-11 w-full rounded-2xl border border-border bg-background pl-10 pr-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
      </div>

      <div className="grid max-h-[40vh] gap-2 overflow-auto pr-1">
        {filteredOptions.length > 0 ? filteredOptions.map((option) => {
          const animal = animalsById.get(option.value);
          if (!animal) return null;

          return (
            <label
              key={animal.id}
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-background px-3 py-2 text-sm hover:bg-muted/50"
            >
              <input
                type="checkbox"
                checked={checkedAnimalIds.includes(animal.id)}
                onChange={() => toggleAnimal(animal.id)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              <span className="min-w-0">
                <span className="block truncate font-semibold text-foreground">{animal.earTag}</span>
                <span className="block truncate text-xs text-muted-foreground">{animal.name || noNameLabel}</span>
              </span>
            </label>
          );
        }) : (
          <p className="rounded-xl border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
            {noMatchesLabel}
          </p>
        )}
      </div>

      {checkedAnimalIds.map((animalId) => (
        <input key={animalId} type="hidden" name={fieldName} value={animalId} />
      ))}
    </div>
  );
}
