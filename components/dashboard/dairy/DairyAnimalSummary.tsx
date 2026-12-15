import type { DairyAnimalSnapshot } from '@/lib/domain/dairy-core/dairy-core.types';
import type { Messages } from '@/lib/i18n/request';

export function DairyAnimalSummary({ data, labels }: { data: DairyAnimalSnapshot; labels: Messages['dashboard']['dairy']['animal'] }) {
  return (
    <section className="min-w-0 rounded-2xl border border-primary/20 bg-primary/5 p-4" data-testid="dairy-animal-summary">
      <h3 className="font-bold text-foreground">{labels.title}</h3>
      <dl className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">{labels.activeLactation}</dt><dd className="mt-1 break-words font-semibold">{data.activeLactation ? `#${data.activeLactation.lactationNumber} · ${data.activeLactation.startDate}` : labels.noLactation}</dd></div>
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">{labels.production30Days}</dt><dd className="mt-1 break-words font-semibold">{data.productionLiters30Days.toLocaleString()} l</dd></div>
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">{labels.activeExclusions}</dt><dd className="mt-1 break-words font-semibold">{data.activeExclusions}</dd></div>
      </dl>
    </section>
  );
}
