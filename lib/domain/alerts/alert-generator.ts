import { createAlert } from '@/lib/domain/alerts/alerts.service';
import { sendAlertNotification } from '@/lib/domain/notifications/notification.service';
import {
  createSystemMessageFallback,
  type SystemMessageKey,
  type SystemMessageParams,
} from '@/lib/domain/notifications/system-message-copy';
import { createClient } from '@/lib/supabase/server';

type GeneratedAlert = {
  type: 'treatment' | 'birth' | 'heat' | 'weight' | 'document';
  category: 'health' | 'reproduction' | 'administration';
  title: string;
  description?: string;
  messageKey: SystemMessageKey;
  messageParams: SystemMessageParams;
  referenceType: string;
  referenceId: string;
  dueDate?: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
};

function automaticAlertMessage(
  messageKey: Exclude<SystemMessageKey, 'notification.subsidy.high_priority'>,
  messageParams: SystemMessageParams = {},
) {
  const fallback = createSystemMessageFallback(messageKey, messageParams);
  return {
    title: fallback.title,
    messageKey,
    messageParams,
  };
}

type AlertGenerationSummary = {
  created: number;
  skipped: number;
};

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function toDate(value: Date) {
  return value.toISOString().slice(0, 10);
}

async function hasOpenAlert(input: {
  farmId: string;
  type: GeneratedAlert['type'];
  referenceId: string;
}) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('alerts')
    .select('id')
    .eq('farm_id', input.farmId)
    .eq('type', input.type)
    .eq('reference_id', input.referenceId)
    .is('resolved_at', null)
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return Boolean(data);
}

async function createAlertIfMissing(farmId: string, alert: GeneratedAlert) {
  const exists = await hasOpenAlert({
    farmId,
    type: alert.type,
    referenceId: alert.referenceId,
  });

  if (exists) {
    return false;
  }

  const createdAlert = await createAlert(farmId, alert);
  await sendAlertNotification(farmId, createdAlert);
  return true;
}

