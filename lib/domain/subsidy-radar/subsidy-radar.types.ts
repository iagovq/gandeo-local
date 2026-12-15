export type SubsidyRadarSourceType = 'rss' | 'html' | 'pdf';

export type SubsidyTerritoryScope =
  | 'spain'
  | 'europe'
  | 'autonomous_community'
  | 'province'
  | 'island'
  | 'municipality';

export type SubsidyAuthorityType =
  | 'diputacion_provincial'
  | 'diputacion_foral'
  | 'cabildo_insular'
  | 'consell_insular'
  | 'comunidad_autonoma_uniprovincial'
  | 'comunidad_foral'
  | 'ciudad_autonoma'
  | 'bop'
  | 'bdns'
  | 'comunidad_autonoma'
  | 'ministerio'
  | 'other';

export type SubsidySourceKind =
  | 'authority_portal'
  | 'official_gazette'
  | 'bdns'
  | 'autonomous_community'
  | 'ministry'
  | 'other';

export type SubsidyOpportunityCategory =
  | 'pac'
  | 'animal_welfare'
  | 'agri_environment'
  | 'modernization'
  | 'young_farmer'
  | 'climate_damage'
  | 'training'
  | 'news'
  | 'other';

export type SubsidyOpportunityStatus = 'detected' | 'reviewed' | 'archived';
export type SubsidyFarmMatchStatus = 'new' | 'watching' | 'reviewed' | 'not_applicable';

export type SubsidyRadarSource = {
  key: string;
  name: string;
  url: string;
  type: SubsidyRadarSourceType;
  territory: string;
  mode?: 'stream' | 'snapshot';
  territoryScope?: SubsidyTerritoryScope;
  provinceCode?: string;
  municipalityCode?: string;
  islandCode?: string;
  authorityType?: SubsidyAuthorityType;
  authorityCode?: string;
  sourceKind?: SubsidySourceKind;
};

export type SubsidySourceCheck = {
  id: string;
  sourceKey: string;
  sourceName: string;
  sourceUrl: string;
  status: 'ok' | 'error' | 'skipped';
  fetchedCount: number;
  insertedCount: number;
  errorMessage: string | null;
  checkedAt: string;
};

export type SubsidyNewsletterSubscription = {
  id: string;
  farmId: string;
  userId: string | null;
  email: string;
  frequency: 'daily' | 'weekly';
  enabled: boolean;
  lastSentAt: string | null;
};

export type SubsidyNewsletterEditionStatus =
  | 'draft'
  | 'sending'
  | 'sent'
  | 'failed'
  | 'discarded';

export type SubsidyNewsletterEditionItem = {
  id: string;
  opportunityId: string;
  position: number;
  title: string;
  whatIs: string;
  whoFor: string;
  amountDeadline: string;
  nextStep: string;
  sourceName: string;
  sourceUrl: string;
  territory: string;
  publishedAt: string | null;
  deadlineAt: string | null;
};

export type SubsidyNewsletterEdition = {
  id: string;
  status: SubsidyNewsletterEditionStatus;
  subject: string;
  intro: string;
  hasUnreviewedUpdates: boolean;
  notifiedAt: string | null;
  approvedAt: string | null;
  sendStartedAt: string | null;
  sentAt: string | null;
  discardedAt: string | null;
  recipientCount: number;
  sentCount: number;
  skippedCount: number;
  errorCount: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
  items: SubsidyNewsletterEditionItem[];
};

export type SubsidyNewsletterEditionSummary = Omit<SubsidyNewsletterEdition, 'items'> & {
  itemCount: number;
};

export type RawSubsidyFeedItem = {
  externalId: string;
  title: string;
  summary: string;
  url: string;
  publishedAt: string | null;
  deadlineAt?: string | null;
  territory?: string;
  territoryScope?: SubsidyTerritoryScope | null;
  provinceCode?: string | null;
  municipalityCode?: string | null;
  islandCode?: string | null;
  authorityType?: SubsidyAuthorityType | null;
  authorityCode?: string | null;
  sourceKind?: SubsidySourceKind | null;
  verifiedOpenAid?: boolean;
  rawPayload: Record<string, unknown>;
};

export type SubsidyOpportunity = {
  id: string;
  sourceKey: string;
  sourceName: string;
  externalId: string;
  title: string;
  summary: string;
  url: string;
  publishedAt: string | null;
  deadlineAt: string | null;
  territory: string;
  territoryScope?: SubsidyTerritoryScope | null;
  provinceCode?: string | null;
  municipalityCode?: string | null;
  islandCode?: string | null;
  authorityType?: SubsidyAuthorityType | null;
  authorityCode?: string | null;
  sourceKind?: SubsidySourceKind | null;
  category: SubsidyOpportunityCategory;
  relevanceScore: number;
  status: SubsidyOpportunityStatus;
  tags: string[];
  aiEnrichmentStatus?: 'pending' | 'completed' | 'failed' | 'skipped';
  aiEnrichment?: {
    plainSummary?: string;
    whoShouldReview?: string[];
    likelyRequirements?: string[];
    usefulDocuments?: string[];
    recommendedActions?: string[];
    deadlineHint?: string | null;
    confidence?: number;
    warnings?: string[];
  } | null;
  aiModel?: string | null;
  aiGeneratedAt?: string | null;
  fitScore?: number;
  fitReasons?: string[];
  recommendedActions?: string[];
  farmMatchStatus?: SubsidyFarmMatchStatus;
  firstSeenAt: string;
  updatedAt: string;
};

export type SubsidyRadarRunResult = {
  checkedSources: number;
  fetchedItems: number;
  upsertedItems: number;
  aiEnrichedItems: number;
  matchedOpportunities: number;
  notificationsCreated: number;
  newsletter: {
    editionId: string | null;
    created: boolean;
    addedItems: number;
    notificationSent: boolean;
  };
};
