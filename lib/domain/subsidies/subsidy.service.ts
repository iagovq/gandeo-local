import type { Document, DocumentType } from '@/lib/domain/documents/document.types';
import type {
  SubsidyPriority,
  SubsidyProgramCategory,
  SubsidyProgramKey,
  SubsidyProgramStatus,
  SubsidyReadinessSummary,
  SubsidyRequirementKey,
  SubsidyRequirementReadiness,
  SubsidyRequirementSourceReference,
} from '@/lib/domain/subsidies/subsidy.types';

type RequirementDefinition = {
  key: SubsidyRequirementKey;
  critical?: boolean;
  documentTypes?: DocumentType[];
  keywords?: string[];
  sourceReferences?: SubsidyRequirementSourceReference[];
};

type ProgramDefinition = {
  key: SubsidyProgramKey;
  category: SubsidyProgramCategory;
  priority: SubsidyPriority;
  requirements: RequirementDefinition[];
  sourceReferences: SubsidyRequirementSourceReference[];
};

const officialSources = {
  xuntaSingleApplication: {
    label: 'Xunta MR250A - Solicitud única PAC y desarrollo rural',
    url: 'https://sede.xunta.gal/detalle-procedemento?codtram=MR250A',
  },
  fegaPac: {
    label: 'MAPA - PAC 2023-2027',
    url: 'https://www.mapa.gob.es/es/pac/pac-2023-2027/',
  },
  xuntaFarmRegistry: {
    label: 'Xunta MR408B - Registro de explotaciones agrarias de Galicia',
    url: 'https://sede.xunta.gal/detalle-procedemento?codtram=MR408B',
  },
  xuntaImprovementPlans: {
    label: 'Xunta MR405F - Inversiones en explotaciones agrarias',
    url: 'https://sede.xunta.gal/detalle-procedemento?codtram=MR405F',
  },
  xuntaYoungFarmer: {
    label: 'Xunta MR404A - Establecimiento de personas agricultoras jóvenes',
    url: 'https://sede.xunta.gal/detalle-procedemento?codtram=MR404A',
  },
  fegaExtraordinaryAid: {
    label: 'FEGA - Ayudas extraordinarias y crisis',
    url: 'https://www.fega.gob.es/es/ayudas-borrascas',
  },
} satisfies Record<string, SubsidyRequirementSourceReference>;

const commonRequirementSources: Partial<Record<SubsidyRequirementKey, SubsidyRequirementSourceReference[]>> = {
  farm_identity: [officialSources.xuntaFarmRegistry, officialSources.xuntaSingleApplication],
  animal_census: [officialSources.xuntaSingleApplication, officialSources.fegaPac],
  pasture_records: [officialSources.xuntaSingleApplication, officialSources.fegaPac],
  economic_evidence: [officialSources.xuntaSingleApplication],
  bank_certificate: [officialSources.xuntaSingleApplication],
  health_records: [officialSources.xuntaSingleApplication],
  environment_commitments: [officialSources.xuntaSingleApplication, officialSources.fegaPac],
  investment_quotes: [officialSources.xuntaImprovementPlans],
  tax_social_security: [officialSources.xuntaImprovementPlans, officialSources.xuntaYoungFarmer],
  training_records: [officialSources.xuntaYoungFarmer],
  damage_evidence: [officialSources.fegaExtraordinaryAid],
};

