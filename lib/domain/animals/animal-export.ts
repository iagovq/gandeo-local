type AnimalExportRow = {
  id: string;
  earTag: string | null;
  name: string | null;
  sex: string;
  breed: string | null;
  birthDate: string | null;
  entryDate: string | null;
  status: string;
  origin: string | null;
  motherEarTag: string | null;
  notes: string | null;
};

const headers = [
  'Crotal',
  'Nombre',
  'Sexo',
  'Raza',
  'Nacimiento',
  'Entrada',
  'Estado',
  'Origen',
  'Madre',
  'Lotes',
  'Notas',
];

function escapeCsvValue(value: string | null | undefined) {
  const normalized = value ?? '';
  return /[",\r\n]/.test(normalized)
    ? `"${normalized.replaceAll('"', '""')}"`
    : normalized;
}

export function exportAnimalsCsv(
  animals: AnimalExportRow[],
  lotNamesByAnimalId: Map<string, string>,
) {
  const rows = animals.map((animal) => [
    animal.earTag,
    animal.name,
    animal.sex,
    animal.breed,
    animal.birthDate,
    animal.entryDate,
    animal.status,
    animal.origin,
    animal.motherEarTag,
    lotNamesByAnimalId.get(animal.id) ?? '',
    animal.notes,
  ].map(escapeCsvValue).join(','));

  return `${headers.join(',')}\r\n${rows.length > 0 ? `${rows.join('\r\n')}\r\n` : ''}`;
}
