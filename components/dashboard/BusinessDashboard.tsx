'use client';

import React from 'react';
import Link from 'next/link';
import { Beef, Banknote, CalendarDays, FileText, Layers, Syringe, HeartPulse, Scale, Percent } from 'lucide-react';
import type { DashboardKPIs, MonthlyData, AnimalDistribution, DocumentByType, TransactionByCategory, RecentActivity, AlertItem } from '@/lib/domain/dashboard/dashboard.service';
import { getAnimalDistributionPercentage } from '@/lib/domain/dashboard/animal-distribution';
import type { HealthSummary } from '@/lib/domain/health/health.types';
import type { ReproductionSummary } from '@/lib/domain/reproduction/reproduction.types';
import type { WeightTrend } from '@/lib/domain/weight/weight.types';
import { formatMoney } from '@/lib/formatters/money';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';
import { DashboardViewEditor, type DashboardViewModuleDescriptor } from '@/components/dashboard/DashboardViewEditor';
import { CalendarPreview, type CalendarPreviewLabels } from '@/components/dashboard/CalendarPreview';
import type { CalendarEvent } from '@/lib/domain/calendar/calendar.types';
import type { DashboardViewPreference } from '@/lib/domain/dashboard/dashboard-view.types';
import { LiquidPill, LiquidSurface } from '@/components/ui/liquid';
import { DairyOverviewPanel } from '@/components/dashboard/dairy/DairyOverviewPanel';
import type { DairyOperationsSnapshot } from '@/lib/domain/dairy-core/dairy-core.types';

function formatCurrency(value: number, locale: Locale = 'es') {
  return formatMoney(value, { locale });
}

function formatDate(dateStr: string, locale: Locale = 'es') {
  const date = new Date(dateStr);
  const monthLabels = locale === 'gl'
    ? ['xan', 'feb', 'mar', 'abr', 'mai', 'xuñ', 'xul', 'ago', 'set', 'out', 'nov', 'dec']
    : ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  if (Number.isNaN(date.getTime())) {
    return dateStr;
  }

  const madridDate = toMadridDate(date);

  return `${madridDate.getUTCDate()} ${monthLabels[madridDate.getUTCMonth()]}`;
}

function toMadridDate(date: Date) {
  const year = date.getUTCFullYear();
  const dstStart = getLastSundayUtc(year, 2);
  const dstEnd = getLastSundayUtc(year, 9);
  const offsetHours = date >= dstStart && date < dstEnd ? 2 : 1;

  return new Date(date.getTime() + offsetHours * 60 * 60 * 1000);
}

function getLastSundayUtc(year: number, monthIndex: number) {
  const date = new Date(Date.UTC(year, monthIndex + 1, 0, 1));
  date.setUTCDate(date.getUTCDate() - date.getUTCDay());
  return date;
}

import { dashboardCopy as copy } from "./dashboard.copy";

