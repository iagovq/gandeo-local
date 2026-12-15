'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';

import { createUdderHealthEventAction } from '@/app/dashboard/dairy.actions';
import { DairyActionModal, DairyStatusBadge } from '@/components/dashboard/dairy/DairyActionModal';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import type { Animal } from '@/lib/domain/animals/animal.types';
import type { UdderHealthEvent } from '@/lib/domain/dairy-analytics/dairy-analytics.types';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

const field = 'mt-1 min-h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/30';

function formatUdderStatus(status: string, locale: Locale): string {
  const gl = locale === 'gl';
  const map: Record<string, string> = {
    open: gl ? 'Aberto' : 'Abierto',
    monitoring: gl ? 'En seguimento' : 'En seguimiento',
    resolved: gl ? 'Resolto' : 'Resuelto',
    cancelled: gl ? 'Cancelado' : 'Cancelado',
  };
  return map[status] ?? status;
}

export function UdderHealthPanel({
  farmId,
  locale,
  animals,
  events,
  labels,
}: {
  farmId: string;
  locale: Locale;
  animals: Animal[];
  events: UdderHealthEvent[];
  labels: Messages['dashboard']['dairy'];
}) {
  const gl = locale === 'gl';
  const [open, setOpen] = useState(false);

  return (
    <section className="min-w-0 rounded-[1.75rem] border border-border bg-card p-5 shadow-sm sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold">{labels.udderHealth.title}</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{labels.udderHealth.description}</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {labels.udderHealth.newEvent}
        </button>
      </div>

      <p className="mt-4 rounded-xl border border-warning/30 bg-warning-muted px-4 py-3 text-sm" data-boundary="not_a_diagnosis">
        {gl
          ? 'Rexistro de observacións en granxa: non equivale a un diagnóstico nin substitúe a valoración veterinaria.'
          : 'Registro de observaciones en granja: no equivale a un diagnóstico ni sustituye la valoración veterinaria.'}
      </p>

      {events.length === 0 ? (
        <p className="mt-5 text-sm text-muted-foreground">{labels.udderHealth.noEvents}</p>
      ) : (
        <ul className="mt-5 grid gap-3">
          {events.slice(0, 20).map((event) => {
            const animal = animals.find((a) => a.id === event.animalId);
            return (
              <li className="rounded-2xl border border-border p-4" key={event.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-sm font-semibold">
                    {animal ? `${animal.earTag}${animal.name ? ` · ${animal.name}` : ''}` : event.animalId}
                  </strong>
                  <div className="flex items-center gap-2">
                    <span className="text-xs tabular-nums text-muted-foreground">{event.occurredAt.slice(0, 10)}</span>
                    <DairyStatusBadge tone={event.status === 'resolved' ? 'success' : event.status === 'cancelled' ? 'neutral' : 'warning'}>
                      {formatUdderStatus(event.status, locale)}
                    </DairyStatusBadge>
                  </div>
                </div>
                <p className="mt-2 text-sm">{event.observations}</p>
              </li>
            );
          })}
        </ul>
      )}

      <DairyActionModal open={open} title={labels.udderHealth.newEvent} onClose={() => setOpen(false)}>
        <form action={createUdderHealthEventAction} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="farmId" value={farmId} />
          <input type="hidden" name="locale" value={locale} />
          <label className="text-sm font-medium">
            Animal
            <SearchableSelect className={field} name="animalId" required>
              <option value="">—</option>
              {animals.filter((animal) => animal.sex === 'female' && animal.status === 'active').map((animal) => (
                <option key={animal.id} value={animal.id}>{animal.earTag}{animal.name ? ` · ${animal.name}` : ''}</option>
              ))}
            </SearchableSelect>
          </label>
          <label className="text-sm font-medium">{labels.common.date}<input className={field} name="occurredAt" type="datetime-local" required /></label>
          <label className="text-sm font-medium">
            Tipo
            <SearchableSelect className={field} name="eventKind" defaultValue="clinical_mastitis">
              <option value="clinical_mastitis">Mastitis clínica observada</option>
              <option value="subclinical_indicator">Indicador subclínico</option>
              <option value="injury">{gl ? 'Lesión' : 'Lesión'}</option>
              <option value="edema">Edema</option>
              <option value="other">{gl ? 'Outro' : 'Otro'}</option>
            </SearchableSelect>
          </label>
          <label className="text-sm font-medium">
            {gl ? 'Cuarterón' : 'Cuarterón'}
            <SearchableSelect className={field} name="quarter">
              <option value="">—</option>
              <option value="front_left">{gl ? 'Anterior esquerdo' : 'Anterior izquierdo'}</option>
              <option value="front_right">{gl ? 'Anterior dereito' : 'Anterior derecho'}</option>
              <option value="rear_left">{gl ? 'Posterior esquerdo' : 'Posterior izquierdo'}</option>
              <option value="rear_right">{gl ? 'Posterior dereito' : 'Posterior derecho'}</option>
              <option value="multiple">Varios</option>
            </SearchableSelect>
          </label>
          <label className="text-sm font-medium sm:col-span-2">
            {gl ? 'Gravidade observada' : 'Gravedad observada'}
            <SearchableSelect className={field} name="severity" defaultValue="unknown">
              <option value="unknown">{gl ? 'Sen clasificar' : 'Sin clasificar'}</option>
              <option value="mild">Leve</option>
              <option value="moderate">Moderada</option>
              <option value="severe">Grave</option>
            </SearchableSelect>
          </label>
          <label className="text-sm font-medium sm:col-span-2">
            {gl ? 'Observacións' : 'Observaciones'}
            <textarea className={`${field} min-h-24`} name="observations" required />
          </label>
          <div className="flex justify-end pt-2 sm:col-span-2">
            <button type="submit" className="min-h-11 rounded-xl bg-primary px-5 font-bold text-primary-foreground transition hover:bg-primary/90">
              {labels.common.add}
            </button>
          </div>
        </form>
      </DairyActionModal>
    </section>
  );
}
