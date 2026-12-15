'use client';

import type { OfflineFarmSnapshot } from '@/lib/offline/offline-snapshot';
import type { Locale } from '@/lib/i18n/config';

export type OfflineViewSection = 'overview' | 'animals' | 'cuaderno' | 'pastures' | 'economy' | 'tools';

type OfflineSnapshotViewProps = {
  snapshot: OfflineFarmSnapshot;
  section: OfflineViewSection;
  locale: Locale;
  pendingCount: number;
};

type SnapshotRecord = Record<string, unknown>;

function recordValue(record: SnapshotRecord, key: string) {
  const value = record[key];
  return value == null ? '' : String(value);
}

function recordList(value: unknown, key?: string): SnapshotRecord[] {
  const source = key && value && typeof value === 'object' && !Array.isArray(value)
    ? (value as SnapshotRecord)[key]
    : value;
  return Array.isArray(source)
    ? source.filter((item): item is SnapshotRecord => Boolean(item && typeof item === 'object' && !Array.isArray(item)))
    : [];
}

function dateLabel(value: string, locale: Locale) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(locale);
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-border bg-card px-4 py-4 shadow-sm">
      <p className="text-2xl font-bold tracking-tight text-foreground">{value}</p>
      <p className="mt-1 text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

function RecordList({ rows, locale, emptyLabel, titleKey, dateKey, detailKey }: {
  rows: SnapshotRecord[];
  locale: Locale;
  emptyLabel: string;
  titleKey: string;
  dateKey: string;
  detailKey?: string;
}) {
  if (rows.length === 0) {
    return <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">{emptyLabel}</p>;
  }

  return (
    <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
      {rows.slice(0, 100).map((row, index) => (
        <div key={recordValue(row, 'id') || `${titleKey}-${index}`} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">{recordValue(row, titleKey) || '—'}</p>
            {detailKey ? <p className="mt-1 text-xs text-muted-foreground">{recordValue(row, detailKey)}</p> : null}
          </div>
          <p className="shrink-0 text-xs text-muted-foreground">{dateLabel(recordValue(row, dateKey), locale)}</p>
        </div>
      ))}
    </div>
  );
}

