import { buildCashFlow } from '@/lib/domain/accounting/reports/cash-flow';
import { buildEquityChanges } from '@/lib/domain/accounting/reports/equity-changes';
import { buildFormalBalanceSheet } from '@/lib/domain/accounting/reports/balance-sheet';
import { buildProfitAndLoss } from '@/lib/domain/accounting/reports/profit-and-loss';
import { buildFinancialDiagnosis } from '@/lib/domain/accounting/reports/financial-diagnosis';
import { calculateFinancialRatios } from '@/lib/domain/accounting/reports/financial-ratios';
import type { FinancialReadModel, StatementLine } from '@/lib/domain/accounting/reports/financial-report.types';
import { assessFinancialReportQuality } from '@/lib/domain/accounting/reports/report-quality';
import { buildTrialBalance } from '@/lib/domain/accounting/reports/trial-balance';
import type { Messages } from '@/lib/i18n/request';

const euros = (cents: number | null, locale: string) =>
  cents === null ? '—' : new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(cents / 100);

const number = (value: number, locale: string) =>
  new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);

function StatementLines({ lines, locale }: { lines: StatementLine[]; locale: 'es' | 'gl' }) {
  return (
    <div className="divide-y divide-border/70">
      {lines.map((line) => (
        <div key={line.code} className="flex items-baseline justify-between gap-4 py-3 text-sm">
          <span className="min-w-0 text-muted-foreground">
            <span className="mr-2 font-mono text-xs text-muted-foreground/70">{line.code}</span>
            <span>{line.label}</span>
          </span>
          <span className="shrink-0 font-semibold tabular-nums">{euros(line.currentCents, locale)}</span>
        </div>
      ))}
    </div>
  );
}

function StatementGroup({
  title,
  section,
  locale,
}: {
  title: string;
  section: { lines: StatementLine[]; totalCents: number };
  locale: 'es' | 'gl';
}) {
  return (
    <div className="rounded-2xl border border-border/80 bg-background/30 p-4">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="font-semibold tabular-nums">{euros(section.totalCents, locale)}</span>
      </div>
      {section.lines.length ? <StatementLines lines={section.lines} locale={locale} /> : <p className="pt-3 text-sm text-muted-foreground">—</p>}
    </div>
  );
}

function ReportSection({
  title,
  description,
  children,
  open = false,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  open?: boolean;
}) {
  return (
    <details open={open} className="gandeo-surface group overflow-hidden rounded-[1.75rem]">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-4 p-5 marker:hidden md:p-6">
        <span>
          <span className="block text-lg font-bold tracking-tight">{title}</span>
          <span className="mt-1 block max-w-3xl text-sm leading-6 text-muted-foreground">{description}</span>
        </span>
        <span aria-hidden="true" className="mt-1 grid size-8 shrink-0 place-items-center rounded-full border border-border text-lg text-muted-foreground transition-transform group-open:rotate-180">⌄</span>
      </summary>
      <div className="border-t border-border/80 p-5 md:p-6">{children}</div>
    </details>
  );
}

