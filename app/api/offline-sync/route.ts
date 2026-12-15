import { cuadernoActivityFromForm } from '@/lib/domain/cuaderno/cuaderno-form';
import { createCuadernoActivityForFarm } from '@/lib/domain/operations/operations.service';
import { NextResponse } from 'next/server';
import { headers } from 'next/headers';

import { assertCurrentUserFeature } from '@/lib/billing/entitlements';
import { assignAnimalsToLot, moveAnimalsToLot } from '@/lib/domain/animals/animal.service';
import { uploadDocumentForFarm } from '@/lib/domain/documents/document.service';
import { assertCurrentUserCanEditFarmData } from '@/lib/domain/farms/farm.service';
import { createMedicationFromTemplate, createMedication, createTreatment, updateMedication, updateTreatment } from '@/lib/domain/health/health.service';
import { createBirth, createBreedingEvent, createHeatDetection, updateBirth, updateBreedingEvent, updateHeatDetection } from '@/lib/domain/reproduction/reproduction.service';
import { createGestationEventForFarm, updateGestationEventForFarm } from '@/lib/domain/reproduction/gestation-event.service';
import { createWeightRecord, updateWeightRecord } from '@/lib/domain/weight/weight.service';
import type { CreateBirthInput } from '@/lib/domain/reproduction/reproduction.types';
import { isOfflineOperation, type OfflineOperation } from '@/lib/offline/offline-operation';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit/rate-limit.service';

export const runtime = 'nodejs';

function text(formData: FormData, name: string) {
  const value = String(formData.get(name) ?? '').trim();
  return value || undefined;
}

