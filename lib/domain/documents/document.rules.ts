import { normalizeUploadDocumentInput } from '@/lib/domain/documents/document.schema';

const maxFileSizeBytes = 10 * 1024 * 1024;
const allowedMimeTypes = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);
const allowedExtensions = new Set([
  '.pdf',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.doc',
  '.docx',
  '.csv',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
]);

function getFileExtension(filename: string) {
  const extensionStart = filename.lastIndexOf('.');
  return extensionStart >= 0 ? filename.slice(extensionStart).toLowerCase() : '';
}

const mimeTypeByExtension = new Map([
  ['.pdf', 'application/pdf'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
  ['.doc', 'application/msword'],
  ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['.csv', 'text/csv'],
  ['.xls', 'application/vnd.ms-excel'],
  ['.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ['.ppt', 'application/vnd.ms-powerpoint'],
  ['.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
]);

export function getUploadDocumentMimeType(file: File) {
  return file.type || mimeTypeByExtension.get(getFileExtension(file.name)) || null;
}

export function validateUploadDocumentInput(input: {
  farmId: string;
  title: string;
  documentType: string;
  notes?: string | null;
  file: File;
}) {
  const normalized = normalizeUploadDocumentInput({
    ...input,
    filename: input.file.name,
  });

  if (!normalized.farmId) {
    throw new Error('farmRequired');
  }

  if (normalized.title.length > 160) {
    throw new Error('titleTooLong');
  }

  if (!input.file || input.file.size === 0) {
    throw new Error('fileRequired');
  }

  if (input.file.size > maxFileSizeBytes) {
    throw new Error('fileTooLarge');
  }

  if (input.file.type && !allowedMimeTypes.has(input.file.type)) {
    throw new Error('fileTypeNotAllowed');
  }

  if (!allowedExtensions.has(getFileExtension(input.file.name))) {
    throw new Error('fileTypeNotAllowed');
  }

  return normalized;
}
