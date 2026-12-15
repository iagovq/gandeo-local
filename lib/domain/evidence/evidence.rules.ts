const MAX_FIELD_EVIDENCE_FILES = 3;
const MAX_FIELD_EVIDENCE_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_FIELD_EVIDENCE_TOTAL_SIZE_BYTES = 30 * 1024 * 1024;

const allowedMimeTypes = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const allowedExtensions = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.doc', '.docx']);

const mimeTypeByExtension = new Map([
  ['.pdf', 'application/pdf'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
  ['.doc', 'application/msword'],
  ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
]);

export type ValidatedFieldEvidenceFile = {
  file: File;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
};

function fileExtension(filename: string) {
  const dot = filename.lastIndexOf('.');
  return dot >= 0 ? filename.slice(dot).toLowerCase() : '';
}

export function validateFieldEvidenceFile(file: File): ValidatedFieldEvidenceFile {
  if (!file || file.size <= 0) throw new Error('evidence_file_required');
  const filename = file.name.trim();
  const extension = fileExtension(filename);
  const mimeType = file.type || mimeTypeByExtension.get(extension) || '';

  if (!filename || filename.length > 180 || filename.includes('/') || filename.includes('\\') || filename.includes('..')) {
    throw new Error('evidence_file_name_invalid');
  }
  if (!allowedExtensions.has(extension) || !allowedMimeTypes.has(mimeType)) {
    throw new Error('evidence_file_type_invalid');
  }
  if (file.size > MAX_FIELD_EVIDENCE_FILE_SIZE_BYTES) {
    throw new Error('evidence_file_too_large');
  }

  return { file, originalFilename: filename, mimeType, sizeBytes: file.size };
}

export function validateFieldEvidenceFiles(files: File[]): ValidatedFieldEvidenceFile[] {
  if (files.length > MAX_FIELD_EVIDENCE_FILES) throw new Error('evidence_file_count_invalid');
  const validated = files.map(validateFieldEvidenceFile);
  const totalSize = validated.reduce((sum, file) => sum + file.sizeBytes, 0);
  if (totalSize > MAX_FIELD_EVIDENCE_TOTAL_SIZE_BYTES) throw new Error('evidence_total_size_invalid');
  return validated;
}

export function normalizeEvidenceDocumentIds(documentIds: string[]) {
  const normalized = [...new Set(documentIds.map((id) => id.trim()).filter(Boolean))];
  if (normalized.length > 6) throw new Error('evidence_document_count_invalid');
  return normalized;
}

export const FIELD_EVIDENCE_LIMITS = {
  maxFiles: MAX_FIELD_EVIDENCE_FILES,
  maxFileSizeBytes: MAX_FIELD_EVIDENCE_FILE_SIZE_BYTES,
  maxTotalSizeBytes: MAX_FIELD_EVIDENCE_TOTAL_SIZE_BYTES,
} as const;