const programDefinitions: ProgramDefinition[] = [
  {
    key: 'pac',
    category: 'annual',
    priority: 'high',
    sourceReferences: [officialSources.xuntaSingleApplication, officialSources.fegaPac],
    requirements: [
      { key: 'farm_identity', critical: true, keywords: ['rega', 'cif', 'nif', 'titular', 'explotacion'] },
      { key: 'animal_census', critical: true, documentTypes: ['dib', 'guide'], keywords: ['censo', 'movimiento', 'guia'] },
      { key: 'pasture_records', keywords: ['pac', 'pastos', 'pasto', 'parcela', 'recinto', 'siega'] },
      { key: 'economic_evidence', documentTypes: ['invoice_purchase', 'invoice_sale', 'delivery_note'] },
      { key: 'bank_certificate', keywords: ['iban', 'banco', 'certificado bancario', 'cuenta bancaria'] },
    ],
  },
  {
    key: 'animal_welfare',
    category: 'rural_development',
    priority: 'medium',
    sourceReferences: [officialSources.xuntaSingleApplication, officialSources.fegaPac],
    requirements: [
      { key: 'animal_census', critical: true, documentTypes: ['dib', 'guide'], keywords: ['censo', 'movimiento', 'guia'] },
      { key: 'health_records', critical: true, documentTypes: ['health_document', 'prescription'], keywords: ['tratamiento', 'vacuna', 'veterinario'] },
      { key: 'economic_evidence', documentTypes: ['invoice_purchase', 'delivery_note'] },
      { key: 'environment_commitments', keywords: ['bienestar', 'manejo', 'compromiso', 'pastoreo'] },
    ],
  },
  {
    key: 'agri_environment',
    category: 'rural_development',
    priority: 'medium',
    sourceReferences: [officialSources.xuntaSingleApplication, officialSources.fegaPac],
    requirements: [
      { key: 'farm_identity', critical: true, keywords: ['rega', 'titular', 'explotacion'] },
      { key: 'pasture_records', critical: true, keywords: ['pastos', 'pasto', 'parcela', 'recinto', 'rotacion', 'siega'] },
      { key: 'health_records', documentTypes: ['health_document', 'prescription'] },
      { key: 'environment_commitments', keywords: ['agroambiental', 'ecoregimen', 'eco-regimen', 'compromiso'] },
    ],
  },
  {
    key: 'modernization',
    category: 'investment',
    priority: 'high',
    sourceReferences: [officialSources.xuntaImprovementPlans],
    requirements: [
      { key: 'farm_identity', critical: true, keywords: ['rega', 'titular', 'explotacion'] },
      { key: 'investment_quotes', critical: true, keywords: ['presupuesto', 'oferta', 'maquinaria', 'obra', 'inversion'] },
      { key: 'economic_evidence', documentTypes: ['invoice_purchase', 'delivery_note'], keywords: ['maquinaria', 'material', 'obra'] },
      { key: 'tax_social_security', keywords: ['hacienda', 'seguridad social', 'certificado corriente'] },
      { key: 'bank_certificate', keywords: ['iban', 'banco', 'certificado bancario'] },
    ],
  },
  {
    key: 'young_farmer',
    category: 'rural_development',
    priority: 'medium',
    sourceReferences: [officialSources.xuntaYoungFarmer],
    requirements: [
      { key: 'farm_identity', critical: true, keywords: ['rega', 'titular', 'explotacion', 'alta'] },
      { key: 'training_records', critical: true, keywords: ['curso', 'formacion', 'capacitacion', 'incorporacion'] },
      { key: 'economic_evidence', documentTypes: ['invoice_purchase', 'invoice_sale', 'delivery_note'] },
      { key: 'tax_social_security', keywords: ['hacienda', 'seguridad social', 'autonomo'] },
      { key: 'bank_certificate', keywords: ['iban', 'banco', 'certificado bancario'] },
    ],
  },
  {
    key: 'climate_damage',
    category: 'incident',
    priority: 'low',
    sourceReferences: [officialSources.fegaExtraordinaryAid],
    requirements: [
      { key: 'farm_identity', critical: true, keywords: ['rega', 'titular', 'explotacion'] },
      { key: 'damage_evidence', critical: true, keywords: ['sequía', 'sequia', 'daño', 'dano', 'siniestro', 'perdida', 'incendio'] },
      { key: 'economic_evidence', documentTypes: ['invoice_purchase', 'delivery_note'], keywords: ['pienso', 'forraje', 'reparacion'] },
      { key: 'pasture_records', keywords: ['pastos', 'pasto', 'parcela', 'recinto'] },
    ],
  },
];

