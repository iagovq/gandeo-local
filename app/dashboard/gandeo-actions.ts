'use server';

import { revalidatePath } from 'next/cache';
import type { Locale } from '@/lib/i18n/config';
import { confirmPersistedGandeoDraft, discardPersistedGandeoDraft } from '@/lib/domain/gandeo/persisted-draft.service';

export async function confirmGandeoActionDraft(
  farmId: string,
  locale: Locale,
  draft: unknown,
): Promise<{ ok: true; type: 'grazing_occupation' | 'birth' | 'weight' | 'animal_note' | 'animal_update' | 'animal_create' | 'treatment' | 'lot_move' | 'feed_movement' | 'heat_detection' | 'breeding' | 'pregnancy_check' | 'gestation_event' | 'field_activity' | 'pasture_status' | 'transaction_draft' | 'lot_create' | 'pasture_create' | 'feed_product_create' | 'contact_create' | 'contact_update' | 'document_update' | 'animal_parent_update' | 'feed_plan_create' | 'feed_plan_line_add' | 'feed_plan_assign' | 'animal_feed_record' } | { ok: false; code: string }> {
  if (!farmId || (locale !== 'es' && locale !== 'gl')) {
    return { ok: false, code: 'invalid_request' };
  }

  try {
    const type = await confirmPersistedGandeoDraft(farmId, draft);
    revalidatePath(`/${locale}/dashboard`);
    revalidatePath(`/${locale}/dashboard/animals`);
    revalidatePath(`/${locale}/dashboard/cuaderno`);
    revalidatePath(`/${locale}/dashboard/economy`);
    revalidatePath(`/${locale}/dashboard/tools`);
    revalidatePath(`/${locale}/dashboard/pastures`);
    return { ok: true, type };
  } catch (error) {
    const code = error instanceof Error ? error.message : 'save_failed';
    if (code === 'farm_permission_denied') return { ok: false, code };
    if (code === 'gandeo_action_result_unknown') return { ok: false, code: 'save_failed' };
    if (code.startsWith('gandeo_action_')) return { ok: false, code };
    return { ok: false, code: 'save_failed' };
  }
}

export async function discardGandeoActionDraft(farmId: string, draftId: string) {
  try {
    await discardPersistedGandeoDraft(farmId, draftId);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
