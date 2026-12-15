'use client';

import { useId, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

import type { FarmMarketValuation } from '@/lib/domain/market-valuation/market-valuation.types';
import type { MarketUnit } from '@/lib/domain/market-data/market-data.types';
import type { Locale } from '@/lib/i18n/config';

type Series = FarmMarketValuation['history'][number];
type HistoryLabels = {
  observations: string;
  previousComparison: string;
  monthsLong: string[];
  monthsShort: string[];
  units: Record<MarketUnit, string>;
};

const unitShortLabels: Record<MarketUnit, string> = {
  eur_per_carcass_kg: '€/kg canal',
  eur_per_head: '€/cabeza',
  eur_per_tonne: '€/t',
};

function parseMarketDate(date: string) {
  return new Date(`${date}T12:00:00`);
}

function formatPrice(price: number, locale: Locale) {
  return new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(price);
}

function formatDate(date: string, labels: HistoryLabels, long = false) {
  const parsed = parseMarketDate(date);
  const day = parsed.getDate();
  const month = long ? labels.monthsLong[parsed.getMonth()] : labels.monthsShort[parsed.getMonth()];

  return long ? `${day} de ${month} de ${parsed.getFullYear()}` : `${day} ${month}`;
}

function variationBetween(current: number, previous: number | undefined) {
  if (previous == null || previous === 0) return null;
  return (current - previous) / previous * 100;
}

export function MarketHistoryChart({ series, locale, historyLabels }: { series: Series; locale: Locale; historyLabels: HistoryLabels }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const gradientId = useId().replaceAll(':', '');
  const prices = series.points.map((point) => point.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = Math.max(0.01, max - min);
  const coordinates = series.points.map((point, index) => ({
    x: series.points.length === 1 ? 160 : 8 + index / (series.points.length - 1) * 304,
    y: 98 - (point.price - min) / range * 70,
  }));
  const polyline = coordinates.map(({ x, y }) => `${x},${y}`).join(' ');
  const area = coordinates.length > 0
    ? `M ${coordinates[0].x} 104 L ${polyline.replaceAll(',', ' ')} L ${coordinates.at(-1)?.x ?? 312} 104 Z`
    : '';
  const latestIndex = series.points.length - 1;
  const latest = series.points[latestIndex];
  const variation = latest ? variationBetween(latest.price, series.points.at(-2)?.price) : null;
  const activePoint = activeIndex == null ? null : series.points[activeIndex];
  const activeCoordinates = activeIndex == null ? null : coordinates[activeIndex];
  const unitShort = unitShortLabels[series.unit];
  const unitAccessible = historyLabels.units[series.unit];

  return (
    <article
      className="group min-w-0 overflow-hidden rounded-2xl border border-border/80 bg-background shadow-[0_1px_2px_rgba(20,48,38,0.03)] transition duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_12px_30px_rgba(20,48,38,0.08)]"
      onPointerLeave={(event) => {
        if (event.pointerType !== 'touch') setActiveIndex(null);
      }}
    >
      <div className="flex min-w-0 items-start justify-between gap-4 px-4 pt-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-tight text-foreground">{series.label}</p>
          <p className="mt-1 text-[11px] font-medium text-muted-foreground">
            {series.points.length} {historyLabels.observations}
          </p>
        </div>
        {latest ? (
          <div className="shrink-0 text-right">
            <p className="flex items-baseline justify-end gap-1.5 leading-none text-primary">
              <span className="font-mono text-xl font-bold tracking-tight">{formatPrice(latest.price, locale)}</span>
              <span className="rounded-md bg-primary/8 px-1.5 py-1 font-sans text-[10px] font-bold tracking-normal text-primary">{unitShort}</span>
            </p>
            {variation == null ? null : (
              <p className={`mt-2 inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${variation > 0 ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : variation < 0 ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'bg-muted text-muted-foreground'}`}>
                {variation > 0 ? <ArrowUpRight className="h-3 w-3" /> : variation < 0 ? <ArrowDownRight className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
                {Math.abs(variation).toLocaleString(locale === 'gl' ? 'gl-ES' : 'es-ES', { maximumFractionDigits: 1 })} %
                <span className="sr-only"> {historyLabels.previousComparison}</span>
              </p>
            )}
          </div>
        ) : null}
      </div>

      <div className="relative mx-3 mt-2" onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setActiveIndex(null);
      }}>
        {activePoint && activeCoordinates ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-10 w-36 -translate-x-1/2 -translate-y-full rounded-xl border border-primary/15 bg-foreground px-3 py-2 text-center text-background shadow-xl"
            style={{
              left: `${Math.max(23, Math.min(77, activeCoordinates.x / 320 * 100))}%`,
              top: `${Math.max(24, activeCoordinates.y / 120 * 100)}%`,
            }}
          >
            <p className="text-[10px] font-medium opacity-70">{formatDate(activePoint.date, historyLabels, true)}</p>
            <p className="mt-0.5 font-mono text-sm font-bold">
              {formatPrice(activePoint.price, locale)} <span className="font-sans text-[10px]">{unitShort}</span>
            </p>
          </div>
        ) : null}

        <svg
          viewBox="0 0 320 120"
          role="img"
          aria-label={`${series.label}: ${series.points.length} ${historyLabels.observations}, ${unitAccessible}`}
          className="h-32 w-full touch-pan-y overflow-visible"
          preserveAspectRatio="none"
          onPointerMove={(event) => {
            if (event.pointerType === 'touch' || series.points.length < 2) return;
            const bounds = event.currentTarget.getBoundingClientRect();
            const chartX = (event.clientX - bounds.left) / bounds.width * 320;
            const nearestIndex = coordinates.reduce((nearest, coordinate, index) => (
              Math.abs(coordinate.x - chartX) < Math.abs(coordinates[nearest].x - chartX) ? index : nearest
            ), 0);
            setActiveIndex(nearestIndex);
          }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" className="text-primary" stopColor="currentColor" stopOpacity="0.2" />
              <stop offset="100%" className="text-primary" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M 8 104 H 312" className="stroke-border" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
          <path d={area} fill={`url(#${gradientId})`} />
          {activeCoordinates ? (
            <path
              d={`M ${activeCoordinates.x} 20 V 104`}
              className="stroke-primary/35"
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
          <polyline
            points={polyline}
            fill="none"
            className="stroke-primary"
            strokeWidth="2.25"
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {series.points.map((point, index) => {
            const coordinate = coordinates[index];
            const isActive = index === activeIndex;
            const isLatest = index === latestIndex;
            return (
              <g
                key={`${point.date}-${point.price}`}
                role="button"
                tabIndex={0}
                aria-label={`${formatDate(point.date, historyLabels, true)}: ${formatPrice(point.price, locale)} ${unitAccessible}`}
                className="cursor-pointer outline-none"
                onPointerEnter={() => setActiveIndex(index)}
                onFocus={() => setActiveIndex(index)}
                onClick={() => setActiveIndex(index)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setActiveIndex(index);
                  }
                }}
              >
                <circle cx={coordinate.x} cy={coordinate.y} r="12" fill="transparent" />
                <circle
                  cx={coordinate.x}
                  cy={coordinate.y}
                  r={isActive ? 4.5 : isLatest ? 3.5 : 2.5}
                  className={`${isActive || isLatest ? 'fill-primary stroke-background' : 'fill-background stroke-primary'} transition-all`}
                  strokeWidth={isActive ? 3 : 2}
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            );
          })}
        </svg>
      </div>

      {series.points.length > 0 ? (
        <div className="mx-4 flex items-center justify-between border-t border-border/70 pb-3 pt-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          <span>{formatDate(series.points[0].date, historyLabels)}</span>
          <span>{latest ? formatDate(latest.date, historyLabels) : null}</span>
        </div>
      ) : null}
    </article>
  );
}
