import type { Alert } from '@/lib/domain/alerts/alerts.types';
import type { Notification } from '@/lib/domain/notifications/notification.types';
import { createClient } from '@/lib/supabase/server';
import {
  isSystemMessageKey,
  localizeStoredSystemMessage,
} from '@/lib/domain/notifications/system-message-copy';
import type { Locale } from '@/lib/i18n/config';
import { getCurrentUser } from '@/lib/auth/current-user';

type NotificationRow = {
  id: string;
  farm_id: string;
  user_id: string;
  alert_id: string | null;
  type: 'email' | 'push' | 'in_app';
  title: string;
  body: string | null;
  message_key: string | null;
  message_params: Record<string, unknown> | null;
  action_url: string | null;
  read_at: string | null;
  created_at: string;
};

function mapNotification(row: NotificationRow, locale: Locale = 'es'): Notification {
  const messageKey = isSystemMessageKey(row.message_key) ? row.message_key : null;
  const messageParams = row.message_params ?? {};
  const localizedCopy = localizeStoredSystemMessage({
    messageKey,
    messageParams,
    title: row.title,
    body: row.body,
  }, locale);

  return {
    id: row.id,
    farmId: row.farm_id,
    userId: row.user_id,
    alertId: row.alert_id,
    type: row.type,
    title: localizedCopy.title,
    body: localizedCopy.body,
    messageKey,
    messageParams,
    actionUrl: row.action_url,
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}

async function getAuthenticatedUserId() {
  return (await getCurrentUser()).id;
}

export async function sendAlertNotification(farmId: string, alert: Alert) {
  const supabase = await createClient();
  const { data: members, error: membersError } = await supabase
    .from('farm_members')
    .select('user_id')
    .eq('farm_id', farmId);

  if (membersError) {
    throw new Error(membersError.message);
  }

  const userIds = Array.from(new Set((members ?? []).map((member) => member.user_id)));

  if (userIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from('notifications')
    .insert(
      userIds.map((userId) => ({
        farm_id: farmId,
        user_id: userId,
        alert_id: alert.id,
        type: 'in_app',
        title: alert.title,
        body: alert.description,
        message_key: alert.messageKey,
        message_params: alert.messageParams,
        action_url: null,
      })),
    )
    .select('id,farm_id,user_id,alert_id,type,title,body,message_key,message_params,action_url,read_at,created_at');

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as NotificationRow[]).map((row) => mapNotification(row));
}

export async function getNotificationsForFarm(
  farmId: string,
  limit = 10,
  locale: Locale = 'es',
) {
  const supabase = await createClient();
  const userId = await getAuthenticatedUserId();
  const { data, error } = await supabase
    .from('notifications')
    .select('id,farm_id,user_id,alert_id,type,title,body,message_key,message_params,action_url,read_at,created_at')
    .eq('farm_id', farmId)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as NotificationRow[]).map((row) => mapNotification(row, locale));
}

export async function getUnreadNotificationsCount(farmId: string) {
  const supabase = await createClient();
  const userId = await getAuthenticatedUserId();
  const { count, error } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('farm_id', farmId)
    .eq('user_id', userId)
    .is('read_at', null);

  if (error) {
    throw new Error(error.message);
  }

  return count ?? 0;
}

export async function markNotificationRead(farmId: string, notificationId: string) {
  const supabase = await createClient();
  const userId = await getAuthenticatedUserId();
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId)
    .eq('farm_id', farmId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function markAllNotificationsRead(farmId: string) {
  const supabase = await createClient();
  const userId = await getAuthenticatedUserId();
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('farm_id', farmId)
    .eq('user_id', userId)
    .is('read_at', null);

  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteNotification(farmId: string, notificationId: string) {
  const supabase = await createClient();
  const userId = await getAuthenticatedUserId();
  const { error } = await supabase
    .from('notifications')
    .delete()
    .eq('id', notificationId)
    .eq('farm_id', farmId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}
