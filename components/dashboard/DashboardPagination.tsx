import type { ReactNode } from 'react';

export type DashboardPaginationLabels = {
  previous: string;
  next: string;
  pageOf: string;
};

export function DashboardPagination({
  page,
  totalPages,
  onPageChange,
  labels,
  summary,
  pageSizeControl,
  hideWhenSinglePage = true,
  className = '',
}: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  labels: DashboardPaginationLabels;
  summary?: ReactNode;
  pageSizeControl?: ReactNode;
  hideWhenSinglePage?: boolean;
  className?: string;
}) {
  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);

  if (hideWhenSinglePage && safeTotalPages <= 1) {
    return null;
  }

  const pageLabel = labels.pageOf
    .replace('{page}', String(safePage))
    .replace('{totalPages}', String(safeTotalPages));

  return (
    <nav
      data-dashboard-pagination
      aria-label={pageLabel}
      className={`flex flex-col gap-3 pt-4 text-xs text-muted-foreground sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-2 ${className}`.trim()}
    >
      <div className="flex w-full min-w-0 flex-col items-start gap-2 sm:contents">
        {pageSizeControl}
        {summary ? <span className="w-full min-w-0 text-muted-foreground/80 sm:w-auto sm:flex-1">{summary}</span> : null}
      </div>
      <div className="flex w-full min-w-0 items-center justify-between gap-2 sm:contents">
        <span aria-live="polite" className="shrink-0 text-center font-medium text-foreground">
          {pageLabel}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            disabled={safePage <= 1}
            className="gandeo-touch-target inline-flex min-h-11 w-fit items-center justify-center whitespace-nowrap rounded-full border border-border bg-background px-3 font-semibold text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40 sm:px-4"
          >
            {labels.previous}
          </button>
          <button
            type="button"
            onClick={() => onPageChange(Math.min(safeTotalPages, safePage + 1))}
            disabled={safePage >= safeTotalPages}
            className="gandeo-touch-target inline-flex min-h-11 w-fit items-center justify-center whitespace-nowrap rounded-full border border-border bg-background px-3 font-semibold text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40 sm:px-4"
          >
            {labels.next}
          </button>
        </div>
      </div>
    </nav>
  );
}
