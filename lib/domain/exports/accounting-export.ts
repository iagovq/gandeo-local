import type { DocumentWithFiles } from '@/lib/domain/documents/document.types';
import type { Transaction } from '@/lib/domain/transactions/transaction.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';
import {
  getCurrentEconomyPeriod,
  isDateInEconomyPeriod,
  type EconomyPeriod,
} from '@/lib/domain/economy/economy-period';

type EconomyMessages = Messages['dashboard']['economy'];

type ExportInput = {
  locale: Locale;
  labels: EconomyMessages;
  farmName: string;
  transactions: Transaction[];
  documents: DocumentWithFiles[];
  period?: EconomyPeriod;
  now?: Date;
};

type ExportResult = {
  filename: string;
  csv: string;
};

function csvCell(value: string | number | null | undefined) {
  const normalized = value == null ? '' : String(value);
  return `"${normalized.replace(/"/g, '""')}"`;
}

function getTransactionDate(transaction: Transaction) {
  return transaction.date
    ? new Date(`${transaction.date}T00:00:00`)
    : new Date(transaction.createdAt);
}


function formatMonth(period: EconomyPeriod) {
  return `${period.year}-${String(period.month).padStart(2, '0')}`;
}

function safeFilenamePart(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}

export function buildAccountingCsvExport({
  locale,
  labels,
  farmName,
  transactions,
  documents,
  period,
  now = new Date(),
}: ExportInput): ExportResult {
  const selectedPeriod = period ?? getCurrentEconomyPeriod(now);
  const documentsById = new Map(documents.map((document) => [document.id, document]));
  const confirmedTransactions = transactions
    .filter((transaction) =>
      transaction.status === 'confirmed' &&
      isDateInEconomyPeriod(transaction.date, transaction.createdAt, selectedPeriod),
    )
    .sort((a, b) => getTransactionDate(a).getTime() - getTransactionDate(b).getTime());

  const headers = labels.exportColumns;
  const rows = confirmedTransactions.map((transaction) => {
    const document = transaction.documentId
      ? documentsById.get(transaction.documentId)
      : null;

    return [
      transaction.date ?? transaction.createdAt.slice(0, 10),
      labels.typeLabels[transaction.type],
      labels.categoryLabels[transaction.category],
      transaction.description,
      transaction.contactName,
      transaction.totalAmount,
      transaction.currency,
      labels.statusLabels[transaction.status],
      document?.title ?? '',
      document?.invoiceNumber ?? '',
      document?.supplierName ?? '',
      document?.customerName ?? '',
      document?.documentDate ?? '',
      document?.sourceChannel ?? '',
      transaction.notes,
    ].map(csvCell).join(',');
  });

  const csv = [
    headers.map(csvCell).join(','),
    ...rows,
  ].join('\n');

  const localePrefix = locale === 'gl' ? 'xestoria' : 'gestoria';
  const filename = [
    'gandeo',
    localePrefix,
    safeFilenamePart(farmName) || 'explotacion',
    formatMonth(selectedPeriod),
  ].join('-');

  return {
    filename: `${filename}.csv`,
    csv: `\uFEFF${csv}\n`,
  };
}
