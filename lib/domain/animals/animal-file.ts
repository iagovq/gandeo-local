import { decodeCsv } from '../../document-reading/csv-text.ts';
import {
  parseAnimalCsv,
  type AnimalCsvParseResult,
} from './animal-csv.ts';

export function isSupportedAnimalFile(filename: string) {
  return /\.(?:csv|xlsx|xls)$/i.test(filename);
}

export async function parseAnimalFile(
  bytes: ArrayBuffer,
  filename: string,
): Promise<AnimalCsvParseResult> {
  if (/\.csv$/i.test(filename)) {
    return parseAnimalCsv(decodeCsv(bytes));
  }

  if (!/\.(?:xlsx|xls)$/i.test(filename)) {
    return { recognized: false, rows: [] };
  }

  const XLSX = await import('@e965/xlsx');
  let workbook: ReturnType<typeof XLSX.read>;
  try {
    workbook = XLSX.read(bytes, { type: 'array' });
  } catch {
    return { recognized: false, rows: [] };
  }

  for (const sheetName of workbook.SheetNames) {
    const csv = XLSX.utils.sheet_to_csv(workbook.Sheets[sheetName], {
      blankrows: false,
    });
    const parsed = parseAnimalCsv(csv);
    if (parsed.recognized) return parsed;
  }

  return { recognized: false, rows: [] };
}
