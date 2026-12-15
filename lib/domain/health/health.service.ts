import { createClient } from '@/lib/supabase/server';
import { recordAuditEvent } from '@/lib/domain/audit/audit.service';
import type {
  Medication,
  Treatment,
  TreatmentWithMedication,
  MedicationTemplate,
  CreateMedicationInput,
  UpdateMedicationInput,
  CreateTreatmentInput,
  UpdateTreatmentInput,
  HealthSummary,
} from '@/lib/domain/health/health.types';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

type MedicationRow = {
  id: string;
  farm_id: string;
  name: string;
  active_ingredient: string | null;
  manufacturer: string | null;
  withdrawal_days_meat: number | null;
  withdrawal_days_milk: number | null;
  unit: string;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

type TreatmentRow = {
  id: string;
  farm_id: string;
  animal_id: string;
  medication_id: string | null;
  type: string;
  description: string;
  dosage: string | null;
  administered_by: string | null;
  treatment_date: string;
  withdrawal_end_date: string | null;
  status: string;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

type MedicationTemplateRow = {
  id: string;
  name: string;
  active_ingredient: string | null;
  manufacturer: string | null;
  unit: string;
  category: string;
  species: string;
  cima_registration: string | null;
  source_url: string | null;
  notes: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

function mapMedication(row: MedicationRow): Medication {
  return {
    id: row.id,
    farmId: row.farm_id,
    name: row.name,
    activeIngredient: row.active_ingredient,
    manufacturer: row.manufacturer,
    withdrawalDaysMeat: row.withdrawal_days_meat,
    withdrawalDaysMilk: row.withdrawal_days_milk,
    unit: row.unit,
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTreatment(row: TreatmentRow): Treatment {
  return {
    id: row.id,
    farmId: row.farm_id,
    animalId: row.animal_id,
    medicationId: row.medication_id,
    type: row.type as Treatment['type'],
    description: row.description,
    dosage: row.dosage,
    administeredBy: row.administered_by,
    treatmentDate: row.treatment_date,
    withdrawalEndDate: row.withdrawal_end_date,
    status: row.status as Treatment['status'],
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMedicationTemplate(row: MedicationTemplateRow): MedicationTemplate {
  return {
    id: row.id,
    name: row.name,
    activeIngredient: row.active_ingredient,
    manufacturer: row.manufacturer,
    unit: row.unit,
    category: row.category as MedicationTemplate['category'],
    species: row.species as MedicationTemplate['species'],
    cimaRegistration: row.cima_registration,
    sourceUrl: row.source_url,
    notes: row.notes,
    sortOrder: row.sort_order,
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

async function attachMedicationsToTreatments(
  supabase: SupabaseClient,
  farmId: string,
  rows: TreatmentRow[],
): Promise<TreatmentWithMedication[]> {
  const medicationIds = Array.from(
    new Set(rows.map((row) => row.medication_id).filter((id): id is string => Boolean(id))),
  );

  if (medicationIds.length === 0) {
    return rows.map((row) => ({ ...mapTreatment(row), medication: null }));
  }

  const { data, error } = await supabase
    .from('medications')
    .select('*')
    .eq('farm_id', farmId)
    .in('id', medicationIds);

  if (error) {
    return rows.map((row) => ({ ...mapTreatment(row), medication: null }));
  }

  const medicationById = new Map(
    ((data ?? []) as MedicationRow[]).map((medication) => [medication.id, mapMedication(medication)]),
  );

  return rows.map((row) => ({
    ...mapTreatment(row),
    medication: row.medication_id ? medicationById.get(row.medication_id) ?? null : null,
  }));
}

/* ───────── Medications ───────── */
export async function getMedicationTemplates(): Promise<MedicationTemplate[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('medication_templates')
    .select('*')
    .eq('species', 'bovine')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => mapMedicationTemplate(r as MedicationTemplateRow));
}

export async function getMedicationsForFarm(farmId: string, customClient?: SupabaseClient): Promise<Medication[]> {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase
    .from('medications')
    .select('*')
    .eq('farm_id', farmId)
    .order('name');

  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => mapMedication(r as MedicationRow));
}

export async function createMedicationFromTemplate(
  farmId: string,
  templateId: string,
): Promise<Medication> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data: template, error: templateError } = await supabase
    .from('medication_templates')
    .select('*')
    .eq('id', templateId)
    .eq('species', 'bovine')
    .single();

  if (templateError) throw new Error(templateError.message);

  const templateRow = template as MedicationTemplateRow;
  const existing = await supabase
    .from('medications')
    .select('*')
    .eq('farm_id', farmId)
    .ilike('name', templateRow.name)
    .maybeSingle();

  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) return mapMedication(existing.data as MedicationRow);

  const notes = [
    templateRow.notes,
    templateRow.cima_registration ? `CIMA Vet: ${templateRow.cima_registration}` : null,
    templateRow.source_url ? `Fuente: ${templateRow.source_url}` : null,
  ].filter(Boolean).join('\n');

  const { data, error } = await supabase
    .from('medications')
    .insert({
      farm_id: farmId,
      name: templateRow.name.trim(),
      active_ingredient: templateRow.active_ingredient,
      manufacturer: templateRow.manufacturer,
      withdrawal_days_meat: null,
      withdrawal_days_milk: null,
      unit: templateRow.unit,
      notes: notes || null,
      created_by: user.id,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapMedication(data as MedicationRow);
}

export async function createMedication(
  farmId: string,
  input: CreateMedicationInput,
): Promise<Medication> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { data, error } = await supabase
    .from('medications')
    .insert({
      farm_id: farmId,
      name: input.name.trim(),
      active_ingredient: input.activeIngredient ?? null,
      manufacturer: input.manufacturer ?? null,
      withdrawal_days_meat: input.withdrawalDaysMeat ?? null,
      withdrawal_days_milk: input.withdrawalDaysMilk ?? null,
      unit: input.unit ?? 'ml',
      notes: input.notes ?? null,
      created_by: user.id,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapMedication(data as MedicationRow);
}

export async function updateMedication(
  farmId: string,
  medicationId: string,
  input: UpdateMedicationInput,
): Promise<Medication> {
  const supabase = await createClient();
  const updateData: Record<string, unknown> = {};

  if (input.name !== undefined) updateData.name = input.name.trim();
  if (input.activeIngredient !== undefined) updateData.active_ingredient = input.activeIngredient ?? null;
  if (input.manufacturer !== undefined) updateData.manufacturer = input.manufacturer ?? null;
  if (input.withdrawalDaysMeat !== undefined) updateData.withdrawal_days_meat = input.withdrawalDaysMeat ?? null;
  if (input.withdrawalDaysMilk !== undefined) updateData.withdrawal_days_milk = input.withdrawalDaysMilk ?? null;
  if (input.unit !== undefined) updateData.unit = input.unit ?? 'ml';
  if (input.notes !== undefined) updateData.notes = input.notes ?? null;

  const { data, error } = await supabase
    .from('medications')
    .update(updateData)
    .eq('id', medicationId)
    .eq('farm_id', farmId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapMedication(data as MedicationRow);
}

/* ───────── Treatments ───────── */
export async function getTreatmentsForFarm(farmId: string, customClient?: SupabaseClient): Promise<TreatmentWithMedication[]> {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase
    .from('treatments')
    .select('*')
    .eq('farm_id', farmId)
    .order('treatment_date', { ascending: false });

  if (error) throw new Error(error.message);

  return attachMedicationsToTreatments(supabase, farmId, (data ?? []) as TreatmentRow[]);
}

export async function getTreatmentsForAnimal(farmId: string, animalId: string): Promise<TreatmentWithMedication[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('treatments')
    .select('*')
    .eq('farm_id', farmId)
    .eq('animal_id', animalId)
    .order('treatment_date', { ascending: false });

  if (error) throw new Error(error.message);

  return attachMedicationsToTreatments(supabase, farmId, (data ?? []) as TreatmentRow[]);
}

export async function createTreatment(
  farmId: string,
  input: CreateTreatmentInput,
): Promise<Treatment> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);

  const { data: farm, error: farmError } = await supabase
    .from('farms')
    .select('farm_type')
    .eq('id', farmId)
    .single();
  if (farmError) throw new Error(farmError.message);

  if (
    farm.farm_type === 'dairy_cattle'
    && input.medicationId
    && (input.status ?? 'completed') === 'completed'
  ) {
    const { data: transition, error: transitionError } = await supabase.rpc(
      'confirm_treatment_with_milk_exclusion',
      {
        target_farm_id: farmId,
        target_animal_id: input.animalId,
        target_medication_id: input.medicationId,
        treatment_type: input.type,
        treatment_description: input.description.trim(),
        treatment_dosage: input.dosage ?? null,
        administered_by_name: input.administeredBy ?? null,
        administered_on: input.treatmentDate,
        treatment_notes: input.notes ?? null,
      },
    );
    if (transitionError) throw new Error(transitionError.message);
    const transitionRow = Array.isArray(transition) ? transition[0] : transition;
    const treatmentId = (transitionRow as { treatment_id?: string } | null)?.treatment_id;
    if (!treatmentId) throw new Error('treatment_transition_failed');
    const { data, error } = await supabase
      .from('treatments')
      .select('*')
      .eq('farm_id', farmId)
      .eq('id', treatmentId)
      .single();
    if (error) throw new Error(error.message);
    const treatment = mapTreatment(data as TreatmentRow);
    if (input.auditSource === 'gandino') {
      await recordAuditEvent({
        farmId,
        actorUserId: user.id,
        action: 'treatment.created_by_gandino',
        entityType: 'treatment',
        entityId: treatment.id,
        metadata: { animalId: treatment.animalId, medicationId: treatment.medicationId, status: treatment.status },
      });
    }
    return treatment;
  }

  // Calcular fecha de fin de retirada si hay medicamento
  let withdrawalEndDate: string | null = null;
  if (input.medicationId) {
    const { data: med } = await supabase
      .from('medications')
      .select('withdrawal_days_meat')
      .eq('id', input.medicationId)
      .eq('farm_id', farmId)
      .single();

    if (med?.withdrawal_days_meat) {
      const date = new Date(input.treatmentDate);
      date.setDate(date.getDate() + Math.ceil(Number(med.withdrawal_days_meat)));
      withdrawalEndDate = date.toISOString().split('T')[0];
    }
  }

  const { data, error } = await supabase
    .from('treatments')
    .insert({
      farm_id: farmId,
      animal_id: input.animalId,
      medication_id: input.medicationId ?? null,
      type: input.type,
      description: input.description.trim(),
      dosage: input.dosage ?? null,
      administered_by: input.administeredBy ?? null,
      treatment_date: input.treatmentDate,
      withdrawal_end_date: withdrawalEndDate,
      status: input.status ?? 'completed',
      notes: input.notes ?? null,
      created_by: user.id,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  const treatment = mapTreatment(data as TreatmentRow);
  await recordAuditEvent({
    farmId,
    actorUserId: user.id,
    action: input.auditSource === 'gandino' ? 'treatment.created_by_gandino' : 'treatment.created',
    entityType: 'treatment',
    entityId: treatment.id,
    metadata: {
      source: input.auditSource ?? 'manual',
      animalId: treatment.animalId,
      medicationId: treatment.medicationId,
      status: treatment.status,
    },
  });
  return treatment;
}

export async function updateTreatment(
  farmId: string,
  treatmentId: string,
  input: UpdateTreatmentInput,
): Promise<Treatment> {
  const supabase = await createClient();

  const updateData: Record<string, unknown> = {};
  if (input.animalId) updateData.animal_id = input.animalId;
  if (input.medicationId !== undefined) updateData.medication_id = input.medicationId ?? null;
  if (input.type) updateData.type = input.type;
  if (input.description) updateData.description = input.description.trim();
  if (input.dosage !== undefined) updateData.dosage = input.dosage ?? null;
  if (input.administeredBy !== undefined) updateData.administered_by = input.administeredBy ?? null;
  if (input.treatmentDate) updateData.treatment_date = input.treatmentDate;
  if (input.status) updateData.status = input.status;
  if (input.notes !== undefined) updateData.notes = input.notes ?? null;

  // Recalcular retirada si cambió medicamento o fecha
  if (input.medicationId || input.treatmentDate) {
    const current = await supabase
      .from('treatments')
      .select('medication_id, treatment_date')
      .eq('id', treatmentId)
      .eq('farm_id', farmId)
      .single();

    const medId = input.medicationId ?? current.data?.medication_id;
    const date = input.treatmentDate ?? current.data?.treatment_date;

    if (medId && date) {
      const { data: med } = await supabase
        .from('medications')
        .select('withdrawal_days_meat')
        .eq('id', medId)
        .eq('farm_id', farmId)
        .single();

      if (med?.withdrawal_days_meat) {
        const d = new Date(date);
        d.setDate(d.getDate() + Math.ceil(Number(med.withdrawal_days_meat)));
        updateData.withdrawal_end_date = d.toISOString().split('T')[0];
      } else {
        updateData.withdrawal_end_date = null;
      }
    }
  }

  const { data, error } = await supabase
    .from('treatments')
    .update(updateData)
    .eq('id', treatmentId)
    .eq('farm_id', farmId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapTreatment(data as TreatmentRow);
}

export async function deleteTreatment(farmId: string, treatmentId: string): Promise<void> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { data: treatment, error: treatmentError } = await supabase
    .from('treatments')
    .select('id,animal_id,description')
    .eq('id', treatmentId)
    .eq('farm_id', farmId)
    .maybeSingle();

  if (treatmentError) throw new Error(treatmentError.message);
  if (!treatment) throw new Error('treatment_not_found');

  const { data: deletedTreatment, error } = await supabase
    .from('treatments')
    .delete()
    .eq('id', treatmentId)
    .eq('farm_id', farmId)
    .select('id')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!deletedTreatment) throw new Error('treatment_delete_not_allowed');

  await recordAuditEvent({
    farmId,
    actorUserId: user.id,
    action: 'treatment.deleted',
    entityType: 'treatment',
    entityId: treatmentId,
    metadata: {
      animalId: treatment.animal_id,
      description: treatment.description,
    },
  });
}

/* ───────── Summary ───────── */
export async function getHealthSummary(farmId: string, customClient?: SupabaseClient): Promise<HealthSummary> {
  const supabase = customClient ?? await createClient();

  const [treatmentsRes, medicationsRes, upcomingRes, pendingCount] = await Promise.all([
    supabase.from('treatments').select('status', { count: 'exact', head: true }).eq('farm_id', farmId),
    supabase.from('medications').select('*', { count: 'exact', head: true }).eq('farm_id', farmId),
    supabase
      .from('treatments')
      .select('id', { count: 'exact', head: true })
      .eq('farm_id', farmId)
      .gte('withdrawal_end_date', new Date().toISOString().split('T')[0])
      .lte('withdrawal_end_date', new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0])
      .eq('status', 'completed'),
    supabase
      .from('treatments')
      .select('id', { count: 'exact', head: true })
      .eq('farm_id', farmId)
      .eq('status', 'scheduled'),
  ]);

  return {
    totalTreatments: treatmentsRes.count ?? 0,
    pendingTreatments: pendingCount.count ?? 0,
    upcomingWithdrawals: upcomingRes.count ?? 0,
    totalMedications: medicationsRes.count ?? 0,
  };
}
