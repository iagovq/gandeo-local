import type { Document } from '@/lib/domain/documents/document.types';

export type SubsidyProgramKey =
  | 'pac'
  | 'animal_welfare'
  | 'agri_environment'
  | 'modernization'
  | 'young_farmer'
  | 'climate_damage';

export type SubsidyProgramCategory =
  | 'annual'
  | 'investment'
  | 'rural_development'
  | 'incident';

export type SubsidyProgramStatus =
  | 'ready'
  | 'in_progress'
  | 'missing';

export type SubsidyPriority = 'high' | 'medium' | 'low';

export type SubsidyRequirementKey =
  | 'farm_identity'
  | 'animal_census'
  | 'health_records'
  | 'economic_evidence'
  | 'pasture_records'
  | 'investment_quotes'
  | 'tax_social_security'
  | 'training_records'
  | 'damage_evidence'
  | 'bank_certificate'
  | 'environment_commitments';

export type SubsidyRequirementSourceReference = {
  label: string;
  url: string;
};

export type SubsidyRequirementReadiness = {
  key: SubsidyRequirementKey;
  status: 'ready' | 'missing';
  documentCount: number;
  documents: Pick<Document, 'id' | 'title' | 'documentType' | 'status' | 'documentDate'>[];
  sourceReferences: SubsidyRequirementSourceReference[];
};

export type SubsidyProgramReadiness = {
  key: SubsidyProgramKey;
  category: SubsidyProgramCategory;
  status: SubsidyProgramStatus;
  priority: SubsidyPriority;
  readyCount: number;
  totalCount: number;
  readyPercent: number;
  missingCriticalCount: number;
  nextRequirementKeys: SubsidyRequirementKey[];
  requirements: SubsidyRequirementReadiness[];
  sourceReferences: SubsidyRequirementSourceReference[];
};

export type SubsidyReadinessSummary = {
  programs: SubsidyProgramReadiness[];
  readyPrograms: number;
  inProgressPrograms: number;
  highPriorityPrograms: number;
  totalDocuments: number;
  confirmedDocuments: number;
  pendingDocuments: number;
  readyRequirements: number;
  totalRequirements: number;
  readyPercent: number;
  evidenceDocuments: Pick<Document, 'id' | 'title' | 'documentType' | 'status' | 'documentDate'>[];
};
