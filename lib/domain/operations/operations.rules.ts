export function sumPastureAreas(pastures: ReadonlyArray<{ areaHectares: string | null }>) {
  const areas = pastures.map((pasture) => {
    const normalized = pasture.areaHectares?.trim().replace(',', '.');
    return normalized ? Number(normalized) : Number.NaN;
  });

  if (areas.length === 0 || areas.some((area) => !Number.isFinite(area) || area <= 0)) {
    return null;
  }

  const totalCents = areas.reduce((sum, area) => sum + Math.round(area * 100), 0);
  return totalCents > 0 ? (totalCents / 100).toFixed(2) : null;
}
