'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  GandeoBotChartVisual,
  GandeoBotKpiGridVisual,
  GandeoBotTableVisual,
  GandeoBotVisualBlock,
} from '@/lib/ai/gandeo-bot-visuals';

const DEFAULT_PALETTE = [
  '#1F4D3A', // Gandeo forest green
  '#2E7D5B', // Fresh pasture green
  '#D97706', // Warm amber
  '#2563EB', // Sky blue
  '#7C3AED', // Violet
];

function formatValue(value: string | number | null | undefined, unit?: string, locale = 'es') {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'number') {
    const formatted = value.toLocaleString(locale === 'gl' ? 'gl-ES' : 'es-ES', {
      maximumFractionDigits: 2,
    });
    return unit ? `${formatted} ${unit}` : formatted;
  }
  return unit && !String(value).includes(unit) ? `${value} ${unit}` : String(value);
}

function ChartVisualCard({
  visual,
  locale,
  compact,
}: {
  visual: GandeoBotChartVisual;
  locale: string;
  compact?: boolean;
}) {
  const height = compact ? 200 : 260;
  const primarySeries = visual.series[0];
  const tooltipStyle = {
    borderRadius: '0.75rem',
    border: '1px solid var(--border)',
    backgroundColor: 'var(--card)',
    color: 'var(--foreground)',
    fontSize: '12px',
  };

  return (
    <div className="rounded-2xl border border-border bg-background/95 p-3.5 text-foreground shadow-sm sm:p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{visual.title}</p>
          {visual.subtitle ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{visual.subtitle}</p>
          ) : null}
        </div>
        {visual.unit ? (
          <span className="rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            {visual.unit}
          </span>
        ) : null}
      </div>

      <div className="min-w-0 w-full" role="img" aria-label={visual.title}>
        {visual.chartType === 'line' ? (
          <LineChart
            data={visual.data}
            margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
            responsive
            style={{ width: '100%', height, minWidth: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.12} />
            <XAxis
              dataKey={visual.xKey}
              tick={{ fontSize: 11, fill: 'currentColor' }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              tick={{ fontSize: 11, fill: 'currentColor' }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value) => [
                formatValue(typeof value === 'number' || typeof value === 'string' ? value : null, visual.unit, locale),
              ]}
            />
            {visual.series.length > 1 ? <Legend wrapperStyle={{ fontSize: '12px' }} /> : null}
            {visual.series.map((s, idx) => {
              const stroke = s.color ?? DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length];
              return (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={stroke}
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: stroke }}
                  activeDot={{ r: 5 }}
                />
              );
            })}
          </LineChart>
        ) : visual.chartType === 'area' ? (
          <AreaChart
            data={visual.data}
            margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
            responsive
            style={{ width: '100%', height, minWidth: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.12} />
            <XAxis
              dataKey={visual.xKey}
              tick={{ fontSize: 11, fill: 'currentColor' }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              tick={{ fontSize: 11, fill: 'currentColor' }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value) => [
                formatValue(typeof value === 'number' || typeof value === 'string' ? value : null, visual.unit, locale),
              ]}
            />
            {visual.series.length > 1 ? <Legend wrapperStyle={{ fontSize: '12px' }} /> : null}
            {visual.series.map((s, idx) => {
              const color = s.color ?? DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length];
              return (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={color}
                  fill={color}
                  fillOpacity={0.18}
                  strokeWidth={2.2}
                />
              );
            })}
          </AreaChart>
        ) : visual.chartType === 'bar' ? (
          <BarChart
            data={visual.data}
            margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
            responsive
            style={{ width: '100%', height, minWidth: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.12} />
            <XAxis
              dataKey={visual.xKey}
              tick={{ fontSize: 11, fill: 'currentColor' }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              tick={{ fontSize: 11, fill: 'currentColor' }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value) => [
                formatValue(typeof value === 'number' || typeof value === 'string' ? value : null, visual.unit, locale),
              ]}
            />
            {visual.series.length > 1 ? <Legend wrapperStyle={{ fontSize: '12px' }} /> : null}
            {visual.series.map((s, idx) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.label}
                fill={s.color ?? DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length]}
                radius={[6, 6, 0, 0]}
              />
            ))}
          </BarChart>
        ) : (
          <PieChart
            responsive
            style={{ width: '100%', height, minWidth: 0 }}
          >
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value) => [
                formatValue(typeof value === 'number' || typeof value === 'string' ? value : null, visual.unit, locale),
              ]}
            />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
            <Pie
              data={visual.data}
              dataKey={primarySeries.key}
              nameKey={visual.xKey}
              cx="50%"
              cy="50%"
              innerRadius={compact ? 42 : 54}
              outerRadius={compact ? 70 : 88}
              paddingAngle={2}
            >
              {visual.data.map((_entry, idx) => (
                <Cell key={idx} fill={DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length]} />
              ))}
            </Pie>
          </PieChart>
        )}
      </div>

      {visual.footnote ? (
        <p className="mt-2.5 text-[11px] text-muted-foreground">{visual.footnote}</p>
      ) : null}
    </div>
  );
}

