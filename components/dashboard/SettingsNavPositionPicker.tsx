'use client';

import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import {
  DEFAULT_SETTINGS_NAV_POSITION,
  SETTINGS_NAV_POSITION_CHANGE_EVENT,
  SETTINGS_NAV_POSITION_STORAGE_KEY,
  persistSettingsNavPosition,
  readSettingsNavPosition,
} from '@/lib/settings/settings-nav-position.mjs';

type SettingsNavPosition = 'left' | 'right';

type SettingsNavPositionPickerProps = {
  labels: {
    title: string;
    description: string;
    left: string;
    right: string;
  };
};

function subscribeToSettingsNavPosition(onChange: () => void) {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === SETTINGS_NAV_POSITION_STORAGE_KEY || event.key === null) {
      onChange();
    }
  };
  const handlePreferenceChange = () => onChange();

  window.addEventListener('storage', handleStorage);
  window.addEventListener(SETTINGS_NAV_POSITION_CHANGE_EVENT, handlePreferenceChange);

  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(SETTINGS_NAV_POSITION_CHANGE_EVENT, handlePreferenceChange);
  };
}

function getSettingsNavPositionSnapshot() {
  if (typeof window === 'undefined') {
    return DEFAULT_SETTINGS_NAV_POSITION;
  }

  try {
    return readSettingsNavPosition(window.localStorage);
  } catch {
    return DEFAULT_SETTINGS_NAV_POSITION;
  }
}

function getServerSettingsNavPositionSnapshot() {
  return DEFAULT_SETTINGS_NAV_POSITION;
}

export function SettingsNavPositionPicker({ labels }: SettingsNavPositionPickerProps) {
  const position = useSyncExternalStore(
    subscribeToSettingsNavPosition,
    getSettingsNavPositionSnapshot,
    getServerSettingsNavPositionSnapshot,
  ) as SettingsNavPosition;

  const selectPosition = (nextPosition: SettingsNavPosition) => {
    try {
      persistSettingsNavPosition(window.localStorage, nextPosition);
    } catch {
      // The preference still applies to subscribers if storage is unavailable.
    }
    window.dispatchEvent(new Event(SETTINGS_NAV_POSITION_CHANGE_EVENT));
  };

  return (
    <div
      className="mt-6 border-t border-border/60 pt-6"
      data-settings-nav-position-picker
      data-storage-key={SETTINGS_NAV_POSITION_STORAGE_KEY}
    >
      <div>
        <h4 className="text-sm font-semibold text-foreground">{labels.title}</h4>
        <p className="mt-1 text-sm text-muted-foreground">{labels.description}</p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3" role="group" aria-label={labels.title}>
        {([
          ['left', ArrowLeft, labels.left],
          ['right', ArrowRight, labels.right],
        ] as const).map(([option, Icon, label]) => {
          const isActive = position === option;

          return (
            <button
              key={option}
              type="button"
              aria-pressed={isActive}
              onClick={() => selectPosition(option)}
              className={`gandeo-touch-target flex min-h-12 items-center justify-center gap-2 rounded-2xl border px-3 text-center text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                isActive
                  ? 'border-primary bg-primary/10 text-primary shadow-sm'
                  : 'border-border/60 bg-background text-muted-foreground hover:border-primary/40 hover:bg-muted/50 hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