/* ───────── KPI Card ───────── */
function KPICard({
  title,
  value,
  subtitle,
  icon,
  accent,
  trend,
  href,
  subtitleVariant = 'default',
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  subtitleVariant?: 'default' | 'metric';
  icon: React.ReactNode;
  accent: string;
  trend?: { value: string; positive: boolean };
  href?: string;
}) {
  const isMetricCard = subtitleVariant === 'metric';
  const card = (
    <LiquidSurface className={`gandeo-surface group relative h-full min-h-[9.75rem] overflow-hidden rounded-2xl border border-border bg-card p-4 shadow-sm dark:shadow-none sm:p-5 lg:h-40 lg:min-h-40 ${isMetricCard ? 'flex flex-col' : ''}`} tone="default" interactive>
      <div className={`absolute left-0 top-0 h-1 w-full ${accent}`} />
      <div className={`flex min-w-0 items-start justify-between gap-3 ${isMetricCard ? 'min-h-0 flex-1' : ''}`}>
        <div className={isMetricCard ? 'flex h-full min-h-0 min-w-0 flex-1 flex-col' : 'min-w-0 flex-1'}>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
          <div className="gandeo-numeric mt-2 min-w-0 max-w-full overflow-hidden text-ellipsis break-words whitespace-nowrap text-2xl font-extrabold leading-none tracking-tight text-[clamp(1.05rem,7vw,1.875rem)] text-foreground sm:text-3xl">{value}</div>
          {subtitle && <p className={isMetricCard ? 'mt-auto border-t border-border/60 pt-4 text-base font-semibold leading-6 text-foreground/80' : 'mt-1 line-clamp-2 text-xs text-muted-foreground'}>{subtitle}</p>}
          {trend && (
            <LiquidPill tone={trend.positive ? 'success' : 'danger'} className="mt-2 gap-1 px-2 py-0.5 text-xs font-bold">
              {trend.positive ? '↑' : '↓'} {trend.value}
            </LiquidPill>
          )}
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${accent.replace('bg-gradient-to-r', 'bg-gradient-to-br')} text-xl text-white shadow-lg sm:h-12 sm:w-12 dark:text-primary-foreground`}>
          {icon}
        </div>
      </div>
    </LiquidSurface>
  );

  if (!href) {
    return card;
  }

  return (
    <Link href={href} className="block h-full focus:outline-none focus:ring-2 focus:ring-ring">
      {card}
    </Link>
  );
}

/* ───────── Bar Chart ───────── */
function BarChart({ data, labels, locale }: { data: MonthlyData[]; labels: typeof copy.es; locale: Locale }) {
  const max = Math.max(...data.map((d) => Math.max(d.income, d.expenses)), 1);

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-2" style={{ height: 160 }}>
        {data.map((d) => (
          <div key={d.month} className="flex flex-1 flex-col items-center gap-2">
            <div className="flex w-full items-end gap-1">
              <div
                className="group/bar relative flex w-full items-end justify-center focus-within:outline-none"
                style={{ height: 120 }}
              >
                <button
                  type="button"
                  aria-label={`${d.month}. ${labels.incomeLegend}: ${formatCurrency(d.income, locale)}`}
                  className="w-full rounded-t-md bg-primary/80 transition-all hover:bg-primary focus:bg-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                  style={{ height: `${Math.max((d.income / max) * 120, d.income > 0 ? 6 : 2)}px` }}
                />
                <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden min-w-max -translate-x-1/2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground shadow-xl group-hover/bar:block group-focus-within/bar:block">
                  {labels.incomeLegend}: {formatCurrency(d.income, locale)}
                </span>
              </div>
              <div
                className="group/bar relative flex w-full items-end justify-center focus-within:outline-none"
                style={{ height: 120 }}
              >
                <button
                  type="button"
                  aria-label={`${d.month}. ${labels.expensesLegend}: ${formatCurrency(d.expenses, locale)}`}
                  className="w-full rounded-t-md bg-danger/80 transition-all hover:bg-danger focus:bg-danger focus:outline-none focus:ring-2 focus:ring-danger/40"
                  style={{ height: `${Math.max((d.expenses / max) * 120, d.expenses > 0 ? 6 : 2)}px` }}
                />
                <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden min-w-max -translate-x-1/2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground shadow-xl group-hover/bar:block group-focus-within/bar:block">
                  {labels.expensesLegend}: {formatCurrency(d.expenses, locale)}
                </span>
              </div>
            </div>
            <span className="text-[10px] font-semibold text-muted-foreground">{d.month}</span>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-primary" /> {labels.incomeLegend}</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-danger" /> {labels.expensesLegend}</span>
      </div>
    </div>
  );
}

/* ───────── Animal Distribution ───────── */
function AnimalSexDistributionDonut({
  data,
  total,
  totalLabel,
  emptyLabel,
}: {
  data: AnimalDistribution[];
  total: number;
  totalLabel: string;
  emptyLabel: string;
}) {
  if (data.length === 0) {
    return <p className="mt-3 text-sm text-muted-foreground">{emptyLabel}</p>;
  }

  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const segments = data.reduce(
    (result, item) => {
      const percentage = getAnimalDistributionPercentage(item.value, total);
      const dashLength = (item.value / total) * circumference;
      const segment = { ...item, percentage, dashLength, offset: result.offset };

      return {
        items: [...result.items, segment],
        offset: result.offset + dashLength,
      };
    },
    {
      items: [] as Array<AnimalDistribution & { percentage: number; dashLength: number; offset: number }>,
      offset: 0,
    },
  ).items;

  return (
    <div
      role="img"
      aria-label={`${totalLabel}: ${total}. ${segments.map((segment) => `${segment.label}: ${segment.value} (${segment.percentage}%)`).join(', ')}`}
      className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3"
    >
      <div className="relative h-32 w-32 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r={radius} fill="none" className="stroke-muted" strokeWidth="10" />
          {segments.map((segment) => (
            <circle
              key={segment.label}
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke={segment.color}
              strokeWidth="10"
              strokeDasharray={`${segment.dashLength} ${circumference - segment.dashLength}`}
              strokeDashoffset={-segment.offset}
              className="transition-all duration-500 motion-reduce:transition-none"
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="gandeo-numeric text-2xl font-extrabold leading-none text-foreground">{total}</span>
          <span className="mt-1 text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{totalLabel}</span>
        </div>
      </div>
      <div className="w-full max-w-[13rem] space-y-1.5">
        {segments.map((segment) => (
          <div key={segment.label} className="flex items-center justify-between gap-3 text-[11px]">
            <span className="flex min-w-0 items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: segment.color }} />
              <span className="truncate font-semibold text-muted-foreground">{segment.label}</span>
            </span>
            <span className="shrink-0 font-bold tabular-nums text-foreground">
              {segment.value} <span className="font-semibold text-muted-foreground">· {segment.percentage}%</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AnimalDistributionList({
  title,
  data,
  total,
  emptyLabel,
  totalLabel,
  variant = 'bars',
}: {
  title: string;
  data: AnimalDistribution[];
  total: number;
  emptyLabel: string;
  totalLabel?: string;
  variant?: 'bars' | 'donut';
}) {
  const rows = data.map((item) => ({
    ...item,
    percentage: getAnimalDistributionPercentage(item.value, total),
  }));

  return (
    <section aria-label={title} className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-border/80 bg-muted/10 px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <p className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-primary/80">{title}</p>
        <span className="gandeo-numeric shrink-0 rounded-full bg-muted px-2 py-1 text-[10px] font-bold text-muted-foreground">
          {data.length}
        </span>
      </div>
      {data.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{emptyLabel}</p>
      ) : variant === 'donut' ? (
        <AnimalSexDistributionDonut data={data} total={total} totalLabel={totalLabel ?? title} emptyLabel={emptyLabel} />
      ) : (
        <div className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
          {rows.map((row) => (
            <div key={row.label} className="group/animal min-w-0 rounded-lg px-1 py-0.5">
              <div className="flex items-center justify-between gap-2 text-[11px] leading-4">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
                  <span className="truncate font-semibold text-muted-foreground">{row.label}</span>
                </span>
                <span className="shrink-0 font-bold tabular-nums text-foreground">
                  {row.value} <span className="font-semibold text-muted-foreground">· {row.percentage}%</span>
                </span>
              </div>
              <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full transition-all duration-500 motion-reduce:transition-none group-hover/animal:brightness-110"
                  style={{ width: `${row.percentage}%`, backgroundColor: row.color }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function AnimalDistributionBars({
  sexData,
  breedData,
  total,
  totalLabel,
  sexLabel,
  breedLabel,
  emptyLabel,
}: {
  sexData: AnimalDistribution[];
  breedData: AnimalDistribution[];
  total: number;
  totalLabel: string;
  sexLabel: string;
  breedLabel: string;
  emptyLabel: string;
}) {
  if (total <= 0) {
    return (
      <div className="flex min-h-40 flex-1 items-center justify-center text-sm text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="grid min-h-0 min-w-0 flex-1 gap-4 md:grid-cols-2">
      <AnimalDistributionList
        title={sexLabel}
        data={sexData}
        total={total}
        totalLabel={totalLabel}
        variant="donut"
        emptyLabel={emptyLabel}
      />
      <AnimalDistributionList
        title={breedLabel}
        data={breedData}
        total={total}
        variant="bars"
        emptyLabel={emptyLabel}
      />
    </div>
  );
}

/* ───────── Horizontal Bar ───────── */
function HorizontalBar({ data, emptyLabel, locale }: { data: TransactionByCategory[]; emptyLabel: string; locale: Locale }) {
  const max = Math.max(...data.map((d) => d.amount), 1);

  return (
    <div className="space-y-3">
      {data.slice(0, 6).map((d) => (
        <div key={d.category}>
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />
              <span className="text-muted-foreground">{d.label}</span>
            </span>
            <span className="font-bold text-foreground">{formatCurrency(d.amount, locale)}</span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${(d.amount / max) * 100}%`, backgroundColor: d.color }}
            />
          </div>
        </div>
      ))}
      {data.length === 0 && (
        <p className="text-sm text-muted-foreground">{emptyLabel}</p>
      )}
    </div>
  );
}



