'use client';

import { BadgeCheck, CircleAlert, CircleDollarSign, ExternalLink, Wheat } from 'lucide-react';

import { confirmAnimalMarketProfileAction, updateFeedMarketMappingAction, updateMarketSettingsAction } from '@/app/[locale]/dashboard/economy/market-actions';
import { useFarmAccess } from '@/components/dashboard/FarmAccessContext';
import { LiquidPill, LiquidSurface } from '@/components/ui/liquid';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { MarketHistoryChart } from '@/components/dashboard/MarketHistoryChart';
import { ActionSubmitButton } from '@/components/ui/ActionSubmitButton';
import type { FarmMarketValuation } from '@/lib/domain/market-valuation/market-valuation.types';
import type { Locale } from '@/lib/i18n/config';

export type MarketValuationLabels = {
  eyebrow: string; title: string; description: string; source: string; updated: string; indicative: string;
  totalValue: string; valueRange: string; potentialMargin: string; valuedAnimals: string; pending: string;
  prices: string; animals: string; animal: string; weight: string; category: string; estimatedValue: string; confidence: string;
  high: string; medium: string; low: string; unavailable: string; provisional: string; confirmed: string; configure: string;
  save: string; classification: string; yield: string; defaultSettings: string; defaultYield: string; rubiaYield: string;
  feed: string; feedDescription: string; stock: string; marketPrice: string; stockValue: string; mapping: string; noMapping: string;
  noAnimals: string; noFeed: string; noQuote: string; marketStale: string; exactDate: string;
  history: {
    observations: string; previousComparison: string; monthsLong: string[]; monthsShort: string[];
    units: Record<'eur_per_carcass_kg' | 'eur_per_head' | 'eur_per_tonne', string>;
  };
  productLabels: {
    carcass: Record<'maleU' | 'femaleU' | 'maleR' | 'femaleR', string>;
    feed: Record<'trigo' | 'cebada' | 'maiz' | 'alpacasDePaja' | 'tortaDeSoja' | 'tortaDeGirasol' | 'colza', string>;
  };
  stages: Record<string, string>;
};

const feedProductLabelKeys = {
  trigo: 'trigo',
  cebada: 'cebada',
  maiz: 'maiz',
  'alpacas-de-paja': 'alpacasDePaja',
  'torta-de-soja': 'tortaDeSoja',
  'torta-de-girasol': 'tortaDeGirasol',
  colza: 'colza',
} as const;

function localizedMarketLabel(key: string, fallback: string, labels: MarketValuationLabels) {
  const carcassKey = {
    'carcass|bovino|male|U': 'maleU',
    'carcass|bovino|female|U': 'femaleU',
    'carcass|bovino|male|R': 'maleR',
    'carcass|bovino|female|R': 'femaleR',
  }[key] as keyof MarketValuationLabels['productLabels']['carcass'] | undefined;
  if (carcassKey) return labels.productLabels.carcass[carcassKey];

  const productKey = (key.includes('|') ? key.split('|')[1] : key) as keyof typeof feedProductLabelKeys;
  const feedKey = feedProductLabelKeys[productKey];
  return feedKey ? labels.productLabels.feed[feedKey] : fallback;
}

function money(value: number | null, locale: Locale) {
  return value == null ? '—' : new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value);
}

function number(value: number, locale: Locale, digits = 0) {
  return new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', { maximumFractionDigits: digits }).format(value);
}

function confidenceClass(confidence: string) {
  if (confidence === 'high') return 'border-primary/30 bg-primary/10 text-primary';
  if (confidence === 'medium') return 'border-warning/30 bg-warning-muted text-warning';
  return 'border-danger/25 bg-danger-muted text-danger';
}

