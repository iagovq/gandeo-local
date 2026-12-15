import {
  transactionCategories,
  transactionStatuses,
  transactionTypes,
  type TransactionCategory,
  type TransactionStatus,
  type TransactionType,
} from '@/lib/domain/transactions/transaction.types';

function normalizeOptionalText(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

export function isTransactionType(value: string): value is TransactionType {
  return transactionTypes.some((transactionType) => transactionType === value);
}

export function isTransactionCategory(value: string): value is TransactionCategory {
  return transactionCategories.some((category) => category === value);
}

export function isTransactionStatus(value: string): value is TransactionStatus {
  return transactionStatuses.some((status) => status === value);
}

function normalizePositiveAmount(value: string | null | undefined, allowZero = false) {
  const normalized = normalizeOptionalText(value?.toString().replace(',', '.'));

  if (!normalized) {
    throw new Error('transaction_amount_required');
  }

  const amount = Number(normalized);

  if (!Number.isFinite(amount) || (amount < 0) || (!allowZero && amount === 0)) {
    throw new Error('transaction_amount_invalid');
  }

  return amount.toFixed(2);
}

function normalizeOptionalPositiveAmount(value: string | null | undefined, allowZero = false) {
  const normalized = normalizeOptionalText(value?.toString().replace(',', '.'));
  if (!normalized) return null;

  const amount = Number(normalized);
  if (!Number.isFinite(amount) || (amount < 0) || (!allowZero && amount === 0)) {
    return null;
  }

  return amount.toFixed(2);
}

function normalizeOptionalPercentage(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || num > 100) return null;
  return num;
}

function normalizeDate(value: string | null | undefined) {
  const normalized = normalizeOptionalText(value);

  if (!normalized) {
    return null;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    throw new Error('transaction_date_invalid');
  }

  return normalized;
}

function normalizeCurrency(value: string | null | undefined) {
  const normalized = normalizeOptionalText(value)?.toUpperCase() ?? 'EUR';

  if (!/^[A-Z]{3}$/.test(normalized)) {
    throw new Error('transaction_currency_invalid');
  }

  return normalized;
}

export function normalizeTransactionInput(input: {
  type: string;
  contactId?: string | null;
  status?: string | null;
  date?: string | null;
  description: string;
  category: string;
  contactName?: string | null;
  baseAmount?: string | null;
  taxAmount?: string | null;
  taxPercentage?: number | null;
  totalAmount: string;
  currency?: string | null;
  notes?: string | null;
}) {
  const description = normalizeOptionalText(input.description);

  if (!description) {
    throw new Error('transaction_description_required');
  }

  return {
    type: isTransactionType(input.type) ? input.type : 'expense',
    contactId: normalizeOptionalText(input.contactId),
    status: input.status && isTransactionStatus(input.status) ? input.status : 'confirmed',
    date: normalizeDate(input.date),
    description,
    category: isTransactionCategory(input.category) ? input.category : 'other',
    contactName: normalizeOptionalText(input.contactName),
    baseAmount: normalizeOptionalPositiveAmount(input.baseAmount),
    taxAmount: normalizeOptionalPositiveAmount(input.taxAmount, true),
    taxPercentage: normalizeOptionalPercentage(input.taxPercentage),
    totalAmount: normalizePositiveAmount(input.totalAmount),
    currency: normalizeCurrency(input.currency),
    notes: normalizeOptionalText(input.notes),
  };
}

export function suggestTransactionCategory(input: {
  title?: string | null;
  supplierName?: string | null;
}) {
  const text = `${input.title ?? ''} ${input.supplierName ?? ''}`.toLowerCase();

  if (text.includes('pienso') || text.includes('penso')) {
    return 'feed' satisfies TransactionCategory;
  }

  if (
    text.includes('combustible') ||
    text.includes('gasóleo') ||
    text.includes('gasoleo') ||
    text.includes('gasoil') ||
    text.includes('diesel') ||
    text.includes('estacion servicio') ||
    text.includes('estación servicio')
  ) {
    return 'fuel' satisfies TransactionCategory;
  }

  if (text.includes('transporte') || text.includes('porte')) {
    return 'transport' satisfies TransactionCategory;
  }

  return 'other' satisfies TransactionCategory;
}

export function getTransactionTypeFromDocumentType(documentType: string) {
  return documentType === 'invoice_sale' ? 'income' : 'expense';
}
