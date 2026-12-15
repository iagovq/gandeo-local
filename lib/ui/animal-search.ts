import type { Animal } from '@/lib/domain/animals/animal.types';
import type { SearchableOption } from '@/lib/ui/searchable-options';

type AnimalSearchItem = Pick<Animal, 'id' | 'earTag' | 'name'>;

export function getAnimalSearchOptions(animals: AnimalSearchItem[]): SearchableOption[] {
  return animals.map((animal) => ({
    value: animal.id,
    label: animal.name ? `${animal.earTag ?? '—'} · ${animal.name}` : animal.earTag ?? '—',
  }));
}
