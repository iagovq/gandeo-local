'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';

type LiquidRevealProps = {
  visible?: boolean;
  delay?: number;
  animateOnMount?: boolean;
  motionPreset?: 'default' | 'spring';
  className?: string;
  children: ReactNode;
};

export function LiquidReveal({
  visible = true,
  delay = 0,
  animateOnMount = false,
  motionPreset = 'default',
  className = '',
  children,
}: LiquidRevealProps) {
  const prefersReducedMotion = useReducedMotion();
  const useSpring = motionPreset === 'spring';
  const initial = useSpring
    ? prefersReducedMotion
      ? { opacity: 0 }
      : { opacity: 0, y: 16, scale: 0.965 }
    : false;
  const enterTransition = useSpring
    ? prefersReducedMotion
      ? { duration: 0.12, ease: 'easeOut' as const, delay }
      : { type: 'spring' as const, stiffness: 420, damping: 32, mass: 0.78, delay }
    : { duration: 0.28, delay, ease: 'easeOut' as const };

  return (
    <AnimatePresence initial={animateOnMount}>
      {visible ? (
        <motion.div
          className={`liquid-reveal ${className}`.trim()}
          data-liquid-reveal
          initial={initial}
          animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
          exit={useSpring
            ? {
                opacity: 0,
                y: prefersReducedMotion ? 0 : 10,
                scale: prefersReducedMotion ? 1 : 0.98,
                transition: prefersReducedMotion
                  ? { duration: 0.12, ease: 'easeOut' }
                  : { duration: 0.16, ease: 'easeIn' },
              }
            : { opacity: 0, y: -6, filter: 'blur(4px)' }}
          transition={enterTransition}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
