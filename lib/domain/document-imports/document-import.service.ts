import { validateDocumentExtractionResult } from '@/lib/ai/document-extraction.schema';
import { assertCurrentUserCanCreateAnimals } from '@/lib/billing/entitlements';
import { getAnimalsForFarm, createAnimalForFarm } from '@/lib/domain/animals/animal.service';
import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import { assertCurrentUserCanEditFarmData } from '@/lib/domain/farms/farm.service';
import {
  createMedication,
  createTreatment,
  getMedicationsForFarm,
} from '@/lib/domain/health/health.service';
import { createClient } from '@/lib/supabase/server';
import { createWeightRecord, findExactWeightRecord } from '@/lib/domain/weight/weight.service';
import { validateWeightImportFields } from '@/lib/domain/weight/weight-import.rules';

export type TreatmentImportDecision = {
  actionId: string;
  decision: 'existing' | 'create' | 'discard';
  animalId?: string;
  correctedEarTag?: string;
};

export type WeightImportDecision = {
  actionId: string;
  decision: 'existing' | 'discard';
  animalId?: string;
};

export type DocumentImportActionResult = {
  actionId: string;
  status: 'created' | 'duplicate' | 'discarded' | 'rejected';
  entityId?: string;
  errorCode?: string;
};

function normalizeIdentity(value: unknown) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

async function getAuthenticatedUserId() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error('unauthenticated');
  }

  return user.id;
}

async function auditDecision(input: {
  farmId: string;
  userId: string;
  documentId: string;
  extractionId: string;
  actionId: string;
  outcome: 'confirmed' | 'discarded' | 'rejected';
  errorCode?: string;
}) {
  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: input.userId,
    action: `document.import_action_${input.outcome}`,
    entityType: 'document',
    entityId: input.documentId,
    metadata: {
      extractionId: input.extractionId,
      actionId: input.actionId,
      actionType: 'treatment',
      errorCode: input.errorCode ?? null,
    },
  });
}

