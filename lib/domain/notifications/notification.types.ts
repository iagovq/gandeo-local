export type NotificationType = 'email' | 'push' | 'in_app';

export type Notification = {
  id: string;
  farmId: string;
  userId: string;
  alertId: string | null;
  type: NotificationType;
  title: string;
  body: string | null;
  messageKey: SystemMessageKey | null;
  messageParams: SystemMessageParams;
  actionUrl: string | null;
  readAt: string | null;
  createdAt: string;
};
import type { SystemMessageKey, SystemMessageParams } from '@/lib/domain/notifications/system-message-copy';

