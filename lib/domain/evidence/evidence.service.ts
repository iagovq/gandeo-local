import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import {
  normalizeEvidenceDocumentIds,
  validateFieldEvidenceFiles,
  type ValidatedFieldEvidenceFile,
} from '@/lib/domain/evidence/evidence.rules';
import { assertFileSignature } from '@/lib/security/file-signatures';

const evidenceBucket = 'farm-documents';
const signedUrlExpiresInSeconds = 5 * 60;
type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type Row = Record<string, unknown>;

export type FieldEvidenceDocumentCandidate = {
  id: string;
  title: string;
  documentType: string;
  status: string;
  documentDate: string | null;
  createdAt: string;
  filename: string;
  mimeType: string | null;
  sizeBytes: number | null;
};

type EvidenceAsset = {
  id: string;
  farmId: string;
  storagePath: string;
  originalFilename: string;
  mimeType: string | null;
  sizeBytes: number | null;
  source: string;
};

type PreparedEvidence = {
  assetIds: string[];
  createdAssets: Array<{ id: string; storagePath: string }>;
};

function relationRows(row: Row, key: string): Row[] {
  const relation = row[key];
  if (Array.isArray(relation)) return relation.filter((item): item is Row => Boolean(item) && typeof item === 'object');
  return relation && typeof relation === 'object' ? [relation as Row] : [];
}

function stringValue(row: Row, key: string) {
  return row[key] == null ? null : String(row[key]);
}

function mapCandidate(row: Row): FieldEvidenceDocumentCandidate | null {
  const id = stringValue(row, 'id');
  const file = relationRows(row, 'document_files')[0];
  const filename = file ? stringValue(file, 'original_filename') : null;
  if (!id || !filename) return null;
  return {
    id,
    title: stringValue(row, 'title') ?? filename,
    documentType: stringValue(row, 'document_type') ?? 'unknown',
    status: stringValue(row, 'status') ?? 'received',
    documentDate: stringValue(row, 'document_date'),
    createdAt: stringValue(row, 'created_at') ?? new Date(0).toISOString(),
    filename,
    mimeType: stringValue(file, 'mime_type'),
    sizeBytes: file?.size_bytes == null ? null : Number(file.size_bytes),
  };
}

function mapAsset(row: Row): EvidenceAsset {
  return {
    id: String(row.id),
    farmId: String(row.farm_id),
    storagePath: String(row.storage_path),
    originalFilename: String(row.original_filename),
    mimeType: (row.mime_type as string | null) ?? null,
    sizeBytes: row.size_bytes == null ? null : Number(row.size_bytes),
    source: String(row.source),
  };
}

async function authenticatedUserId(supabase: SupabaseClient) {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw new Error(error.message);
  if (!data.user) throw new Error('Authentication required');
  return data.user.id;
}

