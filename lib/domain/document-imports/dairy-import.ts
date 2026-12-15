import type { NormalizedDocumentTable } from '../../document-reading/tabular-document.ts';
import type { DocumentType } from '../documents/document.types.ts';

export const DAIRY_IMPORT_DOCUMENT_TYPES = [
  'milk_production_report',
  'milk_quality_report',
  'milk_delivery_receipt',
  'milk_settlement',
  'milk_contract',
  'dairy_processing_sheet',
] as const satisfies readonly DocumentType[];

export type DairyImportKind =
  | 'production'
  | 'quality'
  | 'delivery'
  | 'settlement'
  | 'contract'
  | 'processing';

export type DairyImportDraftRow = Record<string, unknown> & {
  actionId: string;
  sourceFingerprint: string;
  source: { section: string; row: number };
  sourceUnits: Record<string, string>;
  validationErrors: string[];
  confirmed: false;
};

export type DairyImportDraft = {
  kind: DairyImportKind;
  status: 'draft';
  rows: DairyImportDraftRow[];
  warnings: string[];
};

type FarmAnimalReference = { id: string; earTag: string | null };

const kindByDocumentType: Partial<Record<DocumentType, DairyImportKind>> = {
  milk_production_report: 'production',
  milk_quality_report: 'quality',
  milk_delivery_receipt: 'delivery',
  milk_settlement: 'settlement',
  milk_contract: 'contract',
  dairy_processing_sheet: 'processing',
};

function value(row: NormalizedDocumentTable['rows'][number], ...keys: string[]) {
  for (const key of keys) {
    const found = String(row.values[key] ?? '').trim();
    if (found) return found;
  }
  return '';
}

function numberValue(raw: string) {
  const compact = raw.replace(/\s/g, '');
  const normalized = compact.includes(',') && compact.includes('.')
    ? compact.replace(/\./g, '').replace(',', '.')
    : compact.replace(',', '.');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function dateValue(raw: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const match = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!match) return null;
  const [, day, month, year] = match;
  const normalized = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const parsed = new Date(`${normalized}T00:00:00.000Z`);
  return parsed.getUTCFullYear() === Number(year)
    && parsed.getUTCMonth() + 1 === Number(month)
    && parsed.getUTCDate() === Number(day)
    ? normalized
    : null;
}

