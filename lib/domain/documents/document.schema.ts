import {
  documentStatuses,
  documentTypes,
  type DocumentStatus,
  type DocumentType,
} from '@/lib/domain/documents/document.types';

export type NormalizedUploadDocumentInput = {
  farmId: string;
  title: string;
  documentType: DocumentType;
  notes: string | null;
};

function normalizeOptionalText(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

function getTitleFromFilename(filename: string | undefined) {
  const normalized = filename?.trim();

  if (!normalized) {
    return 'Documento';
  }

  const withoutExtension = normalized.replace(/\.[^.]+$/, '');
  const title = withoutExtension.replace(/[_-]+/g, ' ').trim();

  return title || 'Documento';
}

export function isDocumentType(value: string): value is DocumentType {
  return documentTypes.some((documentType) => documentType === value);
}

export function isDocumentStatus(value: string): value is DocumentStatus {
  return documentStatuses.some((documentStatus) => documentStatus === value);
}

export function normalizeUploadDocumentInput(input: {
  farmId: string;
  title: string;
  documentType: string;
  notes?: string | null;
  filename?: string;
}): NormalizedUploadDocumentInput {
  const title = normalizeOptionalText(input.title) ?? getTitleFromFilename(input.filename);

  return {
    farmId: input.farmId.trim(),
    title,
    documentType: isDocumentType(input.documentType)
      ? input.documentType
      : 'unknown',
    notes: normalizeOptionalText(input.notes),
  };
}

export type NormalizedUpdateDocumentMetadataInput = {
  title: string;
  documentType: DocumentType;
  status: DocumentStatus;
  documentDate: string | null;
  supplierName: string | null;
  customerName: string | null;
  invoiceNumber: string | null;
  totalAmount: string | null;
  currency: string;
  notes: string | null;
};

function normalizeDate(value: string | null | undefined) {
  const normalized = normalizeOptionalText(value);

  if (!normalized) {
    return null;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    throw new Error('invalidDocumentDate');
  }

  return normalized;
}

function normalizePositiveAmount(value: string | null | undefined) {
  const normalized = normalizeOptionalText(value?.replace(',', '.'));

  if (!normalized) {
    return null;
  }

  const amount = Number(normalized);

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('invalidTotalAmount');
  }

  return amount.toFixed(2);
}

function normalizeCurrency(value: string | null | undefined) {
  const normalized = normalizeOptionalText(value)?.toUpperCase() ?? 'EUR';

  if (!/^[A-Z]{3}$/.test(normalized)) {
    throw new Error('invalidCurrency');
  }

  return normalized;
}

export function normalizeUpdateDocumentMetadataInput(input: {
  title: string;
  documentType: string;
  status: string;
  documentDate?: string | null;
  supplierName?: string | null;
  customerName?: string | null;
  invoiceNumber?: string | null;
  totalAmount?: string | null;
  currency?: string | null;
  notes?: string | null;
}): NormalizedUpdateDocumentMetadataInput {
  const title = input.title.trim();

  if (!title) {
    throw new Error('titleRequired');
  }

  return {
    title,
    documentType: isDocumentType(input.documentType)
      ? input.documentType
      : 'unknown',
    status: isDocumentStatus(input.status) ? input.status : 'received',
    documentDate: normalizeDate(input.documentDate),
    supplierName: normalizeOptionalText(input.supplierName),
    customerName: normalizeOptionalText(input.customerName),
    invoiceNumber: normalizeOptionalText(input.invoiceNumber),
    totalAmount: normalizePositiveAmount(input.totalAmount),
    currency: normalizeCurrency(input.currency),
    notes: normalizeOptionalText(input.notes),
  };
}
