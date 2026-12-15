import { resolveCuadernoTaskAction } from '@/app/dashboard/actions';
import type { CuadernoEntry } from '@/lib/domain/cuaderno/cuaderno-entries';
import type { Locale } from '@/lib/i18n/config';
import type { PastureLabels } from '@/components/dashboard/PastureFormFields';

export function CuadernoTaskList({ entries, labels, locale, canEdit, source, resolveAction = resolveCuadernoTaskAction }: { entries: CuadernoEntry[]; labels: PastureLabels; locale: Locale; canEdit: boolean; source: 'field_task'; resolveAction?: typeof resolveCuadernoTaskAction }) {
  const tasks = entries.filter((entry) => entry.source === source && entry.entityId);
  if (tasks.length === 0) return null;

  return (
    <section className="mb-6 overflow-hidden rounded-[1.75rem] border border-border bg-card shadow-sm" aria-labelledby="cuaderno-tasks-title">
      <div className="p-5 md:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="cuaderno-tasks-title" className="text-sm font-bold text-foreground">{labels.operationsTasksTitle}</h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{labels.operationsTasksText}</p>
          </div>
          <span className="shrink-0 rounded-full bg-danger-muted px-2.5 py-1 text-xs font-bold text-danger">{tasks.length}</span>
        </div>
        <div className="mt-4 grid gap-2 md:grid-cols-2">
          {tasks.slice(0, 6).map((task) => (
            <form key={task.id} action={resolveAction} className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-danger/20 bg-danger-muted/20 p-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="farmId" value={task.farmId} />
              <input type="hidden" name="alertId" value={task.entityId ?? ''} />
              <span className="min-w-0"><strong className="block truncate text-xs font-bold text-foreground">{task.title}</strong><span className="mt-1 block truncate text-xs text-muted-foreground">{task.description}</span></span>
              {canEdit ? <button type="submit" className="shrink-0 rounded-full bg-primary px-3 py-2 text-xs font-bold text-primary-foreground transition hover:bg-primary/90">{labels.resolveTask}</button> : null}
            </form>
          ))}
        </div>
      </div>
    </section>
  );
}
