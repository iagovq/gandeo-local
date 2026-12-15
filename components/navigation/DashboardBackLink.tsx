'use client';

import Link, { useLinkStatus } from 'next/link';
import { ArrowLeft, LoaderCircle } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';

type DashboardBackLinkProps = {
  href: string;
  label: string;
  variant?: 'page' | 'header';
};

function DashboardBackLinkContent({ label, variant }: Pick<DashboardBackLinkProps, 'label' | 'variant'>) {
  const { pending } = useLinkStatus();
  const reduceMotion = useReducedMotion();
  const isHeader = variant === 'header';

  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <motion.span
        aria-hidden="true"
        className="grid h-5 w-5 shrink-0 place-items-center"
        animate={reduceMotion ? { x: 0, scale: 1 } : pending ? { x: [0, -2, 0], scale: [1, 0.9, 1] } : { x: 0, scale: 1 }}
        transition={{ duration: pending ? 0.65 : 0.2, ease: 'easeOut' }}
      >
        {pending ? (
          <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" />
        ) : (
          <ArrowLeft className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
        )}
      </motion.span>
      <span className={isHeader ? 'hidden truncate md:inline' : 'truncate'}>{label}</span>
    </span>
  );
}

export function DashboardBackLink({ href, label, variant = 'page' }: DashboardBackLinkProps) {
  const isHeader = variant === 'header';

  return (
    <Link
      href={href}
      prefetch
      aria-label={label}
      title={label}
      data-nav-back-link
      data-action-feedback
      data-action-feedback-label={label}
      className={isHeader
        ? 'gandeo-dashboard-back-link gandeo-touch-target group inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-border/80 bg-card/75 px-2.5 text-sm font-bold text-primary shadow-sm transition-[background-color,border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/45 hover:bg-primary/10 hover:shadow-md active:translate-y-0 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transform-none motion-reduce:transition-none md:min-w-0 md:px-3.5'
        : 'gandeo-touch-target group inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-background/70 px-4 py-2 text-sm font-bold text-primary transition-[background-color,border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:bg-muted hover:shadow-sm active:translate-y-0 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transform-none motion-reduce:transition-none'}
    >
      <DashboardBackLinkContent label={label} variant={variant} />
    </Link>
  );
}
