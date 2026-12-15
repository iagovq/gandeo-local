'use client';

import { useHaptics } from '@/components/haptics/HapticFeedbackProvider';

type HapticPreferencePickerProps = {
  labels: {
    enabled: string;
    disabled: string;
    enable: string;
    disable: string;
  };
};

export function HapticPreferencePicker({ labels }: HapticPreferencePickerProps) {
  const { enabled, setEnabled } = useHaptics();

  return (
    <div className="flex justify-end md:hidden">
      <button
        type="button"
        aria-pressed={enabled}
        aria-label={enabled ? labels.disable : labels.enable}
        data-haptic-pattern="primary"
        onClick={() => setEnabled(!enabled)}
        className={`gandeo-touch-target inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-3 py-2 text-sm font-bold transition-[background-color,border-color,color,transform] active:scale-[0.98] motion-reduce:transform-none ${
          enabled
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground'
        }`}
      >
        <span className={`h-2.5 w-2.5 rounded-full ${enabled ? 'bg-current' : 'bg-muted-foreground/60'}`} aria-hidden="true" />
        <span>{enabled ? labels.enabled : labels.disabled}</span>
      </button>
    </div>
  );
}
