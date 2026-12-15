'use client';

import { Bell, ChevronDown, ClipboardList, History, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import {
  assignManagementPastureAction,
  createManagementFeedTemplateAction,
  createManagementSireExposureAction,
  moveManagementAnimalsAction,
  updateManagementAlertsAction,
} from '@/app/dashboard/management-actions';
import type { Locale } from '@/lib/i18n/config';
import type { ManagementOverview } from '@/lib/domain/management/management.types';

const templateLabels = {
  pasture: 'Pasto 100 %',
  pasture_grass_silage: 'Pasto + silo de hierba',
  hay_corn_silage: 'Hierba seca + silo de maíz',
  concentrate_hay: 'Pienso + hierba seca',
};

function copy(locale: Locale) {
  if (locale === 'gl') {
    return {
      title: 'Manexo e historial',
      intro: 'Rexistra cambios rápidos e consulta que fixo cada animal ao longo do ano.',
      year: 'Ano',
      pastureDays: 'Días-animal en pasto',
      pastureOnly: 'Días só a pasto',
      siloDays: 'Días con silo',
      estimatedCost: 'Custo estimado de alimentación',
      lots: 'Grupos operativos',
      animals: 'Animais',
      location: 'Localización',
      feeding: 'Alimentación',
      sire: 'Touros posibles',
      move: 'Cambiar animais de grupo',
      destination: 'Grupo de destino',
      effectiveDate: 'Data efectiva',
      moveButton: 'Gardar cambio',
      pasture: 'Asignar parcela',
      pastureSelect: 'Parcela',
      startDate: 'Desde',
      save: 'Gardar',
      template: 'Plantilla rápida',
      applyTemplate: 'Aplicar alimentación',
      animalStats: 'Estatísticas por animal',
      statsHint: 'Abre un animal para ver o historial. O custo é estimado e só se contan os días con datos.',
      animal: 'Animal',
      pastureColumn: 'Pasto',
      pastureOnlyColumn: 'Só pasto',
      siloColumn: 'Silo',
      hayColumn: 'Herba seca',
      concentrateColumn: 'Pienso',
      costColumn: 'Custo',
      timeline: 'Historial de manexo',
      noTimeline: 'Aínda non hai datos históricos para este ano.',
      possible: 'posible',
      unknown: 'sen confirmar',
      observed: 'observado',
      annual: 'Comparativa anual',
      annualHint: 'Os totais son días-animal, non animais únicos.',
      yearColumn: 'Ano',
      dataAnimals: 'Animais con datos',
      annualPasture: 'Días de pasto',
      annualSilo: 'Días de silo',
      annualCost: 'Custo estimado',
      exposure: 'Exposición a touros',
      exposureHint: 'Se non se viu a monta, garda o período como posible, non como certeza.',
      bull: 'Toro identificado',
      bullName: 'Ou nome do toro',
      certainty: 'Certeza',
      notes: 'Nota',
      addExposure: 'Gardar exposición',
      alerts: 'Avisos de manexo',
      alertsHint: 'Actívaos só se queres recibir recordatorios sobre datos incompletos ou revisións.',
      enable: 'Activar avisos',
      lotChanges: 'Cambios de grupo',
      incomplete: 'Datos incompletos',
      review: 'Revisión anual',
      alertSave: 'Gardar preferencias',
      noLot: 'Sen grupo',
      noFeed: 'Sen plan vixente',
      noPasture: 'Sen parcela vixente',
      noBulls: 'Non consta',
      current: 'actual',
      success: 'Cambio gardado.',
    };
  }
  return {
    title: 'Manejo e historial',
    intro: 'Registra cambios rápidos y consulta qué hizo cada animal a lo largo del año.',
    year: 'Año',
    pastureDays: 'Días-animal en pasto',
    pastureOnly: 'Días solo a pasto',
    siloDays: 'Días con silo',
    estimatedCost: 'Coste estimado de alimentación',
    lots: 'Grupos operativos',
    animals: 'Animales',
    location: 'Localización',
    feeding: 'Alimentación',
    sire: 'Toros posibles',
    move: 'Cambiar animales de grupo',
    destination: 'Grupo de destino',
    effectiveDate: 'Fecha efectiva',
    moveButton: 'Guardar cambio',
    pasture: 'Asignar parcela',
    pastureSelect: 'Parcela',
    startDate: 'Desde',
    save: 'Guardar',
    template: 'Plantilla rápida',
    applyTemplate: 'Aplicar alimentación',
    animalStats: 'Estadísticas por animal',
    statsHint: 'Abre un animal para ver su historial. El coste es estimado y solo se cuentan los días con datos.',
    animal: 'Animal',
    pastureColumn: 'Pasto',
    pastureOnlyColumn: 'Solo pasto',
    siloColumn: 'Silo',
    hayColumn: 'Hierba seca',
    concentrateColumn: 'Pienso',
    costColumn: 'Coste',
    timeline: 'Historial de manejo',
    noTimeline: 'Todavía no hay datos históricos para este año.',
    possible: 'posible',
    unknown: 'sin confirmar',
    observed: 'observado',
    annual: 'Comparativa anual',
    annualHint: 'Los totales son días-animal, no animales únicos.',
    yearColumn: 'Año',
    dataAnimals: 'Animales con datos',
    annualPasture: 'Días de pasto',
    annualSilo: 'Días de silo',
    annualCost: 'Coste estimado',
    exposure: 'Exposición a toros',
    exposureHint: 'Si no se vio la monta, guarda el periodo como posible, no como certeza.',
    bull: 'Toro identificado',
    bullName: 'O nombre del toro',
    certainty: 'Certeza',
    notes: 'Nota',
    addExposure: 'Guardar exposición',
    alerts: 'Avisos de manejo',
    alertsHint: 'Actívalos solo si quieres recibir recordatorios sobre datos incompletos o revisiones.',
    enable: 'Activar avisos',
    lotChanges: 'Cambios de grupo',
    incomplete: 'Datos incompletos',
    review: 'Revisión anual',
    alertSave: 'Guardar preferencias',
    noLot: 'Sin grupo',
    noFeed: 'Sin plan vigente',
    noPasture: 'Sin parcela vigente',
    noBulls: 'No consta',
    current: 'actual',
    success: 'Cambio guardado.',
  };
}

const managementErrorCopy: Record<string, string> = {
  lotFamilyConflict: 'Ese animal ya está en otro lote físico compatible.',
  lotDateBeforeMembership: 'La fecha es anterior a una pertenencia ya registrada.',
  lotDateInvalid: 'Revisa la fecha del cambio.',
  animalNotActive: 'Solo se pueden mover animales activos.',
  dateOrderInvalid: 'La fecha final no puede ser anterior a la inicial.',
  sireRequired: 'Indica un toro o escribe su nombre.',
  sireInvalid: 'El animal seleccionado no es un toro activo.',
  certaintyInvalid: 'Selecciona un nivel de certeza válido.',
  saveError: 'No se pudo guardar el cambio.',
};

function money(value: number) {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }).format(value);
}

