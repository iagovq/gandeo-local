import type { DocumentReaderOutput } from '@/lib/document-reading/document-reading.types';
import { parseCsvDocument } from '@/lib/document-reading/tabular-document';
import { decodeCsv } from '@/lib/document-reading/csv-text';

export async function readCsv(bytes: ArrayBuffer): Promise<DocumentReaderOutput> {
  const text = decodeCsv(bytes).replace(/^\uFEFF/, '').trim();

  if (!text) {
    throw new Error('document_read_failed');
  }

  const table = parseCsvDocument(text);

  if (table.headers.length === 0 || table.rows.length === 0) {
    throw new Error('document_read_failed');
  }

  return {
    text: text.replace(/\s+/g, ' ').trim(),
    markdown: text,
    provider: 'csv-parser',
    model: 'csv',
    pagesCount: null,
    confidence: null,
    warnings: [],
    metadata: {
      sections: [{ index: 1, name: table.name }],
      tables: [table],
    },
  };
}
