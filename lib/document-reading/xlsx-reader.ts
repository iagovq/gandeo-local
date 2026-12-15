import * as XLSX from '@e965/xlsx';

import type {
  ExtractedLot,
  ExtractedLotAssignment,
} from '@/lib/ai/document-extraction.schema';
import type { DocumentReaderOutput } from '@/lib/document-reading/document-reading.types';
import {
  rowsToNormalizedTable,
  type NormalizedDocumentTable,
} from '@/lib/document-reading/tabular-document';

type LotImport = {
  lots: ExtractedLot[];
  lotAssignments: ExtractedLotAssignment[];
};

function normalizeLabel(value: unknown) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function normalizeDate(value: unknown) {
  const text = String(value ?? '').trim();

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return text;
  }

  const spanishDate = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);

  if (!spanishDate) {
    return null;
  }

  const [, day, month, year] = spanishDate;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

function getLotPurpose(type: unknown, name: unknown, description: unknown): ExtractedLot['purpose'] {
  const normalized = normalizeLabel(type);
  const context = normalizeLabel(`${String(name ?? '')} ${String(description ?? '')}`);

  if (context.includes('pastoreo') || context.includes('prado') || normalized === 'pasto') {
    return 'pasture';
  }

  return {
    cebo: 'fattening',
    recria: 'breeding',
    novillas: 'breeding',
    venta: 'sales',
    cuarentena: 'quarantine',
  }[normalized] as ExtractedLot['purpose'] | undefined ?? 'other';
}

function getRows(workbook: XLSX.WorkBook, normalizedSheetName: string) {
  const sheetName = workbook.SheetNames.find(
    (name) => normalizeLabel(name) === normalizedSheetName,
  );

  if (!sheetName) {
    return [];
  }

  return XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
    header: 1,
    defval: '',
    raw: false,
  });
}

function rowsToRecords(rows: unknown[][]) {
  const headers = (rows[0] ?? []).map(normalizeLabel);

  return rows.slice(1).map((row) =>
    Object.fromEntries(headers.map((header, index) => [header, row[index]])),
  );
}

function extractLotImport(workbook: XLSX.WorkBook): LotImport | null {
  const lotRecords = rowsToRecords(getRows(workbook, 'lotes'));
  const assignmentRecords = rowsToRecords(getRows(workbook, 'asignaciones'));

  const lots = lotRecords
    .map((record) => ({
      name: String(record.nombre_lote ?? '').trim(),
      createdDate: normalizeDate(record.fecha_creacion),
      description: String(record.descripcion ?? '').trim() || null,
      purpose: getLotPurpose(
        record.tipo,
        record.nombre_lote,
        record.descripcion,
      ),
    }))
    .filter((lot) => lot.name);
  const lotAssignments = assignmentRecords
    .map((record) => ({
      earTag: String(record.crotal ?? '').trim().toUpperCase(),
      lotName: String(record.nombre_lote ?? '').trim(),
      assignedDate: normalizeDate(record.fecha_asignacion),
    }))
    .filter((assignment) => assignment.earTag && assignment.lotName);

  return lots.length > 0 || lotAssignments.length > 0
    ? { lots, lotAssignments }
    : null;
}

export function getLotImportFromReadResultMetadata(
  metadata: Record<string, unknown>,
): LotImport | null {
  const value = metadata.lotImport;

  if (!value || typeof value !== 'object') {
    return null;
  }

  const lotImport = value as Partial<LotImport>;
  return Array.isArray(lotImport.lots) && Array.isArray(lotImport.lotAssignments)
    ? { lots: lotImport.lots, lotAssignments: lotImport.lotAssignments }
    : null;
}

export async function readXlsx(bytes: ArrayBuffer): Promise<DocumentReaderOutput> {
  try {
    const workbook = XLSX.read(bytes, { type: 'buffer' });
    const lotImport = extractLotImport(workbook);
    const tables: NormalizedDocumentTable[] = [];
    let text = '';

    for (const [sheetIndex, sheetName] of workbook.SheetNames.entries()) {
      const sheet = workbook.Sheets[sheetName];
      const csv = XLSX.utils.sheet_to_csv(sheet);
      if (csv.trim()) {
        text += `\n--- Sheet: ${sheetName} ---\n${csv}`;
        tables.push(rowsToNormalizedTable({
          id: `sheet:${sheetIndex + 1}`,
          name: sheetName,
          rows: XLSX.utils.sheet_to_json<unknown[]>(sheet, {
            header: 1,
            defval: '',
            raw: false,
          }),
        }));
      }
    }

    text = text.trim();

    if (!text) {
      throw new Error('document_read_failed');
    }

    return {
      text: text.replace(/\s+/g, ' ').trim(),
      markdown: text,
      provider: 'xlsx-parser',
      model: 'xlsx',
      pagesCount: workbook.SheetNames.length,
      confidence: null,
      warnings: [],
      metadata: {
        sections: workbook.SheetNames.map((name, index) => ({
          index: index + 1,
          name,
        })),
        tables,
        sheetNames: workbook.SheetNames,
        lotImport,
      },
    };
  } catch {
    throw new Error('document_read_failed');
  }
}
