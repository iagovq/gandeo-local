'use client';

import { ThinkingOrb, type OrbState } from 'thinking-orbs';

type GandeoThinkingOrbProps = {
  state: OrbState;
  size?: 'compact' | 'large';
  label?: string;
  decorative?: boolean;
  className?: string;
};

export function GandeoThinkingOrb({
  state,
  size = 'large',
  label,
  decorative = false,
  className = '',
}: GandeoThinkingOrbProps) {
  const compact = size === 'compact';
  const canvasSize = compact ? 20 : 64;

  return (
    <span
      className={[
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full',
        'bg-surface-raised text-primary-foreground ring-1 ring-accent/50',
        'shadow-lg shadow-primary/20',
        compact ? 'h-8 w-8' : 'h-24 w-24',
        className,
      ].join(' ')}
    >
      <span
        aria-hidden="true"
        className="absolute inset-[12%] rounded-full bg-accent/25 blur-md"
      />
      <ThinkingOrb
        state={state}
        size={canvasSize}
        theme="dark"
        aria-label={decorative ? undefined : label}
        aria-hidden={decorative || undefined}
        className="relative z-10"
      />
    </span>
  );
}