export function AnimalProfileForm({ valuation, animalId, stage, classification, yieldPercent, locale, labels }: { valuation: FarmMarketValuation; animalId: string; stage: string; classification: string | null; yieldPercent: number | null; locale: Locale; labels: MarketValuationLabels }) {
  return (
    <form action={confirmAnimalMarketProfileAction} className="mt-3 grid min-w-0 gap-2 rounded-xl border border-border bg-background p-3" data-action-feedback="managed">
      <input type="hidden" name="farmId" value={valuation.farmId} /><input type="hidden" name="animalId" value={animalId} /><input type="hidden" name="locale" value={locale} />
      <label className="min-w-0 text-xs font-medium text-muted-foreground">{labels.category}<SearchableSelect name="stage" defaultValue={stage} className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-2 text-sm text-foreground"><option value="rearing_lactating">{labels.stages.rearing_lactating}</option><option value="rearing_weaned">{labels.stages.rearing_weaned}</option><option value="carcass">{labels.stages.carcass}</option><option value="unclassified">{labels.stages.unclassified}</option></SearchableSelect></label>
      <label className="min-w-0 text-xs font-medium text-muted-foreground">{labels.classification}<SearchableSelect name="classification" defaultValue={classification ?? valuation.settings.defaultClassification} className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-2 text-sm text-foreground"><option value="R">R</option><option value="U">U</option></SearchableSelect></label>
      <label className="min-w-0 text-xs font-medium text-muted-foreground">{labels.yield}<input name="yieldPercent" type="number" min="40" max="70" step="0.5" defaultValue={yieldPercent ?? valuation.settings.defaultYieldPercent} className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-2 text-sm text-foreground" /></label>
      <ActionSubmitButton className="min-h-11 self-end rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground" pendingLabel={labels.save}>{labels.save}</ActionSubmitButton>
    </form>
  );
}

