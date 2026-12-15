import type { Locale } from '@/lib/i18n/config';

export type DairyBadgeTone = 'success' | 'warning' | 'danger' | 'neutral';

export function formatDeliveryStatus(status: string, locale: Locale): { label: string; tone: DairyBadgeTone } {
  const gl = locale === 'gl';
  switch (status) {
    case 'collected':
      return { label: gl ? 'Recollida' : 'Recogida', tone: 'success' };
    case 'planned':
      return { label: gl ? 'Planificada' : 'Planificada', tone: 'warning' };
    case 'rejected':
      return { label: gl ? 'Rexeitada' : 'Rechazada', tone: 'danger' };
    case 'cancelled':
      return { label: gl ? 'Cancelada' : 'Cancelada', tone: 'neutral' };
    default:
      return { label: status, tone: 'neutral' };
  }
}

export function formatContractStatus(status: string, locale: Locale): { label: string; tone: DairyBadgeTone } {
  const gl = locale === 'gl';
  switch (status) {
    case 'active':
      return { label: gl ? 'Activo' : 'Activo', tone: 'success' };
    case 'draft':
      return { label: gl ? 'Borrador' : 'Borrador', tone: 'warning' };
    case 'expired':
      return { label: gl ? 'Caducado' : 'Vencido', tone: 'neutral' };
    case 'terminated':
      return { label: gl ? 'Rescindido' : 'Rescindido', tone: 'danger' };
    case 'cancelled':
      return { label: gl ? 'Cancelado' : 'Cancelado', tone: 'neutral' };
    default:
      return { label: status, tone: 'neutral' };
  }
}

export function formatPriceType(priceType: string | null | undefined, locale: Locale): string {
  const gl = locale === 'gl';
  switch (priceType) {
    case 'fixed':
      return gl ? 'Fixo' : 'Fijo';
    case 'variable':
      return 'Variable';
    case 'mixed':
      return gl ? 'Mixto' : 'Mixto';
    default:
      return priceType ?? '—';
  }
}

export function formatMilkScope(scope: string, locale: Locale): string {
  const gl = locale === 'gl';
  switch (scope) {
    case 'farm':
      return gl ? 'Explotación' : 'Explotación';
    case 'tank':
      return 'Tanque';
    case 'animal':
      return 'Animal';
    default:
      return scope;
  }
}

export function formatSampleContext(context: string, locale: Locale): string {
  const gl = locale === 'gl';
  switch (context) {
    case 'farm_control':
      return gl ? 'Control en granxa' : 'Control en granja';
    case 'quality_payment':
      return gl ? 'Pago por calidade' : 'Pago por calidad';
    case 'milk_recording':
      return gl ? 'Control leiteiro' : 'Control lechero';
    case 'tank':
      return 'Tanque';
    case 'animal':
      return 'Animal';
    case 'delivery':
      return gl ? 'Recollida' : 'Recogida';
    default:
      return context;
  }
}

export function formatInhibitorStatus(status: string, locale: Locale): { label: string; tone: DairyBadgeTone } {
  const gl = locale === 'gl';
  switch (status) {
    case 'negative':
      return { label: 'Negativo', tone: 'success' };
    case 'positive':
      return { label: 'Positivo', tone: 'danger' };
    case 'inconclusive':
      return { label: gl ? 'Non concluínte' : 'No concluyente', tone: 'warning' };
    case 'not_tested':
      return { label: gl ? 'Non analizado' : 'No analizado', tone: 'neutral' };
    default:
      return { label: status, tone: 'neutral' };
  }
}

export function formatDairyCategory(category: string, locale: Locale): string {
  const gl = locale === 'gl';
  const map: Record<string, string> = {
    milk: gl ? 'Leite' : 'Leche',
    cheese: gl ? 'Queixo' : 'Queso',
    yogurt: gl ? 'Iogur' : 'Yogur',
    kefir: 'Kéfir',
    butter: gl ? 'Manteiga' : 'Mantequilla',
    cream: 'Nata',
    ice_cream: gl ? 'Xeado' : 'Helado',
    curd: gl ? 'Callada' : 'Cuajada',
    whey: gl ? 'Soro' : 'Suero',
    other: gl ? 'Outro' : 'Otro',
  };
  return map[category] ?? category;
}