/* ───────── Activity Feed ───────── */
function ActivityFeed({ activities, emptyLabel, locale }: { activities: RecentActivity[]; emptyLabel: string; locale: Locale }) {
  return (
    <div className="space-y-3">
      {activities.length === 0 && (
        <p className="text-sm text-muted-foreground">{emptyLabel}</p>
      )}
      {activities.map((a) => {
        const ActivityIcon = a.type === 'animal' || a.type === 'animal_event' || a.type === 'animal_note'
          ? Beef
          : a.type === 'document'
            ? FileText
            : a.type === 'transaction'
              ? Banknote
              : CalendarDays;
        const content = (
          <>
          <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <ActivityIcon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">{a.title}</p>
            <p className="text-xs text-muted-foreground">{a.description}</p>
          </div>
          <span className="shrink-0 text-[10px] text-muted-foreground">{formatDate(a.date, locale)}</span>
          </>
        );

        if (!a.href) {
          return (
            <div key={a.id} className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-3 transition-colors hover:bg-muted/60">
              {content}
            </div>
          );
        }

        return (
          <Link
            key={a.id}
            href={a.href}
            className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-3 transition-colors hover:border-primary/35 hover:bg-muted/60 focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {content}
          </Link>
        );
      })}
    </div>
  );
}

