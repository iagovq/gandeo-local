import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { selectAllPages } from '@/lib/supabase/select-all-pages';
import { recordAuditEvent, recordAuditEventAdmin } from '@/lib/domain/audit/audit.service';
import {
  normalizeUpdateDocumentMetadataInput,
} from '@/lib/domain/documents/document.schema';
import { validateDocumentExtractionResult } from '@/lib/ai/document-extraction.schema';
import {
  getUploadDocumentMimeType,
  validateUploadDocumentInput,
} from '@/lib/domain/documents/document.rules';
import { assertFileSignature } from '@/lib/security/file-signatures';
import type {
  CreateDocumentFileRecordInput,
  CreateDocumentInput,
  Document,
  DocumentAnimalLink,
  DocumentExtraction,
  DocumentFile,
  ExtractionSource,
  ExtractionStatus,
  DocumentStatus,
  DocumentType,
  DocumentWithFiles,
  SourceChannel,
  UpdateDocumentMetadataInput,
  UploadDocumentForFarmInput,
} from '@/lib/domain/documents/document.types';
import type {
  DocumentReaderOutput,
  DocumentReadProvider,
  DocumentReadResult,
  DocumentReadStatus,
} from '@/lib/document-reading/document-reading.types';

const documentBucket = 'farm-documents';
const signedUrlExpiresInSeconds = 60 * 5;
const documentFields = 'id,farm_id,uploaded_by,source_channel,document_type,status,title,notes,document_date,supplier_name,customer_name,invoice_number,total_amount,currency,ai_confidence,deleted_at,deleted_by,purge_after,created_at,updated_at';
const documentWithFilesFields = `${documentFields},document_files(id,document_id,farm_id,uploaded_by,bucket,storage_path,original_filename,mime_type,size_bytes,created_at)`;

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type DocumentFileRow = {
  id: string;
  document_id: string;
  farm_id: string;
  uploaded_by: string;
  bucket: string;
  storage_path: string;
  original_filename: string;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: string;
};

type DocumentExtractionRow = {
  id: string;
  document_id: string;
  farm_id: string;
  status: ExtractionStatus;
  extraction_source: ExtractionSource;
  extracted_data: Record<string, unknown>;
  warnings: unknown[];
  confidence: number | null;
  created_by: string;
  confirmed_by: string | null;
  confirmed_at: string | null;
  created_at: string;
  updated_at: string;
};

type DocumentReadResultRow = {
  id: string;
  document_id: string;
  farm_id: string;
  document_file_id: string;
  status: DocumentReadStatus;
  provider: DocumentReadProvider;
  model: string | null;
  source_mime_type: string | null;
  extracted_text: string | null;
  extracted_markdown: string | null;
  pages_count: number | null;
  confidence: number | null;
  error_message: string | null;
  metadata: Record<string, unknown>;
  created_by: string;
  created_at: string;
};

type DocumentAnimalLinkRow = {
  id: string;
  document_id: string;
  farm_id: string;
  animal_id: string;
  created_by: string;
  created_at: string;
};

type DocumentRow = {
  id: string;
  farm_id: string;
  uploaded_by: string;
  source_channel: SourceChannel;
  document_type: DocumentType;
  status: DocumentStatus;
  title: string;
  notes: string | null;
  document_date: string | null;
  supplier_name: string | null;
  customer_name: string | null;
  invoice_number: string | null;
  total_amount: string | null;
  currency: string;
  ai_confidence: number | null;
  deleted_at: string | null;
  deleted_by: string | null;
  purge_after: string | null;
  created_at: string;
  updated_at: string;
  document_files?: DocumentFileRow[];
};