export async function confirmTreatmentImport(input: {
  farmId: string;
  documentId: string;
  extractionId: string;
  decisions: TreatmentImportDecision[];
}): Promise<{ results: DocumentImportActionResult[] }> {
  await assertCurrentUserCanEditFarmData(input.farmId);
  const supabase = await createClient();
  const userId = await getAuthenticatedUserId();
  const { data: extraction, error: extractionError } = await supabase
    .from('document_extractions')
    .select('id,status,extracted_data')
    .eq('id', input.extractionId)
    .eq('document_id', input.documentId)
    .eq('farm_id', input.farmId)
    .maybeSingle();

  if (extractionError) {
    throw new Error(extractionError.message);
  }

  if (!extraction || extraction.status !== 'needs_review') {
    throw new Error('extraction_not_pending');
  }

  const extracted = validateDocumentExtractionResult(
    extraction.extracted_data as Record<string, unknown>,
  );
  const treatmentsByActionId = new Map(
    (extracted.treatments ?? [])
      .filter((treatment) => treatment.actionId)
      .map((treatment) => [treatment.actionId as string, treatment]),
  );
  const results: DocumentImportActionResult[] = [];
  const submittedActionIds = new Set(input.decisions.map((decision) => decision.actionId));

  for (const actionId of treatmentsByActionId.keys()) {
    if (!submittedActionIds.has(actionId)) {
      results.push({
        actionId,
        status: 'rejected',
        errorCode: 'treatment_decision_required',
      });
      await auditDecision({
        farmId: input.farmId,
        userId,
        documentId: input.documentId,
        extractionId: input.extractionId,
        actionId,
        outcome: 'rejected',
        errorCode: 'treatment_decision_required',
      });
    }
  }

  if (treatmentsByActionId.size === 0) {
    return { results };
  }

  const animals = await getAnimalsForFarm(input.farmId);
  const medications = await getMedicationsForFarm(input.farmId);

  for (const decision of input.decisions) {
    const treatment = treatmentsByActionId.get(decision.actionId);

    if (!treatment?.sourceFingerprint) {
      results.push({
        actionId: decision.actionId,
        status: 'rejected',
        errorCode: 'treatment_action_not_found',
      });
      await auditDecision({
        farmId: input.farmId,
        userId,
        documentId: input.documentId,
        extractionId: input.extractionId,
        actionId: decision.actionId,
        outcome: 'rejected',
        errorCode: 'treatment_action_not_found',
      });
      continue;
    }

    if (decision.decision === 'discard') {
      results.push({ actionId: decision.actionId, status: 'discarded' });
      await auditDecision({
        farmId: input.farmId,
        userId,
        documentId: input.documentId,
        extractionId: input.extractionId,
        actionId: decision.actionId,
        outcome: 'discarded',
      });
      continue;
    }

    const { data: reservation, error: reservationError } = await supabase
      .from('document_import_operations')
      .insert({
        farm_id: input.farmId,
        document_id: input.documentId,
        extraction_id: input.extractionId,
        action_id: decision.actionId,
        action_type: 'treatment',
        source_fingerprint: treatment.sourceFingerprint,
        entity_type: 'treatment',
        entity_id: null,
        status: 'processing',
        created_by: userId,
      })
      .select('id')
      .single();

    if (reservationError?.code === '23505') {
      results.push({ actionId: decision.actionId, status: 'duplicate' });
      continue;
    }

    if (reservationError || !reservation) {
      results.push({
        actionId: decision.actionId,
        status: 'rejected',
        errorCode: reservationError?.message ?? 'import_reservation_failed',
      });
      continue;
    }

    try {
      if (!treatment.treatmentDate) {
        throw new Error('treatment_date_required');
      }

      if (!treatment.description) {
        throw new Error('treatment_description_required');
      }

      let animal = decision.animalId
        ? animals.find((candidate) => candidate.id === decision.animalId)
        : undefined;

      if (decision.decision === 'create') {
        const correctedEarTag = String(decision.correctedEarTag ?? '').trim().toUpperCase();
        if (!correctedEarTag) {
          throw new Error('animal_ear_tag_required');
        }

        animal = animals.find(
          (candidate) =>
            normalizeIdentity(candidate.earTag) === normalizeIdentity(correctedEarTag),
        );

        if (!animal) {
          await assertCurrentUserCanCreateAnimals(input.farmId);
          animal = await createAnimalForFarm({
            farmId: input.farmId,
            earTag: correctedEarTag,
            name: treatment.animalName,
            sex: 'unknown',
            notes: 'Creado durante la revisión de una importación documental.',
          });
          animals.push(animal);
        }
      }

      if (!animal) {
        throw new Error('treatment_animal_required');
      }

      let medicationId: string | undefined;
      if (treatment.medicationName) {
        const medicationKey = normalizeIdentity(treatment.medicationName);
        let medication = medications.find(
          (candidate) => normalizeIdentity(candidate.name) === medicationKey,
        );

        if (!medication) {
          medication = await createMedication(input.farmId, {
            name: treatment.medicationName,
          });
          medications.push(medication);
        }
        medicationId = medication.id;
      }

      const createdTreatment = await createTreatment(input.farmId, {
        animalId: animal.id,
        medicationId,
        type: treatment.type,
        description: treatment.description,
        dosage: treatment.dosage ?? undefined,
        administeredBy: treatment.administeredBy ?? undefined,
        treatmentDate: treatment.treatmentDate,
        status: treatment.status,
      });

      const { error: confirmError } = await supabase
        .from('document_import_operations')
        .update({
          entity_id: createdTreatment.id,
          status: 'confirmed',
        })
        .eq('id', reservation.id)
        .eq('farm_id', input.farmId);

      if (confirmError) {
        throw new Error(confirmError.message);
      }

      results.push({
        actionId: decision.actionId,
        status: 'created',
        entityId: createdTreatment.id,
      });
      await auditDecision({
        farmId: input.farmId,
        userId,
        documentId: input.documentId,
        extractionId: input.extractionId,
        actionId: decision.actionId,
        outcome: 'confirmed',
      });
    } catch (error) {
      const errorCode = error instanceof Error ? error.message : 'treatment_import_failed';
      await supabase
        .from('document_import_operations')
        .delete()
        .eq('id', reservation.id)
        .eq('farm_id', input.farmId);
      results.push({
        actionId: decision.actionId,
        status: 'rejected',
        errorCode,
      });
      await auditDecision({
        farmId: input.farmId,
        userId,
        documentId: input.documentId,
        extractionId: input.extractionId,
        actionId: decision.actionId,
        outcome: 'rejected',
        errorCode,
      });
    }
  }

  return { results };
}

