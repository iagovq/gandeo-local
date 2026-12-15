'use client';

import { motion, type HTMLMotionProps } from 'framer-motion';
import type { ReactNode } from 'react';

type LiquidClusterProps = Omit<HTMLMotionProps<'div'>, 'children'> & {
  children: ReactNode;
  expanded?: boolean;
  filter?: boolean;
};

export function LiquidCluster({
  children,
  className = '',
  expanded = false,
  filter = false,
  ...props
}: LiquidClusterProps) {
  const useFilter = filter;

  return (
    <motion.div
      {...props}
      className={`liquid-cluster ${className}`.trim()}
      data-liquid-cluster
      data-liquid-expanded={expanded ? 'true' : 'false'}
      data-liquid-filter={useFilter ? 'goo' : 'none'}
      initial={false}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.24, ease: 'easeOut' }}
      style={{ filter: useFilter ? 'url(#gandeo-liquid-goo)' : undefined }}
    >
      {useFilter ? (
        <svg aria-hidden="true" className="liquid-filter-definitions">
          <defs>
            <filter id="gandeo-liquid-goo" colorInterpolationFilters="sRGB">
              <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="blur" />
              <feColorMatrix
                in="blur"
                mode="matrix"
                values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
                result="goo"
              />
              <feBlend in="SourceGraphic" in2="goo" />
            </filter>
          </defs>
        </svg>
      ) : null}
      {children}
    </motion.div>
  );
}
