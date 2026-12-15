export type SearchableOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

export function normalizeSearchText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim();
}

export function filterSearchableOptions(options: SearchableOption[], query: string) {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return options;

  return options.filter((option) => normalizeSearchText(option.label).includes(normalizedQuery));
}