function normalize(value: string | null | undefined) {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function matchesRequirement(document: Document, requirement: RequirementDefinition) {
  if (document.status !== 'confirmed') {
    return false;
  }

  if (requirement.documentTypes?.includes(document.documentType)) {
    return true;
  }

  const searchableText = normalize(
    [
      document.title,
      document.notes,
      document.supplierName,
      document.customerName,
      document.invoiceNumber,
    ].filter(Boolean).join(' '),
  );

  return (requirement.keywords ?? []).some((keyword) =>
    searchableText.includes(normalize(keyword)),
  );
}

function buildRequirement(
  documents: Document[],
  requirement: RequirementDefinition,
): SubsidyRequirementReadiness {
  const matchedDocuments = documents.filter((document) =>
    matchesRequirement(document, requirement),
  );

  return {
    key: requirement.key,
    status: matchedDocuments.length > 0 ? 'ready' : 'missing',
    documentCount: matchedDocuments.length,
    documents: matchedDocuments.slice(0, 3).map((document) => ({
      id: document.id,
      title: document.title,
      documentType: document.documentType,
      status: document.status,
      documentDate: document.documentDate,
    })),
    sourceReferences: requirement.sourceReferences ?? commonRequirementSources[requirement.key] ?? [],
  };
}

export function getSubsidyReadinessForDocuments(
  documents: Document[],
): SubsidyReadinessSummary {
  const programs = programDefinitions.map((program) => {
    const requirements = program.requirements.map((requirement) =>
      buildRequirement(documents, requirement),
    );
    const readyCount = requirements.filter((requirement) => requirement.status === 'ready').length;
    const missingCriticalCount = requirements.filter((requirement) => {
      const definition = program.requirements.find((item) => item.key === requirement.key);
      return definition?.critical && requirement.status === 'missing';
    }).length;
    const readyPercent = Math.round((readyCount / requirements.length) * 100);
    const status: SubsidyProgramStatus = readyPercent >= 80
      ? 'ready'
      : readyPercent >= 35
        ? 'in_progress'
        : 'missing';

    return {
      key: program.key,
      category: program.category,
      priority: missingCriticalCount > 0 ? program.priority : 'low',
      status,
      readyCount,
      totalCount: requirements.length,
      readyPercent,
      missingCriticalCount,
      nextRequirementKeys: requirements
        .filter((requirement) => requirement.status === 'missing')
        .slice(0, 3)
        .map((requirement) => requirement.key),
      requirements,
      sourceReferences: program.sourceReferences,
    };
  });

  const readyRequirements = programs.reduce((sum, program) => sum + program.readyCount, 0);
  const totalRequirements = programs.reduce((sum, program) => sum + program.totalCount, 0);

  return {
    programs,
    readyPrograms: programs.filter((program) => program.status === 'ready').length,
    inProgressPrograms: programs.filter((program) => program.status === 'in_progress').length,
    highPriorityPrograms: programs.filter((program) => program.priority === 'high').length,
    totalDocuments: documents.length,
    confirmedDocuments: documents.filter((document) => document.status === 'confirmed').length,
    pendingDocuments: documents.filter((document) =>
      ['received', 'pending_review'].includes(document.status),
    ).length,
    readyRequirements,
    totalRequirements,
    readyPercent: totalRequirements > 0
      ? Math.round((readyRequirements / totalRequirements) * 100)
      : 0,
    evidenceDocuments: documents
      .filter((document) => document.status === 'confirmed')
      .slice(0, 6)
      .map((document) => ({
        id: document.id,
        title: document.title,
        documentType: document.documentType,
        status: document.status,
        documentDate: document.documentDate,
      })),
  };
}
