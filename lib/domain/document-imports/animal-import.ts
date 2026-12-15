import type { ExtractedAnimal } from '../../ai/document-extraction.schema.ts';
import { parseAnimalTable } from '../animals/animal-csv.ts';
import type { NormalizedDocumentTable } from '../../document-reading/tabular-document.ts';

export function getAnimalImportFromReadResultMetadata(metadata: Record<string, unknown>) {
  if (!Array.isArray(metadata.tables)) return null;
  for (const table of metadata.tables as NormalizedDocumentTable[]) {
    const parsed = parseAnimalTable(table);
    if (!parsed.recognized) continue;
    const valid = parsed.rows.filter((row) => row.valid);
    const animals: ExtractedAnimal[] = valid.map((row) => ({ earTag: row.earTag, birthDate: row.birthDate || null, sex: row.sex, breed: row.breed || null, origin: row.origin || null }));
    return { animals, warnings: parsed.rows.length === valid.length ? [] : [`animal_rows_skipped:${parsed.rows.length - valid.length}`] };
  }
  return null;
}
