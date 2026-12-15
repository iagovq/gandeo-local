'use client';

import {
  deleteNotificationInlineAction,
  markAllNotificationsReadInlineAction,
  markNotificationReadInlineAction,
} from '@/app/dashboard/actions';
import type { Notification } from '@/lib/domain/notifications/notification.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';
import { Bell, Check, CheckCircle2, ExternalLink, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { LiquidCluster, LiquidReveal, LiquidSurface } from '@/components/ui/liquid';
import { useState, useRef, useEffect, useMemo, useTransition } from 'react';
import { createPortal } from 'react-dom';

type NotificationBellProps = {
  locale: Locale;
  farmId: string;
  notifications: Notification[];
  unreadCount: number;
  demoMode?: boolean;
  labels: Messages['dashboard']['notifications'] & { actionLink?: string };
};

export function NotificationBell({
  locale,
  farmId,
  notifications,
  labels,
  demoMode = false,
}: NotificationBellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [localReadAt, setLocalReadAt] = useState<Record<string, string>>({});
  const [deletedIds, setDeletedIds] = useState<Set<string>>(() => new Set());
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set());
  const [, startTransition] = useTransition();
  const bellRef = useRef<HTMLDivElement>(null);
  const notificationPanelRef = useRef<HTMLDivElement>(null);

  const localNotifications = useMemo(
    () =>
      notifications
        .filter((notification) => !deletedIds.has(notification.id))
        .map((notification) => ({
          ...notification,
          readAt: localReadAt[notification.id] ?? notification.readAt,
        })),
    [deletedIds, localReadAt, notifications],
  );
  const localUnreadCount = localNotifications.filter((notification) => !notification.readAt).length;

  useEffect(() => {
    function closeOnOutsideClick(event: MouseEvent | TouchEvent) {
      const target = event.target as Node;
      const clickedBell = bellRef.current?.contains(target);
      const clickedPanel = notificationPanelRef.current?.contains(target);

      if (!clickedBell && !clickedPanel) {
        setIsOpen(false);
      }
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('touchstart', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('touchstart', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  function setPending(notificationId: string, value: boolean) {
    setPendingIds((current) => {
      const next = new Set(current);
      if (value) {
        next.add(notificationId);
      } else {
        next.delete(notificationId);
      }
      return next;
    });
  }

  function handleMarkRead(notification: Notification) {
    if (notification.readAt || pendingIds.has(notification.id)) {
      return;
    }

    const readAt = new Date().toISOString();

    setPending(notification.id, true);
    setLocalReadAt((current) => ({ ...current, [notification.id]: readAt }));

    if (demoMode) {
      setPending(notification.id, false);
      return;
    }

    startTransition(async () => {
      const result = await markNotificationReadInlineAction({
        locale,
        farmId,
        notificationId: notification.id,
      });

      setPending(notification.id, false);

      if (!result.ok) {
        setLocalReadAt((current) => {
          const next = { ...current };
          delete next[notification.id];
          return next;
        });
      }
    });
  }

  function handleMarkAllRead() {
    const unreadNotifications = localNotifications.filter((notification) => !notification.readAt);

    if (unreadNotifications.length === 0) {
      return;
    }

    const readAt = new Date().toISOString();
    const changedIds = unreadNotifications.map((notification) => notification.id);

    setLocalReadAt((current) => ({
      ...current,
      ...Object.fromEntries(changedIds.map((id) => [id, readAt])),
    }));

    if (demoMode) return;

    startTransition(async () => {
      const result = await markAllNotificationsReadInlineAction({ locale, farmId });

      if (!result.ok) {
        setLocalReadAt((current) => {
          const next = { ...current };
          for (const id of changedIds) {
            delete next[id];
          }
          return next;
        });
      }
    });
  }

  function handleDelete(notification: Notification) {
    if (pendingIds.has(notification.id)) {
      return;
    }

    setPending(notification.id, true);
    setDeletedIds((current) => new Set(current).add(notification.id));

    if (demoMode) {
      setPending(notification.id, false);
      return;
    }

    startTransition(async () => {
      const result = await deleteNotificationInlineAction({
        locale,
        farmId,
        notificationId: notification.id,
      });

      setPending(notification.id, false);

      if (!result.ok) {
        setDeletedIds((current) => {
          const next = new Set(current);
          next.delete(notification.id);
          return next;
        });
      }
    });
  }

  const notificationPanel = isOpen ? (
    <div ref={notificationPanelRef} className="contents">
      <LiquidReveal className="fixed inset-x-3 top-[5.75rem] z-[70] max-h-[min(34rem,calc(100dvh-7rem))] md:inset-x-auto md:right-4 md:top-20 md:bottom-auto md:mt-0 md:w-[25rem] md:max-w-[88vw] lg:right-8">
        <LiquidSurface className="rounded-2xl border-border/70 bg-background/95 p-3 shadow-2xl backdrop-blur-xl md:bg-background/90">
        <div className="flex items-center justify-between px-2 py-1">
          <p className="text-base font-bold text-foreground">{labels.title}</p>
          {localUnreadCount > 0 ? (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="flex items-center gap-1 whitespace-nowrap rounded text-xs font-semibold text-primary transition-colors hover:text-primary/80"
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              {labels.markAllRead}
            </button>
          ) : null}
        </div>
        {localNotifications.length === 0 ? (
          <p className="px-2 py-4 text-sm text-muted-foreground">{labels.empty}</p>
        ) : (
          <div className="mt-2 grid max-h-[min(26rem,calc(100dvh-13rem))] gap-2 overflow-auto pr-1">
            <AnimatePresence initial={false}>
              {localNotifications.map((notification) => (
                <motion.div
                  key={notification.id}
                  layout
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 28, scale: 0.96, height: 0, marginTop: 0, marginBottom: 0, paddingTop: 0, paddingBottom: 0 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className={`overflow-hidden rounded-xl border p-3 text-left shadow-sm transition-colors ${
                    notification.readAt
                      ? 'border-border/60 bg-background/80'
                      : 'border-primary/25 bg-surface-raised'
                  }`}
                >
                  <span className="block text-sm font-semibold leading-snug text-foreground">
                    {notification.title}
                  </span>
                  {notification.body ? (
                    <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                      {notification.body}
                    </span>
                  ) : null}

                  <div className="mt-3 flex flex-wrap items-center justify-end gap-1.5">
                    {notification.actionUrl ? (
                      <a
                        href={notification.actionUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        {labels.actionLink}
                      </a>
                    ) : null}

                    {!notification.readAt ? (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(notification)}
                        disabled={pendingIds.has(notification.id)}
                        className="flex items-center gap-1 whitespace-nowrap rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/20 disabled:opacity-60"
                      >
                        <Check className="h-3.5 w-3.5 shrink-0" />
                        {labels.markRead}
                      </button>
                    ) : (
                      <span className="flex items-center gap-1 whitespace-nowrap px-2 py-1 text-[11px] font-semibold text-muted-foreground">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        {labels.read}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDelete(notification)}
                      disabled={pendingIds.has(notification.id)}
                      title={labels.deleteLabel}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
        </LiquidSurface>
      </LiquidReveal>
    </div>
  ) : null;

  return (
    <div className="relative" ref={bellRef}>
      <LiquidCluster expanded={localUnreadCount > 0} className="relative">
        <button
          type="button"
          aria-label={labels.title}
          aria-expanded={isOpen}
          onClick={() => setIsOpen((prev) => !prev)}
          className="gandeo-touch-target relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-border bg-background text-foreground transition hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
        >
          <Bell className="h-5 w-5" />
          {localUnreadCount > 0 ? (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-danger-foreground">
              {localUnreadCount}
            </span>
          ) : null}
        </button>
      </LiquidCluster>

      {typeof document !== 'undefined' && notificationPanel
        ? createPortal(notificationPanel, document.body)
        : null}
    </div>
  );
}