export function OfflineSnapshotView({ snapshot, section, locale, pendingCount }: OfflineSnapshotViewProps) {
  const isGalician = locale === 'gl';
  const health = recordList(snapshot.health, 'treatments');
  const reproduction = recordList(snapshot.reproduction, 'pregnancyChecks');
  const pastures = recordList(snapshot.pastures, 'pastures');
  const fieldActivities = recordList(snapshot.pastures, 'fieldActivities');
  const economy = snapshot.economy;
  const transactions = recordList(economy, 'transactions');
  const dairyProduction = recordList(snapshot.dairy.operations, 'production');
  const dairySamples = recordList(snapshot.dairy.operations, 'samples');
  const dairyDeliveries = recordList(snapshot.dairy.commercial, 'deliveries');
  const dairyBatches = recordList(snapshot.dairy.processing, 'batches');
  const transactionSummary = economy.transactionSummary && typeof economy.transactionSummary === 'object'
    ? economy.transactionSummary as SnapshotRecord
    : null;
  const emptyLabel = isGalician ? 'Non hai datos nesta copia local.' : 'No hay datos en esta copia local.';

  if (section === 'overview') {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label={isGalician ? 'Animais' : 'Animales'} value={snapshot.animals.length} />
          <Metric label="Lotes" value={snapshot.lots.length} />
          <Metric label={isGalician ? 'Alertas abertas' : 'Alertas abiertas'} value={snapshot.alerts.length} />
          <Metric label={isGalician ? 'Cambios pendentes' : 'Cambios pendientes'} value={pendingCount} />
          {snapshot.dairy.status !== 'unavailable' && recordValue(snapshot.farm, 'farmType') === 'dairy_cattle' ? <Metric label={isGalician ? 'Rexistros de leite' : 'Registros de leche'} value={dairyProduction.length} /> : null}
        </div>
        <RecordList rows={snapshot.alerts} locale={locale} emptyLabel={emptyLabel} titleKey="title" dateKey="dueDate" detailKey="description" />
      </div>
    );
  }

  if (section === 'animals') {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Metric label={isGalician ? 'Animais rexistrados' : 'Animales registrados'} value={snapshot.animals.length} />
          <Metric label={isGalician ? 'Controis de xestación' : 'Controles de gestación'} value={reproduction.length} />
        </div>
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr><th className="px-4 py-3">Identificación</th><th className="px-4 py-3">Sexo</th><th className="px-4 py-3">{isGalician ? 'Estado' : 'Estado'}</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {snapshot.animals.slice(0, 200).map((animal, index) => (
                <tr key={recordValue(animal, 'id') || `animal-${index}`}>
                  <td className="px-4 py-3 font-semibold text-foreground">{recordValue(animal, 'earTag') || recordValue(animal, 'ear_tag') || recordValue(animal, 'name') || '—'}</td>
                  <td className="px-4 py-3 text-muted-foreground">{recordValue(animal, 'sex') || '—'}</td>
                  <td className="px-4 py-3 text-muted-foreground">{recordValue(animal, 'status') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {recordValue(snapshot.farm, 'farmType') === 'dairy_cattle' ? <RecordList rows={dairyProduction} locale={locale} emptyLabel={emptyLabel} titleKey="scope" dateKey="recordDate" detailKey="liters" /> : null}
      </div>
    );
  }

  if (section === 'cuaderno') {
    return <RecordList rows={snapshot.cuaderno} locale={locale} emptyLabel={emptyLabel} titleKey="title" dateKey="occurredAt" detailKey="description" />;
  }

  if (section === 'pastures') {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Metric label="Parcelas" value={pastures.length} />
          <Metric label={isGalician ? 'Actividades de campo' : 'Actividades de campo'} value={fieldActivities.length} />
        </div>
        <RecordList rows={pastures} locale={locale} emptyLabel={emptyLabel} titleKey="name" dateKey="updatedAt" detailKey="pastureStatus" />
      </div>
    );
  }

  if (section === 'economy') {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Metric label={isGalician ? 'Ingresos do mes' : 'Ingresos del mes'} value={transactionSummary ? recordValue(transactionSummary, 'incomeMonth') : '—'} />
          <Metric label={isGalician ? 'Gastos do mes' : 'Gastos del mes'} value={transactionSummary ? recordValue(transactionSummary, 'expensesMonth') : '—'} />
          <Metric label={isGalician ? 'Balance do mes' : 'Balance del mes'} value={transactionSummary ? recordValue(transactionSummary, 'balanceMonth') : '—'} />
        </div>
        <RecordList rows={transactions} locale={locale} emptyLabel={emptyLabel} titleKey="description" dateKey="date" detailKey="totalAmount" />
        {recordValue(snapshot.farm, 'farmType') === 'dairy_cattle' ? <>
          <RecordList rows={dairyDeliveries} locale={locale} emptyLabel={emptyLabel} titleKey="receiptNumber" dateKey="collectedAt" detailKey="liters" />
          <RecordList rows={dairyBatches} locale={locale} emptyLabel={emptyLabel} titleKey="batchCode" dateKey="startedAt" detailKey="status" />
        </> : null}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <RecordList rows={snapshot.documents} locale={locale} emptyLabel={emptyLabel} titleKey="title" dateKey="documentDate" detailKey="documentType" />
      <RecordList rows={health} locale={locale} emptyLabel={emptyLabel} titleKey="description" dateKey="treatmentDate" detailKey="status" />
      {recordValue(snapshot.farm, 'farmType') === 'dairy_cattle' ? <RecordList rows={dairySamples} locale={locale} emptyLabel={emptyLabel} titleKey="sampleCode" dateKey="sampledAt" detailKey="status" /> : null}
    </div>
  );
}
