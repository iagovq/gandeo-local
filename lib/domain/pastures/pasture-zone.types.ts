export type PastureZoneKind = 'grazing' | 'regeneration' | 'reserve' | 'other';

export type GeoJsonPosition = [number, number];

export type PastureZonePolygon = {
  type: 'Polygon';
  coordinates: GeoJsonPosition[][];
};

export type PastureZone = {
  id: string;
  farmId: string;
  pastureId: string;
  name: string;
  kind: PastureZoneKind;
  boundaryGeojson: PastureZonePolygon;
  areaHa: number;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type CreatePastureZoneInput = {
  farmId: string;
  pastureId: string;
  name: string;
  kind: PastureZoneKind;
  boundaryGeojson: PastureZonePolygon;
  notes?: string | null;
};

export type UpdatePastureZoneInput = {
  farmId: string;
  pastureId: string;
  zoneId: string;
  name: string;
  kind: PastureZoneKind;
  boundaryGeojson: PastureZonePolygon;
  notes?: string | null;
};
