import type { ComponentPropsWithoutRef, ReactNode } from 'react';

type LiquidPillProps = Omit<ComponentPropsWithoutRef<'div'>, 'children'> & {
  children: ReactNode;
  active?: boolean;
  layoutId?: string;
  tone?: 'default' | 'primary' | 'muted' | 'success' | 'danger';
};

const toneClasses = {
  default: 'liquid-pill-default',
  primary: 'liquid-pill-primary',
  muted: 'liquid-pill-muted',
  success: 'liquid-pill-success',
  danger: 'liquid-pill-danger',
} as const;

export function LiquidPill({
  children,
  className = '',
  active = false,
  layoutId,
  tone = 'default',
  ...props
}: LiquidPillProps) {
  return (
    <div
      {...props}
      className={`liquid-pill ${toneClasses[tone]} ${className}`.trim()}
      data-liquid-pill
      data-liquid-active={active ? 'true' : 'false'}
      data-layout-id={layoutId}
    >
      {children}
    </div>
  );
}
