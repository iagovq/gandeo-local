import type { DocumentFile } from '@/lib/domain/documents/document.types';
import type {
  DocumentReaderOutput,
  DocumentReadResult,
} from '@/lib/document-reading/document-reading.types';
import { readDocx } from '@/lib/document-reading/docx-reader';
import { readXlsx } from '@/lib/document-reading/xlsx-reader';
import { readPptx } from '@/lib/document-reading/pptx-reader';
import { readCsv } from '@/lib/document-reading/csv-reader';
import { readPdfLocally } from '@/lib/document-reading/pdf-reader';

const docxMimeType =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const xlsxMimeType =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const xlsMimeType = 'application/vnd.ms-excel';
const pptxMimeType =
  'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const pptMimeType = 'application/vnd.ms-powerpoint';
const csvMimeType = 'text/csv';
export const currentDocumentReaderVersion = 4;

export function canReuseDocumentReadResult(
  file: DocumentFile,
  readResult: DocumentReadResult | null,
) {
  if (!readResult || readResult.status !== 'completed') {
    return false;
  }

  const needsStructuredMetadata = [csvMimeType, xlsxMimeType, xlsMimeType].includes(
    file.mimeType ?? '',
  );


  return !needsStructuredMetadata
    || readResult.metadata.readerVersion === currentDocumentReaderVersion;
}

export function isSupportedForDocumentReading(file: DocumentFile) {
  return (
    file.mimeType === 'application/pdf' ||
    file.mimeType === docxMimeType ||
    file.mimeType === xlsxMimeType ||
    file.mimeType === xlsMimeType ||
    file.mimeType === pptxMimeType ||
    file.mimeType === pptMimeType ||
    file.mimeType === csvMimeType
  );
}

export function getDocumentReadProvider(file: DocumentFile): DocumentReaderOutput['provider'] {
  if (file.mimeType === 'application/pdf') return 'local-pdf';
  if (file.mimeType === docxMimeType) {
    return 'docx-parser';
  }

  if (file.mimeType === xlsxMimeType || file.mimeType === xlsMimeType) {
    return 'xlsx-parser';
  }

  if (file.mimeType === pptxMimeType || file.mimeType === pptMimeType) {
    return 'officeparser';
  }

  if (file.mimeType === csvMimeType) {
    return 'csv-parser';
  }

  return 'manual';
}

export async function readDocumentFile(
  file: DocumentFile,
  bytes: ArrayBuffer,
): Promise<DocumentReaderOutput> {
  if (file.mimeType === 'application/pdf') return readPdfLocally(bytes);

  if (file.mimeType === docxMimeType) {
    return readDocx(bytes);
  }

  if (file.mimeType === xlsxMimeType || file.mimeType === xlsMimeType) {
    return readXlsx(bytes);
  }

  if (file.mimeType === pptxMimeType || file.mimeType === pptMimeType) {
    return readPptx(bytes);
  }

  if (file.mimeType === csvMimeType) {
    return readCsv(bytes);
  }

  throw new Error('unsupported_read_format');
}
