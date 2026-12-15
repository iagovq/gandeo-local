import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowLeft, BarChart3, CheckCircle2, CircleAlert, Coins, FileText, Plus, Save, Trash2 } from 'lucide-react';

import {
  createProductionCostEntryAction,
  deleteProductionCostEntryAction,
  saveProductionCostProfileAction,
} from '@/app/dashboard/actions';
import type { ProductionCostSnapshot } from '@/lib/domain/production-costs/production-costs.types';
import type { Locale } from '@/lib/i18n/config';
import { localizePath } from '@/lib/i18n/navigation';
import type { Messages } from '@/lib/i18n/request';
import { SearchableSelect } from '@/components/ui/SearchableSelect';

type ProductionCostsLabels = Messages['dashboard']['productionCosts'];

type ProductionCostsPanelProps = {
  locale: Locale;
  farmId: string;
  farmName: string;
  year: number;
  snapshot: ProductionCostSnapshot;
  comparison: Array<{
    farmId: string;
    farmName: string;
    totalCostCents: number;
    costPerAnimalCents: number | null;
    costPerLiveKgCents: number | null;
    costPerCarcassKgCents: number | null;
    minimumLivePriceCents: number | null;
    quality: 'confirmed' | 'estimated' | 'incomplete';
  }>;
  labels: ProductionCostsLabels;
  canEdit: boolean;
  message?: string;
  error?: string;
};

function formatEurCents(value: number | null, locale: Locale) {
  if (value === null) return '—';
  return new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 2,
  }).format(value / 100);
}

function qualityTone(quality: 'confirmed' | 'estimated' | 'incomplete') {
  if (quality === 'confirmed') return 'border-primary/30 bg-primary/10 text-primary';
  if (quality === 'estimated') return 'border-warning/30 bg-warning-muted text-warning';
  return 'border-border bg-muted text-muted-foreground';
}

function QualityBadge({ quality, labels }: { quality: 'confirmed' | 'estimated' | 'incomplete'; labels: ProductionCostsLabels }) {
  const Icon = quality === 'confirmed' ? CheckCircle2 : CircleAlert;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${qualityTone(quality)}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {labels.quality[quality]}
    </span>
  );
}

function Field({ label, name, defaultValue, type = 'number', step, min = '0' }: { label: string; name: string; defaultValue: string | number | null | undefined; type?: string; step?: string; min?: string }) {
  return (
    <label className="grid gap-2 text-sm font-semibold text-foreground">
      <span>{label}</span>
      <input
        name={name}
        type={type}
        defaultValue={defaultValue ?? ''}
        min={min}
        step={step}
        className="gandeo-input w-full rounded-2xl border border-border bg-background px-4 py-3 text-sm font-medium text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
      />
    </label>
  );
}

