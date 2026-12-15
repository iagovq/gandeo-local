'use client';

import { motion, type HTMLMotionProps } from 'framer-motion';
import type { ReactNode } from 'react';

type LiquidSurfaceProps = Omit<HTMLMotionProps<'div'>, 'children'> & {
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
    <motion.div
      {...props}
      className={`liquid-surface ${toneClasses[tone]} ${className}`.trim()}
      data-liquid-surface
      data-liquid-interactive={interactive ? 'true' : 'false'}
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}
