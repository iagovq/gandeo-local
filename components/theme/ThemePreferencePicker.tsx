"use client";

import { Monitor, Moon, Sun } from "lucide-react";

import {
  useTheme,
  type ThemePreference,
} from "@/components/theme/ThemeProvider";

type ThemePreferencePickerProps = {
  labels: {
    light: string;
    dark: string;
    system: string;
  };
};

const options: Array<{
  value: ThemePreference;
  Icon: typeof Sun;
}> = [
  { value: 'light', Icon: Sun },
  { value: 'dark', Icon: Moon },
  { value: 'system', Icon: Monitor },
];

export function ThemePreferencePicker({ labels }: ThemePreferencePickerProps) {
  const { theme, setTheme } = useTheme();

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {options.map(({ value, Icon }) => {
        const selected = theme === value;

        return (
          <button
            key={value}
            type="button"
            onClick={() => setTheme(value)}
            aria-pressed={selected}
            className={`flex min-h-20 items-center gap-3 rounded-2xl border p-4 text-left font-semibold transition-all active:scale-[0.98] ${
              selected
                ? "border-primary bg-primary/10 text-primary shadow-sm"
                : "border-border bg-background text-foreground hover:border-primary/40 hover:bg-muted"
            }`}
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card shadow-sm">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            {labels[value]}
          </button>
        );
      })}
    </div>
  );
}