/* ───────── Alerts ───────── */
function Alerts({ alerts, emptyLabel }: { alerts: AlertItem[]; emptyLabel: string }) {
  const iconMap = {
    warning: '⚠️',
    info: 'ℹ️',
    success: '✅',
  };
  const bgMap = {
    warning: 'bg-warning-muted border-warning/25 text-warning',
    info: 'bg-info/10 border-info/25 text-info',
    success: 'bg-success-muted border-accent/25 text-primary',
  };

  return (
    <div className="space-y-3">
      {alerts.length === 0 && (
        <p className="text-sm text-muted-foreground">{emptyLabel}</p>
      )}
      {alerts.map((alert) => (
        <div key={alert.id} className={`rounded-xl border p-4 ${bgMap[alert.type]}`}>
          <div className="flex items-start gap-3">
            <span className="text-lg">{iconMap[alert.type]}</span>
            <div className="flex-1">
              <p className="text-sm font-bold">{alert.title}</p>
              <p className="mt-1 text-xs opacity-90">{alert.description}</p>
              {alert.action && alert.actionHref && (
                <a href={alert.actionHref} className="mt-2 inline-block text-xs font-bold underline opacity-80 hover:opacity-100">
                  {alert.action} →
                </a>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ───────── Main Component ───────── */

export default function BusinessDashboard({
  locale,
  farmId,
  kpis,
  monthlyData,
  animalDistribution,
  animalBreedDistribution,
  documentsByType,
  transactionsByCategory,
  recentActivity,
  alerts,
  calendarEvents,
  calendarUnavailable,
  calendarPreviewLabels,
  calendarPreviewHref,
  healthSummary,
  reproductionSummary,
  weightTrends,
  animalProfitHref,
  animalProfitLabel,
  animalProfitSubtitle,
  animalProfitValue,
  viewPreference,
  viewEditorLabels,
  initialEditing = false,
  overviewLinks,
  dairySnapshot,
  dairyLabels,
}: {
  locale: Locale;
  farmId: string;
  kpis: DashboardKPIs;
  monthlyData: MonthlyData[];
  animalDistribution: AnimalDistribution[];
  animalBreedDistribution: AnimalDistribution[];
  documentsByType: DocumentByType[];
  transactionsByCategory: TransactionByCategory[];
  recentActivity: RecentActivity[];
  alerts: AlertItem[];
  calendarEvents: readonly CalendarEvent[];
  calendarUnavailable?: boolean;
  calendarPreviewLabels: CalendarPreviewLabels;
  calendarPreviewHref?: string;
  healthSummary: HealthSummary;
  reproductionSummary: ReproductionSummary;
  weightTrends: WeightTrend[];
  animalProfitHref: string | null;
  animalProfitLabel: string;
  animalProfitSubtitle: string;
  animalProfitValue?: string | number;
  viewPreference: DashboardViewPreference;
  viewEditorLabels: Messages['dashboard']['viewEditor'];
  initialEditing?: boolean;
  dairySnapshot?: DairyOperationsSnapshot | null;
  dairyLabels?: Messages['dashboard']['dairy'];
  overviewLinks: {
    animals: string;
    economy: string;
    documents: string;
    lots: string;
    health: string;
    reproduction: string;
    weights: string;
  };
}) {
  const labels = copy[locale];
  const moduleLabels = viewEditorLabels.modules.overview;
  const modules: DashboardViewModuleDescriptor[] = [
    {
      id: 'kpi-animals',
      name: moduleLabels['kpi-animals'].name,
      description: moduleLabels['kpi-animals'].description,
      className: 'md:col-span-1 lg:col-span-3',
      content: (
        <KPICard
          title={labels.activeAnimals}
          value={kpis.activeAnimals}
          subtitle={labels.ofTotal(kpis.totalAnimals)}
          subtitleVariant="metric"
          icon={<Beef className="h-6 w-6" />}
          accent="bg-gradient-to-r from-primary to-accent"
          href={overviewLinks.animals}
        />
      ),
    },
    {
      id: 'kpi-economy',
      name: moduleLabels['kpi-economy'].name,
      description: moduleLabels['kpi-economy'].description,
      className: 'md:col-span-1 lg:col-span-3',
      content: (
        <KPICard
          title={labels.monthlyBalance}
          value={formatCurrency(kpis.monthlyBalance, locale)}
          subtitle={`${formatCurrency(kpis.monthlyIncome, locale)} ${labels.income} · ${formatCurrency(kpis.monthlyExpenses, locale)} ${labels.expenses}`}
          icon={<Banknote className="h-6 w-6" />}
          accent="bg-gradient-to-r from-info to-primary"
          trend={{ value: `${kpis.monthlyBalance >= 0 ? '+' : ''}${formatCurrency(kpis.monthlyBalance, locale)}`, positive: kpis.monthlyBalance >= 0 }}
          href={overviewLinks.economy}
        />
      ),
    },
    {
      id: 'kpi-documents',
      name: moduleLabels['kpi-documents'].name,
      description: moduleLabels['kpi-documents'].description,
      className: 'md:col-span-1 lg:col-span-3',
      content: (
        <KPICard
          title={labels.documents}
          value={kpis.totalDocuments}
          subtitle={labels.pendingConfirmed(kpis.pendingDocuments, kpis.confirmedDocuments)}
          subtitleVariant="metric"
          icon={<FileText className="h-6 w-6" />}
          accent="bg-gradient-to-r from-warning to-accent"
          href={overviewLinks.documents}
        />
      ),
    },
    {
      id: 'kpi-lots',
      name: moduleLabels['kpi-lots'].name,
      description: moduleLabels['kpi-lots'].description,
      className: 'md:col-span-1 lg:col-span-3',
      content: (
        <KPICard
          title={labels.activeLots}
          value={kpis.activeLots}
          subtitle={labels.lotsContacts(kpis.totalLots, kpis.contactsCount)}
          subtitleVariant="metric"
          icon={<Layers className="h-6 w-6" />}
          accent="bg-gradient-to-r from-accent to-primary"
          href={overviewLinks.lots}
        />
      ),
    },
    {
      id: 'kpi-health',
      name: moduleLabels['kpi-health'].name,
      description: moduleLabels['kpi-health'].description,
      className: 'md:col-span-1 lg:col-span-3',
      content: (
        <KPICard
          title={labels.health}
          value={healthSummary.pendingTreatments}
          subtitle={labels.healthSubtitle(healthSummary.totalTreatments, healthSummary.upcomingWithdrawals)}
          subtitleVariant="metric"
          icon={<Syringe className="h-6 w-6" />}
          accent="bg-gradient-to-r from-primary to-info"
          href={overviewLinks.health}
        />
      ),
    },
    {
      id: 'kpi-reproduction',
      name: moduleLabels['kpi-reproduction'].name,
      description: moduleLabels['kpi-reproduction'].description,
      className: 'md:col-span-1 lg:col-span-3',
      content: (
        <KPICard
          title={labels.reproduction}
          value={reproductionSummary.upcomingExpectedBirths}
          subtitle={labels.reproductionSubtitle(reproductionSummary.confirmedPregnancies, reproductionSummary.totalBirthsThisYear)}
          subtitleVariant="metric"
          icon={<HeartPulse className="h-6 w-6" />}
          accent="bg-gradient-to-r from-danger to-accent"
          href={overviewLinks.reproduction}
        />
      ),
    },
    {
      id: 'kpi-weights',
      name: moduleLabels['kpi-weights'].name,
      description: moduleLabels['kpi-weights'].description,
      className: 'md:col-span-1 lg:col-span-3',
      content: (
        <KPICard
          title={labels.weights}
          value={weightTrends.length}
          subtitle={labels.weightsSubtitle}
          subtitleVariant="metric"
          icon={<Scale className="h-6 w-6" />}
          accent="bg-gradient-to-r from-info to-accent"
          href={overviewLinks.weights}
        />
      ),
    },
    ...(animalProfitHref ? [{
      id: 'kpi-profitability' as const,
      name: moduleLabels['kpi-profitability'].name,
      description: moduleLabels['kpi-profitability'].description,
      className: 'md:col-span-1 lg:col-span-3',
      content: (
        <KPICard
          title={animalProfitLabel}
          value={animalProfitValue ?? kpis.activeAnimals}
          subtitle={animalProfitSubtitle}
          subtitleVariant="metric"
          icon={<Percent className="h-6 w-6" />}
          accent="bg-gradient-to-r from-accent to-primary"
          href={animalProfitHref}
        />
      ),
    }] : []),
    {
      id: 'economic-evolution',
      name: moduleLabels['economic-evolution'].name,
      description: moduleLabels['economic-evolution'].description,
      className: 'md:col-span-4 lg:col-span-7',
      content: (
        <div id="dashboard-economic-evolution" className="rounded-2xl border border-border bg-card p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-foreground">{labels.economicEvolution}</h3>
              <p className="text-xs text-muted-foreground">{labels.lastSixMonths}</p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${kpis.monthlyBalance >= 0 ? 'bg-success-muted text-primary' : 'bg-danger-muted text-danger'}`}>
                {kpis.monthlyBalance >= 0 ? '+' : ''}{formatCurrency(kpis.monthlyBalance, locale)} {labels.thisMonth}
              </span>
              <span className={`text-[10px] font-semibold ${kpis.yearlyBalance >= 0 ? 'text-primary' : 'text-danger'}`}>
                {labels.year}: {kpis.yearlyBalance >= 0 ? '+' : ''}{formatCurrency(kpis.yearlyBalance, locale)}
              </span>
            </div>
          </div>
          <div className="mt-6">
            <BarChart data={monthlyData} labels={labels} locale={locale} />
          </div>
        </div>
      ),
    },
    {
      id: 'alerts',
      name: moduleLabels.alerts.name,
      description: moduleLabels.alerts.description,
      className: 'md:col-span-4 lg:col-span-5',
      content: (
        <div id="dashboard-alerts" className="rounded-2xl border border-border bg-card p-6 shadow-sm">
          <h3 className="text-lg font-bold text-foreground">{labels.alertsTitle}</h3>
          <p className="text-xs text-muted-foreground">{labels.alertsSubtitle}</p>
          <div className="mt-4">
            <Alerts alerts={alerts} emptyLabel={labels.noAlerts} />
          </div>
        </div>
      ),
    },
    {
      id: 'animal-distribution',
      name: moduleLabels['animal-distribution'].name,
      description: moduleLabels['animal-distribution'].description,
      className: 'md:col-span-2 lg:col-span-4',
      content: (
        <div className="flex h-full min-h-[24rem] flex-col overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-sm lg:h-auto lg:min-h-[25rem]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-lg font-bold text-foreground">{labels.animalDistribution}</h3>
              <p className="text-xs text-muted-foreground">{labels.bySex} · {labels.byBreed}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2 pt-0.5">
              <div className="text-right">
                <p className="gandeo-numeric text-lg font-extrabold leading-none text-foreground">{kpis.totalAnimals}</p>
                <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.14em] text-primary/80">{labels.animals}</p>
              </div>
              <span className="h-7 w-px bg-border/70" aria-hidden="true" />
              <div className="text-right">
                <p className="gandeo-numeric text-lg font-extrabold leading-none text-foreground">{animalBreedDistribution.length}</p>
                <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{labels.breeds}</p>
              </div>
            </div>
          </div>
          <div className="mt-3 flex min-h-0 flex-1">
            <AnimalDistributionBars
              sexData={animalDistribution}
              breedData={animalBreedDistribution}
              total={kpis.totalAnimals}
              totalLabel={labels.animals}
              sexLabel={labels.bySex}
              breedLabel={labels.byBreed}
              emptyLabel={labels.noData}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'expenses-by-category',
      name: moduleLabels['expenses-by-category'].name,
      description: moduleLabels['expenses-by-category'].description,
      className: 'md:col-span-2 lg:col-span-4',
      content: (
        <div className="flex h-full flex-col rounded-2xl border border-border bg-card p-6 shadow-sm">
          <h3 className="text-lg font-bold text-foreground">{labels.expensesByCategory}</h3>
          <p className="text-xs text-muted-foreground">{labels.yearConfirmed}</p>
          <div className="mt-4">
            <HorizontalBar data={transactionsByCategory} emptyLabel={labels.noExpenses} locale={locale} />
          </div>
        </div>
      ),
    },
    {
      id: 'documents-by-type',
      name: moduleLabels['documents-by-type'].name,
      description: moduleLabels['documents-by-type'].description,
      className: 'md:col-span-2 lg:col-span-4',
      content: (
        <div className="flex h-full flex-col rounded-2xl border border-border bg-card p-6 shadow-sm">
          <h3 className="text-lg font-bold text-foreground">{labels.documentsByType}</h3>
          <p className="text-xs text-muted-foreground">{labels.totalDistribution}</p>
          <div className="mt-4 space-y-2.5">
            {documentsByType.length === 0 && (
              <p className="text-sm text-muted-foreground">{labels.noDocuments}</p>
            )}
            {documentsByType.map((d) => (
              <div key={d.type} className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                  {d.label}
                </span>
                <span className="text-xs font-bold text-foreground">{d.count}</span>
              </div>
            ))}
          </div>
        </div>
      ),
    },
    {
      id: 'recent-activity',
      name: moduleLabels['recent-activity'].name,
      description: moduleLabels['recent-activity'].description,
      className: 'md:col-span-4 lg:col-span-12',
      content: (
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-foreground">{labels.recentActivity}</h3>
              <p className="text-xs text-muted-foreground">{labels.lastThirtyDays}</p>
            </div>
          </div>
          <div className="mt-4">
            <ActivityFeed activities={recentActivity} emptyLabel={labels.noActivity} locale={locale} />
          </div>
        </div>
      ),
    },
    {
      id: 'calendar',
      name: moduleLabels.calendar.name,
      description: moduleLabels.calendar.description,
      className: 'md:col-span-4 lg:col-span-12',
      content: (
        <CalendarPreview
          locale={locale}
          farmId={farmId}
          events={calendarEvents}
          labels={calendarPreviewLabels}
          unavailable={calendarUnavailable}
          href={calendarPreviewHref}
        />
      ),
    },
    ...(dairySnapshot && dairyLabels ? ([
      {
        id: 'dairy-production' as const,
        name: moduleLabels['dairy-production'].name,
        description: moduleLabels['dairy-production'].description,
        className: 'md:col-span-2 lg:col-span-4',
        content: <DairyOverviewPanel section="production" snapshot={dairySnapshot} locale={locale} labels={dairyLabels} />,
      },
      {
        id: 'dairy-quality' as const,
        name: moduleLabels['dairy-quality'].name,
        description: moduleLabels['dairy-quality'].description,
        className: 'md:col-span-2 lg:col-span-4',
        content: <DairyOverviewPanel section="quality" snapshot={dairySnapshot} locale={locale} labels={dairyLabels} />,
      },
      {
        id: 'dairy-withdrawals' as const,
        name: moduleLabels['dairy-withdrawals'].name,
        description: moduleLabels['dairy-withdrawals'].description,
        className: 'md:col-span-2 lg:col-span-4',
        content: <DairyOverviewPanel section="withdrawals" snapshot={dairySnapshot} locale={locale} labels={dairyLabels} />,
      },
    ] satisfies DashboardViewModuleDescriptor[]) : []),
  ];

  return (
    <DashboardViewEditor
      key={`overview-${initialEditing ? 'editing' : 'viewing'}`}
      locale={locale}
      farmId={farmId}
      viewId="overview"
      preferences={viewPreference}
      modules={modules}
      labels={viewEditorLabels}
      initialEditing={initialEditing}
      gridClassName="grid-cols-1 gap-6 md:grid-cols-4 lg:grid-cols-12"
    />
  );
}
