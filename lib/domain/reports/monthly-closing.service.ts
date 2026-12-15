import { getDocumentsForFarm } from '@/lib/domain/documents/document.service';
import type { DocumentStatus, DocumentType } from '@/lib/domain/documents/document.types';
import { getTransactionsForFarm } from '@/lib/domain/transactions/transaction.service';
import type {
  TransactionCategory,
  TransactionStatus,
  TransactionType,
} from '@/lib/domain/transactions/transaction.types';

export type MonthlyClosingDocument = {
  id: string;
  title: string;
  status: DocumentStatus;
  documentType: DocumentType;
  documentDate: string | null;
  totalAmount: string | null;
  currency: string;
  supplierName: string | null;
  customerName: string | null;
  createdAt: string;
};

export type MonthlyClosingTransaction = {
  id: string;
  documentId: string | null;
  type: TransactionType;
  status: TransactionStatus;
  category: TransactionCategory;
  date: string | null;
  description: string;
  contactName: string | null;
  baseAmount?: string | null;
  taxAmount?: string | null;
  taxPercentage?: number | null;
  totalAmount: string;
  currency: string;
  createdAt: string;
};

export type MonthlyClosingSummary = {
  periodLabel: string;
  documentsCount: number;
  pendingDocumentsCount: number;
  confirmedDocumentsCount: number;
  confirmedTransactionsCount: number;
  expenses: number;
  income: number;
  balance: number;
  pendingDocuments: MonthlyClosingDocument[];
  confirmedTransactions: MonthlyClosingTransaction[];
  transactionsWithoutDocument: MonthlyClosingTransaction[];
  uncategorizedTransactions: MonthlyClosingTransaction[];
};

function getMonthBounds(now = new Date()) {
  return {
    start: new Date(now.getFullYear(), now.getMonth(), 1),
    end: new Date(now.getFullYear(), now.getMonth() + 1, 1),
  };
}

function parseDate(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  return new Date(value.length === 10 ? `${value}T00:00:00` : value);
}

function isInMonth(value: string | null | undefined, now = new Date()) {
  const date = parseDate(value);

  if (!date || Number.isNaN(date.getTime())) {
    return false;
  }

  const { start, end } = getMonthBounds(now);

  return date >= start && date < end;
}

function monthLabel(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export async function getMonthlyClosingForFarm(
  farmId: string,
  now = new Date(),
): Promise<MonthlyClosingSummary> {
  const [documents, transactions] = await Promise.all([
    getDocumentsForFarm(farmId),
    getTransactionsForFarm(farmId),
  ]);

  const monthDocuments = documents.filter((document) =>
    isInMonth(document.documentDate ?? document.createdAt, now),
  );
  const monthTransactions = transactions.filter((transaction) =>
    isInMonth(transaction.date ?? transaction.createdAt, now),
  );
  const confirmedTransactions = monthTransactions
    .filter((transaction) => transaction.status === 'confirmed')
    .sort((a, b) =>
      String(b.date ?? b.createdAt).localeCompare(String(a.date ?? a.createdAt)),
    );
  const pendingDocuments = monthDocuments
    .filter((document) =>
      ['received', 'pending_review', 'error'].includes(document.status),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const confirmedDocumentsCount = monthDocuments.filter(
    (document) => document.status === 'confirmed',
  ).length;
  const expenses = confirmedTransactions
    .filter((transaction) => transaction.type === 'expense')
    .reduce((sum, transaction) => sum + Number(transaction.totalAmount), 0);
  const income = confirmedTransactions
    .filter((transaction) => transaction.type === 'income')
    .reduce((sum, transaction) => sum + Number(transaction.totalAmount), 0);

  return {
    periodLabel: monthLabel(now),
    documentsCount: monthDocuments.length,
    pendingDocumentsCount: pendingDocuments.length,
    confirmedDocumentsCount,
    confirmedTransactionsCount: confirmedTransactions.length,
    expenses,
    income,
    balance: income - expenses,
    pendingDocuments: pendingDocuments.map((document) => ({
      id: document.id,
      title: document.title,
      status: document.status,
      documentType: document.documentType,
      documentDate: document.documentDate,
      totalAmount: document.totalAmount,
      currency: document.currency,
      supplierName: document.supplierName,
      customerName: document.customerName,
      createdAt: document.createdAt,
    })),
    confirmedTransactions: confirmedTransactions.map((transaction) => ({
      id: transaction.id,
      documentId: transaction.documentId,
      type: transaction.type,
      status: transaction.status,
      category: transaction.category,
      date: transaction.date,
      description: transaction.description,
      contactName: transaction.contactName,
      baseAmount: transaction.baseAmount,
      taxAmount: transaction.taxAmount,
      taxPercentage: transaction.taxPercentage,
      totalAmount: transaction.totalAmount,
      currency: transaction.currency,
      createdAt: transaction.createdAt,
    })),
    transactionsWithoutDocument: confirmedTransactions
      .filter((transaction) => !transaction.documentId)
      .map((transaction) => ({
        id: transaction.id,
        documentId: transaction.documentId,
        type: transaction.type,
        status: transaction.status,
        category: transaction.category,
        date: transaction.date,
        description: transaction.description,
        contactName: transaction.contactName,
        baseAmount: transaction.baseAmount,
        taxAmount: transaction.taxAmount,
        taxPercentage: transaction.taxPercentage,
        totalAmount: transaction.totalAmount,
        currency: transaction.currency,
        createdAt: transaction.createdAt,
      })),
    uncategorizedTransactions: confirmedTransactions
      .filter((transaction) => transaction.category === 'other')
      .map((transaction) => ({
        id: transaction.id,
        documentId: transaction.documentId,
        type: transaction.type,
        status: transaction.status,
        category: transaction.category,
        date: transaction.date,
        description: transaction.description,
        contactName: transaction.contactName,
        baseAmount: transaction.baseAmount,
        taxAmount: transaction.taxAmount,
        taxPercentage: transaction.taxPercentage,
        totalAmount: transaction.totalAmount,
        currency: transaction.currency,
        createdAt: transaction.createdAt,
      })),
  };
}