function number(formData: FormData, name: string) {
  const value = text(formData, name)?.replace(',', '.');
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function animalIds(formData: FormData) {
  return Array.from(new Set((text(formData, 'animalIds') ?? '').split(',').map((value) => value.trim()).filter(Boolean)));
}

function birthOffspring(formData: FormData, requireOne = true): NonNullable<CreateBirthInput['offspring']> {
  const raw = text(formData, 'offspring');
  if (!raw) throw new Error('birth_calves_required');
  let values: unknown;
  try { values = JSON.parse(raw); } catch { throw new Error('birth_calves_invalid'); }
  if (!Array.isArray(values) || (requireOne && values.length < 1) || values.length > 8) throw new Error(requireOne ? 'birth_calves_required' : 'birth_calves_invalid');
  return values.map((value) => {
    if (!value || typeof value !== 'object') throw new Error('birth_calves_invalid');
    const calf = value as Record<string, unknown>;
    const weightText = String(calf.weightKg ?? '').trim().replace(',', '.');
    const weightKg = weightText ? Number(weightText) : undefined;
    if (weightKg !== undefined && (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > 200)) throw new Error('birth_calf_weight_invalid');
    return {
      animalId: typeof calf.animalId === 'string' ? calf.animalId : undefined,
      earTag: typeof calf.earTag === 'string' ? calf.earTag : undefined,
      name: typeof calf.name === 'string' ? calf.name : undefined,
      sex: typeof calf.sex === 'string' ? calf.sex : 'unknown',
      outcome: typeof calf.outcome === 'string' ? calf.outcome as NonNullable<CreateBirthInput['offspring']>[number]['outcome'] : 'live',
      weightKg,
      sucklingStatus: typeof calf.sucklingStatus === 'string' ? calf.sucklingStatus as NonNullable<CreateBirthInput['offspring']>[number]['sucklingStatus'] : undefined,
      notes: typeof calf.notes === 'string' ? calf.notes : undefined,
    };
  });
}

function requiredYesNo(formData: FormData, name: string) {
  const value = String(formData.get(name) ?? '');
  if (value === 'true' || value === 'yes') return true;
  if (value === 'false' || value === 'no') return false;
  throw new Error(`${name}_required`);
}

function birthInput(formData: FormData): CreateBirthInput {
  return {
    motherId: String(formData.get('motherId') ?? ''),
    breedingEventId: text(formData, 'breedingEventId'),
    birthDate: String(formData.get('birthDate') ?? ''),
    birthTime: text(formData, 'birthTime'),
    birthPlace: text(formData, 'birthPlace'),
    deliveryDifficulty: String(formData.get('deliveryDifficulty') ?? 'unknown') as CreateBirthInput['deliveryDifficulty'],
    deliveryIntervention: String(formData.get('deliveryIntervention') ?? 'unknown') as CreateBirthInput['deliveryIntervention'],
    veterinarianAttended: requiredYesNo(formData, 'veterinarianAttended'),
    sireId: text(formData, 'sireId'),
    sireName: text(formData, 'sireName'),
    sireUnknown: ['true', 'on', 'yes'].includes(String(formData.get('sireUnknown') ?? '')),
    complications: text(formData, 'complications'),
    assistedBy: text(formData, 'assistedBy'),
    notes: text(formData, 'notes'),
    offspring: birthOffspring(formData),
  };
}

function isRetryableError(message: string) {
  return !/invalid|missing|required|not found|permission|forbidden|unauthorized|unsupported|too large/i.test(message);
}

async function executeFieldMutation(operation: Exclude<OfflineOperation, 'document.upload'>, formData: FormData, farmId: string) {
  await assertCurrentUserCanEditFarmData(farmId);

  switch (operation) {
    case 'field.cuaderno.create': return createCuadernoActivityForFarm(cuadernoActivityFromForm(farmId, formData));
    case 'field.weight.create': {
      const weightKg = number(formData, 'weightKg');
      if (weightKg === undefined) throw new Error('weight_required');
      return createWeightRecord(farmId, {
        animalId: String(formData.get('animalId') ?? ''),
        weightKg,
        weightDate: String(formData.get('weightDate') ?? ''),
        source: String(formData.get('source') ?? 'manual') as never,
        notes: text(formData, 'notes'),
      });
    }
    case 'field.weight.update':
      return updateWeightRecord(farmId, String(formData.get('recordId') ?? ''), {
        animalId: String(formData.get('animalId') ?? ''),
        weightKg: number(formData, 'weightKg'),
        weightDate: String(formData.get('weightDate') ?? ''),
        source: String(formData.get('source') ?? 'manual') as never,
        notes: text(formData, 'notes'),
      });
    case 'field.weight.bulk': {
      const selected = animalIds(formData);
      const weightKg = number(formData, 'weightKg');
      if (weightKg === undefined || selected.length === 0) throw new Error('animal_selection_required');
      for (const animalId of selected) {
        await createWeightRecord(farmId, { animalId, weightKg, weightDate: String(formData.get('weightDate') ?? ''), source: String(formData.get('source') ?? 'manual') as never, notes: text(formData, 'notes') });
      }
      return { count: selected.length };
    }
    case 'field.medication.create':
      return createMedication(farmId, {
        name: String(formData.get('name') ?? ''),
        activeIngredient: text(formData, 'activeIngredient'),
        manufacturer: text(formData, 'manufacturer'),
        withdrawalDaysMeat: number(formData, 'withdrawalDaysMeat'),
        withdrawalDaysMilk: number(formData, 'withdrawalDaysMilk'),
        unit: text(formData, 'unit'),
        notes: text(formData, 'notes'),
      });
    case 'field.medication.update':
      return updateMedication(farmId, String(formData.get('medicationId') ?? ''), {
        name: String(formData.get('name') ?? ''),
        activeIngredient: text(formData, 'activeIngredient'),
        manufacturer: text(formData, 'manufacturer'),
        withdrawalDaysMeat: number(formData, 'withdrawalDaysMeat'),
        withdrawalDaysMilk: number(formData, 'withdrawalDaysMilk'),
        unit: text(formData, 'unit'),
        notes: text(formData, 'notes'),
      });
    case 'field.treatment.create': {
      let medicationId = text(formData, 'medicationId');
      const medicationTemplateId = text(formData, 'medicationTemplateId');
      const newMedicationName = text(formData, 'newMedicationName');
      if (!medicationId && medicationTemplateId) medicationId = (await createMedicationFromTemplate(farmId, medicationTemplateId)).id;
      if (!medicationId && newMedicationName) {
        medicationId = (await createMedication(farmId, { name: newMedicationName, activeIngredient: text(formData, 'newMedicationActiveIngredient'), manufacturer: text(formData, 'newMedicationManufacturer'), withdrawalDaysMeat: number(formData, 'newMedicationWithdrawalDaysMeat'), withdrawalDaysMilk: number(formData, 'newMedicationWithdrawalDaysMilk'), unit: text(formData, 'newMedicationUnit'), notes: text(formData, 'newMedicationNotes') })).id;
      }
      return createTreatment(farmId, { animalId: String(formData.get('animalId') ?? ''), medicationId, type: String(formData.get('type') ?? 'treatment') as never, description: String(formData.get('description') ?? ''), dosage: text(formData, 'dosage'), administeredBy: text(formData, 'administeredBy'), treatmentDate: String(formData.get('treatmentDate') ?? ''), status: String(formData.get('status') ?? 'completed') as never, notes: text(formData, 'notes') });
    }
    case 'field.treatment.update': {
      let medicationId = text(formData, 'medicationId');
      const medicationTemplateId = text(formData, 'medicationTemplateId');
      if (!medicationId && medicationTemplateId) medicationId = (await createMedicationFromTemplate(farmId, medicationTemplateId)).id;
      return updateTreatment(farmId, String(formData.get('treatmentId') ?? ''), { animalId: String(formData.get('animalId') ?? ''), medicationId, type: String(formData.get('type') ?? 'treatment') as never, description: String(formData.get('description') ?? ''), dosage: text(formData, 'dosage'), administeredBy: text(formData, 'administeredBy'), treatmentDate: String(formData.get('treatmentDate') ?? ''), status: String(formData.get('status') ?? 'completed') as never, notes: text(formData, 'notes') });
    }
    case 'field.treatment.bulk': {
      const selected = animalIds(formData);
      if (selected.length === 0) throw new Error('animal_selection_required');
      for (const animalId of selected) {
        await createTreatment(farmId, { animalId, type: String(formData.get('type') ?? 'treatment') as never, description: String(formData.get('description') ?? ''), medicationId: text(formData, 'medicationId'), dosage: text(formData, 'dosage'), treatmentDate: String(formData.get('treatmentDate') ?? ''), status: 'completed' as never, notes: text(formData, 'notes') });
      }
      return { count: selected.length };
    }
    case 'field.heat.create':
      return createHeatDetection(farmId, { animalId: String(formData.get('animalId') ?? ''), detectionDate: String(formData.get('detectionDate') ?? ''), intensity: String(formData.get('intensity') ?? 'moderate') as never, method: text(formData, 'method') as never, notes: text(formData, 'notes') });
    case 'field.heat.update':
      return updateHeatDetection(farmId, String(formData.get('heatId') ?? ''), { animalId: String(formData.get('animalId') ?? ''), detectionDate: String(formData.get('detectionDate') ?? ''), intensity: String(formData.get('intensity') ?? 'moderate') as never, method: text(formData, 'method') as never, notes: text(formData, 'notes') });
    case 'field.breeding.create':
      return createBreedingEvent(farmId, { femaleId: String(formData.get('femaleId') ?? ''), method: String(formData.get('method') ?? 'ai') as never, status: String(formData.get('status') ?? 'pending') as never, eventDate: String(formData.get('eventDate') ?? ''), sireId: text(formData, 'sireId'), sireName: text(formData, 'sireName'), sireBreed: text(formData, 'sireBreed'), semenBatch: text(formData, 'semenBatch'), technician: text(formData, 'technician'), expectedBirthDate: text(formData, 'expectedBirthDate'), notes: text(formData, 'notes') });
    case 'field.breeding.update':
      return updateBreedingEvent(farmId, String(formData.get('breedingEventId') ?? ''), { femaleId: String(formData.get('femaleId') ?? ''), method: String(formData.get('method') ?? 'ai') as never, status: String(formData.get('status') ?? 'pending') as never, eventDate: String(formData.get('eventDate') ?? ''), sireId: text(formData, 'sireId'), sireName: text(formData, 'sireName'), sireBreed: text(formData, 'sireBreed'), semenBatch: text(formData, 'semenBatch'), technician: text(formData, 'technician'), expectedBirthDate: text(formData, 'expectedBirthDate'), notes: text(formData, 'notes') });
    case 'field.birth.create':
      return createBirth(farmId, birthInput(formData));
    case 'field.birth.update':
      return updateBirth(farmId, String(formData.get('birthId') ?? ''), { ...birthInput(formData), offspring: birthOffspring(formData, false) });
    case 'field.gestation.create':
      return createGestationEventForFarm({ farmId, animalId: String(formData.get('animalId') ?? ''), breedingEventId: text(formData, 'breedingEventId'), eventType: String(formData.get('eventType') ?? 'other') as never, eventDate: String(formData.get('eventDate') ?? ''), outcome: text(formData, 'outcome') as never, details: { pregnancyWeeks: text(formData, 'pregnancyWeeks'), treatment: text(formData, 'treatment') }, notes: text(formData, 'notes') });
    case 'field.gestation.update':
      return updateGestationEventForFarm({ farmId, eventId: String(formData.get('eventId') ?? ''), animalId: String(formData.get('animalId') ?? ''), breedingEventId: text(formData, 'breedingEventId'), eventType: String(formData.get('eventType') ?? 'other') as never, eventDate: String(formData.get('eventDate') ?? ''), outcome: text(formData, 'outcome') as never, details: { pregnancyWeeks: text(formData, 'pregnancyWeeks'), treatment: text(formData, 'treatment') }, notes: text(formData, 'notes') });
    case 'field.lot.assign': {
      await assertCurrentUserFeature('lots');
      const selected = animalIds(formData);
      const lotId = text(formData, 'lotId');
      if (selected.length === 0) throw new Error('animal_selection_required');
      if (String(formData.get('operation') ?? 'add') === 'move') {
        if (!lotId) throw new Error('lot_not_found');
        await moveAnimalsToLot({ farmId, animalIds: selected, lotId });
      } else {
        await assignAnimalsToLot({ farmId, animalIds: selected, lotId: lotId ?? null });
      }
      return { count: selected.length };
    }
  }
}

async function executeMutation(operation: OfflineOperation, formData: FormData, farmId: string) {
  const requestHeaders = await headers();
  await enforceRateLimit({
    action: operation === 'document.upload' ? 'document.upload' : 'animal.write',
    identifiers: [farmId, getClientIp(requestHeaders)],
  });
  if (operation === 'document.upload') {
    const file = formData.get('file');
    if (!(file instanceof File)) throw new Error('document_file_required');
    const document = await uploadDocumentForFarm({ farmId, file, title: String(formData.get('title') ?? ''), documentType: String(formData.get('documentType') ?? 'unknown'), notes: String(formData.get('notes') ?? '') });
    return { documentId: document.id };
  }
  return executeFieldMutation(operation, formData, farmId);
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  const user = authData.user;
  if (!user) return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });

  const formData = await request.formData();
  const operationValue = String(formData.get('operation') ?? '');
  const clientMutationId = String(formData.get('clientMutationId') ?? '');
  const farmId = String(formData.get('farmId') ?? '');
  if (!isOfflineOperation(operationValue) || !/^[0-9a-f-]{36}$/i.test(clientMutationId) || !/^[0-9a-f-]{36}$/i.test(farmId)) return NextResponse.json({ error: 'invalid_offline_mutation' }, { status: 422 });
  const operation = operationValue;

  const admin = createAdminClient();
  const operationKey = { user_id: user.id, client_mutation_id: clientMutationId };
  const { data: existing, error: existingError } = await admin.from('offline_sync_operations').select('status,result,error_code,farm_id,operation').match(operationKey).maybeSingle();
  if (existingError) return NextResponse.json({ error: 'offline_mutation_lookup_failed' }, { status: 503 });
  if (existing && (existing.farm_id !== farmId || existing.operation !== operation)) return NextResponse.json({ error: 'offline_mutation_scope_mismatch' }, { status: 422 });
  if (existing?.status === 'accepted') return NextResponse.json({ status: 'accepted', result: existing.result });
  if (existing?.status === 'processing') return NextResponse.json({ status: 'processing' }, { status: 202 });
  if (existing?.status === 'rejected') return NextResponse.json({ error: existing.error_code ?? 'offline_mutation_rejected' }, { status: 422 });

  const processingUpdate = { status: 'processing', error_code: null, updated_at: new Date().toISOString() };
  if (existing?.status === 'failed') {
    const retryReservation = await admin.from('offline_sync_operations').update(processingUpdate).match(operationKey).eq('status', 'failed').select('status').maybeSingle();
    if (retryReservation.error || !retryReservation.data) return NextResponse.json({ status: 'processing' }, { status: 202 });
  } else if (!existing) {
    const reservation = await admin.from('offline_sync_operations').insert({ ...operationKey, farm_id: farmId, operation, ...processingUpdate }).select('status').maybeSingle();
    if (reservation.error) {
      if (reservation.error.code !== '23505') return NextResponse.json({ error: 'offline_mutation_reservation_failed' }, { status: 503 });
      const { data: concurrentOperation } = await admin.from('offline_sync_operations').select('status,result,error_code,farm_id,operation').match(operationKey).maybeSingle();
      if (concurrentOperation && (concurrentOperation.farm_id !== farmId || concurrentOperation.operation !== operation)) return NextResponse.json({ error: 'offline_mutation_scope_mismatch' }, { status: 422 });
      if (concurrentOperation?.status === 'accepted') return NextResponse.json({ status: 'accepted', result: concurrentOperation.result });
      return NextResponse.json({ status: 'processing' }, { status: 202 });
    }
  }

  try {
    const result = await executeMutation(operation, formData, farmId);
    const completion = await admin.from('offline_sync_operations').update({ status: 'accepted', result: result ?? { accepted: true }, error_code: null, updated_at: new Date().toISOString() }).match(operationKey);
    if (completion.error) return NextResponse.json({ status: 'processing' }, { status: 202 });
    return NextResponse.json({ status: 'accepted', result: result ?? { accepted: true } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'offline_mutation_failed';
    if (isRetryableError(message) && !['rate_limited', 'rate_limit_unavailable'].includes(message)) {
      await admin.from('offline_sync_operations').update({ error_code: 'result_unknown', updated_at: new Date().toISOString() }).match(operationKey);
      return NextResponse.json({ status: 'processing' }, { status: 202 });
    }
    const retryable = isRetryableError(message);
    await admin.from('offline_sync_operations').update({ status: retryable ? 'failed' : 'rejected', error_code: retryable ? 'temporary_failure' : 'invalid_mutation', updated_at: new Date().toISOString() }).match(operationKey);
    return NextResponse.json({ error: retryable ? 'offline_mutation_retryable' : 'offline_mutation_rejected' }, { status: retryable ? 503 : 422 });
  }
}
