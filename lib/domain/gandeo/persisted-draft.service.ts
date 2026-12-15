import 'server-only';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { assertCurrentUserCanEditFarmData } from '@/lib/domain/farms/farm.service';
import { enforceRateLimit } from '@/lib/rate-limit/rate-limit.service';
import { parseGandeoActionDraftBatch, type GandeoBotActionDraftDisplay } from '@/lib/ai/gandeo-bot-actions';
import { saveConfirmedGandeoActionDraft, validateAndResolveGandeoActionDraft } from './gandeo-action-draft.service';

async function authorize(farmId: string) {
  z.uuid().parse(farmId);
  await assertCurrentUserCanEditFarmData(farmId);
  const client = await createClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) throw new Error('farm_permission_denied');
  return user.id;
}

export async function prepareGandeoDraftBatch(farmId: string, input: unknown): Promise<GandeoBotActionDraftDisplay[]> {
  const userId = await authorize(farmId);
  const drafts = parseGandeoActionDraftBatch(input);
  // Resolve every proposal before persisting any of the batch.
  const displays: GandeoBotActionDraftDisplay[] = [];
  for (const draft of drafts) displays.push(await validateAndResolveGandeoActionDraft(farmId, draft));
  const batchId = randomUUID();
  const rows = displays.map((display, position) => ({
    id: randomUUID(), farm_id: farmId, created_by: userId, batch_id: batchId, position,
    draft: display.draft, resolved: display.resolved,
  }));
  const { error } = await createAdminClient().from('gandino_action_drafts').insert(rows);
  if (error) throw new Error('gandeo_action_draft_storage_unavailable');
  return displays.map((display, index) => ({ ...display, id: rows[index].id }));
}

export async function confirmPersistedGandeoDraft(farmId: string, draftId: unknown) {
  const userId = await authorize(farmId);
  const id = z.uuid().parse(draftId);
  await enforceRateLimit({ action: 'gandino.draft.confirm', identifiers: [userId, farmId] });
  const admin = createAdminClient();
  const scoped = () => admin.from('gandino_action_drafts').select('*')
    .eq('id', id).eq('farm_id', farmId).eq('created_by', userId);
  const { data: stored, error: readError } = await scoped().maybeSingle();
  if (readError || !stored) throw new Error('gandeo_action_draft_not_found');
  if (stored.status === 'saved') return parseGandeoActionDraftBatch(stored.draft)[0].type;
  if (stored.status !== 'pending') throw new Error('gandeo_action_result_unknown');
  if (Date.parse(stored.expires_at) <= Date.now()) throw new Error('gandeo_action_draft_expired');
  // Validate before claiming: validation failures cause no operational write.
  const revalidated = await validateAndResolveGandeoActionDraft(farmId, stored.draft);
  if (Object.keys({ ...stored.resolved, ...revalidated.resolved }).some((key) =>
    stored.resolved[key] !== revalidated.resolved[key as keyof typeof revalidated.resolved])) {
    throw new Error('gandeo_action_references_changed');
  }
  const { data: claim, error: claimError } = await admin.from('gandino_action_drafts')
    .update({ status: 'saving' }).eq('id', id).eq('farm_id', farmId).eq('created_by', userId)
    .eq('status', 'pending').gt('expires_at', new Date().toISOString()).select('id').maybeSingle();
  if (claimError || !claim) throw new Error('gandeo_action_result_unknown');
  try {
    const { error: auditError } = await admin.from('audit_events').insert({
      farm_id: farmId, actor_user_id: userId, actor_type: 'user', action: 'gandino.draft.confirm_requested',
      entity_type: 'gandino_action_draft', entity_id: id, metadata: { batchId: stored.batch_id, position: stored.position },
    });
    if (auditError) throw new Error('gandeo_action_audit_unavailable');
    const type = await saveConfirmedGandeoActionDraft(farmId, stored.draft);
    const { error } = await admin.from('gandino_action_drafts').update({ status: 'saved', completed_at: new Date().toISOString() })
      .eq('id', id).eq('farm_id', farmId).eq('created_by', userId).eq('status', 'saving');
    if (error) throw new Error('gandeo_action_result_unknown');
    return type;
  } catch {
    // A domain/audit/network failure can occur after persistence. Never repeat automatically.
    await admin.from('gandino_action_drafts').update({ status: 'unknown' })
      .eq('id', id).eq('farm_id', farmId).eq('created_by', userId).eq('status', 'saving');
    throw new Error('gandeo_action_result_unknown');
  }
}

export async function discardPersistedGandeoDraft(farmId: string, draftId: unknown) {
  const userId = await authorize(farmId);
  const id = z.uuid().parse(draftId);
  const { data, error } = await createAdminClient().from('gandino_action_drafts')
    .update({ status: 'discarded', completed_at: new Date().toISOString() })
    .eq('id', id).eq('farm_id', farmId).eq('created_by', userId).eq('status', 'pending').select('id').maybeSingle();
  if (error || !data) throw new Error('gandeo_action_result_unknown');
}

export async function getPendingGandeoDrafts(farmId: string) {
  const userId = await authorize(farmId);
  const client = await createClient();
  const { data, error } = await client.from('gandino_action_drafts')
    .select('id,draft,resolved,status').eq('farm_id', farmId).eq('created_by', userId)
    .in('status', ['pending', 'saving', 'unknown']).gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: true }).order('position', { ascending: true }).limit(48);
  if (error) throw new Error('gandeo_action_draft_storage_unavailable');
  return (data ?? []).map((row) => ({
    id: row.id as string, draft: parseGandeoActionDraftBatch(row.draft)[0],
    resolved: row.resolved as GandeoBotActionDraftDisplay['resolved'],
    status: row.status === 'pending' ? 'pending' : 'unknown',
  }));
}
