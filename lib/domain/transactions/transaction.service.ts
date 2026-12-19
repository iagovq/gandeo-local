import { cache } from 'react';
import {
  getTransactionTypeFromDocumentType,
  normalizeTransactionInput,
  suggestTransactionCategory,
} from '@/lib/domain/transactions/transaction.schema';
import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import type {
  AnimalEconomics,
  CreateManualTransactionInput,
  CreateTransactionFromDocumentInput,
  DocumentTransactionDefaults,
  Transaction,
  TransactionAnimalLink,
  TransactionCategory,
  TransactionStatus,
  TransactionSummary,
  TransactionType,
  UpdateTransactionInput,
} from '@/lib/domain/transactions/transaction.types';
import { createClient } from '@/lib/supabase/server';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type TransactionRow = {
  id: string;
  farm_id: string;
  document_id: string | null;
  contact_id: string | null;
  created_by: string;
  type: TransactionType;
  status: TransactionStatus;
  date: string | null;
  description: string;
  category: TransactionCategory;
  base_amount: string | number | null;
  tax_amount: string | number | null;
  tax_percentage: string | number | null;
  total_amount: string | number;
  currency: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  contacts?: { name: string | null } | { name: string | null }[] | null;
  contact_name?: string | null;
};

type TransactionAnimalLinkRow = {
  id: string;
  transaction_id: string;
  farm_id: string;
  animal_id: string;
  allocation_amount: string | number | null;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

type AnimalEconomicsRow = {
  id: string;
  farm_id: string;
  ear_tag: string;
  name: string | null;
  status: string;
  birth_date: string | null;
  entry_date: string | null;
  exit_date: string | null;
};

type DocumentRow = {
  id: string;
  farm_id: string;
  document_type: string;
  status: string;
  title: string;
  document_date: string | null;
  supplier_name: string | null;
  customer_name: string | null;
  total_amount: string | null;
  currency: string;
};

function logTransactionDebug(message: string, context: Record<string, unknown>) {
  if (process.env.NODE_ENV !== 'development') {
    return;
  }

  console.info('[gandeo:transaction]', message, context);
}

function logTransactionEvent(message: string, context: Record<string, unknown>) {
  console.info('[gandeo:transaction]', message, context);
}

function getSupabaseErrorDetails(error: unknown) {
  if (!error || typeof error !== 'object') {
    return {};
  }

  const record = error as Record<string, unknown>;

  return {
    code: record.code,
    message: record.message,
    details: record.details,
  };
}

function mapTransaction(row: TransactionRow): Transaction {
  const contact = Array.isArray(row.contacts) ? row.contacts[0] : row.contacts;

  return {
    id: row.id,
    farmId: row.farm_id,
    documentId: row.document_id,
    contactId: row.contact_id,
    contactName: row.contact_name ?? contact?.name ?? null,
    createdBy: row.created_by,
    type: row.type,
    status: row.status,
    date: row.date,
    description: row.description,
    category: row.category,
    baseAmount: row.base_amount != null ? String(row.base_amount) : null,
    taxAmount: row.tax_amount != null ? String(row.tax_amount) : null,
    taxPercentage: row.tax_percentage != null ? Number(row.tax_percentage) : null,
    totalAmount: String(row.total_amount),
    currency: row.currency,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTransactionAnimalLink(row: TransactionAnimalLinkRow): TransactionAnimalLink {
  return {
    id: row.id,
    transactionId: row.transaction_id,
    farmId: row.farm_id,
    animalId: row.animal_id,
    allocationAmount: row.allocation_amount == null ? null : String(row.allocation_amount),
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function getAuthenticatedUser(supabase: SupabaseClient) {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error) {
    throw new Error(error.message);
  }

  if (!user) {
    throw new Error('Authentication required');
  }

  return user;
}

async function fetchTransactionsForFarm(farmId: string, supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from('transactions')
    .select('id,farm_id,document_id,contact_id,created_by,type,status,date,description,category,base_amount,tax_amount,tax_percentage,total_amount,currency,notes,created_at,updated_at,contacts(name)')
    .eq('farm_id', farmId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as TransactionRow[]).map(mapTransaction);
}

const getTransactionsForFarmCached = cache(async (farmId: string) => {
  const supabase = await createClient();
  return fetchTransactionsForFarm(farmId, supabase);
});

export async function getTransactionsForFarm(farmId: string, customClient?: SupabaseClient) {
  if (!customClient) {
    return getTransactionsForFarmCached(farmId);
  }
  return fetchTransactionsForFarm(farmId, customClient);
}

export async function getTransactionsForAnimal(
  farmId: string,
  animalId: string,
  customClient?: SupabaseClient,
) {
  const supabase = customClient ?? await createClient();
  const { data: links, error: linksError } = await supabase
    .from('transaction_animals')
    .select('transaction_id')
    .eq('farm_id', farmId)
    .eq('animal_id', animalId);

  if (linksError) throw new Error(linksError.message);
  const transactionIds = (links ?? []).map((link) => link.transaction_id);
  if (transactionIds.length === 0) return [];

  const { data, error } = await supabase
    .from('transactions')
    .select('id,farm_id,document_id,contact_id,created_by,type,status,date,description,category,base_amount,tax_amount,tax_percentage,total_amount,currency,notes,created_at,updated_at,contacts(name)')
    .eq('farm_id', farmId)
    .in('id', transactionIds)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return ((data ?? []) as TransactionRow[]).map(mapTransaction);
}

export async function getTransactionSummaryForFarm(farmId: string, customClient?: SupabaseClient): Promise<TransactionSummary> {
  const transactions = await getTransactionsForFarm(farmId, customClient);
  const now = new Date();
  const month = now.getMonth();
  const year = now.getFullYear();
  const monthTransactions = transactions.filter((transaction) => {
    const date = transaction.date ? new Date(`${transaction.date}T00:00:00`) : new Date(transaction.createdAt);
    return (
      transaction.status === 'confirmed' &&
      date.getFullYear() === year &&
      date.getMonth() === month
    );
  });
  const expensesMonth = monthTransactions
    .filter((transaction) => transaction.type === 'expense')
    .reduce((sum, transaction) => sum + Number(transaction.totalAmount), 0);
  const incomeMonth = monthTransactions
    .filter((transaction) => transaction.type === 'income')
    .reduce((sum, transaction) => sum + Number(transaction.totalAmount), 0);

  return {
    expensesMonth,
    incomeMonth,
    balanceMonth: incomeMonth - expensesMonth,
  };
}

export async function getTransactionAnimalLinksForFarm(farmId: string, customClient?: SupabaseClient) {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase
    .from('transaction_animals')
    .select('id,transaction_id,farm_id,animal_id,allocation_amount,notes,created_by,created_at,updated_at')
    .eq('farm_id', farmId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as TransactionAnimalLinkRow[]).map(mapTransactionAnimalLink);
}

export async function getAnimalEconomicsForFarm(farmId: string, customClient?: SupabaseClient): Promise<AnimalEconomics[]> {
  const supabase = customClient ?? await createClient();
  const [{ data: animalsData, error: animalsError }, transactions, links] = await Promise.all([
    supabase
      .from('animals')
      .select('id,farm_id,ear_tag,name,status,birth_date,entry_date,exit_date')
      .eq('farm_id', farmId).is('deleted_at', null)
      .order('created_at', { ascending: false }),
    getTransactionsForFarm(farmId, customClient),
    getTransactionAnimalLinksForFarm(farmId, customClient),
  ]);

  if (animalsError) {
    throw new Error(animalsError.message);
  }

  const linksByTransaction = new Map<string, TransactionAnimalLink[]>();

  for (const link of links) {
    const current = linksByTransaction.get(link.transactionId) ?? [];
    current.push(link);
    linksByTransaction.set(link.transactionId, current);
  }

  const economicsByAnimal = new Map<string, AnimalEconomics>();

  for (const animal of (animalsData ?? []) as AnimalEconomicsRow[]) {
    economicsByAnimal.set(animal.id, {
      animalId: animal.id,
      earTag: animal.ear_tag,
      name: animal.name,
      status: animal.status,
      birthDate: animal.birth_date,
      entryDate: animal.entry_date,
      exitDate: animal.exit_date,
      income: 0,
      expenses: 0,
      margin: 0,
      transactionsCount: 0,
      currency: 'EUR',
    });
  }

  for (const transaction of transactions) {
    if (transaction.status !== 'confirmed') {
      continue;
    }

    const transactionLinks = linksByTransaction.get(transaction.id) ?? [];

    if (transactionLinks.length === 0) {
      continue;
    }

    const splitAmount = Number(transaction.totalAmount) / transactionLinks.length;

    for (const link of transactionLinks) {
      const animalEconomics = economicsByAnimal.get(link.animalId);

      if (!animalEconomics) {
        continue;
      }

      const allocatedAmount = link.allocationAmount
        ? Number(link.allocationAmount)
        : splitAmount;

      if (!Number.isFinite(allocatedAmount) || allocatedAmount <= 0) {
        continue;
      }

      if (transaction.type === 'income') {
        animalEconomics.income += allocatedAmount;
      } else {
        animalEconomics.expenses += allocatedAmount;
      }

      animalEconomics.margin = animalEconomics.income - animalEconomics.expenses;
      animalEconomics.transactionsCount += 1;
      animalEconomics.currency = transaction.currency || 'EUR';
    }
  }

  return Array.from(economicsByAnimal.values()).sort((a, b) => b.margin - a.margin);
}

export async function getTransactionForDocument(documentId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('transactions')
    .select('id,farm_id,document_id,contact_id,created_by,type,status,date,description,category,base_amount,tax_amount,tax_percentage,total_amount,currency,notes,created_at,updated_at,contacts(name)')
    .eq('document_id', documentId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? mapTransaction(data as TransactionRow) : null;
}

export async function getDocumentTransactionDefaults(
  documentId: string,
): Promise<DocumentTransactionDefaults | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('documents')
    .select('id,farm_id,document_type,status,title,document_date,supplier_name,customer_name,total_amount,currency')
    .eq('id', documentId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    return null;
  }

  const document = data as DocumentRow;
  const type = getTransactionTypeFromDocumentType(document.document_type);

  let baseAmount: string | null = null;
  let taxAmount: string | null = null;
  let taxPercentage: number | null = null;

  const { data: extractionData } = await supabase
    .from('document_extractions')
    .select('extracted_data')
    .eq('document_id', documentId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (extractionData && extractionData.extracted_data) {
    const extractedData = extractionData.extracted_data as Record<string, unknown>;
    baseAmount = extractedData.base_amount != null ? String(extractedData.base_amount) : null;
    taxAmount = extractedData.tax_amount != null ? String(extractedData.tax_amount) : null;
    taxPercentage = extractedData.tax_percentage != null ? Number(extractedData.tax_percentage) : null;
  }

  return {
    documentId: document.id,
    farmId: document.farm_id,
    isConfirmed: document.status === 'confirmed',
    documentStatus: document.status,
    documentType: document.document_type,
    supplierName: document.supplier_name,
    customerName: document.customer_name,
    type,
    date: document.document_date,
    description: document.title,
    category: type === 'income' ? 'sales' : suggestTransactionCategory({
      title: document.title,
      supplierName: document.supplier_name,
    }),
    contactName: type === 'income' ? document.customer_name : document.supplier_name,
    baseAmount,
    taxAmount,
    taxPercentage,
    totalAmount: document.total_amount ?? '',
    currency: document.currency || 'EUR',
  };
}

export async function createTransactionFromDocument(input: CreateTransactionFromDocumentInput) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const defaults = await getDocumentTransactionDefaults(input.documentId);

  if (!defaults || !defaults.isConfirmed) {
    logTransactionDebug('validation:document_not_confirmed', {
      documentId: input.documentId,
      documentStatus: defaults?.documentStatus,
    });
    throw new Error('document_not_confirmed');
  }

  const existing = await getTransactionForDocument(input.documentId);

  logTransactionDebug('validation:document_loaded', {
    documentId: input.documentId,
    farmId: defaults.farmId,
    documentStatus: defaults.documentStatus,
    documentType: defaults.documentType,
    documentTotalAmount: defaults.totalAmount,
    supplierName: defaults.supplierName,
    customerName: defaults.customerName,
    existingTransaction: Boolean(existing),
  });

  if (existing) {
    throw new Error('transaction_already_exists');
  }

  if (!defaults.totalAmount || Number(defaults.totalAmount) <= 0) {
    throw new Error('transaction_amount_required');
  }

  const normalized = normalizeTransactionInput(input);
  logTransactionDebug('validation:transaction_normalized', {
    documentId: input.documentId,
    farmId: defaults.farmId,
    transactionType: normalized.type,
    transactionCategory: normalized.category,
    transactionTotalAmount: normalized.totalAmount,
  });

  const rpcPayload = {
      target_document_id: input.documentId,
      transaction_type: normalized.type,
      transaction_date: normalized.date,
      transaction_description: normalized.description,
      transaction_category: normalized.category,
      transaction_contact_name: normalized.contactName,
      transaction_base_amount: normalized.baseAmount ? Number(normalized.baseAmount) : null,
      transaction_tax_amount: normalized.taxAmount ? Number(normalized.taxAmount) : null,
      transaction_tax_percentage: normalized.taxPercentage,
      transaction_total_amount: Number(normalized.totalAmount),
      transaction_currency: normalized.currency,
      transaction_notes: normalized.notes,
    };
  let { data, error } = await supabase
    .rpc('create_transaction_from_document_for_current_user', rpcPayload)
    .single();

  if (error && normalized.contactName) {
    const message = error.message ?? '';
    const looksLikeContactFailure =
      message.includes('contact_create_failed') ||
      message.includes('contacts') ||
      message.includes('row-level security');

    if (looksLikeContactFailure) {
      logTransactionEvent('transaction:retry_without_contact', {
        documentId: input.documentId,
        farmId: defaults.farmId,
        transactionType: normalized.type,
        transactionCategory: normalized.category,
        ...getSupabaseErrorDetails(error),
      });

      const retry = await supabase
        .rpc('create_transaction_from_document_for_current_user', {
          ...rpcPayload,
          transaction_contact_name: null,
        })
        .single();

      data = retry.data;
      error = retry.error;
    }
  }

  if (error) {
    logTransactionEvent('transaction:create_failed', {
      documentId: input.documentId,
      farmId: defaults.farmId,
      documentStatus: defaults.documentStatus,
      documentType: defaults.documentType,
      transactionType: normalized.type,
      transactionCategory: normalized.category,
      transactionTotalAmount: normalized.totalAmount,
      ...getSupabaseErrorDetails(error),
    });

    const message = error.message ?? '';

    if (error.code === '23505' || message.includes('transaction_already_exists')) {
      throw new Error('transaction_already_exists');
    }

    if (error.code === '42501' || message.includes('transaction_permission_denied')) {
      throw new Error('transaction_permission_denied');
    }

    if (message.includes('document_not_confirmed')) {
      throw new Error('document_not_confirmed');
    }

    if (message.includes('transaction_amount_invalid')) {
      throw new Error('transaction_amount_invalid');
    }

    if (message.includes('transaction_description_required')) {
      throw new Error('transaction_description_required');
    }

    throw new Error('transaction_create_failed');
  }

  const transaction = mapTransaction(data as TransactionRow);

  logTransactionEvent('transaction:created', {
    documentId: input.documentId,
    farmId: defaults.farmId,
    transactionId: transaction.id,
    transactionType: transaction.type,
    transactionCategory: transaction.category,
    transactionTotalAmount: transaction.totalAmount,
    hasContact: Boolean(transaction.contactId),
  });

  await recordAuditEvent({
    farmId: transaction.farmId,
    actorUserId: user.id,
    action: 'transaction.created_from_document',
    entityType: 'transaction',
    entityId: transaction.id,
    metadata: {
      documentId: transaction.documentId,
      type: transaction.type,
      category: transaction.category,
      status: transaction.status,
      amount: transaction.totalAmount,
      currency: transaction.currency,
      hasContact: Boolean(transaction.contactId),
    },
  });

  return transaction;
}

export async function createManualTransactionForFarm(input: CreateManualTransactionInput) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const normalized = normalizeTransactionInput({
    ...input,
    contactName: null,
  });

  const { data, error } = await supabase
    .from('transactions')
    .insert({
      farm_id: input.farmId,
      created_by: user.id,
      type: normalized.type,
      status: 'confirmed',
      date: normalized.date,
      description: normalized.description,
      category: normalized.category,
      base_amount: normalized.baseAmount,
      tax_amount: normalized.taxAmount,
      tax_percentage: normalized.taxPercentage,
      total_amount: normalized.totalAmount,
      currency: normalized.currency,
      notes: normalized.notes,
    })
    .select('id,farm_id,document_id,contact_id,created_by,type,status,date,description,category,base_amount,tax_amount,tax_percentage,total_amount,currency,notes,created_at,updated_at,contacts(name)')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  const transaction = mapTransaction(data as TransactionRow);

  await recordAuditEvent({
    farmId: transaction.farmId,
    actorUserId: user.id,
    action: 'transaction.created_manual',
    entityType: 'transaction',
    entityId: transaction.id,
    metadata: {
      type: transaction.type,
      category: transaction.category,
      amount: transaction.totalAmount,
      currency: transaction.currency,
    },
  });

  return transaction;
}

export async function createGandeoTransactionDraftForFarm(input: CreateManualTransactionInput) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const normalized = normalizeTransactionInput({ ...input, contactName: null, status: 'draft' });
  const { data, error } = await supabase
    .from('transactions')
    .insert({
      farm_id: input.farmId,
      created_by: user.id,
      type: normalized.type,
      status: 'draft',
      date: normalized.date,
      description: normalized.description,
      category: normalized.category,
      base_amount: normalized.baseAmount,
      tax_amount: normalized.taxAmount,
      tax_percentage: normalized.taxPercentage,
      total_amount: normalized.totalAmount,
      currency: normalized.currency,
      notes: normalized.notes,
    })
    .select('id,farm_id,document_id,contact_id,created_by,type,status,date,description,category,base_amount,tax_amount,tax_percentage,total_amount,currency,notes,created_at,updated_at')
    .single();
  if (error) throw new Error(error.message);

  const transaction = mapTransaction(data as TransactionRow);
  await recordAuditEvent({
    farmId: transaction.farmId,
    actorUserId: user.id,
    action: 'transaction.draft_created_by_gandino',
    entityType: 'transaction',
    entityId: transaction.id,
    metadata: { type: transaction.type, category: transaction.category, amount: transaction.totalAmount, currency: transaction.currency },
  });
  return transaction;
}

export async function confirmTransaction(transactionId: string) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { data, error } = await supabase
    .from('transactions')
    .update({ status: 'confirmed' })
    .eq('id', transactionId)
    .select('id,farm_id,document_id,contact_id,created_by,type,status,date,description,category,base_amount,tax_amount,tax_percentage,total_amount,currency,notes,created_at,updated_at,contacts(name)')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  const transaction = mapTransaction(data as TransactionRow);

  await recordAuditEvent({
    farmId: transaction.farmId,
    actorUserId: user.id,
    action: 'transaction.confirmed',
    entityType: 'transaction',
    entityId: transaction.id,
    metadata: {
      documentId: transaction.documentId,
      type: transaction.type,
      category: transaction.category,
    },
  });

  return transaction;
}

export async function updateTransaction(transactionId: string, input: UpdateTransactionInput) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const normalized = normalizeTransactionInput(input);
  const { data, error } = await supabase
    .from('transactions')
    .update({
      type: normalized.type,
      contact_id: normalized.contactId,
      status: normalized.status,
      date: normalized.date,
      description: normalized.description,
      category: normalized.category,
      base_amount: normalized.baseAmount,
      tax_amount: normalized.taxAmount,
      tax_percentage: normalized.taxPercentage,
      total_amount: normalized.totalAmount,
      currency: normalized.currency,
      notes: normalized.notes,
    })
    .eq('id', transactionId)
    .select('id,farm_id,document_id,contact_id,created_by,type,status,date,description,category,base_amount,tax_amount,tax_percentage,total_amount,currency,notes,created_at,updated_at,contacts(name)')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  const transaction = mapTransaction(data as TransactionRow);

  await recordAuditEvent({
    farmId: transaction.farmId,
    actorUserId: user.id,
    action: 'transaction.updated',
    entityType: 'transaction',
    entityId: transaction.id,
    metadata: {
      documentId: transaction.documentId,
      type: transaction.type,
      category: transaction.category,
      status: transaction.status,
      contactId: transaction.contactId,
    },
  });

  return transaction;
}

