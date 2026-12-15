'use client';

import { cloneElement, useId, type ReactElement } from 'react';

type TooltipProps = {
  content: string;
  children: ReactElement<{ 'aria-describedby'?: string }>;
  side?: 'top' | 'bottom' | 'left' | 'right';
};

export function Tooltip({ content, children, side = 'top' }: TooltipProps) {
  const tooltipId = `gandeo-tooltip-${useId().replaceAll(':', '')}`;
  const describedBy = [children.props['aria-describedby'], tooltipId].filter(Boolean).join(' ');
  const trigger = cloneElement(children, { 'aria-describedby': describedBy });
  const position = side === 'bottom'
    ? 'top-full left-1/2 mt-2 -translate-x-1/2'
    : side === 'left'
      ? 'right-full top-1/2 mr-2 -translate-y-1/2'
      : side === 'right'
        ? 'left-full top-1/2 ml-2 -translate-y-1/2'
        : 'bottom-full left-1/2 mb-2 -translate-x-1/2';

  return (
    <span className="group relative inline-flex max-w-full">
      {trigger}
      <span id={tooltipId} role="tooltip" className={`pointer-events-none absolute ${position} z-50 w-max max-w-60 rounded-lg bg-[#102017] px-2.5 py-1.5 text-center text-[11px] font-semibold leading-4 text-white opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100`}>
        {content}
      </span>
    </span>
  );
}