function mapDocument(row: DocumentRow): Document {
  return {
    id: row.id,
    farmId: row.farm_id,
    uploadedBy: row.uploaded_by,
    sourceChannel: row.source_channel,
    documentType: row.document_type,
    status: row.status,
    title: row.title,
    notes: row.notes,
    documentDate: row.document_date,
    supplierName: row.supplier_name,
    customerName: row.customer_name,
    invoiceNumber: row.invoice_number,
    totalAmount: row.total_amount,
    currency: row.currency,
    aiConfidence: row.ai_confidence,
    deletedAt: row.deleted_at,
    deletedBy: row.deleted_by,
    purgeAfter: row.purge_after,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapDocumentFile(row: DocumentFileRow): DocumentFile {
  return {
    id: row.id,
    documentId: row.document_id,
    farmId: row.farm_id,
    uploadedBy: row.uploaded_by,
    bucket: row.bucket,
    storagePath: row.storage_path,
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    createdAt: row.created_at,
  };
}

function mapDocumentExtraction(row: DocumentExtractionRow): DocumentExtraction {
  return {
    id: row.id,
    documentId: row.document_id,
    farmId: row.farm_id,
    status: row.status,
    extractionSource: row.extraction_source,
    extractedData: row.extracted_data,
    warnings: row.warnings,
    confidence: row.confidence,
    createdBy: row.created_by,
    confirmedBy: row.confirmed_by,
    confirmedAt: row.confirmed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapDocumentReadResult(row: DocumentReadResultRow): DocumentReadResult {
  return {
    id: row.id,
    documentId: row.document_id,
    farmId: row.farm_id,
    documentFileId: row.document_file_id,
    status: row.status,
    provider: row.provider,
    model: row.model,
    sourceMimeType: row.source_mime_type,
    extractedText: row.extracted_text,
    extractedMarkdown: row.extracted_markdown,
    pagesCount: row.pages_count,
    confidence: row.confidence,
    errorMessage: row.error_message,
    metadata: row.metadata,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

function mapDocumentAnimalLink(row: DocumentAnimalLinkRow): DocumentAnimalLink {
  return {
    id: row.id,
    documentId: row.document_id,
    farmId: row.farm_id,
    animalId: row.animal_id,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

function mapDocumentWithFiles(row: DocumentRow): DocumentWithFiles {
  return {
    ...mapDocument(row),
    files: (row.document_files ?? []).map(mapDocumentFile),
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
    throw new Error('Usuario no autenticado.');
  }

  return user;
}

function sanitizeFilename(filename: string) {
  const sanitized = filename
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();

  return sanitized || 'documento';
}

function getDocumentStoragePath(farmId: string, documentId: string, filename: string) {
  return `farms/${farmId}/documents/${documentId}/${sanitizeFilename(filename)}`;
}

async function assertDocumentIsActive(
  supabase: SupabaseClient,
  documentId: string,
) {
  const { data, error } = await supabase
    .from('documents')
    .select('id')
    .eq('id', documentId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error('document_not_found');
}

export async function getDocumentsForFarm(farmId: string, customClient?: SupabaseClient) {
  const supabase = customClient ?? await createClient();
  const rows = await selectAllPages<DocumentRow>(async (from, to) => {
    const { data, error } = await supabase
      .from('documents')
      .select(documentWithFilesFields)
      .eq('farm_id', farmId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to);

    return { data: data as DocumentRow[] | null, error };
  });

  return rows.map(mapDocumentWithFiles);
}

export async function getDocumentsForAnimal(
  farmId: string,
  animalId: string,
  customClient?: SupabaseClient,
) {
  const supabase = customClient ?? await createClient();
  const { data: links, error: linksError } = await supabase
    .from('document_animals')
    .select('document_id')
    .eq('farm_id', farmId)
    .eq('animal_id', animalId);

  if (linksError) throw new Error(linksError.message);
  const documentIds = (links ?? []).map((link) => link.document_id);
  if (documentIds.length === 0) return [];

  const { data, error } = await supabase
    .from('documents')
    .select(documentFields)
    .eq('farm_id', farmId)
    .in('id', documentIds)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return ((data ?? []) as DocumentRow[]).map(mapDocument);
}

export async function linkDocumentToAnimal(input: { documentId: string; animalId: string }) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const document = await getDocumentDetail(input.documentId);

  if (!document) {
    throw new Error('document_not_found');
  }

  const { data: animal, error: animalError } = await supabase
    .from('animals')
    .select('id,farm_id')
    .eq('id', input.animalId)
    .eq('farm_id', document.farmId)
    .maybeSingle();

  if (animalError) throw new Error(animalError.message);
  if (!animal) throw new Error('document_animal_permission_denied');

  const { error } = await supabase
    .from('document_animals')
    .upsert({
      document_id: document.id,
      farm_id: document.farmId,
      animal_id: input.animalId,
      created_by: user.id,
    }, { onConflict: 'document_id,animal_id', ignoreDuplicates: true });

  if (error) throw new Error(error.message);

  await recordAuditEvent({
    farmId: document.farmId,
    actorUserId: user.id,
    action: 'document.animal_linked',
    entityType: 'document',
    entityId: document.id,
    metadata: { animalId: input.animalId },
  });
}

export async function getTrashedDocumentsForFarm(farmId: string) {
  const supabase = await createClient();
  const rows = await selectAllPages<DocumentRow>(async (from, to) => {
    const { data, error } = await supabase
      .from('documents')
      .select(documentWithFilesFields)
      .eq('farm_id', farmId)
      .not('deleted_at', 'is', null)
      .order('deleted_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to);

    return { data: data as DocumentRow[] | null, error };
  });

  return rows.map(mapDocumentWithFiles);
}

export async function getDocumentDetail(documentId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('documents')
    .select(documentWithFilesFields)
    .eq('id', documentId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? mapDocumentWithFiles(data as DocumentRow) : null;
}

export async function deleteDocument(documentId: string) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const document = await getDocumentDetail(documentId);

  if (!document) {
    throw new Error('document_not_found');
  }

  const { data: trashedRow, error } = await supabase.rpc(
    'trash_document_for_current_user',
    { target_document_id: document.id },
  ).single();

  if (error) {
    if (error.code === '42501' || error.message.includes('permission_denied')) {
      throw new Error('document_delete_permission_denied');
    }

    throw new Error(error.message);
  }

  const trashedDocument = mapDocument(trashedRow as DocumentRow);

  await recordAuditEvent({
    farmId: document.farmId,
    actorUserId: user.id,
    action: 'document.trashed',
    entityType: 'document',
    entityId: document.id,
    metadata: {
      title: document.title,
      filesCount: document.files.length,
      deletedAt: trashedDocument.deletedAt,
      purgeAfter: trashedDocument.purgeAfter,
    },
  });

  return { ...document, ...trashedDocument };
}

export async function trashDocumentForUserAdmin(documentId: string, userId: string) {
  const supabase = createAdminClient();
  const { data: documentRow, error: documentError } = await supabase
    .from('documents')
    .select(documentWithFilesFields)
    .eq('id', documentId)
    .is('deleted_at', null)
    .maybeSingle();

  if (documentError) throw new Error(documentError.message);
  if (!documentRow) throw new Error('document_trash_not_found');

  const document = mapDocumentWithFiles(documentRow as DocumentRow);
  const { data: member, error: memberError } = await supabase
    .from('farm_members')
    .select('role')
    .eq('farm_id', document.farmId)
    .eq('user_id', userId)
    .in('role', ['owner', 'admin'])
    .maybeSingle();

  if (memberError) throw new Error(memberError.message);
  if (!member) throw new Error('document_delete_permission_denied');

  const deletedAt = new Date().toISOString();
  const purgeAfter = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data: updatedDocument, error: updateError } = await supabase
    .from('documents')
    .update({ deleted_at: deletedAt, deleted_by: userId, purge_after: purgeAfter })
    .eq('id', documentId)
    .is('deleted_at', null)
    .select('id')
    .maybeSingle();

  if (updateError) throw new Error(updateError.message);
  if (!updatedDocument) throw new Error('document_trash_not_found');

  await recordAuditEventAdmin({
    farmId: document.farmId,
    actorUserId: userId,
    actorType: 'telegram',
    action: 'document.trashed',
    entityType: 'document',
    entityId: document.id,
    metadata: {
      title: document.title,
      filesCount: document.files.length,
      channel: 'telegram',
      deletedAt,
      purgeAfter,
    },
  });

  return {
    ...document,
    deletedAt,
    deletedBy: userId,
    purgeAfter,
  };
}

export async function restoreDocument(documentId: string) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { error } = await supabase.rpc(
    'restore_document_for_current_user',
    { target_document_id: documentId },
  );

  if (error) {
    if (error.code === '42501' || error.message.includes('permission_denied')) {
      throw new Error('document_restore_permission_denied');
    }
    if (error.message.includes('expired')) {
      throw new Error('document_restore_expired');
    }
    if (error.message.includes('not_found')) {
      throw new Error('document_restore_not_found');
    }
    throw new Error(error.message);
  }

  const restored = await getDocumentDetail(documentId);
  if (!restored) throw new Error('document_restore_not_found');

  await recordAuditEvent({
    farmId: restored.farmId,
    actorUserId: user.id,
    action: 'document.restored',
    entityType: 'document',
    entityId: restored.id,
    metadata: { title: restored.title },
  });

  return restored;
}

export async function getDocumentAnimalLinksForFarm(farmId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('document_animals')
    .select('id,document_id,farm_id,animal_id,created_by,created_at')
    .eq('farm_id', farmId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as DocumentAnimalLinkRow[]).map(mapDocumentAnimalLink);
}

export async function setDocumentAnimals(input: {
  documentId: string;
  animalIds: string[];
}) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const document = await getDocumentDetail(input.documentId);

  if (!document) {
    throw new Error('document_not_found');
  }

  const animalIds = Array.from(new Set(input.animalIds.filter(Boolean)));

  if (animalIds.length > 0) {
    const { data: animalsData, error: animalsError } = await supabase
      .from('animals')
      .select('id')
      .eq('farm_id', document.farmId)
      .in('id', animalIds);

    if (animalsError) {
      throw new Error(animalsError.message);
    }

    if ((animalsData ?? []).length !== animalIds.length) {
      throw new Error('document_animal_permission_denied');
    }
  }

  const { error: deleteError } = await supabase
    .from('document_animals')
    .delete()
    .eq('document_id', document.id);

  if (deleteError) {
    throw new Error(deleteError.message);
  }

  if (animalIds.length > 0) {
    const { error: insertError } = await supabase
      .from('document_animals')
      .insert(
        animalIds.map((animalId) => ({
          document_id: document.id,
          farm_id: document.farmId,
          animal_id: animalId,
          created_by: user.id,
        })),
      );

    if (insertError) {
      throw new Error(insertError.message);
    }
  }

  await recordAuditEvent({
    farmId: document.farmId,
    actorUserId: user.id,
    action: 'document.animals_updated',
    entityType: 'document',
    entityId: document.id,
    metadata: {
      animalsCount: animalIds.length,
    },
  });
}

export async function getDocumentFileForDocument(documentId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('document_files')
    .select(
      'id,document_id,farm_id,uploaded_by,bucket,storage_path,original_filename,mime_type,size_bytes,created_at',
    )
    .eq('document_id', documentId)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? mapDocumentFile(data as DocumentFileRow) : null;
}

export async function getLatestDocumentExtraction(documentId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('document_extractions')
    .select(
      'id,document_id,farm_id,status,extraction_source,extracted_data,warnings,confidence,created_by,confirmed_by,confirmed_at,created_at,updated_at',
    )
    .eq('document_id', documentId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? mapDocumentExtraction(data as DocumentExtractionRow) : null;
}

export async function getLatestDocumentReadResult(documentId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('document_read_results')
    .select(
      'id,document_id,farm_id,document_file_id,status,provider,model,source_mime_type,extracted_text,extracted_markdown,pages_count,confidence,error_message,metadata,created_by,created_at',
    )
    .eq('document_id', documentId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? mapDocumentReadResult(data as DocumentReadResultRow) : null;
}

export async function getCompletedDocumentReadResultForFile(documentFileId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('document_read_results')
    .select(
      'id,document_id,farm_id,document_file_id,status,provider,model,source_mime_type,extracted_text,extracted_markdown,pages_count,confidence,error_message,metadata,created_by,created_at',
    )
    .eq('document_file_id', documentFileId)
    .eq('status', 'completed')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? mapDocumentReadResult(data as DocumentReadResultRow) : null;
}

export async function createDocumentReadResult(input: {
  documentId: string;
  farmId: string;
  documentFileId: string;
  sourceMimeType: string | null;
  output: DocumentReaderOutput;
}) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data, error } = await supabase
    .from('document_read_results')
    .insert({
      document_id: input.documentId,
      farm_id: input.farmId,
      document_file_id: input.documentFileId,
      status: 'completed',
      provider: input.output.provider,
      model: input.output.model,
      source_mime_type: input.sourceMimeType,
      extracted_text: input.output.text,
      extracted_markdown: input.output.markdown,
      pages_count: input.output.pagesCount,
      confidence: input.output.confidence,
      metadata: {
        ...(input.output.metadata ?? {}),
        warnings: input.output.warnings,
      },
      created_by: user.id,
    })
    .select(
      'id,document_id,farm_id,document_file_id,status,provider,model,source_mime_type,extracted_text,extracted_markdown,pages_count,confidence,error_message,metadata,created_by,created_at',
    )
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapDocumentReadResult(data as DocumentReadResultRow);
}

export async function createFailedDocumentReadResult(input: {
  documentId: string;
  farmId: string;
  documentFileId: string;
  provider: DocumentReadProvider;
  sourceMimeType: string | null;
  errorMessage: string;
  metadata?: Record<string, unknown>;
}) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data, error } = await supabase
    .from('document_read_results')
    .insert({
      document_id: input.documentId,
      farm_id: input.farmId,
      document_file_id: input.documentFileId,
      status: 'failed',
      provider: input.provider,
      model: null,
      source_mime_type: input.sourceMimeType,
      error_message: input.errorMessage,
      metadata: input.metadata ?? {},
      created_by: user.id,
    })
    .select(
      'id,document_id,farm_id,document_file_id,status,provider,model,source_mime_type,extracted_text,extracted_markdown,pages_count,confidence,error_message,metadata,created_by,created_at',
    )
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapDocumentReadResult(data as DocumentReadResultRow);
}

export async function createAiDocumentExtraction(input: {
  documentId: string;
  farmId: string;
  extractedData: Record<string, unknown>;
  warnings: string[];
  confidence: number | null;
}) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data, error } = await supabase
    .from('document_extractions')
    .insert({
      document_id: input.documentId,
      farm_id: input.farmId,
      status: 'needs_review',
      extraction_source: 'ai',
      extracted_data: input.extractedData,
      warnings: input.warnings,
      confidence: input.confidence,
      created_by: user.id,
    })
    .select(
      'id,document_id,farm_id,status,extraction_source,extracted_data,warnings,confidence,created_by,confirmed_by,confirmed_at,created_at,updated_at',
    )
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapDocumentExtraction(data as DocumentExtractionRow);
}

async function getDocumentExtractionById(extractionId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('document_extractions')
    .select(
      'id,document_id,farm_id,status,extraction_source,extracted_data,warnings,confidence,created_by,confirmed_by,confirmed_at,created_at,updated_at',
    )
    .eq('id', extractionId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? mapDocumentExtraction(data as DocumentExtractionRow) : null;
}

export async function confirmDocumentExtraction(
  extractionId: string,
  reviewedData?: Record<string, unknown>,
) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const extraction = await getDocumentExtractionById(extractionId);

  if (!extraction) {
    throw new Error('extraction_not_found');
  }

  const extractedData = validateDocumentExtractionResult(
    reviewedData
      ? {
        ...extraction.extractedData,
        ...reviewedData,
      }
      : extraction.extractedData,
  );

  const { error: documentError } = await supabase
    .from('documents')
    .update({
      document_type: extractedData.document_type,
      document_date: extractedData.document_date,
      supplier_name: extractedData.supplier_name,
      customer_name: extractedData.customer_name,
      invoice_number: extractedData.invoice_number,
      total_amount: extractedData.total_amount,
      currency: extractedData.currency,
      title: extractedData.title_suggestion || undefined,
      notes: extractedData.notes_suggestion || undefined,
      status: 'confirmed',
      ai_confidence: extractedData.confidence,
    })
    .eq('id', extraction.documentId);

  if (documentError) {
    throw new Error(documentError.message);
  }

  const { data, error } = await supabase
    .from('document_extractions')
    .update({
      status: 'confirmed',
      extracted_data: extractedData,
      warnings: extractedData.warnings,
      confidence: extractedData.confidence,
      confirmed_by: user.id,
      confirmed_at: new Date().toISOString(),
    })
    .eq('id', extraction.id)
    .select(
      'id,document_id,farm_id,status,extraction_source,extracted_data,warnings,confidence,created_by,confirmed_by,confirmed_at,created_at,updated_at',
    )
    .single();

  if (error) {
    throw new Error(error.message);
  }

  const confirmedExtraction = mapDocumentExtraction(data as DocumentExtractionRow);

  await recordAuditEvent({
    farmId: confirmedExtraction.farmId,
    actorUserId: user.id,
    action: 'document.extraction_confirmed',
    entityType: 'document',
    entityId: confirmedExtraction.documentId,
    metadata: {
      extractionId: confirmedExtraction.id,
      extractionSource: confirmedExtraction.extractionSource,
      confidence: confirmedExtraction.confidence,
    },
  });

  return confirmedExtraction;
}

export async function rejectDocumentExtraction(extractionId: string) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data, error } = await supabase
    .from('document_extractions')
    .update({
      status: 'rejected',
    })
    .eq('id', extractionId)
    .select(
      'id,document_id,farm_id,status,extraction_source,extracted_data,warnings,confidence,created_by,confirmed_by,confirmed_at,created_at,updated_at',
    )
    .single();

  if (error) {
    throw new Error(error.message);
  }

  const rejectedExtraction = mapDocumentExtraction(data as DocumentExtractionRow);

  await recordAuditEvent({
    farmId: rejectedExtraction.farmId,
    actorUserId: user.id,
    action: 'document.extraction_rejected',
    entityType: 'document',
    entityId: rejectedExtraction.documentId,
    metadata: {
      extractionId: rejectedExtraction.id,
      extractionSource: rejectedExtraction.extractionSource,
    },
  });

  return rejectedExtraction;
}

