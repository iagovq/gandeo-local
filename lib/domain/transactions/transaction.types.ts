export const transactionTypes = ['expense', 'income'] as const;
export const transactionStatuses = ['draft', 'confirmed', 'rejected', 'cancelled'] as const;
export const transactionCategories = [
  'feed',
  'veterinary',
  'medicine',
  'transport',
  'animals',
  'machinery',
  'fuel',
  'insurance',
  'administration',
  'sales',
  'other',
] as const;

export type TransactionType = (typeof transactionTypes)[number];
export type TransactionStatus = (typeof transactionStatuses)[number];
export type TransactionCategory = (typeof transactionCategories)[number];

export interface Transaction {
  id: string;
  farmId: string;
  documentId: string | null;
  contactId: string | null;
  contactName: string | null;
  createdBy: string;
  type: TransactionType;
  status: TransactionStatus;
  date: string | null;
  description: string;
  category: TransactionCategory;
  baseAmount: string | null;
  taxAmount: string | null;
  taxPercentage: number | null;
  totalAmount: string;
  currency: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionSummary {
  expensesMonth: number;
  incomeMonth: number;
  balanceMonth: number;
}

export interface TransactionAnimalLink {
  id: string;
  transactionId: string;
  farmId: string;
  animalId: string;
  allocationAmount: string | null;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AnimalEconomics {
  animalId: string;
  earTag: string;
  name: string | null;
  status: string;
  birthDate: string | null;
  entryDate: string | null;
  exitDate: string | null;
  income: number;
  expenses: number;
  margin: number;
  transactionsCount: number;
  currency: string;
}

export interface DocumentTransactionDefaults {
  documentId: string;
  farmId: string;
  isConfirmed: boolean;
  documentStatus: string;
  documentType: string;
  supplierName: string | null;
  customerName: string | null;
  type: TransactionType;
  date: string | null;
  description: string;
  category: TransactionCategory;
  contactName: string | null;
  baseAmount: string | null;
  taxAmount: string | null;
  taxPercentage: number | null;
  totalAmount: string;
  currency: string;
}

export interface CreateTransactionFromDocumentInput {
  documentId: string;
  type: string;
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
}

export interface CreateManualTransactionInput {
  farmId: string;
  type: string;
  date?: string | null;
  description: string;
  category: string;
  baseAmount?: string | null;
  taxAmount?: string | null;
  taxPercentage?: number | null;
  totalAmount: string;
  currency?: string | null;
  notes?: string | null;
}

export interface UpdateTransactionInput {
  type: string;
  contactId?: string | null;
  status?: string | null;
  date?: string | null;
  description: string;
  category: string;
  baseAmount?: string | null;
  taxAmount?: string | null;
  taxPercentage?: number | null;
  totalAmount: string;
  currency?: string | null;
  notes?: string | null;
}
