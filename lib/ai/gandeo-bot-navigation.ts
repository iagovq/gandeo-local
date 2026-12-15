import { localizePath } from '@/lib/i18n/navigation';
import type { Locale } from '@/lib/i18n/config';
import { getDairyNavigationKeys, type GandeoBotProductProfile } from './gandeo-bot-farm-context';

type NavigationEntry = {
  key: string;
  label: string;
  useFor: string;
  path: string;
};

function withFarm(path: string, farmId: string) {
  const separator = path.includes('?') ? '&' : '?';
  return `${path}${separator}farm=${encodeURIComponent(farmId)}`;
}

function dashboardPath(locale: Locale, path: string, farmId: string, hash?: string) {
  return `${withFarm(localizePath(locale, path), farmId)}${hash ?? ''}`;
}

export function getGandeoBotNavigationEntries(
  locale: Locale,
  farmId: string,
  productProfile: GandeoBotProductProfile = { farmType: null, dairyProcessingEnabled: false },
): NavigationEntry[] {
  const dairyKeys = new Set(getDairyNavigationKeys(productProfile));
  return [
    {
      key: 'resumen',
      label: locale === 'gl' ? 'Resumo' : 'Resumen',
      useFor: 'vista general, salud de la granja, KPIs, actividad reciente',
      path: dashboardPath(locale, '/dashboard', farmId),
    },
    {
      key: 'cuaderno',
      label: locale === 'gl' ? 'Caderno' : 'Cuaderno',
      useFor: 'línea temporal de actividad, tareas pendientes, evidencias y registrar actividad de la explotación',
      path: dashboardPath(locale, '/dashboard/cuaderno', farmId),
    },
    {
      key: 'documentos',
      label: locale === 'gl' ? 'Documentos' : 'Documentos',
      useFor: 'subir fotos/PDFs, inbox documental, revisar documentos, borrar documentos',
      path: dashboardPath(locale, '/dashboard/tools', farmId, '#documents'),
    },
    {
      key: 'documento_detalle',
      label: locale === 'gl' ? 'Ficha dun documento' : 'Ficha de un documento',
      useFor: 'ver OCR, extracción IA, confirmar borrador, revisar movimiento asociado',
      path: `${localizePath(locale, '/dashboard/documents/{documentId}')}?farm=${encodeURIComponent(farmId)}`,
    },
    {
      key: 'animales',
      label: locale === 'gl' ? 'Animais' : 'Animales',
      useFor: 'censo, alta/edición de animales, importar CSV, fotos, lotes, ficha animal',
      path: dashboardPath(locale, '/dashboard/animals', farmId, '#animals'),
    },
    {
      key: 'sanidad',
      label: locale === 'gl' ? 'Sanidade' : 'Sanidad',
      useFor: 'tratamientos, medicamentos, retiradas, historial sanitario',
      path: dashboardPath(locale, '/dashboard/animals', farmId, '#health'),
    },
    ...(dairyKeys.has('leche_operativa') ? [{
      key: 'leche_operativa',
      label: locale === 'gl' ? 'Produción de leite' : 'Producción de leche',
      useFor: 'lactaciones, tanques, ordeños, calidad, salud de ubre y leche separada',
      path: dashboardPath(locale, '/dashboard/animals', farmId, '#dairy-operations'),
    }] : []),
    {
      key: 'reproduccion',
      label: locale === 'gl' ? 'Reprodución' : 'Reproducción',
      useFor: 'celos, cubriciones/inseminaciones, gestaciones, partos',
      path: dashboardPath(locale, '/dashboard/animals', farmId, '#reproduction'),
    },
    {
      key: 'pesadas',
      label: locale === 'gl' ? 'Pesadas' : 'Pesadas',
      useFor: 'registrar pesos, evolución de peso, crecimiento, GMD',
      path: dashboardPath(locale, '/dashboard/animals', farmId, '#weights'),
    },
    {
      key: 'alertas',
      label: locale === 'gl' ? 'Alertas' : 'Alertas',
      useFor: 'avisos pendientes, resolver alertas, generar recordatorios',
      path: dashboardPath(locale, '/dashboard/animals', farmId, '#alerts'),
    },
    {
      key: 'economia',
      label: locale === 'gl' ? 'Economía' : 'Economía',
      useFor: 'ingresos, gastos, movimientos, contactos, CSV gestoría',
      path: dashboardPath(locale, '/dashboard/economy', farmId, '#movimientos'),
    },
    ...(dairyKeys.has('leche_comercial') ? [{
      key: 'leche_comercial',
      label: locale === 'gl' ? 'Venda de leite' : 'Venta de leche',
      useFor: 'recogidas, liquidaciones, contratos, margen por litro y previsión lechera',
      path: dashboardPath(locale, '/dashboard/economy', farmId, '#milk-commercial'),
    }] : []),
    ...(dairyKeys.has('leche_derivados') ? [{
      key: 'leche_derivados',
      label: locale === 'gl' ? 'Derivados lácteos' : 'Derivados lácteos',
      useFor: 'queso, yogur, mantequilla, elaboraciones, lotes, existencias y retiradas',
      path: dashboardPath(locale, '/dashboard/economy', farmId, '#dairy-processing'),
    }] : []),
    {
      key: 'rentabilidad',
      label: locale === 'gl' ? 'Rendibilidade por animal' : 'Rentabilidad por animal',
      useFor: 'margen por animal, coste/día, ROI, ingresos/gastos asociados a animales',
      path: dashboardPath(locale, '/dashboard/economy', farmId, '#rentabilidad'),
    },
    {
      key: 'cierre',
      label: locale === 'gl' ? 'Peche mensual' : 'Cierre mensual',
      useFor: 'preparar gestoría, pendientes del mes, exportar CSV/ZIP, informe mensual',
      path: dashboardPath(locale, '/dashboard/closing', farmId),
    },
    {
      key: 'calendario',
      label: locale === 'gl' ? 'Calendario' : 'Calendario',
      useFor: 'tratamientos programados, partos previstos, celos, pesadas, alertas por fecha',
      path: dashboardPath(locale, '/dashboard/calendar', farmId),
    },
    {
      key: 'pastos',
      label: locale === 'gl' ? 'Pastos' : 'Pastos',
      useFor: 'parcelas, rotaciones, lote actual en pasto, días de pastoreo',
      path: dashboardPath(locale, '/dashboard/pastures', farmId),
    },
    {
      key: 'ayudas',
      label: locale === 'gl' ? 'Axudas' : 'Ayudas',
      useFor: 'subvenciones, PAC, oportunidades, evidencias documentales, newsletter',
      path: dashboardPath(locale, '/dashboard/subsidies', farmId),
    },
    {
      key: 'herramientas',
      label: locale === 'gl' ? 'Ferramentas' : 'Herramientas',
      useFor: 'documentos, ayudas, cierre, calendario y accesos operativos secundarios',
      path: dashboardPath(locale, '/dashboard/tools', farmId),
    },
    {
      key: 'explotacion_equipo',
      label: locale === 'gl' ? 'Explotación e equipo' : 'Explotación y equipo',
      useFor: 'datos de explotación, multi-explotación, miembros, invitaciones, roles',
      path: dashboardPath(locale, '/dashboard/settings/workspace', farmId),
    },
    {
      key: 'preferencias',
      label: locale === 'gl' ? 'Preferencias' : 'Preferencias',
      useFor: 'idioma y preferencias de cuenta',
      path: dashboardPath(locale, '/dashboard/settings/preferences', farmId),
    },
    {
      key: 'desarrolladores',
      label: locale === 'gl' ? 'Desenvolvedores' : 'Desarrolladores',
      useFor: 'MCP, API keys, accesos técnicos para integraciones controladas',
      path: dashboardPath(locale, '/dashboard/settings/developer', farmId),
    },
  ];
}

export function buildGandeoBotNavigationPrompt(locale: Locale, farmId: string, productProfile?: GandeoBotProductProfile) {
  const entries = getGandeoBotNavigationEntries(locale, farmId, productProfile);

  return entries
    .map((entry) => `- ${entry.label} | ${entry.useFor} | [${entry.label}](${entry.path})`)
    .join('\n');
}
