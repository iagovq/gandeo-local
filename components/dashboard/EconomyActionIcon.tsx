import type { ReactNode } from 'react';

export function EconomyActionIcon({ children, large = false, inverse = false }: { children: ReactNode; large?: boolean; inverse?: boolean }) {
  return (
    <span className={large && inverse
      ? 'grid h-14 w-14 place-items-center rounded-2xl bg-primary-foreground/15 text-primary-foreground ring-1 ring-inset ring-primary-foreground/10 transition duration-200 group-hover/action-card:scale-105 group-hover/action-card:bg-primary-foreground/25'
      : large
        ? 'grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/10 transition duration-200 group-hover/action-card:scale-105 group-hover/action-card:bg-primary group-hover/action-card:text-primary-foreground'
        : 'flex h-10 w-10 items-center justify-center rounded-xl bg-background text-primary ring-1 ring-border'}>
      {children}
    </span>
  );
}
