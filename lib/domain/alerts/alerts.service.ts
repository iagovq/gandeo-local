import { createClient } from '@/lib/supabase/server';
import type { Alert, CreateAlertInput, UpdateAlertInput, AlertSummary } from '@/lib/domain/alerts/alerts.types';
import {
  isSystemMessageKey,
  localizeStoredSystemMessage,
} from '@/lib/domain/notifications/system-message-copy';
import type { Locale } from '@/lib/i18n/config';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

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

function mapAlert(row: Record<string, unknown>, locale: Locale = 'es'): Alert {
  const messageParams = row.message_params;
  const messageKey = isSystemMessageKey(row.message_key) ? row.message_key : null;
  const normalizedMessageParams = messageParams && typeof messageParams === 'object' && !Array.isArray(messageParams)
    ? messageParams as Record<string, unknown>
    : {};
  const localizedCopy = localizeStoredSystemMessage({
    messageKey,
    messageParams: normalizedMessageParams,
    title: row.title as string,
    body: row.description as string | null,
  }, locale);

  return {
    id: row.id as string,
    farmId: row.farm_id as string,
    type: row.type as Alert['type'],
    category: row.category as Alert['category'],
    title: localizedCopy.title,
    description: localizedCopy.body,
    messageKey,
    messageParams: normalizedMessageParams,
    referenceType: row.reference_type as string | null,
    referenceId: row.reference_id as string | null,
    dueDate: row.due_date as string | null,
    resolvedAt: row.resolved_at as string | null,
    resolvedBy: row.resolved_by as string | null,
    priority: row.priority as Alert['priority'],
    createdBy: row.created_by as string,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export async function getAlertsForFarm(
  farmId: string,
  onlyUnresolved = true,
  locale: Locale = 'es',
  customClient?: SupabaseClient,
): Promise<Alert[]> {
  const supabase = customClient ?? await createClient();
  let query = supabase
    .from('alerts')
    .select('*')
    .eq('farm_id', farmId)
    .order('due_date', { ascending: true });

  if (onlyUnresolved) {
    query = query.is('resolved_at', null);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => mapAlert(row, locale));
}

export async function createAlert(farmId: string, input: CreateAlertInput): Promise<Alert> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { data, error } = await supabase
    .from('alerts')
    .insert({
      farm_id: farmId,
      type: input.type,
      category: input.category,
      title: input.title,
      description: input.description ?? null,
      message_key: input.messageKey ?? null,
      message_params: input.messageParams ?? {},
      reference_type: input.referenceType ?? null,
      reference_id: input.referenceId ?? null,
      due_date: input.dueDate ?? null,
      priority: input.priority ?? 'medium',
      created_by: user.id,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapAlert(data);
}

export async function updateAlert(farmId: string, alertId: string, input: UpdateAlertInput): Promise<Alert> {
  const supabase = await createClient();
  const updateData: Record<string, unknown> = {};

  if (input.type) updateData.type = input.type;
  if (input.category) updateData.category = input.category;
  if (input.title !== undefined) updateData.title = input.title;
  if (input.description !== undefined) updateData.description = input.description ?? null;
  if (input.referenceType !== undefined) updateData.reference_type = input.referenceType ?? null;
  if (input.referenceId !== undefined) updateData.reference_id = input.referenceId ?? null;
  if (input.dueDate !== undefined) updateData.due_date = input.dueDate ?? null;
  if (input.priority) updateData.priority = input.priority;
  if (input.resolvedAt !== undefined) updateData.resolved_at = input.resolvedAt;

  const { data, error } = await supabase
    .from('alerts')
    .update(updateData)
    .eq('id', alertId)
    .eq('farm_id', farmId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapAlert(data);
}

export async function resolveAlert(farmId: string, alertId: string): Promise<void> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser(supabase);
  const { error } = await supabase
    .from('alerts')
    .update({ resolved_at: new Date().toISOString(), resolved_by: user.id })
    .eq('id', alertId)
    .eq('farm_id', farmId);

  if (error) throw new Error(error.message);
}

export async function getAlertSummary(farmId: string, customClient?: SupabaseClient): Promise<AlertSummary> {
  const supabase = customClient ?? await createClient();
  const { data, error } = await supabase
    .from('alerts')
    .select('*')
    .eq('farm_id', farmId)
    .is('resolved_at', null);

  if (error) throw new Error(error.message);

  const alerts = (data ?? []).map((row) => mapAlert(row));
  const byCategory: Record<string, number> = {};

  for (const a of alerts) {
    byCategory[a.category] = (byCategory[a.category] ?? 0) + 1;
  }

  return {
    totalUnresolved: alerts.length,
    urgentCount: alerts.filter((a) => a.priority === 'urgent').length,
    highCount: alerts.filter((a) => a.priority === 'high').length,
    mediumCount: alerts.filter((a) => a.priority === 'medium').length,
    lowCount: alerts.filter((a) => a.priority === 'low').length,
    byCategory,
  };
}
