'use client';

import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FileSpreadsheet, FileText, LoaderCircle } from 'lucide-react';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { generateOperationalReportAction, saveOperationalReportAction, deleteSavedOperationalReportAction } from '@/app/dashboard/operational-reports.actions';
import { operationalReportFieldCatalog, getOperationalReportTemplate } from '@/lib/domain/reports/operational-report.rules';
import type { OperationalReportConfig, OperationalReportResult, OperationalReportSource } from '@/lib/domain/reports/operational-report.types';
import type { SavedOperationalReport, ReportRecurrence } from '@/lib/domain/reports/saved-report.service';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

type Labels = Messages['dashboard']['operationalReports'];
type LabelMap = Record<string, string>;

const sourceKeys: OperationalReportSource[] = ['animals', 'breeding', 'treatments', 'weights', 'economy', 'documents', 'grazing', 'lot_history'];
const defaultConfig: OperationalReportConfig = {
  title: 'Informe personalizado',
  source: 'animals',
  columns: ['earTag', 'name', 'sex', 'birthDate', 'status'],
  filters: [],
  sortField: 'earTag',
  sortDirection: 'asc',
  display: 'table',
};

function formatCell(value: unknown, locale: Locale, labels: Labels, fieldType?: string) {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? labels.yes : labels.no;
  if (fieldType === 'date' && typeof value === 'string') {
    const date = new Date(`${value}T12:00:00`);
    if (!Number.isNaN(date.getTime())) return new Intl.DateTimeFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', { dateStyle: 'medium' }).format(date);
  }
  if (typeof value === 'number') return new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', { maximumFractionDigits: 2 }).format(value);
  const raw = String(value);
  return (labels.values as Record<string, string>)[raw] ?? raw;
}

function resultErrorMessage(error: unknown, labels: Labels) {
  if (!(error instanceof Error)) return labels.exportError;
  if (error.message.includes('chart_group_required')) return labels.chartGroupRequired;
  if (error.message === 'billing_feature_unavailable') return labels.upgradeText;
  return labels.exportError;
}

