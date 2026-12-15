import { parseCsvDocument, type NormalizedDocumentTable } from '../../document-reading/tabular-document.ts';

export type AnimalCsvErrorCode = 'missingEarTag' | 'duplicateEarTag' | 'invalidSex' | 'invalidDate';
export type AnimalCsvRow = {
  line: number; earTag: string; name: string; sex: 'female' | 'male' | 'unknown'; breed: string;
  birthDate: string; entryDate: string; status: string; origin: string; motherEarTag: string;
  notes: string; lotName: string; valid: boolean; errorCode: AnimalCsvErrorCode | null;
};
export type AnimalCsvParseResult = { recognized: boolean; rows: AnimalCsvRow[] };

const aliases = {
  earTag: ['crotal', 'crotal_npu', 'crotal_n_p_u', 'npu', 'n_crotal', 'crotal_electronico', 'identificador_electronico', 'identificacion_electronica', 'id_electronico', 'transponder', 'microchip', 'ear_tag', 'tag', 'identificador', 'identificacion', 'identificacion_animal', 'animal_id', 'id_animal', 'codigo_animal', 'codigo_identificacion', 'codigo_de_identificacion', 'n_identificacion', 'numero_identificacion', 'numero', 'numero_crotal', 'numero_de_crotal', 'codigo_npu', 'dib'],
  name: ['nombre', 'nome', 'name'], sex: ['sexo', 'sexo_animal', 'sex'], breed: ['raza', 'raza_animal', 'breed'],
  birthDate: ['fecha_nacimiento', 'fecha_de_nacimiento', 'fecha_nac', 'data_nacemento', 'data_de_nacemento', 'data_nac', 'd_nacemento', 'd_nacimiento', 'd_nac', 'nacemento', 'birth_date', 'nacimiento', 'fecha_nacimiento_animal'],
  entryDate: ['fecha_entrada', 'data_entrada', 'entry_date', 'entrada'], status: ['estado', 'status'],
  origin: ['origen', 'orixe', 'origin', 'expl_nac', 'expl_nacem', 'expl_nacimiento', 'expl_nacemento', 'explotacion_nac', 'explotacion_nacem', 'explotacion_nacimiento', 'explotacion_nacemento', 'explotacion_de_nacimiento'],
  motherEarTag: ['madre', 'mother_ear_tag', 'crotal_madre', 'madre_crotal', 'crotal_da_nai', 'crotal_nai', 'crotal_de_la_madre', 'identificacion_madre', 'id_madre', 'crotal_madre_animal'],
  notes: ['notas', 'observaciones', 'notes'], lotName: ['lote', 'lot', 'lot_name', 'nombre_lote'],
} as const;

function column(headers: string[], names: readonly string[]) {
  return headers.find((header) => names.includes(header)) ??
    headers.find((header) => names.some((name) => name.length >= 5 && header.startsWith(`${name}_`))) ??
    null;
}
function value(values: Record<string, string>, key: string | null) { return key ? String(values[key] ?? '').trim() : ''; }
function clean(value: string) { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase(); }
function date(value: string) {
  const normalized = value.replace(/\u00a0/g, ' ').trim();
  if (!normalized) return '';

  const iso = normalized.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:T.*)?$/);
  const european = normalized.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  const serial = normalized.match(/^\d{1,6}(?:[.,]\d+)?$/);
  let year: string | undefined;
  let month: string | undefined;
  let day: string | undefined;

  if (iso) {
    [, year, month, day] = iso;
  } else if (european) {
    [, day, month, year] = european;
  } else if (serial) {
    const serialNumber = Number(normalized.replace(',', '.'));
    if (serialNumber >= 1 && serialNumber <= 100000) {
      const dateValue = new Date(Date.UTC(1899, 11, 30) + Math.floor(serialNumber) * 86_400_000);
      year = String(dateValue.getUTCFullYear());
      month = String(dateValue.getUTCMonth() + 1);
      day = String(dateValue.getUTCDate());
    }
  }

  if (!year || !month || !day) return value;
  const candidate = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const parsed = new Date(`${candidate}T00:00:00Z`);
  return parsed.getUTCFullYear() === Number(year) &&
    parsed.getUTCMonth() + 1 === Number(month) &&
    parsed.getUTCDate() === Number(day)
    ? candidate
    : value;
}
function sex(value: string): AnimalCsvRow['sex'] | 'invalid' {
  const normalized = clean(value);
  if (['hembra', 'femia', 'female', 'f', 'vaca', 'novilla', 'ternera', 'oveja', 'cabra'].includes(normalized)) return 'female';
  if (['macho', 'male', 'm', 'novillo', 'ternero', 'carnero', 'cabrio'].includes(normalized)) return 'male';
  return normalized && normalized !== 'unknown' && normalized !== 'desconocido' ? 'invalid' : 'unknown';
}
function status(value: string) {
  const normalized = clean(value) || 'active';
  return ({ activo: 'active', vendido: 'sold', vendida: 'sold', muerto: 'dead', muerta: 'dead', sacrificado: 'dead', sacrificada: 'dead', desaparecido: 'missing', desaparecida: 'missing', archivado: 'archived', archivada: 'archived', exportado: 'exported', exportada: 'exported' } as Record<string, string>)[normalized] ?? normalized;
}

export function isAnimalRosterTable(headers: string[]) { return Boolean(column(headers, aliases.earTag) && column(headers, aliases.sex)); }

export function parseAnimalTable(table: NormalizedDocumentTable, options: { maxRows?: number; today?: string } = {}): AnimalCsvParseResult {
  const recognized = isAnimalRosterTable(table.headers);
  if (!recognized) return { recognized, rows: [] as AnimalCsvRow[] };
  const columns = Object.fromEntries(Object.entries(aliases).map(([key, names]) => [key, column(table.headers, names)])) as Record<keyof typeof aliases, string | null>;
  const seen = new Set<string>();
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  const rows = table.rows.slice(0, options.maxRows ?? 10_000).map((row) => {
    const earTag = value(row.values, columns.earTag).toUpperCase();
    const normalizedSex = sex(value(row.values, columns.sex));
    const birthDate = date(value(row.values, columns.birthDate));
    const entryDate = date(value(row.values, columns.entryDate));
    const duplicate = Boolean(earTag && seen.has(earTag));
    if (earTag && !duplicate) seen.add(earTag);
    const invalidDate = [birthDate, entryDate].some((candidate) => candidate && (!/^\d{4}-\d{2}-\d{2}$/.test(candidate) || candidate > today));
    const errorCode: AnimalCsvErrorCode | null = !earTag ? 'missingEarTag' : duplicate ? 'duplicateEarTag' : normalizedSex === 'invalid' ? 'invalidSex' : invalidDate ? 'invalidDate' : null;
    return {
      line: row.source.row, earTag, name: value(row.values, columns.name), sex: normalizedSex === 'invalid' ? 'unknown' : normalizedSex,
      breed: value(row.values, columns.breed), birthDate, entryDate, status: status(value(row.values, columns.status)),
      origin: value(row.values, columns.origin), motherEarTag: value(row.values, columns.motherEarTag).toUpperCase(),
      notes: value(row.values, columns.notes), lotName: value(row.values, columns.lotName), valid: !errorCode, errorCode,
    } satisfies AnimalCsvRow;
  });
  return { recognized, rows };
}

export function parseAnimalCsv(text: string, options: { maxRows?: number; today?: string } = {}) {
  if (!text.trim()) return { recognized: false, rows: [] as AnimalCsvRow[] };
  return parseAnimalTable(parseCsvDocument(text, { isHeader: isAnimalRosterTable }), options);
}
