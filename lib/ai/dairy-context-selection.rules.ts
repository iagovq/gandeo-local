const monthNumbers = new Map([
  ['xaneiro', '01'], ['enero', '01'], ['febreiro', '02'], ['febrero', '02'],
  ['marzo', '03'], ['abril', '04'], ['maio', '05'], ['mayo', '05'],
  ['xuño', '06'], ['junio', '06'], ['xullo', '07'], ['julio', '07'],
  ['agosto', '08'], ['setembro', '09'], ['septiembre', '09'],
  ['outubro', '10'], ['octubre', '10'], ['novembro', '11'], ['noviembre', '11'],
  ['decembro', '12'], ['diciembre', '12'],
]);

export type DairyDateScope = { year?: string; month?: string; day?: string; throughDate?: string };

export function getDairyDateScopes(text: string, referenceDate: string): DairyDateScope[] {
  const scopes = new Map<string, DairyDateScope>();
  const exactMonths = new Set<string>();
  const dayMonthMonths = new Set<string>();
  const add = (scope: DairyDateScope) => {
    if (scope.month && (!/^\d{2}$/.test(scope.month) || Number(scope.month) < 1 || Number(scope.month) > 12)) return;
    if (scope.day && (!/^\d{2}$/.test(scope.day) || Number(scope.day) < 1 || Number(scope.day) > 31)) return;
    if (scope.year && !/^20\d{2}$/.test(scope.year)) return;
    if (scope.throughDate && !/^20\d{2}-\d{2}-\d{2}$/.test(scope.throughDate)) return;
    if (scope.year && scope.month && scope.day) {
      const parsed = new Date(`${scope.year}-${scope.month}-${scope.day}T12:00:00Z`);
      if (parsed.toISOString().slice(0, 10) !== `${scope.year}-${scope.month}-${scope.day}`) return;
    }
    const key = `${scope.year ?? '*'}-${scope.month ?? '*'}-${scope.day ?? '*'}-${scope.throughDate ?? '*'}`;
    scopes.set(key, scope);
  };
  for (const match of text.matchAll(/\b(20\d{2})-(\d{2})-(\d{2})\b/g)) {
    add({ year: match[1], month: match[2], day: match[3] });
    exactMonths.add(match[2]);
  }
  for (const match of text.matchAll(/\b(\d{1,2})[/.](\d{1,2})(?:[/.](20\d{2}))?\b/g)) {
    const month = match[2].padStart(2, '0');
    dayMonthMonths.add(month);
    add({ year: match[3] ?? referenceDate.slice(0, 4), month, day: match[1].padStart(2, '0') });
  }
  for (const [term, offset] of [['hoy', 0], ['today', 0], ['ayer', -1], ['onte', -1], ['anteayer', -2], ['antonte', -2]] as const) {
    if (!new RegExp(`\\b${term}\\b`, 'i').test(text)) continue;
    const date = new Date(`${referenceDate}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + offset);
    add({ year: String(date.getUTCFullYear()), month: String(date.getUTCMonth() + 1).padStart(2, '0'), day: String(date.getUTCDate()).padStart(2, '0') });
  }
  for (const match of text.matchAll(/\b(\d{1,2})\s+de\s+(xaneiro|enero|febreiro|febrero|marzo|abril|maio|mayo|xuño|junio|xullo|julio|agosto|setembro|septiembre|outubro|octubre|novembro|noviembre|decembro|diciembre)(?:\s+de\s+(20\d{2}))?\b/giu)) {
    const month = monthNumbers.get(match[2].toLocaleLowerCase());
    if (month) {
      dayMonthMonths.add(month);
      add({ year: match[3] ?? referenceDate.slice(0, 4), month, day: match[1].padStart(2, '0') });
    }
  }
  const yearSearchText = text
    .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}[/.]\d{1,2}[/.]20\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}\s+de\s+(?:xaneiro|enero|febreiro|febrero|marzo|abril|maio|mayo|xuño|junio|xullo|julio|agosto|setembro|septiembre|outubro|octubre|novembro|noviembre|decembro|diciembre)(?:\s+de\s+20\d{2})?\b/giu, ' ');
  const years = [...yearSearchText.matchAll(/\b(20\d{2})\b/g)].map((match) => match[1]);
  const currentYearRequested = /\b(este año|este ano|neste ano|neste año|this year)\b/i.test(text);
  if (currentYearRequested) years.push(referenceDate.slice(0, 4));
  const untilNow = /\b(hasta ahora|hasta hoy|ata agora|ata hoxe|so far|to date)\b/i.test(text);
  if (/\b(este mes|neste mes|this month)\b/i.test(text)) {
    add({ year: referenceDate.slice(0, 4), month: referenceDate.slice(5, 7), throughDate: referenceDate });
  }
  if (/\b(mes pasado|mes anterior|último mes|ultimo mes|last month)\b/i.test(text)) {
    const previousMonth = new Date(`${referenceDate}T12:00:00Z`);
    previousMonth.setUTCDate(1);
    previousMonth.setUTCMonth(previousMonth.getUTCMonth() - 1);
    add({ year: String(previousMonth.getUTCFullYear()), month: String(previousMonth.getUTCMonth() + 1).padStart(2, '0') });
  }
  for (const year of new Set(years)) add({ year });
  for (const [monthName, month] of monthNumbers) {
    const expression = new RegExp(`\\b${monthName}\\b`, 'i');
    if (expression.test(text) && !exactMonths.has(month) && !dayMonthMonths.has(month)) {
      const year = years.at(-1) ?? (untilNow ? referenceDate.slice(0, 4) : undefined);
      add({ ...(year ? { year } : {}), month, ...(untilNow && year === referenceDate.slice(0, 4) && month === referenceDate.slice(5, 7) ? { throughDate: referenceDate } : {}) });
    }
  }
  return [...scopes.values()];
}

export function dateMatchesDairyScopes(value: string | null | undefined, scopes: DairyDateScope[]) {
  if (!value || scopes.length === 0) return false;
  const date = value.slice(0, 10);
  return scopes.some((scope) => {
    if (scope.year && !date.startsWith(`${scope.year}-`)) return false;
    if (scope.month && date.slice(5, 7) !== scope.month) return false;
    if (scope.day && date.slice(8, 10) !== scope.day) return false;
    if (scope.throughDate && date > scope.throughDate) return false;
    return true;
  });
}

export function selectDairyContextRows<T>(
  rows: T[],
  dateOf: (row: T) => string | null | undefined,
  scopes: DairyDateScope[],
  limit: number,
  pinnedRows: T[] = [],
) {
  const matching = scopes.length > 0 ? rows.filter((row) => dateMatchesDairyScopes(dateOf(row), scopes)) : [];
  const selected = new Set<T>([...matching, ...rows.slice(0, limit), ...pinnedRows]);
  const selectedRows = rows.filter((row) => selected.has(row));
  return {
    rows: selectedRows,
    totalMatching: rows.length,
    periodMatches: matching.length,
    omitted: Math.max(0, rows.length - selectedRows.length),
    selection: scopes.length > 0 ? 'requested-period-plus-recent' as const : 'most-recent' as const,
  };
}
