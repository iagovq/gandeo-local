'use client';

import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  DASHBOARD_RETURN_STORAGE_KEY,
  type DashboardReturnContext,
} from '@/lib/navigation/dashboard-return';

const SCROLL_STORAGE_KEY = 'gandeo-scroll-before-action';

type SavedScrollPosition = {
  pathname: string;
  scrollY: number;
};

function clearPendingState() {
  document.querySelectorAll<HTMLElement>('[data-action-pending="true"]').forEach((element) => {
    element.removeAttribute('data-action-pending');
    element.removeAttribute('aria-busy');
    element.removeAttribute('aria-disabled');

    if (element instanceof HTMLButtonElement || element instanceof HTMLInputElement) {
      if (element.dataset.actionWasDisabled !== 'true') {
        element.disabled = false;
      }
      delete element.dataset.actionWasDisabled;
    }
  });
}

export function DashboardScrollRestoration() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();

  useEffect(() => {
    clearPendingState();

    let saved: SavedScrollPosition | null = null;

    try {
      const value = window.sessionStorage.getItem(SCROLL_STORAGE_KEY);
      if (value) saved = JSON.parse(value) as SavedScrollPosition;
      window.sessionStorage.removeItem(SCROLL_STORAGE_KEY);
    } catch {
      saved = null;
    }

    if (saved && saved.pathname === pathname && Number.isFinite(saved.scrollY)) {
      const frame = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: saved?.scrollY ?? 0, left: 0, behavior: 'auto' });
        });
      });

      return () => window.cancelAnimationFrame(frame);
    }

    let contextualScroll: DashboardReturnContext | null = null;

    try {
      const value = window.sessionStorage.getItem(DASHBOARD_RETURN_STORAGE_KEY);
      if (value) contextualScroll = JSON.parse(value) as DashboardReturnContext;
    } catch {
      contextualScroll = null;
    }

    if (
      !contextualScroll
      || contextualScroll.pathname !== pathname
      || contextualScroll.search !== search
      || !Number.isFinite(contextualScroll.scrollY)
    ) {
      return;
    }

    try {
      window.sessionStorage.removeItem(DASHBOARD_RETURN_STORAGE_KEY);
    } catch {
      // Storage can be unavailable in private browsing or embedded contexts.
    }

    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: contextualScroll?.scrollY ?? 0, left: 0, behavior: 'auto' });
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [pathname, search]);

  return null;
}
