import type { ComponentPropsWithoutRef, ReactNode } from 'react';

type LiquidSurfaceProps = Omit<ComponentPropsWithoutRef<'div'>, 'children'> & {
  children: ReactNode;
  tone?: 'default' | 'accent' | 'primary' | 'muted';
  interactive?: boolean;
};

const toneClasses = {
  default: 'liquid-surface-default',
  accent: 'liquid-surface-accent',
  primary: 'liquid-surface-primary',
  muted: 'liquid-surface-muted',
} as const;

export function LiquidSurface({
  children,
  className = '',
  tone = 'default',
  interactive = false,
  ...props
}: LiquidSurfaceProps) {
  return (
    <div
      {...props}
      className={`liquid-surface ${toneClasses[tone]} ${className}`.trim()}
      data-liquid-surface
      data-liquid-interactive={interactive ? 'true' : 'false'}
    >
      {children}
    </div>
  );
}
