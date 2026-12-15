export type GandeoBotContextLoadStatus = 'available' | 'empty' | 'unavailable';

export function buildGandeoBotDairyContextSection({
  status,
  lines,
}: {
  status: GandeoBotContextLoadStatus;
  lines: string[];
}) {
  if (status === 'unavailable') {
    return [
      'Operativa de leche y derivados',
      '- Estado de carga: unavailable (no disponible)',
      '- No resumir ni inferir ausencia de datos a partir de esta lectura incompleta.',
    ].join('\n');
  }

  if (status === 'empty') {
    return [
      'Operativa de leche y derivados',
      '- Estado de carga: empty (sin datos confirmados)',
      '- La sección está disponible, pero la lectura no devolvió registros lecheros.',
    ].join('\n');
  }

  return ['Operativa de leche y derivados', '- Estado de carga: available (disponible)', ...lines].join('\n');
}

export type GandeoBotFarmProfile = {
  name: string;
  rega: string | null;
  province: string | null;
  provinceCode?: string | null;
  municipality: string | null;
  municipalityCode?: string | null;
  islandCode?: string | null;
  farmType: string | null;
};

function displayValue(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized || 'sin datos';
}

export function buildGandeoBotFarmProfileSection(profile: GandeoBotFarmProfile | null) {
  if (!profile) {
    return [
      'Perfil básico de la explotación',
      '- Estado: no disponible',
      '- No se pudo leer el perfil de esta explotación; no permite afirmar que falten datos.',
    ].join('\n');
  }

  const province = displayValue(profile.province);
  const municipality = displayValue(profile.municipality);
  const territorialContext = profile.province
    ? `disponible (provincia: ${province}; municipio: ${municipality})`
    : 'sin datos (no hay provincia registrada)';

  return [
    'Perfil básico de la explotación',
    '- Estado: disponible',
    `- Nombre: ${displayValue(profile.name)}`,
    `- REGA: ${displayValue(profile.rega)}`,
    `- Provincia: ${province}`,
    `- Código de provincia: ${displayValue(profile.provinceCode)}`,
    `- Municipio: ${municipality}`,
    `- Código de municipio: ${displayValue(profile.municipalityCode)}`,
    `- Código de isla: ${displayValue(profile.islandCode)}`,
    `- Tipo registrado: ${displayValue(profile.farmType)}`,
    `- Contexto territorial: ${territorialContext}`,
  ].join('\n');
}

export function buildGandeoBotContextSection({
  title,
  loads,
  lines,
}: {
  title: string;
  loads: Array<{ label: string; status: GandeoBotContextLoadStatus }>;
  lines: string[];
}) {
  const unavailable = loads.filter((load) => load.status === 'unavailable').map((load) => load.label);
  const hasAvailableData = loads.some((load) => load.status === 'available');
  const state = unavailable.length > 0
    ? 'no disponible'
    : hasAvailableData
      ? 'disponible'
      : 'sin datos';
  const stateDetail = unavailable.length > 0
    ? ` (lectura no disponible: ${unavailable.join(', ')})`
    : '';

  if (unavailable.length > 0) {
    return [
      title,
      `- Estado: ${state}${stateDetail}`,
      '- No se puede resumir esta sección sin confundir una lectura incompleta con ausencia de datos.',
    ].join('\n');
  }

  return [title, `- Estado: ${state}${stateDetail}`, ...lines].join('\n');
}
