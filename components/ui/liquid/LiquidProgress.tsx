'use client';

import { motion, type HTMLMotionProps } from 'framer-motion';
import type { ReactNode } from 'react';

type LiquidProgressProps = Omit<HTMLMotionProps<'div'>, 'children'> & {
  state: 'running' | 'success' | 'error';
  label: string;
  children?: ReactNode;
  decorative?: boolean;
  showMarker?: boolean;
};

export function LiquidProgress({
  state,
  label,
  children,
  className = '',
  decorative = false,
  showMarker = true,
  ...props
}: LiquidProgressProps) {
  const marker = state === 'success' ? '✓' : state === 'error' ? '!' : '…';

  return (
    <motion.div
      {...props}
      className={`liquid-progress liquid-progress-${state} ${className}`.trim()}
      data-liquid-progress={state}
      role={decorative ? undefined : 'status'}
      aria-live={decorative ? undefined : 'polite'}
      initial={false}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.24, ease: 'easeOut' }}
    >
      {showMarker ? <span className="liquid-progress-marker" aria-hidden="true">{marker}</span> : null}
      <span className="liquid-progress-copy">
        <span className="sr-only">{label}</span>
        {children}
      </span>
    </motion.div>
  );
}
