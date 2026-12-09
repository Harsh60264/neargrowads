export type SeoAnalyticsPreset = '7d' | '28d' | '90d' | '6m' | '12m' | 'custom';

export interface SeoAnalyticsDateRanges {
  preset: SeoAnalyticsPreset;
  startDate: string;
  endDate: string;
  previousStartDate: string;
  previousEndDate: string;
}

export type IntegrationState = 'not-configured' | 'configured' | 'connected' | 'error';

export interface IntegrationStatus {
  state: IntegrationState;
  property: string | null;
  message: string;
  lastSyncedAt: string | null;
}

export interface SearchMetric {
  clicks: number;
  impressions: number;
  ctr: number;
  averagePosition: number;
}

export interface SearchEntity extends SearchMetric {
  label: string;
  previousClicks: number | null;
  clicksChangePercent: number | null;
}

export interface SearchOpportunity extends SearchMetric {
  query: string;
  page: string;
  opportunities: string[];
}

export type SearchIntent =
  | 'informational'
  | 'commercial-investigation'
  | 'transactional'
  | 'navigational'
  | 'unknown';

export interface SearchConsoleQueryFilters {
  country?: string;
  device?: string;
  page?: string;
  query?: string;
}

export interface SearchConsoleQueryPageRow extends SearchMetric {
  query: string;
  page: string;
  country: string;
  device: string;
  previousMetrics: SearchMetric | null;
  clicksChangePercent: number | null;
  impressionsChangePercent: number | null;
  searchIntent: SearchIntent;
  isBranded: boolean;
  relevantService: string | null;
  ctrCohortCtr: number | null;
  ctrCohortRows: number;
  potentialCannibalization: boolean;
  opportunities: string[];
}

export interface SearchConsoleQueryPageReport {
  ranges: SeoAnalyticsDateRanges;
  fetchedAt: string;
  filters: SearchConsoleQueryFilters;
  thresholds: {
    minimumImpressions: number;
    ctrBelowCohortPercent: number;
  };
  dataAvailable: boolean;
  totals: SearchMetric | null;
  previousTotals: SearchMetric | null;
  topQueries: SearchEntity[];
  topPages: SearchEntity[];
  rows: SearchConsoleQueryPageRow[];
  rowLimit: number;
  rowLimitReached: boolean;
  limitations: string[];
}

export interface SearchConsoleReport {
  status: IntegrationStatus;
  dataAvailable: boolean;
  startDate: string;
  endDate: string;
  previousStartDate: string;
  previousEndDate: string;
  totals: SearchMetric | null;
  previousTotals: SearchMetric | null;
  daily: Array<{ date: string; clicks: number; impressions: number }>;
  topQueries: SearchEntity[];
  topPages: SearchEntity[];
  decliningPages: SearchEntity[];
  countries: SearchEntity[];
  devices: SearchEntity[];
  opportunities: SearchOpportunity[];
  historicalPages: SearchEntity[];
  limitations: string[];
}

export interface SearchConsoleSitemap {
  path: string;
  lastSubmitted: string | null;
  lastDownloaded: string | null;
  isPending: boolean | null;
  isSitemapsIndex: boolean | null;
  errors: number | null;
  warnings: number | null;
  contents: Array<{ type: string; submitted: number | null; indexed: number | null }>;
}

export interface SearchConsoleUrlInspection {
  url: string;
  indexingState: string | null;
  coverageState: string | null;
  robotsTxtState: string | null;
  pageFetchState: string | null;
  googleCanonical: string | null;
  userCanonical: string | null;
  lastCrawlTime: string | null;
  sitemaps: string[];
  error?: string;
}

export interface SearchConsoleIndexingSnapshot {
  checkedAt: string;
  property: string;
  inspectionScope?: 'all' | 'catalogue';
  inspectionOffset?: number;
  sitemapState: 'available' | 'unavailable';
  sitemaps: SearchConsoleSitemap[];
  sitemapError?: string;
  publicSitemapState: 'available' | 'unavailable';
  publicSitemapError?: string;
  publicSitemapUrls: string[];
  inspectionLimit: number;
  urlsAwaitingInspection: string[];
  inspections: SearchConsoleUrlInspection[];
}

export interface SeoLeadCountsSnapshot {
  startDate: string;
  endDate: string;
  timeZone: string;
  count: number;
  storage: 'supabase' | 'memory';
}

export interface AnalyticsMetric {
  activeUsers: number;
  sessions: number;
  engagedSessions: number;
  keyEvents: number;
}

export interface AnalyticsEntity {
  label: string;
  sessions: number;
  activeUsers: number;
  engagedSessions?: number;
  keyEvents?: number;
  previousSessions?: number | null;
  sessionsChangePercent?: number | null;
}

export interface AnalyticsCtaEvent {
  eventName: string;
  count: number;
  previousCount: number | null;
}

export interface AnalyticsReport {
  status: IntegrationStatus;
  dataAvailable: boolean;
  startDate: string;
  endDate: string;
  previousStartDate: string;
  previousEndDate: string;
  totals: AnalyticsMetric | null;
  previousTotals: AnalyticsMetric | null;
  organicSessions: number | null;
  previousOrganicSessions: number | null;
  ctaClickEvents: number | null;
  previousCtaClickEvents: number | null;
  ctaEvents: AnalyticsCtaEvent[] | null;
  generateLeadEvents: number | null;
  generateLeadKeyEvents: number | null;
  organicGenerateLeadEvents: number | null;
  previousOrganicGenerateLeadEvents: number | null;
  daily: Array<{ date: string; sessions: number; organicSessions: number; generateLeadEvents: number }>;
  channels: AnalyticsEntity[];
  landingPages: AnalyticsEntity[];
  organicLandingPages: AnalyticsEntity[];
  devices: AnalyticsEntity[];
  countries: AnalyticsEntity[];
  limitations: string[];
}

export interface SeoAnalyticsSnapshot {
  generatedAt: string;
  ranges: SeoAnalyticsDateRanges;
  searchConsole: SearchConsoleReport;
  analytics: AnalyticsReport;
}
