'use client';

import { LoaderCircle, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { ComponentType } from 'react';
import { GandinoIcon } from '@/components/icons/GandinoIcon';

import type { GandeoBotWidgetProps } from '@/components/dashboard/GandeoBotWidget';

type GandeoBotModule = typeof import('@/components/dashboard/GandeoBotWidget');
type LoadStatus = 'idle' | 'loading' | 'error';

let gandeoBotModulePromise: Promise<GandeoBotModule> | null = null;

function loadGandeoBotModule() {
  if (gandeoBotModulePromise) return gandeoBotModulePromise;
  const request = import('@/components/dashboard/GandeoBotWidget').catch((error) => {
    gandeoBotModulePromise = null;
    throw error;
  });
  gandeoBotModulePromise = request;
  return request;
}

function preloadGandeoBot() {
  void loadGandeoBotModule().catch(() => undefined);
}

export function LazyGandeoBotWidget(props: GandeoBotWidgetProps) {
  const [BotWidget, setBotWidget] = useState<ComponentType<GandeoBotWidgetProps> | null>(null);
  const [isActivated, setIsActivated] = useState(false);
  const [status, setStatus] = useState<LoadStatus>('idle');

  const openAssistant = useCallback(() => {
    setIsActivated(true);
    setStatus('loading');
    void loadGandeoBotModule()
      .then((module) => {
        setBotWidget(() => module.GandeoBotWidget);
        setStatus('idle');
      })
      .catch(() => setStatus('error'));
  }, []);

  const toggleAssistant = useCallback(() => {
    if (BotWidget && isActivated) {
      window.dispatchEvent(new CustomEvent('gandeo:toggle-assistant-state'));
      return;
    }

    openAssistant();
  }, [BotWidget, isActivated, openAssistant]);

  useEffect(() => {
    window.addEventListener('gandeo:open-assistant', openAssistant);
    window.addEventListener('gandeo:toggle-assistant', toggleAssistant);
    window.addEventListener('gandeo:preload-assistant', preloadGandeoBot);
    return () => {
      window.removeEventListener('gandeo:open-assistant', openAssistant);
      window.removeEventListener('gandeo:toggle-assistant', toggleAssistant);
      window.removeEventListener('gandeo:preload-assistant', preloadGandeoBot);
    };
  }, [openAssistant, toggleAssistant]);

  if (!props.farmId) return null;

  if (BotWidget && isActivated) {
    return <BotWidget {...props} initiallyOpen />;
  }

  if (status === 'loading') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-[var(--dashboard-floating-clearance)] left-1/2 z-[70] flex -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-card px-4 py-3 text-sm font-semibold text-foreground shadow-xl md:left-auto md:right-8 md:translate-x-0"
      >
        <LoaderCircle className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
        {props.labels.loadingAssistant}
      </div>
    );
  }

  if (status === 'error') {
    return (
      <button
        type="button"
        onClick={openAssistant}
        className="fixed bottom-[var(--dashboard-floating-clearance)] left-1/2 z-[70] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-destructive/35 bg-card px-4 py-3 text-sm font-semibold text-foreground shadow-xl md:left-auto md:right-8 md:translate-x-0"
      >
        <RotateCcw className="h-4 w-4 text-destructive" aria-hidden="true" />
        <span>{props.labels.retryLoad}</span>
      </button>
    );
  }

  return (
    <div className="fixed bottom-[var(--dashboard-assistant-bottom)] right-8 z-[70] hidden md:block">
      <button
        data-dashboard-tour-target="gandino"
        type="button"
        aria-label={props.labels.openLabel}
        onPointerEnter={preloadGandeoBot}
        onFocus={preloadGandeoBot}
        onTouchStart={preloadGandeoBot}
        onClick={openAssistant}
        className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_8px_30px_rgb(0,0,0,0.2)] transition-transform hover:scale-105 active:scale-95 motion-reduce:transform-none"
      >
        <GandinoIcon size={42} variant="on-primary" aria-hidden="true" />
      </button>
    </div>
  );
}
