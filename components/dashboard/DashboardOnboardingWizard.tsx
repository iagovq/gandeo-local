'use client';

import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import type { CSSProperties } from 'react';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useReducedMotion } from '@/lib/ui/use-reduced-motion';
import { getSpotlightLayout, type DashboardTourTarget } from '@/lib/onboarding/dashboard-tour';
import type { Messages } from '@/lib/i18n/request';
import { LiquidPill, LiquidReveal } from '@/components/ui/liquid';
import { ModalPortal } from '@/components/ui/ModalPortal';

type Props = { labels: Messages['onboarding']; storageKey: string };

export function DashboardOnboardingWizard({ labels, storageKey }: Props) {
  const [stepIndex, setStepIndex] = useState(0);
  const [layout, setLayout] = useState(() => getSpotlightLayout(null, { width: 390, height: 844 }));
  const panelRef = useRef<HTMLDivElement>(null);
  const panelSizeRef = useRef({ width: 0, height: 0 });
  const previousFocus = useRef<HTMLElement | null>(null);
  const reduceMotion = useReducedMotion();
  const isVisible = useSyncExternalStore(
    (change) => { window.addEventListener('storage', change); return () => window.removeEventListener('storage', change); },
    () => localStorage.getItem(storageKey) !== 'completed', () => false,
  );
  const step = labels.steps[stepIndex] as (typeof labels.steps)[number] & { target: DashboardTourTarget };
  const isLastStep = stepIndex === labels.steps.length - 1;

  useLayoutEffect(() => {
    if (!isVisible || !step) return;
    let active = true;
    let frame = 0;
    let delayedMeasure = 0;
    let observedTarget: HTMLElement | null = null;
    const targetObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => measure()) : null;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!active) return;
        const targets = [...document.querySelectorAll<HTMLElement>(`[data-dashboard-tour-target="${step.target}"]`)];
        const target = targets.find((node) => { const rect = node.getBoundingClientRect(); return rect.width > 0 && rect.height > 0; }) ?? null;
        if (target !== observedTarget) {
          targetObserver?.disconnect();
          observedTarget = target;
          if (observedTarget) targetObserver?.observe(observedTarget);
        }
        const rect = target?.getBoundingClientRect();
        const viewport = window.visualViewport;
        const width = viewport?.width ?? window.innerWidth;
        const height = viewport?.height ?? window.innerHeight;
        const panelHeight = panelRef.current?.scrollHeight || panelSizeRef.current.height;
        const nextPanelSize = { width: panelRef.current?.clientWidth ?? 0, height: panelHeight };
        panelSizeRef.current = nextPanelSize;
        setLayout(getSpotlightLayout(
          rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null,
          { width, height },
          nextPanelSize,
        ));
      });
    };
    measure();
    delayedMeasure = window.setTimeout(measure, 250);
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    window.visualViewport?.addEventListener('resize', measure);
    void document.fonts?.ready.then(measure);
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      window.clearTimeout(delayedMeasure);
      targetObserver?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, [isVisible, step]);

  useEffect(() => {
    if (!isVisible) return;
    previousFocus.current = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    return () => previousFocus.current?.focus();
  }, [isVisible]);

  function complete(source: string) {
    localStorage.setItem(storageKey, 'completed');
    window.dispatchEvent(new StorageEvent('storage', { key: storageKey }));
    document.dispatchEvent(new CustomEvent('gandeo:analytics', { detail: { event: 'onboarding_complete', label: source } }));
  }

  function isInsidePanel(target: EventTarget | null) {
    return target instanceof Node && panelRef.current?.contains(target);
  }

  function handleBackgroundPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (isInsidePanel(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
  }

  function handleBackgroundClick(event: React.MouseEvent<HTMLDivElement>) {
    if (isInsidePanel(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
  }

  function handleBackgroundScroll(event: React.WheelEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      complete('escape');
      return;
    }
    if (event.key === 'ArrowRight' && !isLastStep) {
      setStepIndex((value) => value + 1);
      return;
    }
    if (event.key === 'ArrowLeft' && stepIndex > 0) {
      setStepIndex((value) => value - 1);
      return;
    }
    if (event.key !== 'Tab') return;

    const focusable = panelRef.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (!focusable?.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === panelRef.current || document.activeElement === first)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
  if (!isVisible || !step) return null;

  const { cutout } = layout;
  const overlays: CSSProperties[] = layout.fallback ? [{ inset: 0 }] : [
    { left: 0, top: 0, width: '100%', height: cutout.top },
    { left: 0, top: cutout.bottom, width: '100%', height: `calc(100% - ${cutout.bottom}px)` },
    { left: 0, top: cutout.top, width: cutout.left, height: cutout.bottom - cutout.top },
    { left: cutout.right, top: cutout.top, width: `calc(100% - ${cutout.right}px)`, height: cutout.bottom - cutout.top },
  ];
  const panel = (
    <div
      className="gandeo-motion-onboarding-panel absolute flex max-w-[30rem] flex-col overflow-hidden rounded-[1.75rem] border border-primary/25 bg-card text-foreground shadow-2xl"
      style={{
        left: layout.panel.left,
        top: layout.panel.top,
        width: layout.panel.right - layout.panel.left,
        maxHeight: layout.panel.maxHeight,
      }}
    >
      <div ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="dashboard-tour-title" aria-describedby="dashboard-tour-description" className="flex min-h-0 flex-1 flex-col outline-none">
        <div className="h-1 shrink-0 bg-muted"><div className="h-full bg-primary transition-[width] motion-reduce:transition-none" style={{ width: `${((stepIndex + 1) / labels.steps.length) * 100}%` }} /></div>
        <div className="p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4"><div className="min-w-0"><LiquidPill tone="primary" className="w-fit px-2 py-1 text-xs font-bold uppercase tracking-[.18em]">{labels.progress.replace('{current}', String(stepIndex + 1)).replace('{total}', String(labels.steps.length))}</LiquidPill><h2 id="dashboard-tour-title" className="mt-3 text-[clamp(1.35rem,5vw,1.75rem)] font-bold leading-tight">{step.title}</h2></div><button type="button" aria-label={labels.close} onClick={() => complete('close')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><X className="h-4 w-4" /></button></div>
          <p id="dashboard-tour-description" className="mt-4 text-sm leading-6 text-muted-foreground sm:text-base">{step.text}</p>
        </div>
        <div className="flex shrink-0 flex-col gap-3 border-t border-border/70 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7 sm:pt-5"><button type="button" onClick={() => complete('skip')} className="min-h-11 self-start px-2 text-sm font-bold text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{labels.skip}</button><div className="flex w-full gap-2 sm:w-auto">{stepIndex > 0 ? <button type="button" onClick={() => setStepIndex((value) => value - 1)} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full border border-border px-4 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:flex-none"><ArrowLeft className="h-4 w-4" />{labels.previous}</button> : null}<button type="button" onClick={() => isLastStep ? complete('finish') : setStepIndex((value) => value + 1)} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:flex-none">{isLastStep ? labels.finish : labels.next}{isLastStep ? <Check className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}</button></div></div>
      </div>
    </div>
  );

  return (
    <ModalPortal>
      <div
        data-dashboard-onboarding
        className="gandeo-motion-onboarding fixed inset-0 z-[200] overflow-hidden pb-[env(safe-area-inset-bottom)]"
        style={{ touchAction: 'none', overscrollBehavior: 'none' }}
        onKeyDown={handleKeyDown}
        onPointerDown={handleBackgroundPointerDown}
        onClick={handleBackgroundClick}
        onWheel={handleBackgroundScroll}
        onTouchMove={handleBackgroundScroll}
      >
        {overlays.map((style, index) => <div key={index} aria-hidden="true" className="absolute bg-foreground/55 backdrop-blur-[2px]" style={style} />)}
        {!layout.fallback ? <div aria-hidden="true" className="pointer-events-none absolute rounded-2xl ring-4 ring-primary ring-offset-4 ring-offset-background/20" style={{ left: cutout.left, top: cutout.top, width: cutout.right - cutout.left, height: cutout.bottom - cutout.top }} /> : null}
        {reduceMotion ? panel : <LiquidReveal>{panel}</LiquidReveal>}
      </div>
    </ModalPortal>
  );
}