export async function downloadDocumentFileBytes(file: DocumentFile) {
  const supabase = await createClient();

  await assertDocumentIsActive(supabase, file.documentId);

  const { data, error } = await supabase.storage
    .from(file.bucket)
    .download(file.storagePath);

  if (error) {
    throw new Error(error.message);
  }

  return data.arrayBuffer();
}

export async function updateDocumentMetadata(
  documentId: string,
  input: UpdateDocumentMetadataInput,
) {
  const normalized = normalizeUpdateDocumentMetadataInput(input);
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data, error } = await supabase
    .from('documents')
    .update({
      title: normalized.title,
      document_type: normalized.documentType,
      status: normalized.status,
      document_date: normalized.documentDate,
      supplier_name: normalized.supplierName,
      customer_name: normalized.customerName,
      invoice_number: normalized.invoiceNumber,
      total_amount: normalized.totalAmount,
      currency: normalized.currency,
      notes: normalized.notes,
    })
    .eq('id', documentId)
    .select(documentFields)
    .single();

  if (error) {
    throw new Error(error.message);
  }

  const document = mapDocument(data as DocumentRow);

  await recordAuditEvent({
    farmId: document.farmId,
    actorUserId: user.id,
    action: 'document.metadata_updated',
    entityType: 'document',
    entityId: document.id,
    metadata: {
      status: document.status,
      documentType: document.documentType,
      updatedFields: Object.keys(normalized).filter((key) => key !== 'currency' || normalized.currency !== 'EUR'),
    },
  });

  return document;
}