export async function getFieldEvidenceCandidatesForFarm(
  farmId: string,
  customClient?: SupabaseClient,
): Promise<FieldEvidenceDocumentCandidate[]> {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase
    .from('documents')
    .select('id,title,document_type,status,document_date,created_at,document_files(id,storage_path,original_filename,mime_type,size_bytes,created_at)')
    .eq('farm_id', farmId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(24);

  if (error) throw new Error(error.message);
  return ((data ?? []) as Row[]).map(mapCandidate).filter((candidate): candidate is FieldEvidenceDocumentCandidate => Boolean(candidate));
}

async function removePreparedEvidenceAssets(prepared: PreparedEvidence) {
  if (prepared.createdAssets.length === 0) return;
  const admin = createAdminClient();
  const paths = prepared.createdAssets.map((asset) => asset.storagePath);
  const ids = prepared.createdAssets.map((asset) => asset.id);
  const { error: storageError } = await admin.storage.from(evidenceBucket).remove(paths);
  if (storageError) console.error('[gandeo:evidence] storage cleanup failed', storageError.message);
  const { error: rowError } = await admin.from('evidence_assets').delete().in('id', ids);
  if (rowError) console.error('[gandeo:evidence] metadata cleanup failed', rowError.message);
}

function safeStorageFilename(filename: string) {
  const normalized = filename.normalize('NFKC').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return normalized || 'evidencia';
}

async function loadDocumentFilesForEvidence(
  supabase: SupabaseClient,
  farmId: string,
  documentIds: string[],
) {
  if (documentIds.length === 0) return [];
  const { data, error } = await supabase
    .from('documents')
    .select('id,document_files(id,storage_path,original_filename,mime_type,size_bytes)')
    .eq('farm_id', farmId)
    .is('deleted_at', null)
    .in('id', documentIds);
  if (error) throw new Error(error.message);
  if ((data ?? []).length !== documentIds.length) throw new Error('evidence_document_not_found');

  const files = (data as Row[]).flatMap((row) => {
    const documentId = stringValue(row, 'id');
    const file = relationRows(row, 'document_files')[0];
    if (!documentId || !file) throw new Error('evidence_document_file_missing');
    return [{ documentId, file }];
  });
  return files;
}

async function prepareDocumentAssets(
  supabase: SupabaseClient,
  farmId: string,
  userId: string,
  documentIds: string[],
): Promise<PreparedEvidence> {
  const prepared: PreparedEvidence = { assetIds: [], createdAssets: [] };
  const files = await loadDocumentFilesForEvidence(supabase, farmId, documentIds);
  if (files.length === 0) return { assetIds: [], createdAssets: [] };

  try {
    const storagePaths = files.map(({ file }) => String(file.storage_path));
    const { data: existingRows, error: existingError } = await supabase
      .from('evidence_assets')
      .select('id,farm_id,storage_path,original_filename,mime_type,size_bytes,source')
      .eq('farm_id', farmId)
      .in('storage_path', storagePaths);
    if (existingError) throw new Error(existingError.message);

    const existingByPath = new Map(((existingRows ?? []) as Row[]).map((row) => [String(row.storage_path), mapAsset(row)]));

    for (const { file } of files) {
      const storagePath = String(file.storage_path);
      const existing = existingByPath.get(storagePath);
      if (existing) {
        prepared.assetIds.push(existing.id);
        continue;
      }

      const assetId = crypto.randomUUID();
      const { data, error } = await supabase.from('evidence_assets').insert({
        id: assetId,
        farm_id: farmId,
        storage_path: storagePath,
        original_filename: String(file.original_filename),
        mime_type: file.mime_type == null ? null : String(file.mime_type),
        size_bytes: file.size_bytes == null ? null : Number(file.size_bytes),
        source: 'document',
        created_by: userId,
      }).select('id,farm_id,storage_path,original_filename,mime_type,size_bytes,source').single();
      if (error) throw new Error(error.message);
      prepared.assetIds.push(String((data as Row).id));
      prepared.createdAssets.push({ id: String((data as Row).id), storagePath });
    }

    return prepared;
  } catch (error) {
    await removePreparedEvidenceAssets(prepared);
    throw error;
  }
}

async function prepareUploadedAssets(
  supabase: SupabaseClient,
  farmId: string,
  userId: string,
  files: ValidatedFieldEvidenceFile[],
): Promise<PreparedEvidence> {
  const prepared: PreparedEvidence = { assetIds: [], createdAssets: [] };
  try {
    const results = await Promise.allSettled(
      files.map(async ({ file, originalFilename, mimeType, sizeBytes }) => {
        const assetId = crypto.randomUUID();
        const storagePath = `farms/${farmId}/field-evidence/${assetId}/${safeStorageFilename(originalFilename)}`;
        const { error: uploadError } = await supabase.storage.from(evidenceBucket).upload(storagePath, file, {
          contentType: mimeType,
          upsert: false,
        });
        if (uploadError) throw new Error(uploadError.message);

        const { error: assetError } = await supabase.from('evidence_assets').insert({
          id: assetId,
          farm_id: farmId,
          storage_path: storagePath,
          original_filename: originalFilename,
          mime_type: mimeType,
          size_bytes: sizeBytes,
          source: 'manual',
          created_by: userId,
        });
        if (assetError) {
          await removePreparedEvidenceAssets({ assetIds: [], createdAssets: [{ id: assetId, storagePath }] });
          throw new Error(assetError.message);
        }
        return { assetId, storagePath };
      }),
    );

    let firstError: unknown = null;
    for (const result of results) {
      if (result.status === 'fulfilled') {
        prepared.assetIds.push(result.value.assetId);
        prepared.createdAssets.push({ id: result.value.assetId, storagePath: result.value.storagePath });
      } else if (!firstError) {
        firstError = result.reason;
      }
    }
    if (firstError) throw firstError;
    return prepared;
  } catch (error) {
    await removePreparedEvidenceAssets(prepared);
    throw error;
  }
}

export async function prepareFieldEvidenceAssets(input: {
  farmId: string;
  documentIds?: string[];
  files?: File[];
}): Promise<PreparedEvidence> {
  const supabase = await createClient();
  const userId = await authenticatedUserId(supabase);
  const documentIds = normalizeEvidenceDocumentIds(input.documentIds ?? []);
  const files = validateFieldEvidenceFiles(input.files ?? []);
  for (const file of files) {
    try {
      await assertFileSignature(file.file, file.mimeType);
    } catch {
      throw new Error('evidence_file_content_invalid');
    }
  }
  const documentEvidence = await prepareDocumentAssets(supabase, input.farmId, userId, documentIds);
  try {
    const uploadedEvidence = await prepareUploadedAssets(supabase, input.farmId, userId, files);
    return {
      assetIds: [...documentEvidence.assetIds, ...uploadedEvidence.assetIds],
      createdAssets: [...documentEvidence.createdAssets, ...uploadedEvidence.createdAssets],
    };
  } catch (error) {
    await removePreparedEvidenceAssets(documentEvidence);
    throw error;
  }
}

export async function cleanupPreparedFieldEvidence(prepared: PreparedEvidence) {
  await removePreparedEvidenceAssets(prepared);
}

export async function getFieldActivityEvidenceCountsForFarm(
  farmId: string,
  activityIds: string[] = [],
  customClient?: SupabaseClient,
) {
  const supabase = customClient ?? await createClient();
  let query = supabase.from('field_activity_evidence').select('field_activity_id').eq('farm_id', farmId);
  if (activityIds.length > 0) query = query.in('field_activity_id', activityIds);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const counts = new Map<string, number>();
  for (const row of (data ?? []) as Row[]) {
    const activityId = stringValue(row, 'field_activity_id');
    if (activityId) counts.set(activityId, (counts.get(activityId) ?? 0) + 1);
  }
  return counts;
}

export async function getEvidenceAssetSignedUrl(assetId: string, options: { download?: boolean } = {}) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('evidence_assets')
    .select('storage_path,original_filename')
    .eq('id', assetId)
    .single();
  if (error) throw new Error(error.message);
  const { data: signed, error: signedError } = await supabase.storage
    .from(evidenceBucket)
    .createSignedUrl(String((data as Row).storage_path), signedUrlExpiresInSeconds, options.download ? { download: String((data as Row).original_filename ?? 'evidencia') } : undefined);
  if (signedError) throw new Error(signedError.message);
  return signed.signedUrl;
}
