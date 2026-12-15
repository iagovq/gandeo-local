'use client';

import Link from 'next/link';

import type { CuadernoEntry } from '@/lib/domain/cuaderno/cuaderno-entries';
import type { Locale } from '@/lib/i18n/config';

type CuadernoEntryListProps = {
  entries: CuadernoEntry[];
  locale: Locale;
  limit?: number;
  emptyMessage: string;
  compact?: boolean;
};

export function CuadernoEntryList({ entries, locale, limit, emptyMessage, compact = false }: CuadernoEntryListProps) {
  const visibleEntries = limit == null ? entries : entries.slice(0, limit);

  if (visibleEntries.length === 0) {
    return <p data-cuaderno-entry-list className="rounded-2xl border border-dashed border-border bg-background p-4 text-sm leading-6 text-muted-foreground">{emptyMessage}</p>;
  }

  return (
    <div data-cuaderno-entry-list className={compact ? 'space-y-2' : 'grid min-w-0 gap-2 sm:grid-cols-2'}>
      {visibleEntries.map((entry) => <CuadernoEntryItem key={`${entry.source}-${entry.id}`} entry={entry} locale={locale} compact={compact} />)}
    </div>
  );
}

function CuadernoEntryItem({ entry, locale, compact }: { entry: CuadernoEntry; locale: Locale; compact: boolean }) {
  const itemClassName = compact ? 'rounded-xl p-2.5' : 'rounded-2xl p-3';
  const content = (
    <>
      <span className={`grid shrink-0 place-items-center rounded-xl bg-primary/10 text-base ${compact ? 'size-8' : 'size-9'}`} aria-hidden="true">{entry.icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-start justify-between gap-3">
          <strong className="min-w-0 truncate text-xs font-bold text-foreground">{entry.title}</strong>
          <time className="shrink-0 text-[10px] font-medium text-muted-foreground" dateTime={entry.occurredAt}>{formatDate(entry.occurredAt, locale)}</time>
        </span>
        <span className="mt-1 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <span className="truncate">{entry.description}</span>
          {entry.evidenceCount ? <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">{entry.evidenceCount} 📎</span> : null}
        </span>
      </span>
    </>
  );
  const evidenceLinks = entry.evidenceAssets?.length ? (
      <div className={`mt-2 flex min-w-0 flex-wrap gap-2 ${compact ? 'pl-11' : 'pl-12'}`}>
      {entry.evidenceAssets.map((asset) => (
        <a key={asset.id} href={`/api/evidence/${encodeURIComponent(asset.id)}`} target="_blank" rel="noreferrer" className="max-w-full truncate rounded-full border border-primary/20 bg-primary/5 px-2.5 py-1 text-[10px] font-bold text-primary hover:bg-primary/10">
          📎 {asset.originalFilename}
        </a>
      ))}
    </div>
  ) : null;

  if (entry.href) {
    return (
      <div className={`min-w-0 border border-border bg-background ${itemClassName} transition hover:border-primary/50`}>
        <Link href={entry.href} className="group flex min-w-0 items-center gap-3" aria-label={`${entry.title}: ${entry.description}`}>
          {content}
          <span className="text-xs text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true">↗</span>
        </Link>
        {evidenceLinks}
      </div>
    );
  }

  return <article className={`min-w-0 border border-border bg-background ${itemClassName}`}>{content}{evidenceLinks}</article>;
}

function formatDate(value: string, locale: Locale) {
  const date = value.includes('T') || value.includes('Z') ? new Date(value) : new Date(`${value}T00:00:00`);
  return new Intl.DateTimeFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', { dateStyle: 'medium' }).format(date);
}
