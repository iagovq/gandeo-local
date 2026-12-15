export type FinancialReportQuery = {
  accountingEntityId: string;
  from: string;
  to: string;
  farmIds?: string[];
  comparisonFrom?: string;
  comparisonTo?: string;
};

export type FinancialLine = {
  entryId: string;
  entryNumber: number | null;
  entryDate: string;
  status: 'posted';
  accountCode: string;
  accountName: string;
  accountType: 'asset' | 'liability' | 'equity' | 'income' | 'expense';
  debitCents: number;
  creditCents: number;
  farmId?: string | null;
  documentId?: string | null;
};

export type FinancialReadModel = {
  entityId: string;
  entityName: string;
  from: string;
  to: string;
  farmIds: string[];
  generatedAt: string;
  periodsClosed: boolean;
  unreconciledBankMovements: number;
  missingSourceDocuments: number;
  entries: Array<{ id: string; status: 'posted'; entryDate: string }>;
  lines: FinancialLine[];
  comparisonLines: FinancialLine[];
};

export type FinancialReportQualityLevel =
  | 'complete'
  | 'warning'
  | 'insufficient';

export type FinancialReportQuality = {
  level: FinancialReportQualityLevel;
  score: number;
  issues: string[];
  generatedFromPostedEntriesOnly: true;
};

export type StatementLine = {
  code: string;
  label: string;
  currentCents: number;
  comparisonCents: number;
  varianceCents: number;
  variancePercent: number | null;
};

export type FinancialRatio = {
  id: string;
  label: string;
  formula: string;
  numeratorCents: number;
  denominatorCents: number;
  value: number | null;
  unit: 'ratio' | 'percent' | 'days';
  guidance: string;
  status: 'favorable' | 'attention' | 'unavailable';
};
