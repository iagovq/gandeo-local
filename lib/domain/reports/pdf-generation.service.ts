import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import { getMonthlyClosingForFarm } from '@/lib/domain/reports/monthly-closing.service';
import { getTransactionsForFarm } from '@/lib/domain/transactions/transaction.service';
import { createClient } from '@/lib/supabase/server';
import { renderToStream } from '@react-pdf/renderer';
import { MonthlyReportDocument } from '@/components/pdf/MonthlyReportDocument';
import { InvoiceDocument } from '@/components/pdf/InvoiceDocument';
import { LivestockRegisterDocument } from '@/components/pdf/LivestockRegisterDocument';
import { VeterinaryTreatmentsDocument } from '@/components/pdf/VeterinaryTreatmentsDocument';
import { getMonthlyReportData } from '@/lib/domain/reports/monthly-report-data.service';
import { getLivestockRegisterData, getVeterinaryTreatmentsData } from '@/lib/domain/reports/official-books.service';
import type { Locale } from '@/lib/i18n/config';
import { getMessages } from '@/lib/i18n/request';
import { getCurrentUserFarms, selectCurrentUserFarm } from '@/lib/domain/farms/farm.service';
import React from 'react';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

const bucket = 'farm-documents';

function money(value: string | number, currency: string, locale: Locale) {
  const formatted = new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    style: 'decimal',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
  return `${formatted} ${currency}`;
}

function formatDate(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(locale === 'gl' ? 'gl-ES' : 'es-ES').format(
    new Date(`${value.slice(0, 10)}T00:00:00`),
  );
}

async function getAuthenticatedUser(supabase: SupabaseClient) {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error) throw new Error(error.message);
  if (!user) throw new Error('Authentication required');
  return user;
}

function sanitizeFilename(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}

async function storeGeneratedPdf(input: {
  farmId: string;
  userId: string;
  title: string;
  documentType: 'generated_invoice' | 'generated_monthly_report';
  filename: string;
  bytes: Uint8Array;
  notes: string;
}) {
  const supabase = await createClient();
  const documentId = crypto.randomUUID();
  const storagePath = `farms/${input.farmId}/documents/${documentId}/${sanitizeFilename(input.filename)}`;

  const { data: document, error: documentError } = await supabase
    .from('documents')
    .insert({
      id: documentId,
      farm_id: input.farmId,
      uploaded_by: input.userId,
      source_channel: 'web',
      document_type: input.documentType,
      status: 'confirmed',
      title: input.title,
      notes: input.notes,
    })
    .select('id')
    .single();

  if (documentError) throw new Error(documentError.message);

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(storagePath, input.bytes, {
      contentType: 'application/pdf',
      upsert: false,
    });

  if (uploadError) {
    await supabase.from('documents').delete().eq('id', documentId);
    throw new Error(uploadError.message);
  }

  const { data: file, error: fileError } = await supabase
    .from('document_files')
    .insert({
      document_id: document.id,
      farm_id: input.farmId,
      uploaded_by: input.userId,
      bucket,
      storage_path: storagePath,
      original_filename: input.filename,
      mime_type: 'application/pdf',
      size_bytes: input.bytes.byteLength,
    })
    .select('id')
    .single();

  if (fileError) {
    await supabase.storage.from(bucket).remove([storagePath]);
    await supabase.from('documents').delete().eq('id', documentId);
    throw new Error(fileError.message);
  }

  return { documentId: String(document.id), fileId: String(file.id) };
}