export function ProductionCostsPanel({
  locale,
  farmId,
  farmName,
  year,
  snapshot,
  comparison,
  labels,
  canEdit,
  message,
  error,
}: ProductionCostsPanelProps) {
  const categoryTotals = new Map<string, number>();
  for (const automatic of snapshot.automaticCosts) {
    categoryTotals.set(automatic.category, (categoryTotals.get(automatic.category) ?? 0) + automatic.amountCents);
  }
  for (const entry of snapshot.entries) {
    categoryTotals.set(entry.category, (categoryTotals.get(entry.category) ?? 0) + entry.amountCents);
  }

  return (
    <div className="gandeo-copy-safe space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <Link href={`${localizePath(locale, '/dashboard/economy')}?farm=${encodeURIComponent(farmId)}`} className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground transition hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {labels.backToEconomy}
        </Link>
        <form method="get" action={localizePath(locale, '/dashboard/economy/production-costs')} className="flex items-center gap-2">
          <input type="hidden" name="farm" value={farmId} />
          <label htmlFor="production-cost-year" className="sr-only">{labels.year}</label>
          <SearchableSelect id="production-cost-year" name="year" defaultValue={year} className="rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground outline-none focus:border-primary" menuPlacement="auto" preserveRoundedCorners>
            {Array.from({ length: 8 }, (_, index) => year - 4 + index).map((optionYear) => <option key={optionYear} value={optionYear}>{optionYear}</option>)}
          </SearchableSelect>
          <button type="submit" className="rounded-full border border-border px-3 py-2 text-xs font-bold text-foreground transition hover:border-primary hover:text-primary">{labels.go}</button>
        </form>
      </div>

      {message ? <p role="status" className="rounded-2xl border border-primary/30 bg-success-muted px-4 py-3 text-sm font-semibold text-primary">{labels.messages[message as keyof typeof labels.messages] ?? labels.messages.saved}</p> : null}
      {error ? <p role="alert" className="rounded-2xl border border-danger/30 bg-danger-muted px-4 py-3 text-sm font-semibold text-danger">{labels.errors[error as keyof typeof labels.errors] ?? labels.errors.generic}</p> : null}

      <section className="gandeo-surface overflow-hidden rounded-[2rem] border border-border bg-card shadow-sm">
        <div className="border-b border-border p-6 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="flex items-start gap-4">
              <div className="rounded-2xl bg-primary/10 p-3 text-primary"><Coins className="h-7 w-7" aria-hidden="true" /></div>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">{labels.eyebrow}</p>
                <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground md:text-4xl">{labels.title}</h1>
                <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">{labels.description.replace('{farm}', farmName).replace('{year}', String(year))}</p>
              </div>
            </div>
            <QualityBadge quality={snapshot.metrics.quality} labels={labels} />
          </div>
        </div>

        <div className="grid gap-px border-b border-border bg-border sm:grid-cols-2 xl:grid-cols-4">
          <Metric label={labels.metrics.totalCost} value={formatEurCents(snapshot.metrics.totalCostCents, locale)} icon={<Coins className="h-4 w-4" aria-hidden="true" />} />
          <Metric label={labels.metrics.costPerAnimal} value={formatEurCents(snapshot.metrics.costPerAnimalCents, locale)} icon={<BarChart3 className="h-4 w-4" aria-hidden="true" />} />
          <Metric label={labels.metrics.costPerLot} value={formatEurCents(snapshot.metrics.costPerLotCents, locale)} icon={<BarChart3 className="h-4 w-4" aria-hidden="true" />} />
          <Metric label={labels.metrics.costPerLiveKg} value={formatEurCents(snapshot.metrics.costPerLiveKgCents, locale)} icon={<span className="text-xs font-bold">€/kg</span>} />
          <Metric label={labels.metrics.costPerCarcassKg} value={formatEurCents(snapshot.metrics.costPerCarcassKgCents, locale)} icon={<span className="text-xs font-bold">€/kg</span>} />
          <Metric label={labels.metrics.minimumLivePrice} value={formatEurCents(snapshot.metrics.minimumLivePriceCents, locale)} icon={<span className="text-xs font-bold">€/kg</span>} />
          <Metric label={labels.metrics.minimumCarcassPrice} value={formatEurCents(snapshot.metrics.minimumCarcassPriceCents, locale)} icon={<span className="text-xs font-bold">€/kg</span>} />
        </div>
      </section>

      <section className="gandeo-surface rounded-[2rem] border border-border bg-card p-6 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">{labels.annualReport.eyebrow}</p>
            <h2 className="mt-2 text-xl font-bold text-foreground">{labels.annualReport.title.replace('{year}', String(year))}</h2>
            <p className="mt-2 max-w-3xl text-sm text-muted-foreground">{labels.annualReport.description}</p>
          </div>
          <QualityBadge quality={snapshot.metrics.quality} labels={labels} />
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <ReportValue label={labels.annualReport.period} value={String(year)} />
          <ReportValue label={labels.annualReport.basis} value={labels.annualReport.basisValue} />
          <ReportValue label={labels.annualReport.quality} value={labels.quality[snapshot.metrics.quality]} />
          <ReportValue label={labels.annualReport.totalCost} value={formatEurCents(snapshot.metrics.totalCostCents, locale)} strong />
          <ReportValue label={labels.annualReport.costPerAnimal} value={formatEurCents(snapshot.metrics.costPerAnimalCents, locale)} />
          <ReportValue label={labels.annualReport.costPerLot} value={formatEurCents(snapshot.metrics.costPerLotCents, locale)} />
          <ReportValue label={labels.annualReport.costPerLiveKg} value={formatEurCents(snapshot.metrics.costPerLiveKgCents, locale)} />
          <ReportValue label={labels.annualReport.costPerCarcassKg} value={formatEurCents(snapshot.metrics.costPerCarcassKgCents, locale)} />
          <ReportValue label={labels.annualReport.minimumLivePrice} value={formatEurCents(snapshot.metrics.minimumLivePriceCents, locale)} />
          <ReportValue label={labels.annualReport.minimumCarcassPrice} value={formatEurCents(snapshot.metrics.minimumCarcassPriceCents, locale)} />
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="gandeo-surface rounded-[2rem] border border-border bg-card p-6 md:p-8">
          <div className="flex items-start justify-between gap-3">
            <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">{labels.profile.eyebrow}</p><h2 className="mt-2 text-xl font-bold text-foreground">{labels.profile.title}</h2><p className="mt-2 text-sm text-muted-foreground">{labels.profile.description}</p></div>
            <FileText className="h-5 w-5 text-primary" aria-hidden="true" />
          </div>
          <form action={saveProductionCostProfileAction} className="mt-6 space-y-5">
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="farmId" value={farmId} /><input type="hidden" name="periodYear" value={year} />
            <fieldset disabled={!canEdit} className="grid gap-4 sm:grid-cols-2">
              <Field label={labels.profile.ownerCount} name="ownerCount" defaultValue={snapshot.profile?.ownerCount} step="1" />
              <Field label={labels.profile.workerCount} name="workerCount" defaultValue={snapshot.profile?.workerCount} step="1" />
              <Field label={labels.profile.area} name="usableAgriculturalAreaHa" defaultValue={snapshot.profile?.usableAgriculturalAreaHa} step="0.01" />
              <Field label={labels.profile.investments} name="investmentAmount" defaultValue={snapshot.profile?.investmentAmountCents == null ? null : snapshot.profile.investmentAmountCents / 100} step="0.01" />
              <Field label={labels.profile.productionAnimals} name="productionAnimals" defaultValue={snapshot.profile?.productionAnimals} step="1" />
              <Field label={labels.profile.productionLots} name="productionLots" defaultValue={snapshot.profile?.productionLots} step="1" />
              <Field label={labels.profile.liveWeight} name="liveWeightKg" defaultValue={snapshot.profile?.liveWeightKg} step="0.01" />
              <Field label={labels.profile.carcassWeight} name="carcassWeightKg" defaultValue={snapshot.profile?.carcassWeightKg} step="0.01" />
              <label className="grid gap-2 text-sm font-semibold text-foreground sm:col-span-2"><span>{labels.profile.quality}</span><SearchableSelect name="inputQuality" defaultValue={snapshot.profile?.inputQuality ?? 'incomplete'} className="gandeo-input w-full rounded-2xl border border-border bg-background px-4 py-3 text-sm font-medium text-foreground outline-none focus:border-primary" menuPlacement="auto" preserveRoundedCorners><option value="confirmed">{labels.quality.confirmed}</option><option value="estimated">{labels.quality.estimated}</option><option value="incomplete">{labels.quality.incomplete}</option></SearchableSelect></label>
              <label className="grid gap-2 text-sm font-semibold text-foreground sm:col-span-2"><span>{labels.profile.notes}</span><textarea name="notes" defaultValue={snapshot.profile?.notes ?? ''} rows={3} className="gandeo-input w-full resize-y rounded-2xl border border-border bg-background px-4 py-3 text-sm font-medium text-foreground outline-none focus:border-primary" /></label>
            </fieldset>
            {canEdit ? <button type="submit" className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/20"><Save className="h-4 w-4" aria-hidden="true" />{labels.profile.save}</button> : <p className="text-sm text-muted-foreground">{labels.readOnly}</p>}
          </form>
        </div>

        <div className="gandeo-surface rounded-[2rem] border border-border bg-card p-6 md:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">{labels.categories.eyebrow}</p>
          <h2 className="mt-2 text-xl font-bold text-foreground">{labels.categories.title}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{labels.categories.description}</p>
          <div className="mt-6 space-y-3">
            {(Object.keys(labels.categoryLabels) as Array<keyof typeof labels.categoryLabels>).map((category) => (
              <div key={category} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-background/40 px-4 py-3 text-sm">
                <span className="font-semibold text-foreground">{labels.categoryLabels[category]}</span>
                <span className="font-bold tabular-nums text-foreground">{formatEurCents(categoryTotals.get(category) ?? 0, locale)}</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs leading-5 text-muted-foreground">{labels.categories.automaticNote}</p>
        </div>
      </section>

      <section className="gandeo-surface rounded-[2rem] border border-border bg-card p-6 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">{labels.entries.eyebrow}</p><h2 className="mt-2 text-xl font-bold text-foreground">{labels.entries.title}</h2><p className="mt-2 text-sm text-muted-foreground">{labels.entries.description}</p></div><span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{snapshot.entries.length}</span></div>
        {canEdit ? <form action={createProductionCostEntryAction} className="mt-6 grid gap-4 rounded-3xl border border-border bg-background/40 p-4 md:grid-cols-2 md:p-5"><input type="hidden" name="locale" value={locale} /><input type="hidden" name="farmId" value={farmId} /><input type="hidden" name="periodYear" value={year} /><label className="grid gap-2 text-sm font-semibold"><span>{labels.entries.category}</span><SearchableSelect name="category" defaultValue="feed" className="gandeo-input rounded-2xl border border-border bg-background px-4 py-3 font-medium outline-none focus:border-primary" menuPlacement="auto" preserveRoundedCorners>{(Object.keys(labels.categoryLabels) as Array<keyof typeof labels.categoryLabels>).map((category) => <option key={category} value={category}>{labels.categoryLabels[category]}</option>)}</SearchableSelect></label><Field label={labels.entries.amount} name="amount" defaultValue="" step="0.01" /><label className="grid gap-2 text-sm font-semibold md:col-span-2"><span>{labels.entries.descriptionLabel}</span><input name="description" required maxLength={180} className="gandeo-input rounded-2xl border border-border bg-background px-4 py-3 font-medium outline-none focus:border-primary" /></label><label className="grid gap-2 text-sm font-semibold"><span>{labels.entries.date}</span><input name="entryDate" type="date" className="gandeo-input rounded-2xl border border-border bg-background px-4 py-3 font-medium outline-none focus:border-primary" /></label><label className="grid gap-2 text-sm font-semibold"><span>{labels.entries.quality}</span><SearchableSelect name="dataQuality" defaultValue="estimated" className="gandeo-input rounded-2xl border border-border bg-background px-4 py-3 font-medium outline-none focus:border-primary" menuPlacement="auto" preserveRoundedCorners><option value="confirmed">{labels.quality.confirmed}</option><option value="estimated">{labels.quality.estimated}</option><option value="incomplete">{labels.quality.incomplete}</option></SearchableSelect></label><label className="grid gap-2 text-sm font-semibold md:col-span-2"><span>{labels.entries.notes}</span><textarea name="notes" rows={2} className="gandeo-input rounded-2xl border border-border bg-background px-4 py-3 font-medium outline-none focus:border-primary" /></label><div className="md:col-span-2"><button type="submit" className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground transition hover:-translate-y-0.5"><Plus className="h-4 w-4" aria-hidden="true" />{labels.entries.add}</button></div></form> : null}
        <div className="mt-6 space-y-3">{snapshot.entries.length === 0 ? <p className="rounded-2xl border border-dashed border-border px-4 py-5 text-sm text-muted-foreground">{labels.entries.empty}</p> : snapshot.entries.map((entry) => <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-background/30 px-4 py-4"><div className="min-w-0"><p className="font-semibold text-foreground">{entry.description}</p><p className="mt-1 text-xs text-muted-foreground">{labels.categoryLabels[entry.category]}{entry.entryDate ? ` · ${entry.entryDate}` : ''}</p></div><div className="flex items-center gap-3"><QualityBadge quality={entry.dataQuality} labels={labels} /><span className="font-bold tabular-nums text-foreground">{formatEurCents(entry.amountCents, locale)}</span>{canEdit ? <form action={deleteProductionCostEntryAction}><input type="hidden" name="locale" value={locale} /><input type="hidden" name="farmId" value={farmId} /><input type="hidden" name="periodYear" value={year} /><input type="hidden" name="entryId" value={entry.id} /><button type="submit" aria-label={labels.entries.delete} title={labels.entries.delete} className="rounded-full border border-danger/30 p-2 text-danger transition hover:bg-danger-muted"><Trash2 className="h-4 w-4" aria-hidden="true" /></button></form> : null}</div></div>)}</div>
      </section>

      {comparison.length > 1 ? <section className="gandeo-surface rounded-[2rem] border border-border bg-card p-6 md:p-8"><div className="flex items-start gap-3"><div className="rounded-2xl bg-primary/10 p-3 text-primary"><BarChart3 className="h-5 w-5" aria-hidden="true" /></div><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">{labels.comparison.eyebrow}</p><h2 className="mt-2 text-xl font-bold text-foreground">{labels.comparison.title}</h2><p className="mt-2 text-sm text-muted-foreground">{labels.comparison.description}</p></div></div><div className="mt-6 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead><tr className="border-b border-border text-xs uppercase tracking-[0.12em] text-muted-foreground"><th className="px-3 py-3">{labels.comparison.farm}</th><th className="px-3 py-3">{labels.metrics.totalCost}</th><th className="px-3 py-3">{labels.metrics.costPerAnimal}</th><th className="px-3 py-3">{labels.metrics.costPerLiveKg}</th><th className="px-3 py-3">{labels.comparison.quality}</th></tr></thead><tbody>{comparison.map((line) => <tr key={line.farmId} className="border-b border-border/70 last:border-0"><td className="px-3 py-4 font-semibold text-foreground">{line.farmName}{line.farmId === farmId ? <span className="ml-2 text-xs text-primary">{labels.comparison.current}</span> : null}</td><td className="px-3 py-4 tabular-nums">{formatEurCents(line.totalCostCents, locale)}</td><td className="px-3 py-4 tabular-nums">{formatEurCents(line.costPerAnimalCents, locale)}</td><td className="px-3 py-4 tabular-nums">{formatEurCents(line.costPerLiveKgCents, locale)}</td><td className="px-3 py-4"><QualityBadge quality={line.quality} labels={labels} /></td></tr>)}</tbody></table></div></section> : null}
    </div>
  );
}

function Metric({ label, value, icon }: { label: string; value: string; icon: ReactNode }) {
  return <div className="bg-background/40 px-5 py-5"><div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground"><span className="text-primary">{icon}</span>{label}</div><p className="mt-3 text-2xl font-bold tabular-nums tracking-tight text-foreground">{value}</p></div>;
}

function ReportValue({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <div className="rounded-2xl border border-border bg-background/40 px-4 py-4"><p className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">{label}</p><p className={`mt-2 break-words ${strong ? 'text-xl' : 'text-sm'} font-bold tabular-nums text-foreground`}>{value}</p></div>;
}