function shortDate(value: string) {
  return value.split('-').reverse().join('/');
}

export function ManagementInsightsPanel({
  overview,
  farmId,
  locale,
  today,
  status,
  error,
}: {
  overview: ManagementOverview;
  farmId: string;
  locale: Locale;
  today: string;
  status?: string;
  error?: string;
}) {
  const labels = copy(locale);
  const gl = locale === 'gl';
  const [query, setQuery] = useState('');
  const search = gl ? 'Buscar por nome ou crotal' : 'Buscar por nombre o crotal';
  const filter = query.trim().toLowerCase();
  const matches = overview.animalStats.filter((item) => item.label.toLowerCase().includes(filter));
  const names = new Map(overview.animalStats.map((item) => [item.animalId, item.label]));
  const lotNames = new Map(overview.lots.map((lot) => [lot.id, lot.name]));
  const eventLabels = { lot: 'Grupo', pasture: labels.pastureSelect, feed: labels.feeding, sire: labels.exposure };
  const columns = [labels.pastureColumn, labels.pastureOnlyColumn, labels.siloColumn, labels.hayColumn, labels.concentrateColumn, labels.costColumn];
  const row = 'grid grid-cols-3 gap-x-2 gap-y-3 px-4 py-3 lg:grid-cols-[minmax(14rem,2.7fr)_repeat(6,minmax(0,1fr))] lg:items-center';
  const incomplete = overview.attention.find((item) => item.kind === 'incomplete');
  const review = overview.attention.find((item) => item.kind === 'review');
  const groups = [
    { title: gl ? 'Animais sen grupo físico' : 'Animales sin grupo físico', ids: incomplete?.animalIds ?? [], lookup: names },
    { title: gl ? 'Lotes sen plan de alimentación' : 'Lotes sin plan de alimentación', ids: incomplete?.lotIds ?? [], lookup: lotNames },
    { title: labels.review + ' - ' + overview.year, ids: review?.animalIds ?? [], lookup: names },
  ];
  const activeLots = overview.lotSnapshots;
  const activeAnimals = overview.animals.filter((animal) => animal.status === 'active');
  const bulls = activeAnimals.filter((animal) => animal.sex === 'male');
  const totals = useMemo(() => overview.annual.find((item) => item.year === overview.year) ?? overview.annual.at(-1), [overview]);

  return (
    <section className="mt-8 space-y-5 rounded-3xl border border-border bg-card p-4 shadow-sm md:p-6" data-management-panel>
      <div className="flex flex-col gap-3 border-b border-border pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Gandeo</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight">{labels.title}</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{labels.intro}</p>
        </div>
        <label className="text-sm font-medium">
          {labels.year}
          <SearchableSelect
            className="mt-1 block rounded-xl border border-border bg-background px-3 py-2 text-sm"
            value={String(overview.year)}
            onValueChange={(value) => {
              const url = new URL(window.location.href);
              url.searchParams.set('managementYear', value);
              window.location.assign(url.toString());
            }}
          >
            {[overview.year - 2, overview.year - 1, overview.year].map((year) => <option key={year} value={String(year)}>{year}</option>)}
          </SearchableSelect>
        </label>
      </div>

      {status === 'ok' && <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700">{labels.success}</p>}
      {error && <p className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{managementErrorCopy[error] ?? managementErrorCopy.saveError}</p>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={labels.pastureDays} value={String(totals?.animalDaysPasture ?? 0)} suffix="días" />
        <StatCard label={labels.pastureOnly} value={String(totals?.animalDaysPastureOnly ?? 0)} suffix="días" />
        <StatCard label={labels.siloDays} value={String(totals?.animalDaysSilo ?? 0)} suffix="días" />
        <StatCard label={labels.estimatedCost} value={money(totals?.estimatedFeedCostEur ?? 0)} />
      </div>

      <div className="space-y-3">
        <SectionHeading title={labels.lots} />
        <div className="grid gap-3 xl:grid-cols-2">
          {activeLots.map((snapshot) => (
            <article key={snapshot.lot.id} className="rounded-2xl border border-border bg-background p-4" data-management-lot={snapshot.lot.id}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold">{snapshot.lot.name}</h3>
                  <p className="text-xs text-muted-foreground">{snapshot.animalCount} {labels.animals.toLowerCase()} · {snapshot.lot.managementFamily}</p>
                </div>
                <span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary">{snapshot.lot.purpose}</span>
              </div>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                <InfoCell label={labels.location} value={snapshot.currentPastureName ?? labels.noPasture} />
                <InfoCell label={labels.feeding} value={snapshot.currentFeedPlanNames.join(', ') || labels.noFeed} />
                <InfoCell label={labels.sire} value={snapshot.currentSireNames.join(', ') || labels.noBulls} />
              </dl>
              <div className="mt-4 grid gap-2 border-t border-border pt-4 lg:grid-cols-3">
                <form action={moveManagementAnimalsAction} className="space-y-2 rounded-xl border border-border p-3">
                  <p className="text-xs font-semibold">{labels.move}</p>
                  <input type="hidden" name="farmId" value={farmId} />
                  <input type="hidden" name="animalIds" value={snapshot.animalIds.join(',')} />
                  <label className="block text-xs text-muted-foreground">{labels.destination}
                    <SearchableSelect name="lotId" required className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm">
                      <option value="">—</option>
                      {activeLots.filter((item) => item.lot.id !== snapshot.lot.id).map((item) => <option key={item.lot.id} value={item.lot.id}>{item.lot.name}</option>)}
                    </SearchableSelect>
                  </label>
                  <label className="block text-xs text-muted-foreground">{labels.effectiveDate}
                    <input name="effectiveDate" type="date" defaultValue={today} required className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm" />
                  </label>
                  <button type="submit" disabled={snapshot.animalIds.length === 0} className="w-full rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50">{labels.moveButton}</button>
                </form>

                <form action={assignManagementPastureAction} className="space-y-2 rounded-xl border border-border p-3">
                  <p className="text-xs font-semibold">{labels.pasture}</p>
                  <input type="hidden" name="farmId" value={farmId} />
                  <input type="hidden" name="lotId" value={snapshot.lot.id} />
                  <label className="block text-xs text-muted-foreground">{labels.pastureSelect}
                    <SearchableSelect name="pastureId" required className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm">
                      <option value="">—</option>
                      {overview.pastures.map((pasture) => <option key={pasture.id} value={pasture.id}>{pasture.name}</option>)}
                    </SearchableSelect>
                  </label>
                  <label className="block text-xs text-muted-foreground">{labels.startDate}
                    <input name="startDate" type="date" defaultValue={today} required className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm" />
                  </label>
                  <button type="submit" className="w-full rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-muted">{labels.save}</button>
                </form>

                <form action={createManagementFeedTemplateAction} className="space-y-2 rounded-xl border border-border p-3">
                  <p className="text-xs font-semibold">{labels.template}</p>
                  <input type="hidden" name="farmId" value={farmId} />
                  <input type="hidden" name="lotId" value={snapshot.lot.id} />
                  <label className="block text-xs text-muted-foreground">{labels.template}
                    <SearchableSelect name="template" required className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm">
                      {Object.entries(templateLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </SearchableSelect>
                  </label>
                  <label className="block text-xs text-muted-foreground">{labels.startDate}
                    <input name="startDate" type="date" defaultValue={today} required className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm" />
                  </label>
                  <button type="submit" className="w-full rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-muted">{labels.applyTemplate}</button>
                </form>
              </div>
            </article>
          ))}
          {activeLots.length === 0 && <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">{labels.noLot}</p>}
        </div>
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <SectionHeading title={labels.animalStats} />
            <p className="mt-1 text-xs text-muted-foreground">{labels.statsHint}</p>
          </div>
          <label className="flex w-full items-center gap-2 rounded-xl border border-border bg-background px-3 sm:w-72">
            <Search size={16} aria-hidden />
            <input type="search" aria-label={search} placeholder={search} value={query} onChange={(e) => setQuery(e.target.value)}
              className="min-w-0 flex-1 bg-transparent py-2 text-sm" />
          </label>
        </div>
        <div className="overflow-hidden rounded-2xl border border-border">
          <div aria-hidden className={row + ' hidden bg-muted/50 text-right text-xs font-medium text-muted-foreground lg:grid'}>
            <span className="text-left">{labels.animal}</span>
            {columns.map((column) => <span key={column}>{column}</span>)}
          </div>
          <div className="max-h-[34rem] divide-y divide-border overflow-y-auto">
            {matches.map((stats) => (
              <details key={stats.animalId} className="group open:bg-primary/5">
                <summary className={row + ' cursor-pointer list-none text-sm hover:bg-muted/40 [&::-webkit-details-marker]:hidden'}>
                  <span className="col-span-3 flex items-center gap-3 lg:col-span-1">
                    <ChevronDown size={16} className="shrink-0 text-primary group-open:rotate-180" aria-hidden />
                    <span className="min-w-0 break-words font-medium">
                      {stats.label}
                      <span className="block text-xs font-normal text-muted-foreground">{stats.currentLotNames.join(', ') || labels.noLot}</span>
                    </span>
                  </span>
                  {[stats.daysPasture, stats.daysPastureOnly, stats.daysSilo, stats.daysHay, stats.daysConcentrate, stats.estimatedFeedCostEur].map((value, index) => (
                    <span key={columns[index]} className="tabular-nums lg:text-right">
                      <span className="block text-xs text-muted-foreground lg:sr-only">{columns[index]} </span>
                      {index === 5 ? money(value) : value + ' d'}
                    </span>
                  ))}
                </summary>
                <div className="space-y-3 px-4 pb-4 text-sm lg:pl-11">
                  <h4 className="flex items-center gap-2 font-semibold text-primary"><History size={16} />{labels.timeline} - {overview.year}</h4>
                  {stats.possibleSires.length > 0 && <p>{labels.sire} - {stats.possibleSires.map((sire) => `${sire.label} (${labels[sire.certainty]})`).join(', ')}</p>}
                  {!stats.timeline.length && <p className="text-muted-foreground">{labels.noTimeline}</p>}
                  <ol className="space-y-2 border-l border-primary/30 pl-4">
                    {stats.timeline.map((entry) => (
                      <li key={entry.id} className="relative flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="absolute -left-[1.28rem] top-2 size-2 rounded-full bg-primary" />
                        <span className="text-xs tabular-nums text-muted-foreground">{shortDate(entry.startDate)}{entry.endDate !== entry.startDate && ' - ' + (entry.endDate ? shortDate(entry.endDate) : labels.current)}</span>
                        <span className="rounded-md bg-primary/10 px-2 py-1 text-xs font-medium text-primary">{eventLabels[entry.type]}</span>
                        <strong className="break-words">{entry.title}</strong>
                        {entry.type !== 'lot' && entry.detail && <span className="text-muted-foreground">{entry.detail}</span>}
                        {entry.certainty && <span>{labels[entry.certainty]}</span>}
                      </li>
                    ))}
                  </ol>
                </div>
              </details>
            ))}
            {!matches.length && <p className="p-4 text-sm text-muted-foreground">{gl ? 'Non hai animais que mostrar.' : 'No hay animales que mostrar.'}</p>}
          </div>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <div className="space-y-3">
          <SectionHeading title={labels.annual} />
          <p className="text-xs text-muted-foreground">{labels.annualHint}</p>
          <div className="overflow-x-auto rounded-2xl border border-border"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-muted/40 text-xs text-muted-foreground"><tr><th className="px-3 py-3">{labels.yearColumn}</th><th className="px-3 py-3">{labels.dataAnimals}</th><th className="px-3 py-3">{labels.annualPasture}</th><th className="px-3 py-3">{labels.annualSilo}</th><th className="px-3 py-3">{labels.annualCost}</th></tr></thead><tbody className="divide-y divide-border">{overview.annual.map((annual) => <tr key={annual.year}><td className="px-3 py-3 font-medium">{annual.year}</td><td className="px-3 py-3">{annual.animalsWithData}</td><td className="px-3 py-3">{annual.animalDaysPasture}</td><td className="px-3 py-3">{annual.animalDaysSilo}</td><td className="px-3 py-3">{money(annual.estimatedFeedCostEur)}</td></tr>)}</tbody></table></div>
        </div>

        <div className="space-y-3 rounded-2xl border border-border p-4">
          <SectionHeading title={labels.exposure} />
          <p className="text-xs text-muted-foreground">{labels.exposureHint}</p>
          <form action={createManagementSireExposureAction} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="farmId" value={farmId} />
            <label className="text-xs text-muted-foreground">{labels.destination}<SearchableSelect name="lotId" required className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm"><option value="">—</option>{activeLots.map((item) => <option key={item.lot.id} value={item.lot.id}>{item.lot.name}</option>)}</SearchableSelect></label>
            <label className="text-xs text-muted-foreground">{labels.bull}<SearchableSelect name="sireId" className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm"><option value="">—</option>{bulls.map((animal) => <option key={animal.id} value={animal.id}>{animal.earTag ?? '—'}{animal.name ? ` · ${animal.name}` : ''}</option>)}</SearchableSelect></label>
            <label className="text-xs text-muted-foreground">{labels.bullName}<input name="sireName" className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm" /></label>
            <label className="text-xs text-muted-foreground">{labels.certainty}<SearchableSelect name="certainty" defaultValue="observed" className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm"><option value="observed">{labels.observed}</option><option value="possible">{labels.possible}</option><option value="unknown">{labels.unknown}</option></SearchableSelect></label>
            <label className="text-xs text-muted-foreground">{labels.startDate}<input name="startDate" type="date" defaultValue={today} required className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm" /></label>
            <label className="text-xs text-muted-foreground">{gl ? 'Ata' : 'Hasta'}<input name="endDate" type="date" className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm" /></label>
            <label className="text-xs text-muted-foreground sm:col-span-2">{labels.notes}<input name="notes" className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm" /></label>
            <button type="submit" className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground sm:col-span-2">{labels.addExposure}</button>
          </form>
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-border">
        <div className="flex items-center gap-3 bg-muted/30 p-4">
          <ClipboardList className="shrink-0 text-primary" size={21} />
          <SectionHeading title={gl ? 'Manexo pendente de revisión' : 'Manejo pendiente de revisión'} />
        </div>
        {groups.map(({ title, ids, lookup }, index) => (
          <details key={title} className="group border-t border-border">
            <summary className="flex cursor-pointer list-none items-center gap-3 p-4 hover:bg-muted/30 [&::-webkit-details-marker]:hidden">
              <span className="flex-1 text-sm font-medium">{title}
                <span className="mt-1 block text-xs font-normal text-muted-foreground">
                  {index === 2 ? (gl ? 'Animais activos sen días de pasto ou alimentación rexistrados' : 'Animales activos sin días de pasto o alimentación registrados') : (index === 0 ? (gl ? 'Animais activos sen localización asignada' : 'Animales activos sin ubicación asignada') : (gl ? 'Lotes con animais e sen plan vixente' : 'Lotes con animales y sin plan vigente'))}
                </span>
              </span>
              <span className={'min-w-8 rounded-full px-2 py-1 text-center text-sm font-semibold tabular-nums ' + (ids.length ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300' : 'bg-primary/10 text-primary')}>{ids.length}</span>
              <ChevronDown size={16} className="group-open:rotate-180" />
            </summary>
            <ul className="mx-4 mb-4 grid max-h-60 gap-2 overflow-y-auto text-sm sm:grid-cols-2 xl:grid-cols-3">
              {ids.map((id) => <li className="break-words rounded-lg bg-muted/50 px-3 py-2" key={id}>{lookup.get(id)}</li>)}
              {!ids.length && <li className="text-primary">{gl ? 'Todo ao día' : 'Todo al día'}</li>}
            </ul>
          </details>
        ))}
        <details className="group border-t border-border">
          <summary className="flex cursor-pointer list-none items-center gap-2 p-4 text-sm font-medium hover:bg-muted/30 [&::-webkit-details-marker]:hidden">
            <Bell size={16} className="text-primary" />{labels.alerts}
            <span className="ml-auto text-xs text-muted-foreground">{overview.preferences.enabled ? 'Activos' : 'Desactivados'}</span>
            <ChevronDown size={16} className="group-open:rotate-180" />
          </summary>
          <form action={updateManagementAlertsAction} className="flex flex-wrap items-center gap-4 px-4 pb-4">
            <p className="w-full text-xs text-muted-foreground">{labels.alertsHint}</p>
            <input type="hidden" name="farmId" value={farmId} />
            <Check name="enabled" label={labels.enable} defaultChecked={overview.preferences.enabled} />
            <Check name="lotChanges" label={labels.lotChanges} defaultChecked={overview.preferences.lotChanges} />
            <Check name="incompleteData" label={labels.incomplete} defaultChecked={overview.preferences.incompleteData} />
            <Check name="annualReview" label={labels.review} defaultChecked={overview.preferences.annualReview} />
            <button type="submit" className="rounded-lg border border-border px-3 py-2 text-sm font-semibold hover:bg-muted">{labels.alertSave}</button>
          </form>
        </details>
      </section>
    </section>
  );
}

function StatCard({ label, value, suffix }: { label: string; value: string; suffix?: string }) {
  return <div className="rounded-2xl border border-border bg-background p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-bold tracking-tight">{value}{suffix && <span className="ml-1 text-sm font-medium text-muted-foreground">{suffix}</span>}</p></div>;
}

function InfoCell({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 line-clamp-2 font-medium">{value}</dd></div>;
}

function SectionHeading({ title }: { title: string }) {
  return <h3 className="text-lg font-semibold tracking-tight">{title}</h3>;
}

function Check({ name, label, defaultChecked }: { name: string; label: string; defaultChecked: boolean }) {
  return <label className="flex items-center gap-2 text-sm"><input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-4 accent-primary" />{label}</label>;
}