export async function generateInvoicePdfForTransaction(farmId: string, transactionId: string, locale: Locale) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const [transactions, farms] = await Promise.all([
    getTransactionsForFarm(farmId),
    getCurrentUserFarms(),
  ]);
  const farm = selectCurrentUserFarm(farms, farmId);
  const transaction = transactions.find((item) => item.id === transactionId);

  if (!farm || !transaction || transaction.type !== 'income') {
    throw new Error('invoice_transaction_invalid');
  }

  const baseAmount = transaction.baseAmount != null ? Number(transaction.baseAmount) : Number(transaction.totalAmount);
  const vatPercentage = transaction.taxPercentage != null ? transaction.taxPercentage : 21;
  const vatAmount = transaction.taxAmount != null ? Number(transaction.taxAmount) : baseAmount * (vatPercentage / 100);
  const total = transaction.baseAmount != null ? Number(transaction.totalAmount) : baseAmount + vatAmount;
  const labels = getMessages(locale).dashboard.closing.invoicePdf;

  const invoiceNumber = `G-${new Date().getFullYear()}-${transaction.id.slice(0, 8)}`;
  const invoiceElement = React.createElement(InvoiceDocument, {
    labels,
    data: {
      invoiceNumber,
      date: formatDate(transaction.date ?? new Date().toISOString().slice(0, 10), locale),
      farmName: farm.name,
      buyer: transaction.contactName ?? labels.noContact,
      concept: transaction.description,
      taxBase: money(baseAmount, transaction.currency, locale),
      vatPercentage,
      vatAmount: money(vatAmount, transaction.currency, locale),
      total: money(total, transaction.currency, locale),
    },
  }) as Parameters<typeof renderToStream>[0];
  const stream = await renderToStream(invoiceElement);
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const bytes = new Uint8Array(Buffer.concat(chunks));
  const stored = await storeGeneratedPdf({
    farmId,
    userId: user.id,
    title: `${labels.documentTitle} ${invoiceNumber}`,
    documentType: 'generated_invoice',
    filename: `${labels.filenamePrefix}-${invoiceNumber}.pdf`,
    bytes,
    notes: `generated_invoice transaction=${transaction.id}`,
  });

  await recordAuditEvent({
    farmId,
    actorUserId: user.id,
    action: 'invoice.generated',
    entityType: 'transaction',
    entityId: transaction.id,
    metadata: { documentId: stored.documentId, fileId: stored.fileId },
  });

  return stored;
}

export async function generateMonthlyReportPdfForFarm(input: {
  farmId: string;
  month: number;
  year: number;
  locale: Locale;
}) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const date = new Date(input.year, input.month - 1, 1);
  
  const closing = await getMonthlyClosingForFarm(input.farmId, date);
  
  const data = await getMonthlyReportData(input.farmId, input.month, input.year);
  const labels = getMessages(input.locale).dashboard.closing.pdf;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const stream = await renderToStream(React.createElement(MonthlyReportDocument, { data, locale: input.locale, labels }) as any);
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
  const bytes = new Uint8Array(Buffer.concat(chunks));

  const stored = await storeGeneratedPdf({
    farmId: input.farmId,
    userId: user.id,
    title: `${labels.monthlyTitle} ${closing.periodLabel}`,
    documentType: 'generated_monthly_report',
    filename: `${labels.filenamePrefix}-${closing.periodLabel}.pdf`,
    bytes,
    notes: `generated_monthly_report period=${closing.periodLabel}`,
  });

  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: user.id,
    action: 'monthly_report.generated',
    entityType: 'document',
    entityId: stored.documentId,
    metadata: { fileId: stored.fileId, period: closing.periodLabel },
  });

  return stored;
}

export async function generateLivestockRegisterPdfForFarm(farmId: string, locale: Locale) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  
  const data = await getLivestockRegisterData(farmId);
  const labels = getMessages(locale).dashboard.closing.officialBooks.livestockPdf;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const stream = await renderToStream(React.createElement(LivestockRegisterDocument, { data, locale, labels }) as any);
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
  const bytes = new Uint8Array(Buffer.concat(chunks));

  const stored = await storeGeneratedPdf({
    farmId,
    userId: user.id,
    title: labels.title,
    documentType: 'generated_monthly_report', // using existing type to avoid schema changes
    filename: labels.filename,
    bytes,
    notes: `generated_official_book type=livestock_register`,
  });

  await recordAuditEvent({
    farmId,
    actorUserId: user.id,
    action: 'official_book.generated',
    entityType: 'document',
    entityId: stored.documentId,
    metadata: { fileId: stored.fileId, type: 'livestock_register' },
  });

  return { ...stored, bytes };
}

export async function generateVeterinaryTreatmentsPdfForFarm(farmId: string, locale: Locale) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  
  const data = await getVeterinaryTreatmentsData(farmId);
  const labels = getMessages(locale).dashboard.closing.officialBooks.treatmentsPdf;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const stream = await renderToStream(React.createElement(VeterinaryTreatmentsDocument, { data, locale, labels }) as any);
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
  const bytes = new Uint8Array(Buffer.concat(chunks));

  const stored = await storeGeneratedPdf({
    farmId,
    userId: user.id,
    title: labels.title,
    documentType: 'generated_monthly_report', // using existing type
    filename: labels.filename,
    bytes,
    notes: `generated_official_book type=veterinary_treatments`,
  });

  await recordAuditEvent({
    farmId,
    actorUserId: user.id,
    action: 'official_book.generated',
    entityType: 'document',
    entityId: stored.documentId,
    metadata: { fileId: stored.fileId, type: 'veterinary_treatments' },
  });

  return { ...stored, bytes };
}
