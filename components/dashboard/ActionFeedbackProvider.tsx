'use client';

import { useEffect, useState } from 'react';

type PendingTarget = HTMLButtonElement | HTMLInputElement;
const SCROLL_STORAGE_KEY = 'gandeo-scroll-before-action';

function getPendingSubmitter(form: HTMLFormElement, submitter: HTMLElement | null) {
  if (submitter instanceof HTMLButtonElement || submitter instanceof HTMLInputElement) {
    return submitter;
  }

  return form.querySelector<PendingTarget>('button[type="submit"], input[type="submit"]');
}

function markPending(element: HTMLElement) {
  element.dataset.actionPending = 'true';
  element.setAttribute('aria-busy', 'true');
  element.setAttribute('aria-disabled', 'true');
  if (element instanceof HTMLButtonElement || element instanceof HTMLInputElement) {
    element.dataset.actionWasDisabled = String(element.disabled);
  }
}

function rememberScrollPosition() {
  try {
    window.sessionStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify({
      pathname: window.location.pathname,
      scrollY: window.scrollY,
    }));
  } catch {
    // Storage can be unavailable in private browsing or embedded contexts.
  }
}

function clearPendingState() {
  document.querySelectorAll<HTMLElement>('[data-action-pending="true"]').forEach((element) => {
    element.removeAttribute('data-action-pending');
    element.removeAttribute('aria-busy');
    element.removeAttribute('aria-disabled');
    if (element instanceof HTMLButtonElement || element instanceof HTMLInputElement) {
      if (element.dataset.actionWasDisabled !== 'true') element.disabled = false;
      delete element.dataset.actionWasDisabled;
    }
  });
}

function getActionLabel(element: HTMLElement | null) {
  if (!element) return null;
  const explicitLabel = element.dataset.actionFeedbackLabel || element.getAttribute('aria-label');
  const visibleLabel = element.textContent?.replace(/\s+/g, ' ').trim();
  const label = explicitLabel || visibleLabel;
  return label && label.length <= 80 ? label : null;
}

function disableNextFrame(element: PendingTarget) {
  window.requestAnimationFrame(() => {
    if (element.isConnected) {
      element.disabled = true;
    }
  });
}

export function ActionFeedbackProvider() {
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    let clearAnnouncementTimer: number | undefined;
    const formsAwaitingSubmit = new WeakSet<HTMLFormElement>();

    const announce = (element: HTMLElement | null = null) => {
      const label = getActionLabel(element);
      const prefix = document.documentElement.lang.startsWith('gl') ? 'Procesando' : 'Procesando';
      setAnnouncement(label ? `${prefix} ${label}…` : `${prefix}…`);
      window.clearTimeout(clearAnnouncementTimer);
      clearAnnouncementTimer = window.setTimeout(() => setAnnouncement(''), 1600);
    };

    const handleSubmit = (event: SubmitEvent) => {
      if (!(event.target instanceof HTMLFormElement) || event.defaultPrevented) {
        return;
      }

      const form = event.target;
      if (form.dataset.actionFeedback === 'off') {
        return;
      }
      if (formsAwaitingSubmit.has(form)) {
        formsAwaitingSubmit.delete(form);
        return;
      }

      if (form.dataset.actionPending === 'true') {
        event.preventDefault();
        return;
      }

      const submitter = getPendingSubmitter(form, event.submitter);
      if (form.dataset.actionFeedback === 'managed') {
        announce(submitter ?? form);
        return;
      }
      rememberScrollPosition();
      markPending(form);
      if (submitter) {
        markPending(submitter);
        disableNextFrame(submitter);
      }
      announce(submitter ?? form);
    };

    const handleClick = (event: MouseEvent) => {
      const clickedElement = event.target instanceof Element
        ? event.target.closest<HTMLElement>('button, input')
        : null;
      const submitter = clickedElement instanceof HTMLButtonElement || clickedElement instanceof HTMLInputElement
        ? clickedElement
        : null;
      const form = submitter instanceof HTMLButtonElement || submitter instanceof HTMLInputElement
        ? submitter.form
        : null;

      if (
        form?.dataset.actionFeedback === 'off' ||
        submitter?.dataset.actionFeedback === 'off'
      ) {
        return;
      }

      if (submitter && form && (submitter.type === 'submit' || submitter instanceof HTMLButtonElement && !submitter.type)) {
        if (!form.checkValidity()) {
          return;
        }

        if (form.dataset.actionFeedback === 'managed') {
          formsAwaitingSubmit.add(form);
          announce(submitter);
          return;
        }
        rememberScrollPosition();

        if (form.dataset.actionPending === 'true') {
          event.preventDefault();
          event.stopPropagation();
          return;
        }

        formsAwaitingSubmit.add(form);
        markPending(form);
        markPending(submitter);
        disableNextFrame(submitter);
        announce(submitter);
        return;
      }

      const element = event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-action-feedback]')
        : null;
      if (!element) {
        return;
      }
      if (element.dataset.actionFeedback === 'off') {
        return;
      }

      if (element.dataset.actionPending === 'true') {
        event.preventDefault();
        event.stopPropagation();
        return;
      }

      markPending(element);
      if (element instanceof HTMLButtonElement || element instanceof HTMLInputElement) {
        disableNextFrame(element);
      }
      announce(element);
    };

    document.addEventListener('submit', handleSubmit);
    document.addEventListener('click', handleClick, true);

    return () => {
      document.removeEventListener('submit', handleSubmit);
      document.removeEventListener('click', handleClick, true);
      window.clearTimeout(clearAnnouncementTimer);
      clearPendingState();
    };
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-action-feedback-live
      className={`pointer-events-none fixed bottom-[var(--dashboard-dock-clearance)] left-1/2 z-[100] -translate-x-1/2 transition-all duration-200 ${announcement ? 'gandeo-motion-toast translate-y-0 opacity-100' : 'translate-y-2 opacity-0'}`}
    >
      <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card/95 px-4 py-2 text-sm font-semibold text-foreground shadow-xl backdrop-blur">
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary/25 border-t-primary" aria-hidden="true" />
        {announcement}
      </span>
    </div>
  );
}
