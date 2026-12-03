export type SeoAnalyticsPreset = '7d' | '28d' | '90d' | '6m' | 'custom';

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
  sitemapState: 'available' | 'unavailable';
  sitemaps: SearchConsoleSitemap[];
  sitemapError?: string;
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
  generateLeadEvents: number | null;
  generateLeadKeyEvents: number | null;
  organicGenerateLeadEvents: number | null;
  previousOrganicGenerateLeadEvents: number | null;
  daily: Array<{ date: string; sessions: number; organicSessions: number; generateLeadEvents: number }>;
  channels: AnalyticsEntity[];
  landingPages: AnalyticsEntity[];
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
