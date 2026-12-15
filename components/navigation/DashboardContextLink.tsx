'use client';

import Link, { type LinkProps } from 'next/link';
import type {
  AnchorHTMLAttributes,
  MouseEvent,
  ReactNode,
} from 'react';

import {
  DASHBOARD_RETURN_STORAGE_KEY,
  type DashboardReturnContext,
} from '@/lib/navigation/dashboard-return';

type DashboardContextLinkProps = LinkProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'> & {
  children: ReactNode;
  returnTo?: string;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
  };

export function rememberDashboardReturnContext() {
  const context: DashboardReturnContext = {
    pathname: window.location.pathname,
    search: window.location.search.slice(1),
    scrollY: window.scrollY,
  };

  try {
    window.sessionStorage.setItem(DASHBOARD_RETURN_STORAGE_KEY, JSON.stringify(context));
  } catch {
    // Storage can be unavailable in private browsing or embedded contexts.
  }
}

export function DashboardContextLink({
  returnTo,
  onClick,
  children,
  ...props
}: DashboardContextLinkProps) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);

    if (!returnTo || event.defaultPrevented) return;

    rememberDashboardReturnContext();
  }

  return (
    <Link {...props} onClick={handleClick}>
      {children}
    </Link>
  );
}
