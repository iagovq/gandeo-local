'use client';

import Link from 'next/link';
import { LayoutDashboard, Sparkles } from 'lucide-react';
import type { Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import {
  INTERFACE_MODE_COOKIE,
  INTERFACE_MODE_STORAGE_KEY,
  type DashboardInterfaceMode,
} from '@/lib/domain/dashboard/interface-mode';

export function persistDashboardInterfaceModeInstant(mode: DashboardInterfaceMode) {
  try {
    const secure = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${INTERFACE_MODE_COOKIE}=${mode}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  } catch {
    // Ignore cookie write errors in restricted contexts.
  }

  try {
    localStorage.setItem(INTERFACE_MODE_STORAGE_KEY, mode);
  } catch {
    // Browser storage may be unavailable.
  }

  try {
    void fetch('/api/preferences/interface-mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
      keepalive: true,
    });
  } catch {
    // Non-blocking background sync.
  }
}

export function InterfaceModeToggle({
  locale,
  farmId,
  currentMode,
}: {
  locale: Locale;
  farmId?: string;
  currentMode: DashboardInterfaceMode;
}) {
  const isGl = locale === 'gl';
  const nextMode: DashboardInterfaceMode = currentMode === 'assistant' ? 'advanced' : 'assistant';

  const label = nextMode === 'advanced'
    ? (isGl ? 'Modo avanzado' : 'Modo avanzado')
    : (isGl ? 'Modo Gandiño' : 'Modo Gandiño');

  const title = nextMode === 'advanced'
    ? (isGl ? 'Cambiar á vista completa manual do panel' : 'Cambiar a la vista completa manual del panel')
    : (isGl ? 'Volver á interface principal con Gandiño IA' : 'Volver a la interfaz principal con Gandiño IA');

  const params = new URLSearchParams();
  if (farmId) params.set('farm', farmId);
  params.set('mode', nextMode);
  const targetHref = `${localizePath(locale, '/dashboard')}?${params.toString()}`;

  return (
    <Link
      href={targetHref}
      prefetch={true}
      onClick={() => persistDashboardInterfaceModeInstant(nextMode)}
      title={title}
      aria-label={title}
      className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
        nextMode === 'assistant'
          ? 'border-primary/35 bg-primary/10 text-primary hover:bg-primary/15'
          : 'border-border bg-card text-foreground hover:bg-muted'
      }`}
    >
      {nextMode === 'advanced' ? (
        <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
      ) : (
        <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <span className="hidden sm:inline">{label}</span>
    </Link>
  );
}