async function auditWeightDecision(input: {
  farmId: string;
  userId: string;
  documentId: string;
  extractionId: string;
  actionId: string;
  outcome: 'confirmed' | 'duplicate' | 'discarded' | 'rejected';
  source?: { section: string; row: number };
  entityId?: string;
  errorCode?: string;
}) {
  await recordAuditEvent({
    farmId: input.farmId,
    actorUserId: input.userId,
    action: `document.import_action_${input.outcome}`,
    entityType: 'document',
    entityId: input.documentId,
    metadata: {
      extractionId: input.extractionId,
      actionId: input.actionId,
      actionType: 'weight',
      sourceSection: input.source?.section ?? null,
      sourceRow: input.source?.row ?? null,
      importedEntityId: input.entityId ?? null,
      errorCode: input.errorCode ?? null,
    },
  });
}

export async function confirmWeightImport(input: {
  farmId: string;
  documentId: string;
  extractionId: string;
  decisions: WeightImportDecision[];
}): Promise<{ results: DocumentImportActionResult[] }> {
  await assertCurrentUserCanEditFarmData(input.farmId);
  const supabase = await createClient();
  const userId = await getAuthenticatedUserId();
  const { data: extraction, error: extractionError } = await supabase
    .from('document_extractions')
    .select('id,status,extracted_data')
    .eq('id', input.extractionId)
    .eq('document_id', input.documentId)
    .eq('farm_id', input.farmId)
    .maybeSingle();

  if (extractionError) {
    throw new Error(extractionError.message);
  }

  if (!extraction || extraction.status !== 'needs_review') {
    throw new Error('extraction_not_pending');
  }

  const extracted = validateDocumentExtractionResult(
    extraction.extracted_data as Record<string, unknown>,
  );
  const weightsByActionId = new Map(
    (extracted.weights ?? []).map((weight) => [weight.actionId, weight]),
  );
  const decisionsByActionId = new Map(
    input.decisions.map((decision) => [decision.actionId, decision]),
  );
  const results: DocumentImportActionResult[] = [];

  for (const [actionId, weight] of weightsByActionId) {
    if (!decisionsByActionId.has(actionId)) {
      results.push({
        actionId,
        status: 'rejected',
        errorCode: 'weight_decision_required',
      });
      await auditWeightDecision({
        farmId: input.farmId,
        userId,
        documentId: input.documentId,
        extractionId: input.extractionId,
        actionId,
        outcome: 'rejected',
        source: weight.sourceLocation,
        errorCode: 'weight_decision_required',
      });
    }
  }

  if (weightsByActionId.size === 0) {
    return { results };
  }

  const animals = await getAnimalsForFarm(input.farmId);

  for (const decision of decisionsByActionId.values()) {
    const weight = weightsByActionId.get(decision.actionId);

    if (!weight?.sourceFingerprint) {
      results.push({
        actionId: decision.actionId,
        status: 'rejected',
        errorCode: 'weight_action_not_found',
      });
      await auditWeightDecision({
        farmId: input.farmId,
        userId,
        documentId: input.documentId,
        extractionId: input.extractionId,
        actionId: decision.actionId,
        outcome: 'rejected',
        errorCode: 'weight_action_not_found',
      });
      continue;
    }

    if (decision.decision === 'discard') {
      results.push({ actionId: decision.actionId, status: 'discarded' });
      await auditWeightDecision({
        farmId: input.farmId,
        userId,
        documentId: input.documentId,
        extractionId: input.extractionId,
        actionId: decision.actionId,
        outcome: 'discarded',
        source: weight.sourceLocation,
      });
      continue;
    }

    const animal = decision.animalId
      ? animals.find((candidate) => candidate.id === decision.animalId)
      : undefined;
    const validation = validateWeightImportFields({
      animalEarTag: weight.animalEarTag ?? animal?.earTag ?? null,
      weightDate: weight.weightDate,
      weightKg: weight.weightKg,
      source: weight.source,
      notes: weight.notes,
    });
    const blockingError = validation.errors.find(
      (error) => error !== 'source_unknown' && error !== 'notes_truncated',
    );

    if (!animal || !validation.valid || !weight.weightDate || weight.weightKg === null) {
      const errorCode = !animal ? 'weight_animal_required' : blockingError ?? 'weight_invalid';
      results.push({
        actionId: decision.actionId,
        status: 'rejected',
        errorCode,
      });
      await auditWeightDecision({
        farmId: input.farmId,
        userId,
        documentId: input.documentId,
        extractionId: input.extractionId,
        actionId: decision.actionId,
        outcome: 'rejected',
        source: weight.sourceLocation,
        errorCode,
      });
      continue;
    }

    const { data: reservation, error: reservationError } = await supabase
      .from('document_import_operations')
      .insert({
        farm_id: input.farmId,
        document_id: input.documentId,
        extraction_id: input.extractionId,
        action_id: decision.actionId,
        action_type: 'weight',
        source_fingerprint: weight.sourceFingerprint,
        entity_type: 'weight_record',
        entity_id: null,
        status: 'processing',
        created_by: userId,
      })
      .select('id')
      .single();

    if (reservationError?.code === '23505') {
      results.push({ actionId: decision.actionId, status: 'duplicate' });
      await auditWeightDecision({
        farmId: input.farmId,
        userId,
        documentId: input.documentId,
        extractionId: input.extractionId,
        actionId: decision.actionId,
        outcome: 'duplicate',
        source: weight.sourceLocation,
      });
      continue;
    }

    if (reservationError || !reservation) {
      const errorCode = reservationError?.message ?? 'import_reservation_failed';
      results.push({
        actionId: decision.actionId,
        status: 'rejected',
        errorCode,
      });
      await auditWeightDecision({
        farmId: input.farmId,
        userId,
        documentId: input.documentId,
        extractionId: input.extractionId,
        actionId: decision.actionId,
        outcome: 'rejected',
        source: weight.sourceLocation,
        errorCode,
      });
      continue;
    }

    let createdEntityId: string | undefined;

    try {
      const existing = await findExactWeightRecord(
        input.farmId,
        animal.id,
        weight.weightDate,
        weight.weightKg,
      );

      if (existing) {
        const { error: duplicateUpdateError } = await supabase
          .from('document_import_operations')
          .update({ entity_id: existing.id, status: 'confirmed' })
          .eq('id', reservation.id)
          .eq('farm_id', input.farmId);
        if (duplicateUpdateError) throw new Error(duplicateUpdateError.message);

        results.push({
          actionId: decision.actionId,
          status: 'duplicate',
          entityId: existing.id,
        });
        await auditWeightDecision({
          farmId: input.farmId,
          userId,
          documentId: input.documentId,
          extractionId: input.extractionId,
          actionId: decision.actionId,
          outcome: 'duplicate',
          source: weight.sourceLocation,
          entityId: existing.id,
        });
        continue;
      }

      const created = await createWeightRecord(input.farmId, {
        animalId: animal.id,
        weightDate: weight.weightDate,
        weightKg: weight.weightKg,
        source: weight.source,
        notes: validation.notes ?? undefined,
      });
      createdEntityId = created.id;

      const { error: confirmError } = await supabase
        .from('document_import_operations')
        .update({ entity_id: created.id, status: 'confirmed' })
        .eq('id', reservation.id)
        .eq('farm_id', input.farmId);
      if (confirmError) throw new Error(confirmError.message);

      results.push({
        actionId: decision.actionId,
        status: 'created',
        entityId: created.id,
      });
      await auditWeightDecision({
        farmId: input.farmId,
        userId,
        documentId: input.documentId,
        extractionId: input.extractionId,
        actionId: decision.actionId,
        outcome: 'confirmed',
        source: weight.sourceLocation,
        entityId: created.id,
      });
    } catch (error) {
      const errorCode = error instanceof Error ? error.message : 'weight_import_failed';
      if (!createdEntityId) {
        await supabase
          .from('document_import_operations')
          .delete()
          .eq('id', reservation.id)
          .eq('farm_id', input.farmId);
      }
      results.push({
        actionId: decision.actionId,
        status: 'rejected',
        errorCode,
      });
      await auditWeightDecision({
        farmId: input.farmId,
        userId,
        documentId: input.documentId,
        extractionId: input.extractionId,
        actionId: decision.actionId,
        outcome: 'rejected',
        source: weight.sourceLocation,
        entityId: createdEntityId,
        errorCode,
      });
    }
  }

  return { results };
}
