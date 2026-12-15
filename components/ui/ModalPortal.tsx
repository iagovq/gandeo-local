'use client';

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

const subscribeToPortalHost = () => () => {};
const subscribeToFullscreen = (onStoreChange: () => void) => {
  document.addEventListener('fullscreenchange', onStoreChange);
  return () => document.removeEventListener('fullscreenchange', onStoreChange);
};
const getFullscreenSnapshot = () => document.fullscreenElement as HTMLElement | null;
const getServerFullscreenSnapshot = () => null;

type ModalPortalProps = {
  children: ReactNode;
  lockScroll?: boolean;
  container?: HTMLElement | null;
};

export function ModalPortal({ children, lockScroll = true, container = null }: ModalPortalProps) {
  const portalHost = useSyncExternalStore<HTMLElement | null>(
    subscribeToPortalHost,
    () => document.body,
    () => null,
  );
  const fullscreenElement = useSyncExternalStore<HTMLElement | null>(
    subscribeToFullscreen,
    getFullscreenSnapshot,
    getServerFullscreenSnapshot,
  );
  const activePortalHost = container ?? fullscreenElement ?? portalHost;

  useEffect(() => {
    if (!activePortalHost || !lockScroll) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [activePortalHost, lockScroll]);

  return activePortalHost ? createPortal(children, activePortalHost) : null;
}

type ModalDialogProps = {
  children: ReactNode;
  labelledBy: string;
  onClose: () => void;
  panelClassName?: string;
  fullScreen?: boolean;
  scrollMode?: 'backdrop' | 'panel';
  portalContainer?: HTMLElement | null;
};

const focusableSelector = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function ModalDialog({
  children,
  labelledBy,
  onClose,
  panelClassName = '',
  fullScreen = false,
  scrollMode = 'backdrop',
  portalContainer = null,
}: ModalDialogProps) {
  const [dialogElement, setDialogElement] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!dialogElement) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    dialogElement.focus({ preventScroll: true });

    return () => {
      previouslyFocused?.focus({ preventScroll: true });
    };
  }, [dialogElement]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key !== 'Tab' || !dialogElement) return;

    const focusableElements = Array.from(
      dialogElement.querySelectorAll<HTMLElement>(focusableSelector),
    );
    const firstElement = focusableElements.at(0);
    const lastElement = focusableElements.at(-1);

    if (!firstElement || !lastElement) {
      event.preventDefault();
      dialogElement.focus();
      return;
    }

    if (
      event.shiftKey
      && (document.activeElement === firstElement || document.activeElement === dialogElement)
    ) {
      event.preventDefault();
      lastElement.focus();
    } else if (!event.shiftKey && document.activeElement === lastElement) {
      event.preventDefault();
      firstElement.focus();
    }
  }

  const panelScroll = !fullScreen && scrollMode === 'panel';

  return (
    <ModalPortal container={portalContainer}>
      <div
        className={`gandeo-motion-backdrop fixed inset-0 z-[120] backdrop-blur-sm ${fullScreen ? 'overflow-hidden bg-black/70 p-0' : panelScroll ? 'gandeo-modal-backdrop flex h-dvh items-start justify-center overflow-hidden overscroll-contain bg-black/50 px-3 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-8' : 'gandeo-modal-backdrop flex min-h-dvh items-start justify-center overflow-y-auto bg-black/50 px-3 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-8'}`}
        onMouseDown={(event) => {
          if (event.currentTarget === event.target) onClose();
        }}
      >
        <div
          ref={setDialogElement}
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelledBy}
          tabIndex={-1}
          onKeyDown={handleKeyDown}
          className={`gandeo-motion-modal ${fullScreen ? 'h-[100dvh] w-full max-w-none rounded-none border-0 bg-background' : 'mx-auto w-full rounded-[1.5rem] border border-border bg-card shadow-2xl'} outline-none ${panelClassName}`.trim()}
        >
          {children}
        </div>
      </div>
    </ModalPortal>
  );
}