function KpiGridVisualCard({ visual }: { visual: GandeoBotKpiGridVisual }) {
  const toneStyles = {
    neutral: 'border-border bg-card',
    positive: 'border-emerald-500/30 bg-emerald-500/5',
    warning: 'border-amber-500/30 bg-amber-500/5',
    danger: 'border-destructive/30 bg-destructive/5',
  };

  return (
    <div className="rounded-2xl border border-border bg-background/95 p-3.5 text-foreground shadow-sm sm:p-4">
      {visual.title ? (
        <p className="mb-3 text-sm font-semibold text-foreground">{visual.title}</p>
      ) : null}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {visual.items.map((item, idx) => (
          <div
            key={`${item.label}-${idx}`}
            className={`rounded-xl border p-3 ${toneStyles[item.tone ?? 'neutral']}`}
          >
            <p className="text-[11px] font-medium text-muted-foreground">{item.label}</p>
            <p className="mt-1 text-base font-bold tracking-tight text-foreground sm:text-lg">
              {item.value}
            </p>
            {item.hint ? (
              <p className="mt-0.5 text-[11px] text-muted-foreground">{item.hint}</p>
            ) : null}
          </div>
        ))}
      </div>
      {visual.footnote ? (
        <p className="mt-2.5 text-[11px] text-muted-foreground">{visual.footnote}</p>
      ) : null}
    </div>
  );
}

function TableVisualCard({
  visual,
  locale,
}: {
  visual: GandeoBotTableVisual;
  locale: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-background/95 p-3.5 text-foreground shadow-sm sm:p-4">
      <div className="mb-2.5">
        <p className="text-sm font-semibold text-foreground">{visual.title}</p>
        {visual.subtitle ? (
          <p className="mt-0.5 text-xs text-muted-foreground">{visual.subtitle}</p>
        ) : null}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              {visual.columns.map((col) => (
                <th
                  key={col.key}
                  className={`py-2 pr-3 font-semibold ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visual.rows.map((row, rowIdx) => (
              <tr key={rowIdx} className="border-b border-border/50 last:border-0">
                {visual.columns.map((col) => (
                  <td
                    key={col.key}
                    className={`py-2 pr-3 text-foreground ${col.align === 'right' ? 'text-right tabular-nums' : 'text-left'}`}
                  >
                    {formatValue(row[col.key], undefined, locale)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {visual.footnote ? (
        <p className="mt-2.5 text-[11px] text-muted-foreground">{visual.footnote}</p>
      ) : null}
    </div>
  );
}

export function GandeoBotVisuals({
  visuals,
  locale,
  compact = false,
}: {
  visuals: GandeoBotVisualBlock[];
  locale: string;
  compact?: boolean;
}) {
  if (!visuals || visuals.length === 0) return null;

  return (
    <div className="mt-3 space-y-3">
      {visuals.map((visual, idx) => {
        if (visual.kind === 'chart') {
          return <ChartVisualCard key={idx} visual={visual} locale={locale} compact={compact} />;
        }
        if (visual.kind === 'kpi_grid') {
          return <KpiGridVisualCard key={idx} visual={visual} />;
        }
        return <TableVisualCard key={idx} visual={visual} locale={locale} />;
      })}
    </div>
  );
}
