'use client';

import { motion, type HTMLMotionProps, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';

type LiquidPillProps = Omit<HTMLMotionProps<'div'>, 'children'> & {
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
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      {...props}
      layoutId={layoutId}
      className={`liquid-pill ${toneClasses[tone]} ${className}`.trim()}
      data-liquid-pill
      data-liquid-active={active ? 'true' : 'false'}
      initial={false}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: reduceMotion ? 0 : 0.22, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}
