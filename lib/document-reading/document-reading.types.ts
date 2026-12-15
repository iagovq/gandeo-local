export type DocumentReadProvider =
  | 'opencode-go'
  | 'mistral-ocr'
  | 'local-pdf'
  | 'docx-parser'
  | 'xlsx-parser'
  | 'officeparser'
  | 'csv-parser'
  | 'manual';

export type DocumentReadStatus = 'processing' | 'completed' | 'failed';

export type DocumentReadResult = {
  id: string;
  documentId: string;
  farmId: string;
  documentFileId: string;
  status: DocumentReadStatus;
  provider: DocumentReadProvider;
  model: string | null;
  sourceMimeType: string | null;
  extractedText: string | null;
  extractedMarkdown: string | null;
  pagesCount: number | null;
  confidence: number | null;
  errorMessage: string | null;
  metadata: Record<string, unknown>;
  createdBy: string;
  createdAt: string;
};

export type DocumentReaderOutput = {
  text: string;
  markdown: string | null;
  provider: DocumentReadProvider;
  model: string | null;
  pagesCount: number | null;
  confidence: number | null;
  warnings: string[];
  metadata?: Record<string, unknown>;
};
