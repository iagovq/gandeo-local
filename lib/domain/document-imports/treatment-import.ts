type TableRow = {
  source: {
    section: string;
    row: number;
  };
  values: Record<string, string>;
};

type DocumentTable = {
  id: string;
  name: string;
  headers: string[];
  rows: TableRow[];
};

export type TreatmentImportAction = {
  actionId: string;
  sourceFingerprint: string;
  animalEarTag: string | null;
  animalName: string | null;
  medicationName: string | null;
  type: 'vaccination' | 'treatment' | 'deworming' | 'surgery' | 'other';
  description: string | null;
  dosage: string | null;
  administeredBy: string | null;
  treatmentDate: string | null;
  status: 'scheduled' | 'completed';
  source: {
    section: string;
    row: number;
  };
};

const columnAliases = {
  animalEarTag: ['crotal', 'identificacion', 'id_animal', 'numero_crotal'],
  animalName: ['animal', 'nombre', 'apodo', 'nombre_animal'],
  type: ['tipo', 'tipo_tratamiento'],
  description: ['descripcion', 'motivo', 'diagnostico', 'observaciones'],
  treatmentDate: ['fecha', 'fecha_tratamiento', 'data', 'data_tratamento'],
  medicationName: ['medicamento', 'producto', 'farmaco'],
  dosage: ['dosis', 'dosificacion', 'pauta'],
  administeredBy: ['administrado_por', 'aplicado_por', 'veterinario'],
  status: ['estado', 'status'],
} as const;

function normalize(value: unknown) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function getColumn(
  headers: string[],
  aliases: readonly string[],
) {
  return headers.find((header) => aliases.includes(normalize(header))) ?? null;
}

function getValue(row: TableRow, column: string | null) {
  const value = column ? String(row.values[column] ?? '').trim() : '';
  return value || null;
}

function normalizeDate(value: string | null) {
  if (!value) {
    return null;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }

  const match = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!match) {
    return null;
  }

  const [, day, month, year] = match;
  const normalized = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const parsed = new Date(`${normalized}T00:00:00.000Z`);

  return parsed.getUTCFullYear() === Number(year)
    && parsed.getUTCMonth() + 1 === Number(month)
    && parsed.getUTCDate() === Number(day)
    ? normalized
    : null;
}

function normalizeTreatmentType(value: string | null): TreatmentImportAction['type'] {
  const normalized = normalize(value);

  if (['vacunacion', 'vacinacion', 'vacuna'].includes(normalized)) {
    return 'vaccination';
  }

  if (['desparasitacion', 'desparasitacion_interna', 'desparasitacion_externa'].includes(normalized)) {
    return 'deworming';
  }

  if (['cirugia', 'operacion'].includes(normalized)) {
    return 'surgery';
  }

  if (['tratamiento', 'tratamento'].includes(normalized)) {
    return 'treatment';
  }

  return 'other';
}

function normalizeStatus(value: string | null): TreatmentImportAction['status'] {
  return ['programado', 'programada', 'scheduled'].includes(normalize(value))
    ? 'scheduled'
    : 'completed';
}

function getTreatmentColumns(table: DocumentTable) {
  const columns = Object.fromEntries(
    Object.entries(columnAliases).map(([key, aliases]) => [
      key,
      getColumn(table.headers, aliases),
    ]),
  ) as Record<keyof typeof columnAliases, string | null>;
  const hasAnimal = Boolean(columns.animalEarTag || columns.animalName);
  const hasTreatmentData = Boolean(
    columns.type
    || columns.medicationName
    || columns.description
    || columns.dosage,
  );

  return hasAnimal && columns.treatmentDate && hasTreatmentData
    ? columns
    : null;
}

export function extractTreatmentImport(
  tables: DocumentTable[],
  contentHash: string,
) {
  const actions: TreatmentImportAction[] = [];

  for (const table of tables) {
    const columns = getTreatmentColumns(table);
    if (!columns) {
      continue;
    }

    for (const row of table.rows) {
      const animalEarTag = getValue(row, columns.animalEarTag)?.toUpperCase() ?? null;
      const animalName = getValue(row, columns.animalName);
      const treatmentDate = normalizeDate(getValue(row, columns.treatmentDate));
      const medicationName = getValue(row, columns.medicationName);
      const description = getValue(row, columns.description);

      if (!animalEarTag && !animalName) {
        continue;
      }

      const actionId = `treatment:${table.id}:${row.source.row}`;
      actions.push({
        actionId,
        sourceFingerprint: `${contentHash}:${actionId}`,
        animalEarTag,
        animalName,
        medicationName,
        type: normalizeTreatmentType(getValue(row, columns.type)),
        description,
        dosage: getValue(row, columns.dosage),
        administeredBy: getValue(row, columns.administeredBy),
        treatmentDate,
        status: normalizeStatus(getValue(row, columns.status)),
        source: row.source,
      });
    }
  }

  return actions;
}

export function getTreatmentImportFromReadResultMetadata(
  metadata: Record<string, unknown>,
) {
  const tables = metadata.tables;
  if (!Array.isArray(tables)) {
    return [];
  }

  const contentHash = typeof metadata.contentHash === 'string'
    ? metadata.contentHash
    : 'legacy-document';

  return extractTreatmentImport(tables as DocumentTable[], contentHash);
}
