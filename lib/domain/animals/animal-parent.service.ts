import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import { assertCurrentUserCanEditFarmData } from '@/lib/domain/farms/farm.service';
import { createClient } from '@/lib/supabase/server';

export type AnimalParentRelationship = 'mother' | 'father';

type AnimalParentRow = {
  id: string;
  farm_id: string;
  ear_tag: string | null;
  sex: 'female' | 'male' | 'unknown';
  mother_ear_tag: string | null;
  father_ear_tag: string | null;
};

function normalizeId(value: string | null | undefined, errorCode: string) {
  const normalized = value?.trim();
  if (!normalized) throw new Error(errorCode);
  return normalized;
}

async function getAuthenticatedUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error) throw new Error(error.message);
  if (!user) throw new Error('Authentication required');
  return { supabase, user };
}

export async function setAnimalParentForFarm(input: {
  farmId: string;
  childAnimalId: string;
  parentAnimalId?: string | null;
  relationship: AnimalParentRelationship;
}) {
  const farmId = normalizeId(input.farmId, 'animal_farm_required');
  const childAnimalId = normalizeId(input.childAnimalId, 'animal_id_required');
  const parentAnimalId = input.parentAnimalId?.trim() || null;

  if (!['mother', 'father'].includes(input.relationship)) {
    throw new Error('animal_parent_relationship_invalid');
  }

  await assertCurrentUserCanEditFarmData(farmId);
  const { supabase, user } = await getAuthenticatedUser();

  const { data: childData, error: childError } = await supabase
    .from('animals')
    .select('id,farm_id,ear_tag,sex,mother_ear_tag,father_ear_tag')
    .eq('farm_id', farmId)
    .eq('id', childAnimalId)
    .is('deleted_at', null)
    .maybeSingle();

  if (childError) throw new Error(childError.message);
  if (!childData) throw new Error('animal_not_found');

  const child = childData as AnimalParentRow;
  let parent: AnimalParentRow | null = null;

  if (parentAnimalId) {
    if (parentAnimalId === childAnimalId) {
      throw new Error('animal_parent_self_reference');
    }

    const { data: parentData, error: parentError } = await supabase
      .from('animals')
      .select('id,farm_id,ear_tag,sex,mother_ear_tag,father_ear_tag')
      .eq('farm_id', farmId)
      .eq('id', parentAnimalId)
      .is('deleted_at', null)
      .maybeSingle();

    if (parentError) throw new Error(parentError.message);
    if (!parentData) throw new Error('animal_parent_not_found');

    parent = parentData as AnimalParentRow;
    const expectedSex = input.relationship === 'mother' ? 'female' : 'male';
    if (parent.sex !== expectedSex) {
      throw new Error('animal_parent_sex_invalid');
    }
  }

  const field = input.relationship === 'mother' ? 'mother_ear_tag' : 'father_ear_tag';
  const { error: updateError } = await supabase
    .from('animals')
    .update({ [field]: parent?.ear_tag ?? null })
    .eq('farm_id', farmId)
    .eq('id', childAnimalId);

  if (updateError) throw new Error(updateError.message);

  await recordAuditEvent({
    farmId,
    actorUserId: user.id,
    action: parent ? 'animal.parent_linked' : 'animal.parent_unlinked',
    entityType: 'animal',
    entityId: child.id,
    metadata: {
      relationship: input.relationship,
      parentAnimalId: parent?.id ?? null,
      parentEarTag: parent?.ear_tag ?? null,
    },
  });

  return { childAnimalId, parentAnimalId: parent?.id ?? null };
}
