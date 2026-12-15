'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import {
  HAPTIC_CHANGE_EVENT,
  HAPTIC_STORAGE_KEY,
  persistHapticsPreference,
  readHapticsPreference,
  shouldSkipDuplicateHaptic,
  triggerHaptic,
} from '@/lib/haptics/haptics.mjs';

type HapticPattern = 'tap' | 'primary' | 'success';

type HapticContextValue = {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
  pulse: (pattern?: HapticPattern) => boolean;
};

const HapticContext = createContext<HapticContextValue | null>(null);

function subscribeToHapticsPreference(onChange: () => void) {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === HAPTIC_STORAGE_KEY || event.key === null) {
      onChange();
    }
  };
  const handlePreferenceChange = () => onChange();

  window.addEventListener('storage', handleStorage);
  window.addEventListener(HAPTIC_CHANGE_EVENT, handlePreferenceChange);

  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(HAPTIC_CHANGE_EVENT, handlePreferenceChange);
  };
}

function getHapticsSnapshot() {
  if (typeof window === 'undefined') {
    return true;
  }

  try {
    return readHapticsPreference(window.localStorage);
  } catch {
    return true;
  }
}

function getServerHapticsSnapshot() {
  return true;
}

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export function HapticFeedbackProvider({ children }: { children: ReactNode }) {
  const enabled = useSyncExternalStore(
    subscribeToHapticsPreference,
    getHapticsSnapshot,
    getServerHapticsSnapshot,
  );

  const setEnabled = useCallback((nextEnabled: boolean) => {
    try {
      persistHapticsPreference(window.localStorage, nextEnabled);
    } catch {
      // The preference still applies for this session if storage is unavailable.
    }
    window.dispatchEvent(new Event(HAPTIC_CHANGE_EVENT));
  }, []);

  const pulse = useCallback((pattern: HapticPattern = 'tap') => {
    if (!enabled || prefersReducedMotion()) {
      return false;
    }

    return triggerHaptic(window.navigator, pattern);
  }, [enabled]);

  useEffect(() => {
    let lastFeedbackTarget: HTMLElement | null = null;
    let lastFeedbackAt = 0;
    let lastFeedbackEventType: 'touch' | 'click' | null = null;

    const triggerForAction = (eventTarget: EventTarget | null, eventType: 'touch' | 'click') => {
      if (!enabled || prefersReducedMotion()) {
        return;
      }

      const target = eventTarget instanceof Element
        ? eventTarget.closest<HTMLElement>('button, a[href], [role="button"]')
        : null;

      if (
        !target
        || target.dataset.haptics === 'off'
        || target.closest('[data-haptics="off"]')
        || target.hasAttribute('disabled')
        || target.getAttribute('aria-disabled') === 'true'
      ) {
        return;
      }

      const now = Date.now();
      if (shouldSkipDuplicateHaptic({
        target,
        lastTarget: lastFeedbackTarget,
        now,
        lastFeedbackAt,
        eventType,
        lastFeedbackEventType,
      })) {
        return;
      }

      lastFeedbackTarget = target;
      lastFeedbackAt = now;
      lastFeedbackEventType = eventType;
      const pattern = target.dataset.hapticPattern === 'primary' ? 'primary' : 'tap';
      triggerHaptic(window.navigator, pattern);
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') {
        return;
      }

      triggerForAction(event.target, 'touch');
    };

    const handleTouchStart = (event: TouchEvent) => {
      triggerForAction(event.target, 'touch');
    };

    const handleClick = (event: MouseEvent) => {
      const hasTouchInput = window.navigator.maxTouchPoints > 0
        || window.matchMedia?.('(pointer: coarse)').matches;

      if (!hasTouchInput || event.detail === 0) {
        return;
      }

      triggerForAction(event.target, 'click');
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('touchstart', handleTouchStart, true);
    document.addEventListener('click', handleClick, true);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('touchstart', handleTouchStart, true);
      document.removeEventListener('click', handleClick, true);
    };
  }, [enabled]);

  const value = useMemo<HapticContextValue>(() => ({ enabled, setEnabled, pulse }), [enabled, pulse, setEnabled]);

  return <HapticContext.Provider value={value}>{children}</HapticContext.Provider>;
}

export function useHaptics() {
  const value = useContext(HapticContext);

  if (!value) {
    throw new Error(`useHaptics must be used within HapticFeedbackProvider (${HAPTIC_STORAGE_KEY})`);
  }

  return value;
}
