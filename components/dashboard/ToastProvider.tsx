'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { X } from 'lucide-react';

const successKeys = ['Message', 'message'];
const errorKeys = ['Error', 'error'];

function hasParam(searchParams: URLSearchParams, suffixes: string[]) {
  for (const key of searchParams.keys()) {
    if (suffixes.some((suffix) => key.endsWith(suffix))) {
      return true;
    }
  }

  return false;
}

export function ToastProvider() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const isGalician = pathname === '/gl' || pathname.startsWith('/gl/');
  const [dismissedKey, setDismissedKey] = useState('');

  const toast = useMemo(() => {
    const params = new URLSearchParams(searchParams.toString());
    const key = params.toString();

    if (hasParam(params, errorKeys)) {
      return { key, type: 'error' as const, text: isGalician ? 'Non se puido completar a acción.' : 'No se pudo completar la acción.' };
    }

    if (hasParam(params, successKeys)) {
      return { key, type: 'success' as const, text: isGalician ? 'Cambios gardados correctamente.' : 'Cambios guardados correctamente.' };
    }

    return null;
  }, [isGalician, searchParams]);
  const toastKey = toast?.key;

  useEffect(() => {
    if (!toastKey) return;
    const timeout = window.setTimeout(() => setDismissedKey(toastKey), 3600);
    return () => window.clearTimeout(timeout);
  }, [toastKey]);

  if (!toast || dismissedKey === toast.key) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="gandeo-motion-toast fixed bottom-[var(--dashboard-dock-clearance)] right-4 z-[80] flex max-w-[min(28rem,calc(100vw-2rem))] items-start gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-sm font-semibold shadow-2xl"
    >
      <span role={toast.type === 'error' ? 'alert' : undefined} aria-live={toast.type === 'error' ? 'assertive' : undefined} className={`min-w-0 flex-1 ${toast.type === 'success' ? 'text-primary' : 'text-danger'}`}>
        {toast.text}
      </span>
      <button
        type="button"
        onClick={() => setDismissedKey(toast.key)}
        aria-label={isGalician ? 'Pechar' : 'Cerrar'}
        className="gandeo-touch-target -mr-2 -mt-2 grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