export async function createDocumentForFarm(input: CreateDocumentInput) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data, error } = await supabase
    .from('documents')
    .insert({
      id: input.id,
      farm_id: input.farmId,
      uploaded_by: user.id,
      source_channel: 'web',
      document_type: input.documentType,
      status: 'received',
      title: input.title,
      notes: input.notes ?? null,
    })
    .select(documentFields)
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapDocument(data as DocumentRow);
}

export async function createDocumentFileRecord(
  input: CreateDocumentFileRecordInput,
) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data, error } = await supabase
    .from('document_files')
    .insert({
      document_id: input.documentId,
      farm_id: input.farmId,
      uploaded_by: user.id,
      bucket: documentBucket,
      storage_path: input.storagePath,
      original_filename: input.originalFilename,
      mime_type: input.mimeType ?? null,
      size_bytes: input.sizeBytes ?? null,
    })
    .select(
      'id,document_id,farm_id,uploaded_by,bucket,storage_path,original_filename,mime_type,size_bytes,created_at',
    )
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapDocumentFile(data as DocumentFileRow);
}

export async function getDocumentSignedUrl(
  documentFileId: string,
  options: { download?: boolean } = {},
) {
  const supabase = await createClient();

  const { data: fileRow, error: fileError } = await supabase
    .from('document_files')
    .select(
      'id,document_id,farm_id,uploaded_by,bucket,storage_path,original_filename,mime_type,size_bytes,created_at',
    )
    .eq('id', documentFileId)
    .single();

  if (fileError) {
    throw new Error(fileError.message);
  }

  await assertDocumentIsActive(supabase, String((fileRow as DocumentFileRow).document_id));
  const file = mapDocumentFile(fileRow as DocumentFileRow);
  const { data, error } = await supabase.storage
    .from(file.bucket)
    .createSignedUrl(
      file.storagePath,
      signedUrlExpiresInSeconds,
      options.download ? { download: file.originalFilename } : undefined,
    );

  if (error) {
    throw new Error(error.message);
  }

  return data.signedUrl;
}

