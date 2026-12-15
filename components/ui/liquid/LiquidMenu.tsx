'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

export type LiquidMenuAction = {
  id: string;
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
};

type LiquidMenuProps = {
  label: string;
  children: ReactNode;
  actions: LiquidMenuAction[];
  className?: string;
};

const radialPositions = [
  { x: -58, y: -18 },
  { x: 0, y: -68 },
  { x: 58, y: -18 },
  { x: 0, y: 52 },
];

export function LiquidMenu({
  label,
  children,
  actions,
  className = '',
}: LiquidMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  function selectAction(action: LiquidMenuAction) {
    if (action.disabled) return;
    action.onSelect();
    setIsOpen(false);
  }

  return (
    <div ref={containerRef} className={`liquid-menu ${className}`.trim()} data-liquid-menu>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={isOpen}
        aria-controls={menuId}
        onClick={() => setIsOpen((current) => !current)}
        className="liquid-menu-trigger"
      >
        {children}
      </button>
      <AnimatePresence>
        {isOpen ? (
          <div id={menuId} role="menu" aria-label={label} className="liquid-menu-actions">
            {actions.slice(0, 4).map((action, index) => {
              const position = radialPositions[index] ?? radialPositions[0];
              return (
                <motion.button
                  key={action.id}
                  type="button"
                  role="menuitem"
                  aria-label={action.label}
                  disabled={action.disabled}
                  onClick={() => selectAction(action)}
                  className="liquid-menu-action"
                  initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.55, x: 0, y: 0 }}
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : { opacity: 1, scale: 1, x: position.x, y: position.y }
                  }
                  exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.55, x: 0, y: 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 22, delay: prefersReducedMotion ? 0 : index * 0.035 }}
                >
                  {action.icon}
                  <span className="sr-only">{action.label}</span>
                </motion.button>
              );
            })}
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
