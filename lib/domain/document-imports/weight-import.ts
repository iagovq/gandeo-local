import type { ExtractedWeight } from '@/lib/ai/document-extraction.schema';
import type { NormalizedDocumentTable } from '@/lib/document-reading/tabular-document';
import type { WeightSource } from '@/lib/domain/weight/weight.types';
import { validateWeightImportFields } from '../weight/weight-import.rules.ts';

const columnAliases = {
  animal: ['crotal', 'identificacion', 'id_animal', 'numero_crotal'],
  date: ['fecha', 'fecha_pesada', 'fecha_peso', 'data', 'data_pesaxe'],
  weight: ['peso', 'peso_kg', 'peso_kilos', 'weight', 'weight_kg'],
  source: ['fuente', 'origen', 'metodo', 'source'],
  notes: ['notas', 'observaciones', 'comentarios'],
} as const;

function getColumn(headers: string[], aliases: readonly string[]) {
  return headers.find((header) => aliases.includes(header)) ?? null;
}

function getValue(values: Record<string, string>, column: string | null) {
  return column ? String(values[column] ?? '').trim() : '';
}

function normalizeDate(value: string) {
  const isoMatch = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const localMatch = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const match = isoMatch
    ? { year: isoMatch[1], month: isoMatch[2], day: isoMatch[3] }
    : localMatch
      ? { year: localMatch[3], month: localMatch[2], day: localMatch[1] }
      : null;

  if (!match) {
    return value || null;
  }

  return `${match.year.padStart(4, '0')}-${match.month.padStart(2, '0')}-${match.day.padStart(2, '0')}`;
}

function normalizeWeight(value: string) {
  if (!value) {
    return null;
  }

  const compact = value.replace(/\s/g, '');
  const decimal = compact.includes(',') && compact.includes('.')
    ? compact.replace(/\./g, '').replace(',', '.')
    : compact.replace(',', '.');
  return Number(decimal);
}

function normalizeSource(value: string): { source: WeightSource; unknown: boolean } {
  const normalized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase();

  if (['bascula', 'scale'].includes(normalized)) {
    return { source: 'scale', unknown: false };
  }

  if (['estimacion', 'estimate'].includes(normalized)) {
    return { source: 'estimate', unknown: false };
  }

  return {
    source: 'manual',
    unknown: Boolean(normalized && normalized !== 'manual'),
  };
}

function getColumns(table: NormalizedDocumentTable) {
  const columns = {
    animal: getColumn(table.headers, columnAliases.animal),
    date: getColumn(table.headers, columnAliases.date),
    weight: getColumn(table.headers, columnAliases.weight),
    source: getColumn(table.headers, columnAliases.source),
    notes: getColumn(table.headers, columnAliases.notes),
  };

  return columns.animal && columns.date && columns.weight ? columns : null;
}

export function extractWeightImport(
  tables: NormalizedDocumentTable[],
  contentHash: string,
  today = new Date(),
) {
  const weights: ExtractedWeight[] = [];

  for (const table of tables) {
    const columns = getColumns(table);
    if (!columns) {
      continue;
    }

    for (const row of table.rows) {
      const actionId = `weight:${table.id}:${row.source.row}`;
      const animalEarTag = getValue(row.values, columns.animal).toUpperCase() || null;
      const rawDate = getValue(row.values, columns.date);
      const normalizedDate = normalizeDate(rawDate);
      const rawWeight = getValue(row.values, columns.weight);
      const weightKg = normalizeWeight(rawWeight);
      const normalizedSource = normalizeSource(getValue(row.values, columns.source));
      const validation = validateWeightImportFields({
        animalEarTag,
        weightDate: normalizedDate,
        weightKg,
        source: normalizedSource.source,
        notes: getValue(row.values, columns.notes) || null,
        sourceWasUnknown: normalizedSource.unknown,
      }, today);

      weights.push({
        actionId,
        sourceFingerprint: `${contentHash}:${actionId}`,
        animalEarTag,
        weightDate: normalizedDate
          && /^\d{4}-\d{2}-\d{2}$/.test(normalizedDate)
          && !validation.errors.includes('date_invalid')
          ? normalizedDate
          : null,
        weightKg: Number.isFinite(weightKg) ? weightKg : null,
        source: normalizedSource.source,
        notes: validation.notes,
        sourceLocation: row.source,
        validationErrors: validation.errors,
      });
    }
  }

  return weights;
}

export function getWeightImportFromReadResultMetadata(
  metadata: Record<string, unknown>,
  today = new Date(),
) {
  const tables = metadata.tables;
  if (!Array.isArray(tables)) {
    return [];
  }

  const contentHash = typeof metadata.contentHash === 'string'
    ? metadata.contentHash
    : 'legacy-document';
  return extractWeightImport(
    tables as NormalizedDocumentTable[],
    contentHash,
    today,
  );
}