export async function generateAutomaticAlertsForFarm(
  farmId: string,
): Promise<AlertGenerationSummary> {
  const supabase = await createClient();
  const today = new Date();
  const todayIso = toDate(today);
  const sevenDaysIso = toDate(addDays(today, 7));
  const thirtyDaysIso = toDate(addDays(today, 30));
  const twentyOneDaysAgoIso = toDate(addDays(today, -21));
  const ninetyDaysAgoIso = toDate(addDays(today, -90));
  const generated: GeneratedAlert[] = [];

  const { data: scheduledTreatments, error: scheduledTreatmentsError } = await supabase
    .from('treatments')
    .select('id, description, treatment_date')
    .eq('farm_id', farmId)
    .eq('status', 'scheduled')
    .lte('treatment_date', sevenDaysIso);

  if (scheduledTreatmentsError) {
    throw new Error(scheduledTreatmentsError.message);
  }

  for (const treatment of scheduledTreatments ?? []) {
    generated.push({
      type: 'treatment',
      category: 'health',
      ...automaticAlertMessage('alert.treatment.scheduled'),
      description: treatment.description ?? undefined,
      referenceType: 'treatment',
      referenceId: treatment.id,
      dueDate: treatment.treatment_date,
      priority: treatment.treatment_date <= todayIso ? 'high' : 'medium',
    });
  }

  const { data: withdrawals, error: withdrawalsError } = await supabase
    .from('treatments')
    .select('id, description, withdrawal_end_date')
    .eq('farm_id', farmId)
    .eq('status', 'completed')
    .gte('withdrawal_end_date', todayIso)
    .lte('withdrawal_end_date', sevenDaysIso);

  if (withdrawalsError) {
    throw new Error(withdrawalsError.message);
  }

  for (const treatment of withdrawals ?? []) {
    generated.push({
      type: 'treatment',
      category: 'health',
      ...automaticAlertMessage('alert.treatment.withdrawal_ending'),
      description: treatment.description ?? undefined,
      referenceType: 'treatment',
      referenceId: treatment.id,
      dueDate: treatment.withdrawal_end_date,
      priority: 'medium',
    });
  }

  const { data: pendingBirths, error: pendingBirthsError } = await supabase
    .from('breeding_events')
    .select('id, expected_birth_date')
    .eq('farm_id', farmId)
    .eq('status', 'pending')
    .not('expected_birth_date', 'is', null)
    .lte('expected_birth_date', thirtyDaysIso);

  if (pendingBirthsError) {
    throw new Error(pendingBirthsError.message);
  }

  for (const event of pendingBirths ?? []) {
    generated.push({
      type: 'birth',
      category: 'reproduction',
      ...automaticAlertMessage('alert.birth.expected'),
      referenceType: 'breeding_event',
      referenceId: event.id,
      dueDate: event.expected_birth_date,
      priority: 'medium',
    });
  }

  const { data: imminentBirths, error: imminentBirthsError } = await supabase
    .from('breeding_events')
    .select('id, expected_birth_date')
    .eq('farm_id', farmId)
    .eq('status', 'confirmed')
    .not('expected_birth_date', 'is', null)
    .lte('expected_birth_date', sevenDaysIso);

  if (imminentBirthsError) {
    throw new Error(imminentBirthsError.message);
  }

  for (const event of imminentBirths ?? []) {
    generated.push({
      type: 'birth',
      category: 'reproduction',
      ...automaticAlertMessage('alert.birth.imminent'),
      referenceType: 'breeding_event',
      referenceId: event.id,
      dueDate: event.expected_birth_date,
      priority: 'high',
    });
  }

  const { data: heats, error: heatsError } = await supabase
    .from('heat_detections')
    .select('id, detection_date')
    .eq('farm_id', farmId)
    .eq('detection_date', twentyOneDaysAgoIso);

  if (heatsError) {
    throw new Error(heatsError.message);
  }

  for (const heat of heats ?? []) {
    generated.push({
      type: 'heat',
      category: 'reproduction',
      ...automaticAlertMessage('alert.heat.expected'),
      referenceType: 'heat_detection',
      referenceId: heat.id,
      dueDate: todayIso,
      priority: 'medium',
    });
  }

  const { data: animals, error: animalsError } = await supabase
    .from('animals')
    .select('id, ear_tag, name')
    .eq('farm_id', farmId).is('deleted_at', null)
    .eq('status', 'active');

  if (animalsError) {
    throw new Error(animalsError.message);
  }

  const { data: recentWeights, error: weightsError } = await supabase
    .from('weight_records')
    .select('animal_id')
    .eq('farm_id', farmId)
    .gte('weight_date', ninetyDaysAgoIso);

  if (weightsError) {
    throw new Error(weightsError.message);
  }

  const weighedAnimalIds = new Set((recentWeights ?? []).map((record) => record.animal_id));

  for (const animal of animals ?? []) {
    if (weighedAnimalIds.has(animal.id)) {
      continue;
    }

    generated.push({
      type: 'weight',
      category: 'health',
      ...automaticAlertMessage('alert.weight.stale', {
        animalLabel: [animal.ear_tag, animal.name].filter(Boolean).join(' - '),
      }),
      description: [animal.ear_tag, animal.name].filter(Boolean).join(' - ') || undefined,
      referenceType: 'animal',
      referenceId: animal.id,
      dueDate: todayIso,
      priority: 'low',
    });
  }

  const oldPendingDate = toDate(addDays(today, -7));
  const { data: pendingDocuments, error: pendingDocumentsError } = await supabase
    .from('documents')
    .select('id, title, created_at')
    .eq('farm_id', farmId).is('deleted_at', null)
    .eq('status', 'pending_review')
    .lt('created_at', `${oldPendingDate}T00:00:00.000Z`);

  if (pendingDocumentsError) {
    throw new Error(pendingDocumentsError.message);
  }

  for (const document of pendingDocuments ?? []) {
    generated.push({
      type: 'document',
      category: 'administration',
      ...automaticAlertMessage('alert.document.pending_review', {
        documentTitle: document.title,
      }),
      description: document.title ?? undefined,
      referenceType: 'document',
      referenceId: document.id,
      dueDate: todayIso,
      priority: 'medium',
    });
  }

  let created = 0;
  let skipped = 0;

  for (const alert of generated) {
    const wasCreated = await createAlertIfMissing(farmId, alert);
    if (wasCreated) {
      created += 1;
    } else {
      skipped += 1;
    }
  }

  return { created, skipped };
}
