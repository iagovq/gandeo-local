export type GandeoBotAnimalIdentity = {
  id: string;
  earTag: string | null;
  name: string | null;
  status: string;
};

export type GandeoBotProductProfile = {
  farmType: 'beef_cattle' | 'dairy_cattle' | null;
  dairyProcessingEnabled: boolean;
};

export function getDairyNavigationKeys(profile: GandeoBotProductProfile) {
  if (profile.farmType !== 'dairy_cattle') return [];
  return [
    'leche_operativa',
    'leche_comercial',
    ...(profile.dairyProcessingEnabled ? ['leche_derivados'] : []),
  ];
}

export type GandeoBotPregnancyCheck = {
  animalId: string;
  checkDate: string;
  result: string;
  expectedBirthDate: string | null;
};

export type GandeoBotBirth = {
  motherId: string;
  birthDate: string;
};

export type CurrentPregnancy = {
  animalId: string;
  earTag: string | null;
  name: string | null;
  checkDate: string;
  expectedBirthDate: string | null;
  result: 'positive';
};

export function buildCurrentPregnancyLedger({
  animals,
  pregnancyChecks,
  births,
  breedingEvents = [],
  gestationEvents = [],
}: {
  animals: GandeoBotAnimalIdentity[];
  pregnancyChecks: GandeoBotPregnancyCheck[];
  births: GandeoBotBirth[];
  breedingEvents?: Array<{ femaleId: string; eventDate: string }>;
  gestationEvents?: Array<{ animalId: string; eventDate: string; eventType: string; outcome: string | null }>;
}) {
  const animalsById = new Map(
    animals
      .filter((animal) => animal.status === 'active')
      .map((animal) => [animal.id, animal]),
  );
  const latestChecks = new Map<string, GandeoBotPregnancyCheck>();

  for (const check of [...pregnancyChecks].sort((a, b) => a.checkDate.localeCompare(b.checkDate))) {
    if (animalsById.has(check.animalId)) {
      latestChecks.set(check.animalId, check);
    }
  }

  const warnings: string[] = [];
  const pregnancies: CurrentPregnancy[] = [];

  for (const check of latestChecks.values()) {
    if (check.result !== 'positive') continue;

    const animal = animalsById.get(check.animalId);
    if (!animal) continue;

    const hasLaterBirth = births.some(
      (birth) => birth.motherId === check.animalId && birth.birthDate >= check.checkDate,
    );
    if (hasLaterBirth || breedingEvents.some((event) => event.femaleId === check.animalId && event.eventDate > check.checkDate)
      || gestationEvents.some((event) => event.animalId === check.animalId && event.eventDate >= check.checkDate
        && (event.eventType === 'abortion' || event.eventType === 'loss' || event.outcome === 'loss'))) continue;

    if (!check.expectedBirthDate) {
      warnings.push(`missing_expected_birth:${check.animalId}`);
    }

    pregnancies.push({
      animalId: animal.id,
      earTag: animal.earTag,
      name: animal.name,
      checkDate: check.checkDate,
      expectedBirthDate: check.expectedBirthDate,
      result: 'positive',
    });
  }

  pregnancies.sort((a, b) => (a.earTag ?? '').localeCompare(b.earTag ?? ''));

  return {
    pregnancies,
    count: pregnancies.length,
    warnings,
  };
}

export function formatGandeoBotCoverage({
  structuredRecords,
  documentContents,
  unavailableSections,
}: {
  structuredRecords: 'complete' | 'partial';
  documentContents: 'metadata_only' | 'loaded';
  unavailableSections: string[];
}) {
  const lines = [
    `- Registros estructurados completos: ${structuredRecords === 'complete' ? 'sí, para esta lectura' : 'no; no afirmar que falten datos'}.`,
    documentContents === 'loaded'
      ? '- Contenido de archivos originales: cargado y disponible en el contexto.'
      : '- Contenido de archivos originales no está cargado; solo están disponibles sus metadatos.',
  ];

  if (unavailableSections.length > 0) {
    lines.push(`- Secciones no disponibles: ${unavailableSections.join(', ')}. No permiten concluir que no existan datos.`);
  }

  return ['Cobertura del contexto de Gandiño', ...lines].join('\n');
}
