import type { SubsidyAuthorityType } from '@/lib/domain/subsidy-radar/subsidy-radar.types';

export type SubsidyTerritory = {
  provinceCode: string;
  name: string;
  coofficialName?: string;
  autonomousCommunity: string;
  authority: {
    type: SubsidyAuthorityType;
    code: string;
  };
  requiresIsland?: boolean;
  aliases?: string[];
};

export type SubsidyTerritoryInput = {
  province?: string | null;
  provinceCode?: string | null;
  islandCode?: string | null;
};

function territory(
  provinceCode: string,
  name: string,
  autonomousCommunity: string,
  authorityType: SubsidyAuthorityType = 'diputacion_provincial',
  options: Pick<SubsidyTerritory, 'coofficialName' | 'requiresIsland' | 'aliases'> = {},
): SubsidyTerritory {
  return {
    provinceCode,
    name,
    autonomousCommunity,
    authority: { type: authorityType, code: provinceCode },
    ...options,
  };
}

export const subsidyTerritories: SubsidyTerritory[] = [
  territory('01', 'Álava', 'País Vasco', 'diputacion_foral', { coofficialName: 'Araba', aliases: ['Araba/Álava'] }),
  territory('02', 'Albacete', 'Castilla-La Mancha'),
  territory('03', 'Alicante', 'Comunitat Valenciana', 'diputacion_provincial', { coofficialName: 'Alacant', aliases: ['Alicante/Alacant'] }),
  territory('04', 'Almería', 'Andalucía'),
  territory('05', 'Ávila', 'Castilla y León'),
  territory('06', 'Badajoz', 'Extremadura'),
  territory('07', 'Illes Balears', 'Illes Balears', 'consell_insular', { aliases: ['Baleares'], requiresIsland: true }),
  territory('08', 'Barcelona', 'Cataluña', 'diputacion_provincial', { coofficialName: 'Barcelona' }),
  territory('09', 'Burgos', 'Castilla y León'),
  territory('10', 'Cáceres', 'Extremadura'),
  territory('11', 'Cádiz', 'Andalucía'),
  territory('12', 'Castellón', 'Comunitat Valenciana', 'diputacion_provincial', { coofficialName: 'Castelló', aliases: ['Castellón/Castelló'] }),
  territory('13', 'Ciudad Real', 'Castilla-La Mancha'),
  territory('14', 'Córdoba', 'Andalucía'),
  territory('15', 'A Coruña', 'Galicia', 'diputacion_provincial', { aliases: ['La Coruña'] }),
  territory('16', 'Cuenca', 'Castilla-La Mancha'),
  territory('17', 'Girona', 'Cataluña', 'diputacion_provincial', { aliases: ['Gerona'] }),
  territory('18', 'Granada', 'Andalucía'),
  territory('19', 'Guadalajara', 'Castilla-La Mancha'),
  territory('20', 'Gipuzkoa', 'País Vasco', 'diputacion_foral', { aliases: ['Guipúzcoa'] }),
  territory('21', 'Huelva', 'Andalucía'),
  territory('22', 'Huesca', 'Aragón'),
  territory('23', 'Jaén', 'Andalucía'),
  territory('24', 'León', 'Castilla y León'),
  territory('25', 'Lleida', 'Cataluña', 'diputacion_provincial', { aliases: ['Lérida'] }),
  territory('26', 'La Rioja', 'La Rioja', 'comunidad_autonoma_uniprovincial'),
  territory('27', 'Lugo', 'Galicia'),
  territory('28', 'Madrid', 'Comunidad de Madrid', 'comunidad_autonoma_uniprovincial'),
  territory('29', 'Málaga', 'Andalucía'),
  territory('30', 'Murcia', 'Región de Murcia', 'comunidad_autonoma_uniprovincial'),
  territory('31', 'Navarra', 'Comunidad Foral de Navarra', 'comunidad_foral', { coofficialName: 'Nafarroa' }),
  territory('32', 'Ourense', 'Galicia', 'diputacion_provincial', { aliases: ['Orense'] }),
  territory('33', 'Asturias', 'Principado de Asturias', 'comunidad_autonoma_uniprovincial', { coofficialName: 'Asturies' }),
  territory('34', 'Palencia', 'Castilla y León'),
  territory('35', 'Las Palmas', 'Canarias', 'cabildo_insular', { requiresIsland: true }),
  territory('36', 'Pontevedra', 'Galicia'),
  territory('37', 'Salamanca', 'Castilla y León'),
  territory('38', 'Santa Cruz de Tenerife', 'Canarias', 'cabildo_insular', { requiresIsland: true }),
  territory('39', 'Cantabria', 'Cantabria', 'comunidad_autonoma_uniprovincial'),
  territory('40', 'Segovia', 'Castilla y León'),
  territory('41', 'Sevilla', 'Andalucía'),
  territory('42', 'Soria', 'Castilla y León'),
  territory('43', 'Tarragona', 'Cataluña', 'diputacion_provincial', { coofficialName: 'Tarragona' }),
  territory('44', 'Teruel', 'Aragón'),
  territory('45', 'Toledo', 'Castilla-La Mancha'),
  territory('46', 'Valencia', 'Comunitat Valenciana', 'diputacion_provincial', { coofficialName: 'València', aliases: ['Valencia/València'] }),
  territory('47', 'Valladolid', 'Castilla y León'),
  territory('48', 'Bizkaia', 'País Vasco', 'diputacion_foral', { aliases: ['Vizcaya'] }),
  territory('49', 'Zamora', 'Castilla y León'),
  territory('50', 'Zaragoza', 'Aragón'),
  territory('51', 'Ceuta', 'Ceuta', 'ciudad_autonoma'),
  territory('52', 'Melilla', 'Melilla', 'ciudad_autonoma'),
];

function normalizeName(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es-ES')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function normalizeSubsidyProvinceCode(value: string | null | undefined) {
  const trimmed = value?.trim();

  if (!trimmed || !/^\d{1,2}$/.test(trimmed)) {
    return null;
  }

  const normalized = trimmed.padStart(2, '0');
  return subsidyTerritories.some((territory) => territory.provinceCode === normalized)
    ? normalized
    : null;
}

const territoriesByCode = new Map(subsidyTerritories.map((territory) => [territory.provinceCode, territory]));
const territoriesByName = new Map(
  subsidyTerritories.flatMap((territory) => [
    territory.name,
    territory.coofficialName,
    ...(territory.aliases ?? []),
  ].filter((name): name is string => Boolean(name)).map((name) => [normalizeName(name), territory] as const)),
);

export function resolveSubsidyTerritory(input: SubsidyTerritoryInput | string) {
  const province = typeof input === 'string' ? input : input.province;
  const provinceCode = typeof input === 'string' ? null : input.provinceCode;
  const normalizedCode = normalizeSubsidyProvinceCode(provinceCode);
  const normalizedName = province ? territoriesByName.get(normalizeName(province)) ?? null : null;
  const resolved = normalizedCode ? territoriesByCode.get(normalizedCode) ?? null : normalizedName;

  if (!resolved || (normalizedCode && normalizedName && normalizedCode !== normalizedName.provinceCode)) {
    return null;
  }

  return {
    ...resolved,
    islandCode: typeof input === 'string' ? null : input.islandCode?.trim() || null,
  };
}
