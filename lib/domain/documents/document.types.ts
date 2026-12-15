export const documentTypes = [
  'unknown',
  'invoice_purchase',
  'invoice_sale',
  'delivery_note',
  'health_document',
  'prescription',
  'guide',
  'dib',
  'other',
  'milk_production_report',
  'milk_quality_report',
  'milk_delivery_receipt',
  'milk_settlement',
  'milk_contract',
  'dairy_processing_sheet',
  'generated_invoice',
  'generated_monthly_report',
] as const;

export const documentStatuses = [
  'received',
  'pending_review',
  'confirmed',
  'rejected',
  'error',
] as const;

export const sourceChannels = ['web', 'telegram', 'email', 'api'] as const;

export const extractionStatuses = [
  'draft',
  'needs_review',
  'confirmed',
  'rejected',
] as const;

export const extractionSources = ['manual', 'ai', 'import'] as const;

export type DocumentType = (typeof documentTypes)[number];
export type DocumentStatus = (typeof documentStatuses)[number];
export type SourceChannel = (typeof sourceChannels)[number];
export type ExtractionStatus = (typeof extractionStatuses)[number];
export type ExtractionSource = (typeof extractionSources)[number];

export interface Document {
  id: string;
  farmId: string;
  uploadedBy: string;
  sourceChannel: SourceChannel;
  documentType: DocumentType;
  status: DocumentStatus;
  title: string;
  notes: string | null;
  documentDate: string | null;
  supplierName: string | null;
  customerName: string | null;
  invoiceNumber: string | null;
  totalAmount: string | null;
  currency: string;
  aiConfidence: number | null;
  deletedAt: string | null;
  deletedBy: string | null;
  purgeAfter: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentFile {
  id: string;
  documentId: string;
  farmId: string;
  uploadedBy: string;
  bucket: string;
  storagePath: string;
  originalFilename: string;
  mimeType: string | null;
  sizeBytes: number | null;
  createdAt: string;
}

export interface DocumentExtraction {
  id: string;
  documentId: string;
  farmId: string;
  status: ExtractionStatus;
  extractionSource: ExtractionSource;
  extractedData: Record<string, unknown>;
  warnings: unknown[];
  confidence: number | null;
  createdBy: string;
  confirmedBy: string | null;
  confirmedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentWithFiles extends Document {
  files: DocumentFile[];
}

export interface DocumentAnimalLink {
  id: string;
  documentId: string;
  farmId: string;
  animalId: string;
  createdBy: string;
  createdAt: string;
}

export interface CreateDocumentInput {
  id?: string;
  farmId: string;
  title: string;
  documentType: DocumentType;
  notes?: string | null;
}

export interface CreateDocumentFileRecordInput {
  documentId: string;
  farmId: string;
  storagePath: string;
  originalFilename: string;
  mimeType?: string | null;
  sizeBytes?: number | null;
}

export interface UploadDocumentForFarmInput {
  farmId: string;
  file: File;
  title: string;
  documentType: string;
  notes?: string | null;
}

export interface UpdateDocumentMetadataInput {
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
}