export function FinancialStatementsPanel({ model, locale, copy }: { model: FinancialReadModel; locale: 'es' | 'gl'; copy: Messages['dashboard']['professionalFinance'] }) {
  const quality = assessFinancialReportQuality(model);
  const balance = buildFormalBalanceSheet(model);
  const pnl = buildProfitAndLoss(model);
  const equityChanges = buildEquityChanges(model);
  const cashFlow = buildCashFlow(model);
  const trial = buildTrialBalance(model);
  const ratios = calculateFinancialRatios(model);
  const diagnosis = buildFinancialDiagnosis({ ratios, dataQuality: quality });
  const ratioCopy = copy.ratios as Record<string, { label: string; what: string; read: string } | string>;
  const findingCopy = (id: string, fallback: string) => {
    const key = id === 'liquidity_action' ? 'liquidityAction' : id === 'liquidity' ? 'liquidity' : id === 'debt' ? 'debtRisk' : '';
    const value = key ? copy.diagnosis[key as keyof typeof copy.diagnosis] : undefined;
    return typeof value === 'string' ? value : fallback;
  };
  const statementLabel = (line: StatementLine) => {
    if (line.code === '129R') return copy.balance.result;
    if (line.code === 'I') return copy.profitAndLoss.revenue;
    if (line.code === 'G') return copy.profitAndLoss.expenses;
    if (line.code === 'R') return copy.profitAndLoss.result;
    return line.label;
  };
  const formattedDate = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(model.generatedAt));

  return (
    <div className="space-y-5">
      <section className="gandeo-surface rounded-[1.75rem] p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">{copy.eyebrow}</p>
            <h2 className="mt-2 text-xl font-bold tracking-tight">{model.entityName}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{copy.scope.replace('{from}', model.from).replace('{to}', model.to)}</p>
          </div>
          <p className="text-right text-xs text-muted-foreground">{copy.generated.replace('{date}', formattedDate)}</p>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          [copy.summary.assets, balance.totalAssetsCents],
          [copy.summary.result, pnl.profitCents],
          [copy.summary.revenue, pnl.revenueCents],
          [copy.summary.cash, cashFlow.netCashFlowCents],
        ].map(([label, value]) => (
          <article key={String(label)} className="gandeo-surface rounded-2xl p-4 md:p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
            <p className="mt-3 text-xl font-bold tabular-nums md:text-2xl">{euros(Number(value), locale)}</p>
          </article>
        ))}
      </div>

      <ReportSection title={copy.balance.title} description={copy.balance.description} open>
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="space-y-4">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">{copy.balance.assets}</p>
            <StatementGroup title={copy.balance.assetsNonCurrent} section={balance.assets.nonCurrent} locale={locale} />
            <StatementGroup title={copy.balance.assetsCurrent} section={balance.assets.current} locale={locale} />
            <div className="flex items-center justify-between border-t border-border pt-4 text-base font-bold"><span>{copy.balance.totalAssets}</span><span className="tabular-nums">{euros(balance.totalAssetsCents, locale)}</span></div>
          </div>
          <div className="space-y-4">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">{copy.balance.totalEquityLiabilities}</p>
            <StatementGroup title={copy.balance.equity} section={balance.equity} locale={locale} />
            <StatementGroup title={copy.balance.liabilitiesNonCurrent} section={balance.liabilities.nonCurrent} locale={locale} />
            <StatementGroup title={copy.balance.liabilitiesCurrent} section={balance.liabilities.current} locale={locale} />
            <div className="flex items-center justify-between border-t border-border pt-4 text-base font-bold"><span>{copy.balance.totalEquityLiabilities}</span><span className="tabular-nums">{euros(balance.totalEquityAndLiabilitiesCents, locale)}</span></div>
          </div>
        </div>
        <div className={`mt-5 rounded-2xl border p-4 ${balance.balanced ? 'border-success/30 bg-success-muted/50' : 'border-warning/40 bg-warning-muted/50'}`}>
          <p className="font-semibold">{balance.balanced ? copy.balance.balanced : copy.balance.notBalanced}</p>
          <p className="mt-1 text-sm text-muted-foreground">{balance.balanced ? copy.balance.balancedHelp : copy.balance.notBalancedHelp}</p>
        </div>
      </ReportSection>

      <ReportSection title={copy.profitAndLoss.title} description={copy.profitAndLoss.description} open>
        <div className="divide-y divide-border rounded-2xl border border-border bg-background/30 px-4">
          {pnl.lines.map((line) => <div key={line.code} className="flex items-center justify-between gap-4 py-4"><span className="font-medium">{statementLabel(line)}</span><span className={`font-bold tabular-nums ${line.code === 'R' && line.currentCents < 0 ? 'text-destructive' : ''}`}>{euros(line.currentCents, locale)}</span></div>)}
        </div>
        <p className={`mt-4 text-sm font-semibold ${pnl.profitCents >= 0 ? 'text-success' : 'text-destructive'}`}>{pnl.profitCents >= 0 ? copy.profitAndLoss.positive : copy.profitAndLoss.negative}</p>
      </ReportSection>

      <div className="grid gap-5 xl:grid-cols-2">
        <ReportSection title={copy.equityChanges.title} description={copy.equityChanges.description}>
          <div className="space-y-3">{[[copy.equityChanges.opening, equityChanges.openingEquityCents], [copy.equityChanges.ownerMovements, equityChanges.ownerMovementsCents], [copy.equityChanges.result, equityChanges.resultCents], [copy.equityChanges.closing, equityChanges.closingEquityCents]].map(([label, value], index) => <div key={String(label)} className={`flex items-center justify-between gap-4 py-2 ${index === 3 ? 'border-t border-border pt-4 font-bold' : ''}`}><span className="text-sm text-muted-foreground">{label}</span><span className="tabular-nums">{euros(typeof value === 'number' ? value : null, locale)}</span></div>)}</div>
        </ReportSection>
        <ReportSection title={copy.cashFlow.title} description={copy.cashFlow.description}>
          <div className="space-y-3">{[[copy.cashFlow.inflows, cashFlow.inflowsCents], [copy.cashFlow.outflows, -cashFlow.outflowsCents], [copy.cashFlow.net, cashFlow.netCashFlowCents]].map(([label, value], index) => <div key={String(label)} className={`flex items-center justify-between gap-4 py-2 ${index === 2 ? 'border-t border-border pt-4 font-bold' : ''}`}><span className="text-sm text-muted-foreground">{label}</span><span className="tabular-nums">{euros(Number(value), locale)}</span></div>)}</div>
        </ReportSection>
      </div>

      <ReportSection title={copy.trialBalance.title} description={copy.trialBalance.description}>
        <div className="overflow-x-auto rounded-2xl border border-border lg:overflow-visible">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="gandeo-table-sticky-head border-b border-border bg-muted text-left"><tr><th className="p-3">{copy.trialBalance.account}</th><th className="p-3">{copy.trialBalance.name}</th><th className="p-3 text-right">{copy.trialBalance.debit}</th><th className="p-3 text-right">{copy.trialBalance.credit}</th><th className="p-3 text-right">{copy.trialBalance.balance}</th></tr></thead>
            <tbody>{trial.lines.map((line) => <tr key={line.code} className="gandeo-motion-table-row border-t border-border/70"><td className="p-3 font-mono text-xs">{line.code}</td><td className="p-3">{line.label}</td><td className="p-3 text-right tabular-nums">{euros(line.debitCents, locale)}</td><td className="p-3 text-right tabular-nums">{euros(line.creditCents, locale)}</td><td className="p-3 text-right font-semibold tabular-nums">{euros(line.balanceCents, locale)}</td></tr>)}</tbody>
            <tfoot><tr className="border-t border-border bg-muted/70 font-bold"><td className="p-3" colSpan={2}>{copy.trialBalance.total}</td><td className="p-3 text-right tabular-nums">{euros(trial.totalDebitCents, locale)}</td><td className="p-3 text-right tabular-nums">{euros(trial.totalCreditCents, locale)}</td><td className="p-3 text-right tabular-nums">{euros(trial.totalDebitCents - trial.totalCreditCents, locale)}</td></tr></tfoot>
          </table>
        </div>
      </ReportSection>

      <ReportSection title={copy.ratios.title} description={copy.ratios.description} open>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {ratios.map((ratio) => {
            const details = ratioCopy[ratio.id];
            const safeDetails = typeof details === 'object' ? details : { label: ratio.label, what: ratio.formula, read: ratio.guidance };
            const statusLabel = ratio.status === 'favorable' ? copy.ratios.favorable : ratio.status === 'attention' ? copy.ratios.attention : copy.ratios.unavailable;
            const value = ratio.value === null ? '—' : ratio.unit === 'percent' ? `${number(ratio.value * 100, locale)} %` : number(ratio.value, locale);
            return <article key={ratio.id} className={`rounded-2xl border p-4 ${ratio.status === 'favorable' ? 'border-success/30 bg-success-muted/30' : ratio.status === 'attention' ? 'border-warning/30 bg-warning-muted/25' : 'border-border bg-background/30'}`}><div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{safeDetails.label}</h3><span className="rounded-full border border-current/20 px-2 py-1 text-[11px] font-bold">{statusLabel}</span></div><p className="mt-4 text-2xl font-bold tabular-nums">{value}</p><div className="mt-4 space-y-2 text-xs leading-5 text-muted-foreground"><p><strong className="text-foreground">{copy.ratios.whatMeasures}:</strong> {safeDetails.what}</p><p><strong className="text-foreground">{copy.ratios.howToRead}:</strong> {safeDetails.read}</p></div></article>;
          })}
        </div>
      </ReportSection>

      <ReportSection title={copy.diagnosis.title} description={copy.diagnosis.description}>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { title: copy.diagnosis.strengths, findings: diagnosis.strengths, color: 'text-success' },
            { title: copy.diagnosis.risks, findings: diagnosis.risks, color: 'text-warning' },
            { title: copy.diagnosis.actions, findings: diagnosis.actions, color: 'text-primary' },
          ].map(({ title, findings, color }) => <div key={title} className="rounded-2xl border border-border/80 bg-background/30 p-4"><h3 className={`font-semibold ${color}`}>{title}</h3>{findings.length ? <ul className="mt-3 space-y-2 text-sm leading-5">{findings.map((finding) => <li key={finding.id}>{findingCopy(finding.id, finding.message)}</li>)}</ul> : <p className="mt-3 text-sm leading-5 text-muted-foreground">{copy.diagnosis.noFindings}</p>}</div>)}
        </div>
      </ReportSection>

      <p className="px-1 text-xs leading-5 text-muted-foreground">{copy.preparationNote}</p>
    </div>
  );
}
