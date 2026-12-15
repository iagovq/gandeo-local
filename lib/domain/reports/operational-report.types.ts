export const operationalReportSources = [
  'animals',
  'breeding',
  'treatments',
  'weights',
  'economy',
  'documents',
  'grazing',
  'lot_history',
] as const;

export type OperationalReportSource = (typeof operationalReportSources)[number];
export type OperationalReportDisplay = 'table' | 'bar';
export type OperationalReportOperator = 'equals' | 'contains' | 'before' | 'after' | 'empty' | 'not_empty';

export type OperationalReportFilter = {
  field: string;
  operator: OperationalReportOperator;
  value?: string;
};

export type OperationalReportConfig = {
  title: string;
  source: OperationalReportSource;
  columns: string[];
  filters: OperationalReportFilter[];
  sortField?: string;
  sortDirection: 'asc' | 'desc';
  groupField?: string;
  display: OperationalReportDisplay;
};

export type OperationalReportCell = string | number | boolean | null;
export type OperationalReportRow = Record<string, OperationalReportCell>;

export type OperationalReportResult = {
  title: string;
  source: OperationalReportSource;
  display: OperationalReportDisplay;
  groupField: string | null;
  columns: string[];
  rows: OperationalReportRow[];
  totalCount: number;
  truncated: boolean;
  generatedAt: string;
  notes: string[];
};

export type OperationalReportField = {
  id: string;
  type: 'text' | 'date' | 'number' | 'boolean';
};