export async function deleteTransaction(transactionId: string) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data: existingData, error: existingError } = await supabase
    .from('transactions')
    .select('id,farm_id,document_id,contact_id,created_by,type,status,date,description,category,base_amount,tax_amount,total_amount,currency,notes,created_at,updated_at,contacts(name)')
    .eq('id', transactionId)
    .single();

  if (existingError) {
    throw new Error(existingError.message);
  }

  const transaction = mapTransaction(existingData as TransactionRow);
  const { error } = await supabase
    .from('transactions')
    .update({ status: 'cancelled' })
    .eq('id', transaction.id);

  if (error) {
    if (error.code === '42501') {
      throw new Error('transaction_delete_permission_denied');
    }

    throw new Error(error.message);
  }

  await recordAuditEvent({
    farmId: transaction.farmId,
    actorUserId: user.id,
    action: 'transaction.cancelled',
    entityType: 'transaction',
    entityId: transaction.id,
    metadata: {
      documentId: transaction.documentId,
      type: transaction.type,
      category: transaction.category,
      amount: transaction.totalAmount,
      currency: transaction.currency,
    },
  });

  return transaction;
}

export async function setTransactionAnimals(input: { transactionId: string; animalIds: string[] }) {
  const supabase = await createClient();
  await getAuthenticatedUser(supabase);
  const animalIds = Array.from(new Set(input.animalIds.filter(Boolean)));
  const { error } = await supabase.rpc('set_transaction_animals_atomic', {
    p_transaction_id: input.transactionId,
    p_animal_ids: animalIds,
  });
  if (error) throw new Error(error.message);
}