function normalizeEarTag(raw: string) {
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

function shiftValue(raw: string) {
  const normalized = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (['manana', 'morning'].includes(normalized)) return 'morning';
  if (['tarde', 'afternoon'].includes(normalized)) return 'afternoon';
  if (['noche', 'night'].includes(normalized)) return 'night';
  if (['diario', 'daily'].includes(normalized)) return 'daily';
  if (['robot', 'robotico', 'robotic'].includes(normalized)) return 'robotic';
  return 'other';
}

function baseRow(
  kind: DairyImportKind,
  table: NormalizedDocumentTable,
  row: NormalizedDocumentTable['rows'][number],
  contentHash: string,
): DairyImportDraftRow {
  const actionId = `dairy:${kind}:${table.id}:${row.source.row}`;
  return {
    actionId,
    sourceFingerprint: `${contentHash}:${actionId}`,
    source: row.source,
    sourceUnits: {},
    validationErrors: [],
    confirmed: false,
  };
}

function parseProduction(
  table: NormalizedDocumentTable,
  row: NormalizedDocumentTable['rows'][number],
  contentHash: string,
  animals: readonly FarmAnimalReference[],
) {
  const draft = baseRow('production', table, row, contentHash);
  const earTag = normalizeEarTag(value(row, 'crotal', 'animal', 'identificacion', 'id_animal'));
  const animalId = animals.find((animal) => normalizeEarTag(animal.earTag ?? '') === earTag)?.id ?? null;
  const recordDate = dateValue(value(row, 'fecha', 'data', 'fecha_control'));
  const liters = numberValue(value(row, 'litros', 'litros_leche', 'producion_litros', 'produccion_litros'));
  const unit = value(row, 'unidad', 'unit');
  const validationErrors = [
    ...(!recordDate ? ['date_invalid'] : []),
    ...(liters === null || liters <= 0 ? ['liters_invalid'] : []),
    ...(earTag && !animalId ? ['animal_unresolved'] : []),
    ...(unit && !['l', 'litro', 'litros'].includes(unit.toLowerCase()) ? ['liters_unit_ambiguous'] : []),
  ];
  return {
    ...draft,
    recordDate,
    shift: shiftValue(value(row, 'turno', 'orden', 'shift')),
    liters,
    animalEarTag: earTag || null,
    animalId,
    sourceUnits: unit ? { liters: unit } : {} as Record<string, string>,
    validationErrors,
  };
}

function parseQuality(
  table: NormalizedDocumentTable,
  row: NormalizedDocumentTable['rows'][number],
  contentHash: string,
) {
  const draft = baseRow('quality', table, row, contentHash);
  const unit = value(row, 'unidad_celulas', 'unidad_rsc', 'somatic_cells_unit');
  const rawCells = numberValue(value(row, 'celulas_somaticas', 'rsc', 'somatic_cells'));
  const thousands = ['10^3/ml', 'x1000/ml', 'miles/ml'].includes(unit.toLowerCase());
  const somaticCellsPerMl = rawCells === null ? null : thousands ? rawCells * 1_000 : rawCells;
  return {
    ...draft,
    sampledAt: dateValue(value(row, 'fecha', 'data', 'fecha_muestra')),
    fatPercent: numberValue(value(row, 'grasa', 'grasa_porcentaje')),
    proteinPercent: numberValue(value(row, 'proteina', 'proteina_porcentaje')),
    somaticCellsPerMl,
    bacteriaCfuPerMl: numberValue(value(row, 'bacterias', 'ufc', 'bacteria_cfu')),
    sourceUnits: unit ? { somaticCells: unit } : {} as Record<string, string>,
    validationErrors: rawCells !== null && !unit ? ['somatic_cells_unit_ambiguous'] : [],
  };
}

function parseGeneric(
  kind: Exclude<DairyImportKind, 'production' | 'quality'>,
  table: NormalizedDocumentTable,
  row: NormalizedDocumentTable['rows'][number],
  contentHash: string,
) {
  const draft = baseRow(kind, table, row, contentHash);
  if (kind === 'delivery') {
    return { ...draft, collectedAt: dateValue(value(row, 'fecha', 'fecha_recogida')), liters: numberValue(value(row, 'litros')), receiptNumber: value(row, 'albaran', 'numero_albaran') || null };
  }
  if (kind === 'settlement') {
    return { ...draft, periodStart: dateValue(value(row, 'periodo_inicio', 'desde')), periodEnd: dateValue(value(row, 'periodo_fin', 'hasta')), settledLiters: numberValue(value(row, 'litros')), totalAmount: numberValue(value(row, 'importe_total', 'total')) };
  }
  if (kind === 'contract') {
    return { ...draft, validFrom: dateValue(value(row, 'vigencia_desde', 'desde')), validTo: dateValue(value(row, 'vigencia_hasta', 'hasta')), priceType: value(row, 'tipo_precio') || null };
  }
  return { ...draft, recordDate: dateValue(value(row, 'fecha')), batchCode: value(row, 'lote', 'codigo_lote') || null, product: value(row, 'producto') || null, milkLiters: numberValue(value(row, 'litros_leche')), outputQuantity: numberValue(value(row, 'cantidad_salida')), outputUnit: value(row, 'unidad') || null };
}

export function getDairyImportFromReadResultMetadata(
  metadata: Record<string, unknown>,
  documentType: DocumentType,
  animals: readonly FarmAnimalReference[] = [],
): DairyImportDraft | null {
  const kind = kindByDocumentType[documentType];
  if (!kind || !Array.isArray(metadata.tables)) return null;
  const contentHash = typeof metadata.contentHash === 'string' ? metadata.contentHash : 'legacy-document';
  const rows: DairyImportDraftRow[] = [];

  for (const table of metadata.tables as NormalizedDocumentTable[]) {
    for (const row of table.rows) {
      rows.push(kind === 'production'
        ? parseProduction(table, row, contentHash, animals)
        : kind === 'quality'
          ? parseQuality(table, row, contentHash)
          : parseGeneric(kind, table, row, contentHash));
    }
  }

  return rows.length > 0 ? { kind, status: 'draft', rows, warnings: [] } : null;
}