export function MarketValuationPanel({ valuation, locale, labels, showAnimalTable = true }: { valuation: FarmMarketValuation; locale: Locale; labels: MarketValuationLabels; showAnimalTable?: boolean }) {
  const { canEditFarmData } = useFarmAccess();
  const confidenceLabel = (value: string) => labels[value as keyof MarketValuationLabels] as string ?? value;
  return (
    <section id="valor-mercado" className="mt-8 min-w-0 scroll-mt-24 space-y-5">
      <LiquidSurface className="rounded-3xl border border-primary/20 bg-card p-4 shadow-sm md:p-6" tone="accent" interactive>
        <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0"><p className="text-sm font-semibold text-primary">{labels.eyebrow}</p><h2 className="mt-1 text-2xl font-bold tracking-tight text-foreground">{labels.title}</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{labels.description}</p></div>
          <a href={valuation.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-full border border-border px-4 text-sm font-medium text-foreground hover:bg-muted">{labels.source}: {valuation.sourceName}<ExternalLink className="h-4 w-4" /></a>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl bg-primary p-4 text-primary-foreground"><CircleDollarSign className="h-5 w-5" /><p className="mt-5 text-xs font-semibold uppercase tracking-wider opacity-80">{labels.totalValue}</p><p className="mt-1 text-3xl font-bold">{money(valuation.summary.centralValue, locale)}</p></div>
          <div className="rounded-2xl border border-border bg-background p-4"><p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{labels.valueRange}</p><p className="mt-3 text-xl font-bold text-foreground">{money(valuation.summary.lowerValue, locale)} – {money(valuation.summary.upperValue, locale)}</p></div>
          <div className="rounded-2xl border border-border bg-background p-4"><p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{labels.potentialMargin}</p><p className="mt-3 text-xl font-bold text-foreground">{money(valuation.summary.potentialMargin, locale)}</p></div>
          <div className="rounded-2xl border border-border bg-background p-4"><p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{labels.valuedAnimals}</p><p className="mt-3 text-xl font-bold text-foreground">{valuation.summary.valuedAnimals} <span className="text-sm font-medium text-muted-foreground">· {valuation.summary.pendingAnimals} {labels.pending}</span></p></div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {valuation.feedMarketOptions.slice(0, 6).map((quote) => <LiquidPill key={quote.productKey} tone="muted" className="rounded-full px-3 py-1.5 text-xs font-medium text-foreground">{localizedMarketLabel(quote.productKey, quote.productLabel, labels)} · {number(quote.price, locale, 2)} €/t</LiquidPill>)}
        </div>
        <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-muted-foreground"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />{labels.indicative} {valuation.marketDate ? `${labels.updated}: ${valuation.marketDate}.` : ''}</p>
      </LiquidSurface>

      {valuation.history.length > 0 ? <LiquidSurface className="min-w-0 rounded-3xl border border-border bg-card p-4 md:p-6" interactive><h3 className="text-lg font-bold text-foreground">{labels.prices}</h3><div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">{valuation.history.slice(0, 8).map((series) => <MarketHistoryChart key={series.key} series={{ ...series, label: localizedMarketLabel(series.key, series.label, labels) }} locale={locale} historyLabels={labels.history} />)}</div></LiquidSurface> : null}

      {canEditFarmData ? <details className="rounded-2xl border border-border bg-card p-4"><summary className="cursor-pointer font-semibold text-foreground">{labels.defaultSettings}</summary><form action={updateMarketSettingsAction} className="mt-4 grid gap-3 sm:grid-cols-4" data-action-feedback="managed"><input type="hidden" name="farmId" value={valuation.farmId} /><input type="hidden" name="locale" value={locale} /><label className="text-xs font-medium text-muted-foreground">{labels.defaultYield}<input name="defaultYieldPercent" type="number" min="40" max="70" step="0.5" defaultValue={valuation.settings.defaultYieldPercent} className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 text-foreground" /></label><label className="text-xs font-medium text-muted-foreground">{labels.rubiaYield}<input name="rubiaGallegaYieldPercent" type="number" min="40" max="70" step="0.5" defaultValue={valuation.settings.rubiaGallegaYieldPercent} className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 text-foreground" /></label><label className="text-xs font-medium text-muted-foreground">{labels.classification}<SearchableSelect name="defaultClassification" defaultValue={valuation.settings.defaultClassification} className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 text-foreground"><option>R</option><option>U</option></SearchableSelect></label><ActionSubmitButton className="min-h-11 self-end rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground" pendingLabel={labels.save}>{labels.save}</ActionSubmitButton></form></details> : null}

      {showAnimalTable ? <div className="min-w-0 rounded-3xl border border-border bg-card p-4 md:p-6"><h3 className="text-lg font-bold text-foreground">{labels.animals}</h3>
        {valuation.animals.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{labels.noAnimals}</p> : <>
          <div className="mt-4 space-y-3 md:hidden">{valuation.animals.map((animal) => <article key={animal.id} className="min-w-0 rounded-2xl border border-border bg-background p-4"><div className="flex min-w-0 items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-semibold text-foreground">{animal.earTag} · {animal.name ?? '—'}</p><p className="mt-1 text-xs text-muted-foreground">{labels.weight}: {animal.latestWeightKg ? `${number(animal.latestWeightKg, locale)} kg` : '—'} · {labels.stages[animal.market.stage]}</p></div><span className={`shrink-0 rounded-full border px-2 py-1 text-[11px] font-semibold ${confidenceClass(animal.market.confidence)}`}>{confidenceLabel(animal.market.confidence)}</span></div><p className="mt-4 text-2xl font-bold text-foreground">{money(animal.market.centralValue, locale)}</p><p className="mt-1 text-xs text-muted-foreground">{animal.market.profileConfirmed ? labels.confirmed : labels.provisional}</p>{canEditFarmData ? <details><summary className="mt-3 cursor-pointer text-sm font-semibold text-primary">{labels.configure}</summary><AnimalProfileForm valuation={valuation} animalId={animal.id} stage={animal.market.stage} classification={animal.market.classification} yieldPercent={animal.market.yieldPercent} locale={locale} labels={labels} /></details> : null}</article>)}</div>
          <div className="gandeo-table-shell mt-4 hidden overflow-x-auto rounded-2xl border border-border md:block lg:overflow-visible"><table className="w-full min-w-[780px] text-left text-sm"><thead className="gandeo-table-sticky-head bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-4 py-3">{labels.animal}</th><th className="px-4 py-3">{labels.weight}</th><th className="px-4 py-3">{labels.category}</th><th className="px-4 py-3">{labels.estimatedValue}</th><th className="px-4 py-3">{labels.confidence}</th></tr></thead><tbody className="divide-y divide-border">{valuation.animals.map((animal) => <tr key={animal.id} className="gandeo-motion-table-row align-top"><td className="px-4 py-4 font-semibold text-foreground">{animal.earTag}<span className="block font-normal text-muted-foreground">{animal.name ?? '—'}</span>{canEditFarmData ? <details><summary className="mt-2 cursor-pointer text-xs font-semibold text-primary">{labels.configure}</summary><AnimalProfileForm valuation={valuation} animalId={animal.id} stage={animal.market.stage} classification={animal.market.classification} yieldPercent={animal.market.yieldPercent} locale={locale} labels={labels} /></details> : null}</td><td className="px-4 py-4">{animal.latestWeightKg ? `${number(animal.latestWeightKg, locale)} kg` : '—'}</td><td className="px-4 py-4">{labels.stages[animal.market.stage]}<span className="block text-xs text-muted-foreground">{animal.market.profileConfirmed ? labels.confirmed : labels.provisional}</span></td><td className="px-4 py-4 font-bold">{money(animal.market.centralValue, locale)}</td><td className="px-4 py-4"><span className={`rounded-full border px-2 py-1 text-xs font-semibold ${confidenceClass(animal.market.confidence)}`}>{confidenceLabel(animal.market.confidence)}</span></td></tr>)}</tbody></table></div>
        </>}
      </div> : null}

      <div className="min-w-0 rounded-3xl border border-border bg-card p-4 md:p-6"><div className="flex items-center gap-2"><Wheat className="h-5 w-5 text-primary" /><h3 className="text-lg font-bold text-foreground">{labels.feed}</h3></div><p className="mt-1 text-sm text-muted-foreground">{labels.feedDescription}</p>{valuation.feed.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{labels.noFeed}</p> : <div className="mt-4 grid min-w-0 gap-3 lg:grid-cols-2">{valuation.feed.map((feed) => <article key={feed.id} className="min-w-0 rounded-2xl border border-border bg-background p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-semibold text-foreground">{feed.name}</p><p className="mt-1 text-xs text-muted-foreground">{labels.stock}: {number(feed.stockKg, locale)} kg</p></div>{feed.market ? <BadgeCheck className="h-5 w-5 shrink-0 text-primary" /> : null}</div>{feed.market ? <div className="mt-4 grid grid-cols-2 gap-2"><div><p className="text-xs text-muted-foreground">{labels.marketPrice}</p><p className="font-bold text-foreground">{number(feed.market.quotePricePerTonne, locale, 2)} €/t</p></div><div><p className="text-xs text-muted-foreground">{labels.stockValue}</p><p className="font-bold text-foreground">{money(feed.market.stockValue, locale)}</p></div></div> : <p className="mt-4 text-sm text-muted-foreground">{labels.noMapping}</p>}{canEditFarmData ? <form action={updateFeedMarketMappingAction} className="mt-4 flex min-w-0 flex-col gap-2 sm:flex-row" data-action-feedback="managed"><input type="hidden" name="farmId" value={valuation.farmId} /><input type="hidden" name="feedProductId" value={feed.id} /><input type="hidden" name="locale" value={locale} /><SearchableSelect name="marketProductKey" defaultValue={feed.mappedProductKey ?? ''} className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm text-foreground"><option value="">{labels.noMapping}</option>{valuation.feedMarketOptions.map((option) => <option key={option.productKey} value={option.productKey}>{localizedMarketLabel(option.productKey, option.productLabel, labels)} · {number(option.price, locale, 2)} €/t</option>)}</SearchableSelect><ActionSubmitButton className="min-h-11 rounded-lg border border-primary px-4 text-sm font-semibold text-primary" pendingLabel={labels.save}>{labels.save}</ActionSubmitButton></form> : null}</article>)}</div>}</div>
    </section>
  );
}