export function OperationalReportsBuilder({ farmId, locale, labels, savedReports = [], initialPresetId, initialSnapshot, reportRuns = [] }: { farmId: string; locale: Locale; labels: Labels; savedReports?: SavedOperationalReport[]; initialPresetId?: string; initialSnapshot?: { id: string; config: OperationalReportConfig; result: OperationalReportResult } | null; reportRuns?: Array<{ id: string; title: string; completedAt: string; status: 'completed' | 'failed' }> }) {
  const fieldLabels = labels.fields as LabelMap;
  const valueLabels = labels.values as LabelMap;
  const [activeTab, setActiveTab] = useState<'templates' | 'custom'>('templates');
  const [config, setConfig] = useState<OperationalReportConfig>(() => initialSnapshot?.config ?? savedReports.find((preset) => preset.id === initialPresetId)?.config ?? defaultConfig);
  const [presets, setPresets] = useState(savedReports);
  const [recurrence, setRecurrence] = useState<ReportRecurrence>(() => savedReports.find((preset) => preset.id === initialPresetId)?.recurrence ?? 'none');
  const [isSavingPreset, setIsSavingPreset] = useState(false);
  const [presetMessage, setPresetMessage] = useState<string | null>(null);
  const [report, setReport] = useState<OperationalReportResult | null>(initialSnapshot?.result ?? null);
  const [snapshotId, setSnapshotId] = useState(initialSnapshot?.id ?? null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [exporting, setExporting] = useState<'pdf' | 'xlsx' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const availableFields = operationalReportFieldCatalog[config.source];
  const fieldMap = useMemo(() => new Map(availableFields.map((field) => [field.id, field])), [availableFields]);

  function updateConfig(update: Partial<OperationalReportConfig>) {
    setSnapshotId(null); setReport(null);
    setConfig((current) => ({ ...current, ...update }));
  }

  async function generate(nextConfig = config) {
    setSnapshotId(null);
    setIsGenerating(true);
    setErrorMessage(null);
    try {
      const result = await generateOperationalReportAction(farmId, nextConfig, locale);
      setConfig(nextConfig);
      setReport(result);
    } catch (error) {
      setErrorMessage(resultErrorMessage(error, labels));
    } finally {
      setIsGenerating(false);
    }
  }

  async function openTemplate(templateId: 'reproductive_status' | 'calf_deadlines' | 'growth' | 'maternal_history' | 'grazing_history' | 'lot_history') {
    const template = getOperationalReportTemplate(templateId);
    const nextConfig: OperationalReportConfig = {
      ...template,
      title: ({ reproductive_status: labels.reproductiveTemplate, calf_deadlines: labels.calfTemplate, growth: labels.growthTemplate, maternal_history: labels.maternalTemplate, grazing_history: labels.grazingTemplate, lot_history: labels.lotHistoryTemplate })[templateId].title,
      columns: [...template.columns],
      filters: template.filters.map((filter) => ({ ...filter })) as OperationalReportConfig['filters'],
    };
    setActiveTab('templates');
    await generate(nextConfig);
  }

  function updateFilter(index: number, update: Partial<OperationalReportConfig['filters'][number]>) {
    const filters = config.filters.map((filter, filterIndex) => filterIndex === index ? { ...filter, ...update } : filter);
    const target = filters[index];
    const fieldType = availableFields.find((field) => field.id === target?.field)?.type;
    if (target && (target.operator === 'before' || target.operator === 'after') && fieldType !== 'date' && fieldType !== 'number') {
      target.operator = 'equals';
    }
    updateConfig({ filters });
  }

  async function savePreset() {
    if (isSavingPreset) return;
    setIsSavingPreset(true); setPresetMessage(null);
    try { setPresets(await saveOperationalReportAction(farmId, config, locale, recurrence)); setPresetMessage(labels.presetSaved); }
    catch { setPresetMessage(labels.presetError); }
    finally { setIsSavingPreset(false); }
  }
  async function deletePreset(id: string) {
    if (isSavingPreset) return;
    setIsSavingPreset(true); setPresetMessage(null);
    try { setPresets(await deleteSavedOperationalReportAction(farmId, id)); }
    catch { setPresetMessage(labels.presetError); }
    finally { setIsSavingPreset(false); }
  }

  async function download(format: 'pdf' | 'xlsx') {
    setExporting(format);
    setErrorMessage(null);
    try {
      const response = await fetch('/api/reports/operational-export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ farmId, locale, format, config, ...(snapshotId ? { snapshotId } : {}) }),
      });
      if (!response.ok) throw new Error('export_failed');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const name = config.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase();
      anchor.href = url;
      anchor.download = `${name || 'informe-gandeo'}.${format}`;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setErrorMessage(labels.exportError);
    } finally {
      setExporting(null);
    }
  }

  const chartRows = useMemo(() => {
    if (!report || !config.groupField) return [];
    const counts = new Map<string, number>();
    for (const row of report.rows) {
      const key = String(row[config.groupField] ?? '—');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()].map(([name, count]) => ({ name: valueLabels[name] ?? name, count })).slice(0, 20);
  }, [config.groupField, report, valueLabels]);

  const visibleGroups = useMemo(() => {
    if (!report || !config.groupField || config.display === 'bar') return [{ label: null as string | null, rows: report?.rows ?? [] }];
    const groups = new Map<string, typeof report.rows>();
    for (const row of report.rows) {
      const key = String(row[config.groupField] ?? '—');
      groups.set(key, [...(groups.get(key) ?? []), row]);
    }
    return [...groups.entries()].map(([key, rows]) => ({ label: valueLabels[key] ?? key, rows }));
  }, [config.display, config.groupField, report, valueLabels]);

  function renderReportTable(rows: OperationalReportResult['rows'], groupIndex: number) {
    if (!report) return null;
    return (
      <div key={groupIndex} className="overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-max border-collapse text-left text-sm">
          <thead className="bg-muted/70 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>{report.columns.map((column) => <th key={column} scope="col" className="whitespace-nowrap px-4 py-3">{fieldLabels[column] ?? column}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row, rowIndex) => (
              <tr key={`${groupIndex}-${rowIndex}`} className="hover:bg-muted/30">
                {report.columns.map((column) => (
                  <td key={column} className="max-w-80 whitespace-nowrap px-4 py-3 text-foreground">
                    {formatCell(row[column], locale, labels, fieldMap.get(column)?.type)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-card p-4" aria-label={labels.savedReports}>
        <h2 className="font-semibold">{labels.savedReports}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{labels.savedReportsText}</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="min-w-48 flex-1">
            <SearchableSelect name="reportRecurrence" value={recurrence} aria-label={labels.reportRecurrence}
              onValueChange={(value) => setRecurrence(value as ReportRecurrence)}
            >{(['none', 'weekly', 'monthly'] as const).map((value) => <option key={value} value={value}>{labels.recurrenceValues[value]}</option>)}</SearchableSelect>
          </div>
          <button type="button" onClick={() => void savePreset()} disabled={isSavingPreset} className="min-h-11 rounded-xl border border-primary/30 px-4 py-2 text-sm font-semibold text-primary disabled:opacity-50">{labels.savePreset}</button>
        </div>
        {presetMessage ? <p role="status" className="mt-2 text-sm">{presetMessage}</p> : null}
        <ul className="mt-3 space-y-2">
          {presets.map((preset) => <li key={preset.id} className="flex items-center gap-2 rounded-xl border border-border p-2">
            <button type="button" onClick={() => { setRecurrence(preset.recurrence); setActiveTab('custom'); void generate(preset.config); }} className="min-h-11 min-w-0 flex-1 text-left text-sm font-semibold">{preset.config.title}<span className="block text-xs font-normal text-muted-foreground">{labels.recurrenceValues[preset.recurrence]}</span></button>
            <button type="button" disabled={isSavingPreset} onClick={() => void deletePreset(preset.id)} className="min-h-11 px-3 text-xs text-muted-foreground disabled:opacity-50" aria-label={`${labels.deletePreset}: ${preset.config.title}`}>{labels.deletePreset}</button>
          </li>)}
        </ul>
      </section>
      {reportRuns.length ? <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="font-semibold">{labels.generatedReports}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{labels.generatedReportsText}</p>
        <ul className="mt-3 space-y-2">{reportRuns.map((run) => <li key={run.id}>{run.status === 'failed' ? <p className="rounded-xl border border-border p-3 text-sm"><span className="font-semibold">{run.title}</span><span className="mt-1 block text-xs text-muted-foreground">{labels.scheduledReportFailed}</span></p> : <a href={`?farm=${encodeURIComponent(farmId)}&snapshot=${encodeURIComponent(run.id)}`} className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm font-semibold"><span>{run.title}</span><span className="text-xs font-normal text-muted-foreground">{new Intl.DateTimeFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(run.completedAt))}</span></a>}</li>)}</ul>
      </section> : null}
      <div className="rounded-3xl border border-border bg-card p-5 shadow-sm md:p-7">
        <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label={labels.templatesTitle}>
          <button type="button" role="tab" aria-selected={activeTab === 'templates'} onClick={() => setActiveTab('templates')} className={`min-h-11 rounded-full px-4 py-2 text-sm font-semibold ${activeTab === 'templates' ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'}`}>
            {labels.templatesTitle}
          </button>
          <button type="button" role="tab" aria-selected={activeTab === 'custom'} onClick={() => setActiveTab('custom')} className={`min-h-11 rounded-full px-4 py-2 text-sm font-semibold ${activeTab === 'custom' ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'}`}>
            {labels.customTab}
          </button>
        </div>

        {activeTab === 'templates' ? (
          <div>
            <div className="mb-5">
              <h2 className="text-xl font-semibold text-foreground">{labels.templatesTitle}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{labels.templatesDescription}</p>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <article className="flex flex-col rounded-2xl border border-border bg-background p-5">
                <h3 className="text-lg font-semibold text-foreground">{labels.reproductiveTemplate.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">{labels.reproductiveTemplate.description}</p>
                <button type="button" onClick={() => void openTemplate('reproductive_status')} disabled={isGenerating} className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                  {isGenerating ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}{labels.reproductiveTemplate.open}
                </button>
              </article>
              <article className="flex flex-col rounded-2xl border border-border bg-background p-5">
                <h3 className="text-lg font-semibold text-foreground">{labels.calfTemplate.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">{labels.calfTemplate.description}</p>
                <button type="button" onClick={() => void openTemplate('calf_deadlines')} disabled={isGenerating} className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                  {isGenerating ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}{labels.calfTemplate.open}
                </button>
              </article>
              {(['growth', 'maternal_history', 'grazing_history', 'lot_history'] as const).map((id) => {
                const templateLabels = ({ growth: labels.growthTemplate, maternal_history: labels.maternalTemplate, grazing_history: labels.grazingTemplate, lot_history: labels.lotHistoryTemplate })[id];
                return <article key={id} className="flex flex-col rounded-2xl border border-border bg-background p-5">
                  <h3 className="text-lg font-semibold text-foreground">{templateLabels.title}</h3>
                  <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">{templateLabels.description}</p>
                  <button type="button" onClick={() => void openTemplate(id)} disabled={isGenerating} className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                    {isGenerating ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}{templateLabels.open}
                  </button>
                </article>;
              })}
            </div>
            <aside className="mt-5 rounded-2xl border border-info/30 bg-info/5 p-4 text-sm leading-6 text-muted-foreground">
              <p>{labels.calfRuleText}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                <a className="font-semibold text-primary underline underline-offset-4" href="https://www.terneragallega.com/noticias/es/nota-informativa-23-04-2024-actualizacion-das-condicions-para-o-movemento-de-bovinos-con-destino-a-matadoiro-e-consecuencia-no-requisito-de-idade-ternera-gallega-suprema" target="_blank" rel="noreferrer">{labels.councilSource}</a>
                <a className="font-semibold text-primary underline underline-offset-4" href="https://www.xunta.gal/dog/Publicados/2024/20240507/AnuncioG0528-290424-0001_es.html" target="_blank" rel="noreferrer">{labels.specificationSource}</a>
              </div>
            </aside>
          </div>
        ) : (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-foreground">{labels.customTitle}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{labels.customDescription}</p>
            </div>


            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-sm font-medium text-foreground">
                {labels.sourceLabel}
                <SearchableSelect value={config.source} onValueChange={(value) => {
                  const source = value as OperationalReportSource;
                  const fields = operationalReportFieldCatalog[source];
                  setConfig((current) => ({ ...current, source, columns: fields.slice(0, 5).map((field) => field.id), filters: [], sortField: undefined, groupField: undefined }));
                  setReport(null);
                }} className="mt-1.5 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-normal text-foreground">
                  {sourceKeys.map((source) => <option key={source} value={source}>{labels.sources[source]}</option>)}
                </SearchableSelect>
              </label>
              <label className="block text-sm font-medium text-foreground">
                {labels.reportName}
                <input value={config.title} maxLength={100} onChange={(event) => updateConfig({ title: event.target.value })} className="mt-1.5 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-normal text-foreground" />
              </label>
            </div>

            <fieldset>
              <legend className="text-sm font-semibold text-foreground">{labels.fieldsLabel}</legend>
              <p className="mt-1 text-xs text-muted-foreground">{labels.columnsHelp}</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {availableFields.map((field) => (
                  <label key={field.id} className="flex min-h-10 items-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground">
                    <input type="checkbox" checked={config.columns.includes(field.id)} disabled={!config.columns.includes(field.id) && config.columns.length >= 16} onChange={(event) => updateConfig({ columns: event.target.checked ? [...config.columns, field.id] : config.columns.filter((column) => column !== field.id) })} className="size-4 accent-primary" />
                    <span>{fieldLabels[field.id] ?? field.id}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <section aria-labelledby="report-filters-title">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id="report-filters-title" className="text-sm font-semibold text-foreground">{labels.filtersLabel}</h3>
                <button type="button" onClick={() => updateConfig({ filters: [...config.filters, { field: availableFields[0].id, operator: 'equals', value: '' }] })} disabled={config.filters.length >= 5} className="min-h-10 rounded-xl border border-border bg-background px-3 py-2 text-sm font-semibold text-foreground disabled:opacity-50">{labels.addFilter}</button>
              </div>
              <div className="mt-3 space-y-2">
                {config.filters.map((filter, index) => (
                  <div key={`${index}-${filter.field}`} className="grid gap-2 rounded-xl border border-border bg-background p-3 md:grid-cols-[1fr_1fr_1fr_auto]">
                    <label className="text-xs font-medium text-muted-foreground">{labels.filterField}
                      <SearchableSelect value={filter.field} onValueChange={(value) => updateFilter(index, { field: value })} className="mt-1 min-h-10 w-full rounded-lg border border-border bg-card px-2 text-sm text-foreground">
                        {availableFields.map((field) => <option key={field.id} value={field.id}>{fieldLabels[field.id] ?? field.id}</option>)}
                      </SearchableSelect>
                    </label>
                    <label className="text-xs font-medium text-muted-foreground">{labels.operator}
                      <SearchableSelect value={filter.operator} onValueChange={(value) => updateFilter(index, { operator: value as OperationalReportConfig['filters'][number]['operator'] })} className="mt-1 min-h-10 w-full rounded-lg border border-border bg-card px-2 text-sm text-foreground">
                        {Object.entries(labels.operators).filter(([key]) => !['before', 'after'].includes(key) || ['date', 'number'].includes(fieldMap.get(filter.field)?.type ?? '')).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                      </SearchableSelect>
                    </label>
                    <label className="text-xs font-medium text-muted-foreground">{labels.filterValue}
                      <input value={filter.value ?? ''} disabled={filter.operator === 'empty' || filter.operator === 'not_empty'} onChange={(event) => updateFilter(index, { value: event.target.value })} placeholder={labels.filterValuePlaceholder} className="mt-1 min-h-10 w-full rounded-lg border border-border bg-card px-2 text-sm text-foreground disabled:opacity-50" />
                    </label>
                    <button type="button" onClick={() => updateConfig({ filters: config.filters.filter((_, filterIndex) => filterIndex !== index) })} aria-label={labels.removeFilter} title={labels.removeFilter} className="mt-4 min-h-10 rounded-lg px-3 text-sm font-semibold text-danger hover:bg-danger/10">×</button>
                  </div>
                ))}
              </div>
            </section>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <label className="block text-sm font-medium text-foreground">{labels.sortLabel}
                <SearchableSelect value={config.sortField ?? ''} onValueChange={(value) => updateConfig({ sortField: value || undefined })} className="mt-1.5 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-normal text-foreground">
                  <option value="">{labels.sortNone}</option>{availableFields.map((field) => <option key={field.id} value={field.id}>{fieldLabels[field.id] ?? field.id}</option>)}
                </SearchableSelect>
              </label>
              <label className="block text-sm font-medium text-foreground">{labels.sortDirectionLabel}
                <SearchableSelect value={config.sortDirection} onValueChange={(value) => updateConfig({ sortDirection: value as 'asc' | 'desc' })} className="mt-1.5 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-normal text-foreground">
                  <option value="asc">{labels.sortDirection.asc}</option><option value="desc">{labels.sortDirection.desc}</option>
                </SearchableSelect>
              </label>
              <label className="block text-sm font-medium text-foreground">{labels.groupLabel}
                <SearchableSelect value={config.groupField ?? ''} onValueChange={(value) => updateConfig({ groupField: value || undefined })} className="mt-1.5 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-normal text-foreground">
                  <option value="">{labels.noGroup}</option>{availableFields.filter((field) => field.type === 'text' || field.type === 'boolean').map((field) => <option key={field.id} value={field.id}>{fieldLabels[field.id] ?? field.id}</option>)}
                </SearchableSelect>
              </label>
              <label className="block text-sm font-medium text-foreground">{labels.displayLabel}
                <SearchableSelect value={config.display} onValueChange={(value) => updateConfig({ display: value as 'table' | 'bar' })} className="mt-1.5 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-normal text-foreground">
                  <option value="table">{labels.displayTable}</option><option value="bar">{labels.displayBar}</option>
                </SearchableSelect>
              </label>
            </div>
            <button type="button" onClick={() => void generate()} disabled={isGenerating || config.columns.length === 0 || (config.display === 'bar' && !config.groupField)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50">
              {isGenerating ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}{isGenerating ? labels.generating : labels.generate}
            </button>
          </div>
        )}

        {errorMessage ? <p role="alert" className="mt-5 rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm text-danger">{errorMessage}</p> : null}
      </div>

      {report ? (
        <section className="rounded-3xl border border-border bg-card p-5 shadow-sm md:p-7" aria-labelledby="operational-report-result-title">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id="operational-report-result-title" className="text-xl font-semibold text-foreground">{labels.resultTitle}: {report.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{labels.resultsCount.replace('{count}', new Intl.NumberFormat(locale === 'gl' ? 'gl-ES' : 'es-ES').format(report.totalCount))} · {labels.generatedAt} {new Intl.DateTimeFormat(locale === 'gl' ? 'gl-ES' : 'es-ES', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(report.generatedAt))}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void download('pdf')} disabled={exporting !== null} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-sm font-semibold text-foreground disabled:opacity-50">
                {exporting === 'pdf' ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <FileText className="size-4" aria-hidden="true" />}{labels.exportPdf}
              </button>
              <button type="button" onClick={() => void download('xlsx')} disabled={exporting !== null} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-sm font-semibold text-foreground disabled:opacity-50">
                {exporting === 'xlsx' ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <FileSpreadsheet className="size-4" aria-hidden="true" />}{labels.exportXlsx}
              </button>
            </div>
          </div>
          {report.truncated ? <p className="mt-4 rounded-xl border border-warning/30 bg-warning/5 p-3 text-sm text-foreground">{labels.truncated.replaceAll('{limit}', '1000')}</p> : null}
          {report.rows.length === 0 ? <p className="mt-5 rounded-xl bg-muted/50 p-5 text-sm text-muted-foreground">{labels.noRows}</p> : (
            <div className="mt-5 space-y-6">
              {config.display === 'bar' && config.groupField ? (
                <div className="h-72 w-full rounded-2xl border border-border bg-background p-4" role="img" aria-label={`${labels.displayBar}: ${fieldLabels[config.groupField] ?? config.groupField}`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartRows} margin={{ top: 8, right: 12, bottom: 42, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="name" angle={-25} textAnchor="end" interval={0} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                      <Tooltip />
                      <Bar dataKey="count" name={labels.chartCount} fill="var(--primary)" radius={[7, 7, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : null}
              {visibleGroups.map((group, index) => (
                <div key={`${group.label ?? 'all'}-${index}`} className="space-y-2">
                  {group.label ? <h3 className="text-sm font-semibold text-foreground">{labels.group.replace('{label}', fieldLabels[config.groupField ?? ''] ?? '').replace('{value}', group.label)} <span className="text-muted-foreground">({group.rows.length})</span></h3> : null}
                  {renderReportTable(group.rows, index)}
                </div>
              ))}
            </div>
          )}
          {report.notes.length ? <aside className="mt-5 rounded-2xl bg-muted/50 p-4 text-sm leading-6 text-muted-foreground"><h3 className="mb-1 font-semibold text-foreground">{labels.notesTitle}</h3>{report.notes.map((note, index) => <p key={index}>{note}</p>)}</aside> : null}
        </section>
      ) : null}
    </div>
  );
}