export async function downloadDocumentFileById(documentFileId: string) {
  const supabase = await createClient();
  const { data: fileRow, error: fileError } = await supabase
    .from('document_files')
    .select(
      'id,document_id,farm_id,uploaded_by,bucket,storage_path,original_filename,mime_type,size_bytes,created_at',
    )
    .eq('id', documentFileId)
    .single();

  if (fileError) throw new Error(fileError.message);

  await assertDocumentIsActive(supabase, String((fileRow as DocumentFileRow).document_id));
  const file = mapDocumentFile(fileRow as DocumentFileRow);
  const bytes = await downloadDocumentFileBytes(file);
  return { file, bytes };
}

export async function getDocumentFileSignedUrl(
  documentFileId: string,
  options: { download?: boolean } = {},
) {
  return getDocumentSignedUrl(documentFileId, options);
}

export async function uploadDocumentForFarm(input: UploadDocumentForFarmInput) {
  const normalized = validateUploadDocumentInput(input);
  const mimeType = getUploadDocumentMimeType(input.file);
  if (!mimeType) throw new Error('fileTypeNotAllowed');
  try {
    await assertFileSignature(input.file, mimeType);
  } catch {
    throw new Error('fileTypeNotAllowed');
  }
  const supabase = await createClient();
  const documentId = crypto.randomUUID();
  const storagePath = getDocumentStoragePath(
    normalized.farmId,
    documentId,
    input.file.name,
  );
  const document = await createDocumentForFarm({
    id: documentId,
    farmId: normalized.farmId,
    title: normalized.title,
    documentType: normalized.documentType,
    notes: normalized.notes,
  });

  const { error: uploadError } = await supabase.storage
    .from(documentBucket)
    .upload(storagePath, input.file, {
      contentType: mimeType || undefined,
      upsert: false,
    });

  if (uploadError) {
    const { error: cleanupError } = await supabase
      .from('documents')
      .delete()
      .eq('id', document.id);

    if (cleanupError) {
      console.error('[gandeo:document-upload] orphan document cleanup failed', {
        documentId: document.id,
        error: cleanupError.message,
      });
    }

    throw new Error(uploadError.message);
  }

  const file = await createDocumentFileRecord({
    documentId: document.id,
    farmId: normalized.farmId,
    storagePath,
    originalFilename: input.file.name,
    mimeType,
    sizeBytes: input.file.size,
  });

  await recordAuditEvent({
    farmId: document.farmId,
    actorUserId: document.uploadedBy,
    action: 'document.uploaded',
    entityType: 'document',
    entityId: document.id,
    metadata: {
      sourceChannel: document.sourceChannel,
      documentType: document.documentType,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
    },
  });

  return {
    ...document,
    files: [file],
  };
}
