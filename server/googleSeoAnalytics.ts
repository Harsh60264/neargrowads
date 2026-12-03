import { JWT } from 'google-auth-library';
import type { Request, Response as ExpressResponse } from 'express';
import type {
  AnalyticsEntity,
  AnalyticsMetric,
  AnalyticsReport,
  IntegrationStatus,
  SearchConsoleReport,
  SearchConsoleIndexingSnapshot,
  SearchConsoleSitemap,
  SearchConsoleUrlInspection,
  SearchEntity,
  SearchMetric,
  SearchOpportunity,
  SeoAnalyticsDateRanges,
  SeoAnalyticsPreset,
  SeoAnalyticsSnapshot,
} from '../shared/seoAnalytics.ts';
import { MARKETING_CTA_CLICK_EVENTS } from '../src/data/marketingAnalytics';

const SEARCH_CONSOLE_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
const ANALYTICS_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const SEARCH_CONSOLE_ENDPOINT = 'https://searchconsole.googleapis.com/webmasters/v3/sites';
const SEARCH_CONSOLE_INDEXING_ENDPOINT = 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect';
const ANALYTICS_ENDPOINT = 'https://analyticsdata.googleapis.com/v1beta/properties';
const CACHE_TTL_MS = 10 * 60 * 1000;
const INDEXING_CACHE_TTL_MS = 60 * 60 * 1000;
const MAX_CUSTOM_RANGE_DAYS = 400;
const SEARCH_CONSOLE_INDEXING_PATHS = [
  '/',
  '/services',
  '/about',
  '/catalogue',
  '/work',
  '/get-started',
  '/partners/localdrop',
  '/services/google-ads',
  '/services/google-business-profile',
  '/services/local-seo',
  '/services/website-development',
  '/services/social-media-marketing',
  '/services/seo-content-marketing',
  '/services/ai-automation',
  '/services/marketing-consultation',
  '/blog',
  '/contact',
  '/blog/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen',
  '/blog/google-business-profile-optimization-for-local-growth',
  '/blog/google-business-profile-optimization-guide',
  '/blog/local-seo-vs-google-ads-guide',
  '/blog/mobile-website-conversion-mistakes',
  '/blog/practical-ai-automation-for-small-business',
  '/blog/how-to-run-google-meta-ads-guide',
  '/catalogue/google-maps-optimization-sprint',
  '/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen',
  '/gmb-audit',
  '/store',
  '/gmb-optimization',
  '/gmb-optimization-bihar',
  '/gmb-services-across-india',
  '/google-ads-boost',
  '/how-to-run-google-meta-ads-guide',
] as const;

interface GoogleServiceConfig {
  email: string;
  privateKey: string;
}

export interface GoogleSeoConfig {
  serviceAccount?: GoogleServiceConfig;
  searchConsoleProperty?: string;
  ga4PropertyId?: string;
  searchConsolePropertyError?: string;
  ga4PropertyError?: string;
}

interface ApiRow {
  keys?: unknown[];
  clicks?: unknown;
  impressions?: unknown;
  ctr?: unknown;
  position?: unknown;
}

interface SearchConsolePayload {
  rows?: ApiRow[];
}

interface SearchConsoleSitemapPayload {
  sitemap?: Array<{
    path?: unknown;
    lastSubmitted?: unknown;
    lastDownloaded?: unknown;
    isPending?: unknown;
    isSitemapsIndex?: unknown;
    errors?: unknown;
    warnings?: unknown;
    contents?: Array<{ type?: unknown; submitted?: unknown; indexed?: unknown }>;
  }>;
}

interface SearchConsoleInspectionPayload {
  inspectionResult?: {
    indexStatusResult?: {
      indexingState?: unknown;
      coverageState?: unknown;
      robotsTxtState?: unknown;
      pageFetchState?: unknown;
      googleCanonical?: unknown;
      userCanonical?: unknown;
      lastCrawlTime?: unknown;
      sitemap?: unknown;
    };
  };
}

interface AnalyticsDimensionValue {
  value?: string;
}

interface AnalyticsMetricValue {
  value?: string;
}

interface AnalyticsRow {
  dimensionValues?: AnalyticsDimensionValue[];
  metricValues?: AnalyticsMetricValue[];
}

interface AnalyticsHeader {
  name?: string;
}

interface AnalyticsTable {
  dimensionHeaders?: AnalyticsHeader[];
  metricHeaders?: AnalyticsHeader[];
  rows?: AnalyticsRow[];
}

interface AnalyticsBatchPayload {
  reports?: AnalyticsTable[];
}

interface CacheEntry {
  expiresAt: number;
  snapshot: SeoAnalyticsSnapshot;
}

interface IndexingCacheEntry {
  expiresAt: number;
  snapshot: SearchConsoleIndexingSnapshot;
}

const reportCache = new Map<string, CacheEntry>();
const inFlightReports = new Map<string, Promise<SeoAnalyticsSnapshot>>();
const indexingCache = new Map<string, IndexingCacheEntry>();
const inFlightIndexing = new Map<string, Promise<SearchConsoleIndexingSnapshot>>();
const lastSuccessfulSync: { searchConsole: string | null; analytics: string | null } = {
  searchConsole: null,
  analytics: null,
};
let jwtClient: { key: string; client: JWT } | undefined;

export class GoogleSeoAnalyticsError extends Error {
  constructor(
    readonly service: 'Search Console' | 'GA4' | 'Google authentication',
    readonly statusCode: number | null,
    message: string,
  ) {
    super(message);
    this.name = 'GoogleSeoAnalyticsError';
  }
}

function isCalendarDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, count: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + count);
  return result;
}

function dayCount(startDate: string, endDate: string): number {
  return Math.round((Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000) + 1;
}

function subtractCalendarMonths(date: Date, months: number): Date {
  const result = new Date(date);
  const originalDay = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() - months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(originalDay, lastDay));
  return result;
}

export function resolveSeoAnalyticsDateRanges(
  presetValue: unknown,
  startValue?: unknown,
  endValue?: unknown,
  now = new Date(),
): SeoAnalyticsDateRanges {
  const presets: SeoAnalyticsPreset[] = ['7d', '28d', '90d', '6m', 'custom'];
  if (presetValue !== undefined && (typeof presetValue !== 'string' || !presets.includes(presetValue as SeoAnalyticsPreset))) {
    throw new GoogleSeoAnalyticsError('Search Console', 400, 'Choose a supported reporting period.');
  }
  const preset = typeof presetValue === 'string' ? presetValue as SeoAnalyticsPreset : '28d';
  const latestDate = addDays(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())), -3);
  const today = formatUtcDate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())));
  let startDate: string;
  let endDate = formatUtcDate(latestDate);

  if (preset === 'custom') {
    if (typeof startValue !== 'string' || typeof endValue !== 'string' ||
      !isCalendarDate(startValue) || !isCalendarDate(endValue)) {
      throw new GoogleSeoAnalyticsError('Search Console', 400, 'Choose valid start and end dates for the custom range.');
    }
    startDate = startValue;
    endDate = endValue;
    if (startDate > endDate) {
      throw new GoogleSeoAnalyticsError('Search Console', 400, 'The custom start date must be on or before its end date.');
    }
    if (endDate > today) {
      throw new GoogleSeoAnalyticsError('Search Console', 400, 'Custom ranges cannot include future dates.');
    }
    if (dayCount(startDate, endDate) > MAX_CUSTOM_RANGE_DAYS) {
      throw new GoogleSeoAnalyticsError('Search Console', 400, `Custom ranges are limited to ${MAX_CUSTOM_RANGE_DAYS} days.`);
    }
  } else if (preset === '6m') {
    startDate = formatUtcDate(subtractCalendarMonths(latestDate, 6));
  } else {
    const days = preset === '7d' ? 7 : preset === '90d' ? 90 : 28;
    startDate = formatUtcDate(addDays(latestDate, -(days - 1)));
  }

  const previousEnd = addDays(new Date(`${startDate}T00:00:00.000Z`), -1);
  const previousStart = addDays(previousEnd, -(dayCount(startDate, endDate) - 1));
  return {
    preset,
    startDate,
    endDate,
    previousStartDate: formatUtcDate(previousStart),
    previousEndDate: formatUtcDate(previousEnd),
  };
}

function normalizeSearchConsoleProperty(value: string | undefined): { value?: string; error?: string } {
  const property = value?.trim();
  if (!property) return {};
  if (property === 'sc-domain:neargrowads.com') return { value: property };
  try {
    const url = new URL(property);
    if ((url.protocol === 'https:' || url.protocol === 'http:') &&
      ['www.neargrowads.com', 'neargrowads.com'].includes(url.hostname) &&
      !url.username && !url.password && !url.search && !url.hash) {
      return { value: `${url.origin}${url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`}` };
    }
  } catch {
    return { error: 'The configured Search Console property is invalid.' };
  }
  return { error: 'Use only the NearGrow Ads domain property or an HTTPS www/non-www URL-prefix property.' };
}

export function readGoogleSeoConfig(env: NodeJS.ProcessEnv = process.env): GoogleSeoConfig {
  const email = env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const privateKey = env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, '\n').trim();
  const serviceAccount = email && privateKey?.includes('BEGIN PRIVATE KEY')
    ? { email, privateKey }
    : undefined;
  const searchProperty = normalizeSearchConsoleProperty(env.GOOGLE_SEARCH_CONSOLE_PROPERTY);
  const ga4PropertyId = env.GOOGLE_GA4_PROPERTY_ID?.trim();
  const ga4PropertyError = ga4PropertyId && !/^\d{5,20}$/.test(ga4PropertyId)
    ? 'The configured GA4 property ID must contain only digits.'
    : undefined;
  return {
    serviceAccount,
    searchConsoleProperty: searchProperty.value,
    ga4PropertyId: ga4PropertyError ? undefined : ga4PropertyId,
    searchConsolePropertyError: searchProperty.error,
    ga4PropertyError,
  };
}

function baseStatus(
  service: 'searchConsole' | 'analytics',
  config: GoogleSeoConfig,
): IntegrationStatus {
  const property = service === 'searchConsole' ? config.searchConsoleProperty : config.ga4PropertyId;
  const propertyError = service === 'searchConsole' ? config.searchConsolePropertyError : config.ga4PropertyError;
  const lastSyncedAt = lastSuccessfulSync[service];
  if (propertyError) {
    return { state: 'error', property: null, message: propertyError, lastSyncedAt };
  }
  if (!property) {
    return {
      state: 'not-configured',
      property: null,
      message: service === 'searchConsole'
        ? 'Set GOOGLE_SEARCH_CONSOLE_PROPERTY to the verified property identifier.'
        : 'Set GOOGLE_GA4_PROPERTY_ID after confirming the ID in GA4 Admin.',
      lastSyncedAt,
    };
  }
  if (!config.serviceAccount) {
    return {
      state: 'not-configured',
      property,
      message: 'Server-side Google service-account credentials are not configured.',
      lastSyncedAt,
    };
  }
  return {
    state: 'configured',
    property,
    message: 'Configured but not verified. Run a read-only sync to verify property access.',
    lastSyncedAt,
  };
}

export function getGoogleSeoIntegrationStatus(env: NodeJS.ProcessEnv = process.env): {
  searchConsole: IntegrationStatus;
  analytics: IntegrationStatus;
  configuration: {
    serviceAccountEmail: 'configured' | 'missing';
    serviceAccountPrivateKey: 'configured' | 'missing';
    searchConsoleProperty: 'configured' | 'missing' | 'invalid';
    ga4PropertyId: 'configured' | 'missing' | 'invalid';
  };
} {
  const config = readGoogleSeoConfig(env);
  const searchPropertyWasSet = Boolean(env.GOOGLE_SEARCH_CONSOLE_PROPERTY?.trim());
  const ga4PropertyWasSet = Boolean(env.GOOGLE_GA4_PROPERTY_ID?.trim());
  return {
    searchConsole: baseStatus('searchConsole', config),
    analytics: baseStatus('analytics', config),
    configuration: {
      serviceAccountEmail: env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() ? 'configured' : 'missing',
      serviceAccountPrivateKey: env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim() ? 'configured' : 'missing',
      searchConsoleProperty: config.searchConsolePropertyError
        ? 'invalid'
        : searchPropertyWasSet ? 'configured' : 'missing',
      ga4PropertyId: config.ga4PropertyError
        ? 'invalid'
        : ga4PropertyWasSet ? 'configured' : 'missing',
    },
  };
}

function getJwtClient(serviceAccount: GoogleServiceConfig): JWT {
  const cacheKey = `${serviceAccount.email}\n${serviceAccount.privateKey}`;
  if (jwtClient?.key === cacheKey) return jwtClient.client;
  const client = new JWT({
    email: serviceAccount.email,
    key: serviceAccount.privateKey,
    scopes: [SEARCH_CONSOLE_SCOPE, ANALYTICS_SCOPE],
  });
  jwtClient = { key: cacheKey, client };
  return client;
}

async function getGoogleAccessToken(serviceAccount: GoogleServiceConfig): Promise<string> {
  try {
    const response = await getJwtClient(serviceAccount).getAccessToken();
    if (!response.token) throw new Error('Empty access token.');
    return response.token;
  } catch {
    throw new GoogleSeoAnalyticsError(
      'Google authentication',
      null,
      'Google service-account authentication failed. Check the server-side credential configuration.',
    );
  }
}

function errorMessage(service: 'Search Console' | 'GA4', status: number): string {
  if (status === 401) return `${service} rejected the server credential. Verify the service account configuration.`;
  if (status === 403) return `${service} denied read access. Verify the service-account property permission and API enablement.`;
  if (status === 404) return `${service} could not find the configured property. Verify its exact property identifier.`;
  if (status === 429) return `${service} quota was reached. Wait before syncing again.`;
  if (status >= 500) return `${service} is temporarily unavailable. Retry later.`;
  return `${service} rejected the configured property or report request (HTTP ${status}).`;
}

async function requestGoogleJson<T>(
  url: string,
  init: RequestInit,
  token: string,
  service: 'Search Console' | 'GA4',
  fetcher: typeof fetch = fetch,
): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let response: Response;
    try {
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${token}`);
      response = await fetcher(url, {
        ...init,
        headers,
        signal: AbortSignal.timeout(8_000),
      });
    } catch (error) {
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        continue;
      }
      throw new GoogleSeoAnalyticsError(service, null, `${service} could not be reached. Retry later.`);
    }
    if ((response.status === 429 || response.status >= 500) && attempt === 0) {
      await new Promise((resolve) => setTimeout(resolve, 350));
      continue;
    }
    if (!response.ok) {
      throw new GoogleSeoAnalyticsError(service, response.status, errorMessage(service, response.status));
    }
    try {
      return await response.json() as T;
    } catch {
      throw new GoogleSeoAnalyticsError(service, response.status, `${service} returned an invalid response.`);
    }
  }
  throw new GoogleSeoAnalyticsError(service, null, `${service} could not be reached. Retry later.`);
}

async function postGoogleJson<T>(
  url: string,
  body: unknown,
  token: string,
  service: 'Search Console' | 'GA4',
  fetcher: typeof fetch = fetch,
): Promise<T> {
  return requestGoogleJson<T>(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }, token, service, fetcher);
}

async function getGoogleJson<T>(
  url: string,
  token: string,
  service: 'Search Console' | 'GA4',
  fetcher: typeof fetch = fetch,
): Promise<T> {
  return requestGoogleJson<T>(url, { method: 'GET' }, token, service, fetcher);
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' && value.length ? value : null;
}

function nullableCount(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function sanitizeIndexingError(error: unknown): string {
  return error instanceof GoogleSeoAnalyticsError
    ? error.message
    : 'Search Console indexing information could not be loaded.';
}

function mapSitemaps(payload: SearchConsoleSitemapPayload): SearchConsoleSitemap[] {
  if (payload.sitemap === undefined) return [];
  if (!Array.isArray(payload.sitemap)) {
    throw new GoogleSeoAnalyticsError('Search Console', null, 'Google returned an invalid sitemap list.');
  }
  return payload.sitemap.flatMap((item) => {
    const path = nullableText(item.path);
    if (!path) return [];
    return [{
      path,
      lastSubmitted: nullableText(item.lastSubmitted),
      lastDownloaded: nullableText(item.lastDownloaded),
      isPending: typeof item.isPending === 'boolean' ? item.isPending : null,
      isSitemapsIndex: typeof item.isSitemapsIndex === 'boolean' ? item.isSitemapsIndex : null,
      errors: nullableCount(item.errors),
      warnings: nullableCount(item.warnings),
      contents: Array.isArray(item.contents) ? item.contents.flatMap((content) => {
        const type = nullableText(content.type);
        return type ? [{
          type,
          submitted: nullableCount(content.submitted),
          indexed: nullableCount(content.indexed),
        }] : [];
      }) : [],
    }];
  });
}

function mapInspection(url: string, payload: SearchConsoleInspectionPayload): SearchConsoleUrlInspection {
  const index = payload.inspectionResult?.indexStatusResult;
  if (!index) {
    throw new GoogleSeoAnalyticsError('Search Console', null, 'Google returned an incomplete URL Inspection result.');
  }
  return {
    url,
    indexingState: nullableText(index.indexingState),
    coverageState: nullableText(index.coverageState),
    robotsTxtState: nullableText(index.robotsTxtState),
    pageFetchState: nullableText(index.pageFetchState),
    googleCanonical: nullableText(index.googleCanonical),
    userCanonical: nullableText(index.userCanonical),
    lastCrawlTime: nullableText(index.lastCrawlTime),
    sitemaps: Array.isArray(index.sitemap)
      ? index.sitemap.filter((item): item is string => typeof item === 'string')
      : [],
  };
}

async function loadGoogleSearchConsoleIndexingSnapshot(
  property: string,
  token: string,
  fetcher: typeof fetch,
): Promise<SearchConsoleIndexingSnapshot> {
  const sitemapUrl = `${SEARCH_CONSOLE_ENDPOINT}/${encodeURIComponent(property)}/sitemaps`;
  const [sitemapResult, inspections] = await Promise.all([
    getGoogleJson<SearchConsoleSitemapPayload>(sitemapUrl, token, 'Search Console', fetcher)
      .then((payload) => ({ sitemaps: mapSitemaps(payload) }))
      .catch((error: unknown) => ({ sitemapError: sanitizeIndexingError(error) })),
    Promise.all(SEARCH_CONSOLE_INDEXING_PATHS.map(async (path) => {
      const url = `https://www.neargrowads.com${path}`;
      try {
        const payload = await postGoogleJson<SearchConsoleInspectionPayload>(
          SEARCH_CONSOLE_INDEXING_ENDPOINT,
          { inspectionUrl: url, siteUrl: property, languageCode: 'en-US' },
          token,
          'Search Console',
          fetcher,
        );
        return mapInspection(url, payload);
      } catch (error) {
        return {
          url,
          indexingState: null,
          coverageState: null,
          robotsTxtState: null,
          pageFetchState: null,
          googleCanonical: null,
          userCanonical: null,
          lastCrawlTime: null,
          sitemaps: [],
          error: sanitizeIndexingError(error),
        } satisfies SearchConsoleUrlInspection;
      }
    })),
  ]);
  const sitemapError = 'sitemapError' in sitemapResult ? sitemapResult.sitemapError : undefined;
  return {
    checkedAt: new Date().toISOString(),
    property,
    sitemapState: sitemapError ? 'unavailable' : 'available',
    sitemaps: 'sitemaps' in sitemapResult ? sitemapResult.sitemaps : [],
    ...(sitemapError ? { sitemapError } : {}),
    inspections,
  };
}

export async function getGoogleSearchConsoleIndexingSnapshot(options: {
  env?: NodeJS.ProcessEnv;
  fetcher?: typeof fetch;
  tokenProvider?: (serviceAccount: GoogleServiceConfig) => Promise<string>;
  bypassCache?: boolean;
} = {}): Promise<SearchConsoleIndexingSnapshot> {
  const config = readGoogleSeoConfig(options.env ?? process.env);
  if (config.searchConsolePropertyError) {
    throw new GoogleSeoAnalyticsError('Search Console', 400, config.searchConsolePropertyError);
  }
  if (!config.searchConsoleProperty) {
    throw new GoogleSeoAnalyticsError('Search Console', 400, 'The Search Console property is not configured.');
  }
  if (!config.serviceAccount) {
    throw new GoogleSeoAnalyticsError('Google authentication', null, 'Server-side Google service-account credentials are not configured.');
  }

  const key = config.searchConsoleProperty;
  const cached = indexingCache.get(key);
  if (!options.bypassCache && cached && cached.expiresAt > Date.now()) return cached.snapshot;
  if (!options.bypassCache) {
    const inFlight = inFlightIndexing.get(key);
    if (inFlight) return inFlight;
  }

  const fetcher = options.fetcher ?? fetch;
  const tokenProvider = options.tokenProvider ?? getGoogleAccessToken;
  const snapshotPromise = tokenProvider(config.serviceAccount)
    .then((token) => loadGoogleSearchConsoleIndexingSnapshot(key, token, fetcher))
    .then((snapshot) => {
      if (snapshot.sitemapState === 'available' || snapshot.inspections.some((inspection) => !inspection.error)) {
        indexingCache.set(key, { expiresAt: Date.now() + INDEXING_CACHE_TTL_MS, snapshot });
      }
      return snapshot;
    });
  if (options.bypassCache) return snapshotPromise;

  inFlightIndexing.set(key, snapshotPromise);
  try {
    return await snapshotPromise;
  } finally {
    if (inFlightIndexing.get(key) === snapshotPromise) inFlightIndexing.delete(key);
  }
}

function parseMetric(value: unknown, label: string): number {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) throw new Error(`Google returned an invalid ${label} value.`);
  return number;
}

function metricFromSearchRow(row: ApiRow): SearchMetric {
  return {
    clicks: parseMetric(row.clicks ?? 0, 'clicks'),
    impressions: parseMetric(row.impressions ?? 0, 'impressions'),
    ctr: parseMetric(row.ctr ?? 0, 'CTR'),
    averagePosition: parseMetric(row.position ?? 0, 'average position'),
  };
}

function searchRows(payload: SearchConsolePayload): ApiRow[] {
  if (payload.rows === undefined) return [];
  if (!Array.isArray(payload.rows)) throw new Error('Google returned an invalid Search Console row list.');
  return payload.rows;
}

async function querySearchConsole(
  property: string,
  token: string,
  range: Pick<SeoAnalyticsDateRanges, 'startDate' | 'endDate'>,
  dimensions: string[],
  rowLimit: number,
  fetcher: typeof fetch,
): Promise<ApiRow[]> {
  const url = `${SEARCH_CONSOLE_ENDPOINT}/${encodeURIComponent(property)}/searchAnalytics/query`;
  const payload = await postGoogleJson<SearchConsolePayload>(url, {
    startDate: range.startDate,
    endDate: range.endDate,
    dimensions,
    type: 'web',
    rowLimit,
  }, token, 'Search Console', fetcher);
  return searchRows(payload);
}

function percentChange(current: number, previous: number): number | null {
  return previous > 0 ? ((current - previous) / previous) * 100 : null;
}

function aggregateSearchEntities(
  rows: ApiRow[],
  keyIndex: number,
  previousRows: ApiRow[] = [],
): SearchEntity[] {
  const currentByKey = new Map(rows.map((row) => [String(row.keys?.[keyIndex] ?? ''), row]));
  const previousByKey = new Map(previousRows.map((row) => [String(row.keys?.[keyIndex] ?? ''), metricFromSearchRow(row)]));
  const labels = new Set([...currentByKey.keys(), ...previousByKey.keys()]);
  return [...labels].flatMap((label) => {
    const row = currentByKey.get(label);
    label = label.trim();
    if (!label) return [];
    const metrics = row ? metricFromSearchRow(row) : { clicks: 0, impressions: 0, ctr: 0, averagePosition: 0 };
    const previous = previousByKey.get(label);
    return [{
      label,
      ...metrics,
      previousClicks: previous?.clicks ?? null,
      clicksChangePercent: previous ? percentChange(metrics.clicks, previous.clicks) : null,
    }];
  });
}

function canonicalSearchPage(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 4_096) return undefined;
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) ||
      !['www.neargrowads.com', 'neargrowads.com'].includes(url.hostname) ||
      url.username || url.password) return undefined;
    return `https://www.neargrowads.com${url.pathname}`;
  } catch {
    return undefined;
  }
}

function normalizeSearchPageRows(rows: ApiRow[]): ApiRow[] {
  const grouped = new Map<string, { clicks: number; impressions: number; weightedPosition: number }>();
  for (const row of rows) {
    const page = canonicalSearchPage(row.keys?.[0]);
    if (!page) continue;
    const metrics = metricFromSearchRow(row);
    const current = grouped.get(page) ?? { clicks: 0, impressions: 0, weightedPosition: 0 };
    current.clicks += metrics.clicks;
    current.impressions += metrics.impressions;
    current.weightedPosition += metrics.averagePosition * metrics.impressions;
    grouped.set(page, current);
  }
  return [...grouped].map(([page, value]) => ({
    keys: [page],
    clicks: value.clicks,
    impressions: value.impressions,
    ctr: value.impressions ? value.clicks / value.impressions : 0,
    position: value.impressions ? value.weightedPosition / value.impressions : 0,
  }));
}

function aggregateSearchMetrics(rows: ApiRow[]): SearchMetric | null {
  return rows.length ? metricFromSearchRow(rows[0]) : null;
}

function percentile(values: number[], fraction: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))];
}

const COMMERCIAL_QUERY = /\b(agency|agencies|service|services|management|company|companies|consultant|consultation|hire|pricing|price|cost|provider|near me)\b/i;
const INFORMATIONAL_QUERY = /\b(what|how|why|when|where|guide|checklist|vs|versus|examples|tips)\b/i;
const BRAND_QUERY = /\b(near\s*grow|neargrow)\b/i;

export function analyzeSearchOpportunities(
  rows: ApiRow[],
  overallCtr: number | null,
): SearchOpportunity[] {
  const candidates = rows.flatMap((row) => {
    const query = String(row.keys?.[0] ?? '').trim();
    const page = String(row.keys?.[1] ?? '').trim();
    if (!query || !page) return [];
    return [{ query, page, ...metricFromSearchRow(row), opportunities: [] as string[] }];
  });
  if (!candidates.length) return [];

  const impressionFloor = percentile(candidates.map((item) => item.impressions), 0.75);
  const pagesByQuery = new Map<string, Set<string>>();
  candidates.forEach((item) => {
    const pages = pagesByQuery.get(item.query.toLowerCase()) ?? new Set<string>();
    pages.add(item.page);
    pagesByQuery.set(item.query.toLowerCase(), pages);
  });

  return candidates.flatMap((item) => {
    const opportunities: string[] = [];
    if (item.impressions >= impressionFloor && overallCtr !== null && item.ctr < overallCtr) {
      opportunities.push('High impressions with CTR below the selected-property average; review the matching snippet and intent.');
    }
    if (item.averagePosition >= 4 && item.averagePosition <= 20) {
      opportunities.push('Average position is between 4 and 20; review whether the existing page answers this query well.');
    }
    if (COMMERCIAL_QUERY.test(item.query)) {
      opportunities.push('Commercial-intent candidate based on query wording; confirm intent before changing a service page.');
    }
    if (INFORMATIONAL_QUERY.test(item.query) && !item.page.startsWith('https://www.neargrowads.com/blog/')) {
      opportunities.push('Informational-intent candidate; check the published blog inventory before proposing a new article.');
    }
    if (!BRAND_QUERY.test(item.query)) {
      opportunities.push('Non-branded candidate by a NearGrow name-term heuristic, not Google’s branded-query classification.');
    }
    if ((pagesByQuery.get(item.query.toLowerCase())?.size ?? 0) > 1) {
      opportunities.push('This query appears for multiple landing pages; review for possible cannibalization, not proof of it.');
    }
    return opportunities.length ? [{ ...item, opportunities }] : [];
  }).sort((a, b) => b.impressions - a.impressions).slice(0, 100);
}

function comparisonTotals(currentRows: ApiRow[], previousRows: ApiRow[]) {
  return {
    totals: aggregateSearchMetrics(currentRows),
    previousTotals: aggregateSearchMetrics(previousRows),
  };
}

async function collectSearchConsole(
  config: GoogleSeoConfig,
  token: string,
  ranges: SeoAnalyticsDateRanges,
  fetcher: typeof fetch,
): Promise<SearchConsoleReport> {
  const property = config.searchConsoleProperty;
  if (!property) throw new Error(config.searchConsolePropertyError || 'The Search Console property is not configured.');

  const requests = [
    querySearchConsole(property, token, ranges, [], 1, fetcher),
    querySearchConsole(property, token, { startDate: ranges.previousStartDate, endDate: ranges.previousEndDate }, [], 1, fetcher),
    querySearchConsole(property, token, ranges, ['date'], 2_000, fetcher),
    querySearchConsole(property, token, ranges, ['query'], 1_000, fetcher),
    querySearchConsole(property, token, { startDate: ranges.previousStartDate, endDate: ranges.previousEndDate }, ['query'], 1_000, fetcher),
    querySearchConsole(property, token, ranges, ['page'], 1_000, fetcher),
    querySearchConsole(property, token, { startDate: ranges.previousStartDate, endDate: ranges.previousEndDate }, ['page'], 1_000, fetcher),
    querySearchConsole(property, token, ranges, ['country'], 250, fetcher),
    querySearchConsole(property, token, ranges, ['device'], 10, fetcher),
    querySearchConsole(property, token, ranges, ['query', 'page'], 2_000, fetcher),
  ] as const;
  const [totalRows, previousTotalRows, dailyRows, queryRows, previousQueryRows, pageRowsRaw, previousPageRowsRaw, countryRows, deviceRows, opportunityRowsRaw] =
    await Promise.all(requests);
  const pageRows = normalizeSearchPageRows(pageRowsRaw);
  const previousPageRows = normalizeSearchPageRows(previousPageRowsRaw);
  const opportunityRows = opportunityRowsRaw.flatMap((row) => {
    const page = canonicalSearchPage(row.keys?.[1]);
    return page ? [{ ...row, keys: [row.keys?.[0], page] }] : [];
  });
  const totals = comparisonTotals(totalRows, previousTotalRows);
  const now = new Date().toISOString();
  lastSuccessfulSync.searchConsole = now;
  const avgCtr = totals.totals?.ctr ?? null;

  return {
    status: {
      state: 'connected',
      property,
      message: 'Search Console read access verified by a successful API report.',
      lastSyncedAt: now,
    },
    dataAvailable: Boolean(totals.totals),
    ...ranges,
    ...totals,
    daily: dailyRows.map((row) => ({
      date: String(row.keys?.[0] ?? ''),
      clicks: parseMetric(row.clicks ?? 0, 'clicks'),
      impressions: parseMetric(row.impressions ?? 0, 'impressions'),
    })).filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(row.date)),
    topQueries: aggregateSearchEntities(queryRows, 0, previousQueryRows).slice(0, 50),
    topPages: aggregateSearchEntities(pageRows, 0, previousPageRows).slice(0, 50),
    decliningPages: aggregateSearchEntities(pageRows, 0, previousPageRows)
      .filter((page) => page.clicksChangePercent !== null && page.clicksChangePercent < 0)
      .sort((a, b) => (a.clicksChangePercent ?? 0) - (b.clicksChangePercent ?? 0))
      .slice(0, 50),
    countries: aggregateSearchEntities(countryRows, 0).slice(0, 25),
    devices: aggregateSearchEntities(deviceRows, 0).slice(0, 10),
    opportunities: analyzeSearchOpportunities(opportunityRows, avgCtr),
    historicalPages: aggregateSearchEntities(previousPageRows, 0)
      .filter((page) => page.clicks > 0)
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, 100),
    limitations: [
      'Search Console data is delayed and can omit anonymized or low-volume queries. The API returns top rows, not a guaranteed complete export.',
      'Preset ranges end three days before today. Custom ranges can include incomplete recent data.',
      'The API reports average position, not a fixed rank for every user or location.',
    ],
  };
}

function analyticsRows(table: AnalyticsTable | undefined): AnalyticsRow[] {
  if (!table || table.rows === undefined) return [];
  if (!Array.isArray(table.rows)) throw new Error('Google returned an invalid GA4 row list.');
  return table.rows;
}

function headerIndex(table: AnalyticsTable, name: string, kind: 'dimension' | 'metric'): number {
  const headers = kind === 'dimension' ? table.dimensionHeaders : table.metricHeaders;
  return (headers ?? []).findIndex((header) => header.name === name);
}

function dimensionValue(table: AnalyticsTable, row: AnalyticsRow, name: string): string {
  const index = headerIndex(table, name, 'dimension');
  return index < 0 ? '' : String(row.dimensionValues?.[index]?.value ?? '');
}

function metricValue(table: AnalyticsTable, row: AnalyticsRow, name: string): number {
  const index = headerIndex(table, name, 'metric');
  if (index < 0) return 0;
  return parseMetric(row.metricValues?.[index]?.value ?? 0, name);
}

function dateRangeIndex(table: AnalyticsTable, row: AnalyticsRow): number {
  const value = dimensionValue(table, row, 'dateRange');
  const match = /(?:date_range_|)(\d+)$/.exec(value);
  return match ? Number(match[1]) : 0;
}

function summarizeAnalyticsTotals(table: AnalyticsTable) {
  const totals: Array<AnalyticsMetric | null> = [null, null];
  for (const row of analyticsRows(table)) {
    const rangeIndex = dateRangeIndex(table, row);
    if (rangeIndex > 1) continue;
    totals[rangeIndex] = {
      activeUsers: metricValue(table, row, 'activeUsers'),
      sessions: metricValue(table, row, 'sessions'),
      engagedSessions: metricValue(table, row, 'engagedSessions'),
      keyEvents: metricValue(table, row, 'keyEvents'),
    };
  }
  return totals;
}

function aggregateAnalyticsEntities(table: AnalyticsTable, dimensionName: string): AnalyticsEntity[] {
  const current = new Map<string, AnalyticsEntity>();
  const previous = new Map<string, AnalyticsEntity>();
  for (const row of analyticsRows(table)) {
    const label = dimensionValue(table, row, dimensionName);
    if (!label || label.startsWith('RESERVED_')) continue;
    const target = dateRangeIndex(table, row) === 1 ? previous : current;
    const previousEntity = target.get(label);
    target.set(label, {
      label,
      sessions: (previousEntity?.sessions ?? 0) + metricValue(table, row, 'sessions'),
      activeUsers: (previousEntity?.activeUsers ?? 0) + metricValue(table, row, 'activeUsers'),
      engagedSessions: (previousEntity?.engagedSessions ?? 0) + metricValue(table, row, 'engagedSessions'),
      keyEvents: (previousEntity?.keyEvents ?? 0) + metricValue(table, row, 'keyEvents'),
    });
  }
  return [...current.values()].map((item) => {
    const old = previous.get(item.label);
    return {
      ...item,
      previousSessions: old?.sessions ?? null,
      sessionsChangePercent: old ? percentChange(item.sessions, old.sessions) : null,
    };
  }).sort((a, b) => b.sessions - a.sessions).slice(0, 50);
}

function sumMetric(table: AnalyticsTable, dimensionName: string, value: string, metric: string, rangeIndex: number): number | null {
  const rows = analyticsRows(table).filter((row) =>
    dimensionValue(table, row, dimensionName) === value && dateRangeIndex(table, row) === rangeIndex,
  );
  return rows.length ? rows.reduce((total, row) => total + metricValue(table, row, metric), 0) : 0;
}

function buildAnalyticsDaily(
  sessionsTable: AnalyticsTable,
  leadsTable: AnalyticsTable,
): AnalyticsReport['daily'] {
  const byDate = new Map<string, { date: string; sessions: number; organicSessions: number; generateLeadEvents: number }>();
  for (const row of analyticsRows(sessionsTable)) {
    if (dateRangeIndex(sessionsTable, row) !== 0) continue;
    const date = dimensionValue(sessionsTable, row, 'date');
    if (!/^\d{8}$/.test(date)) continue;
    const isoDate = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
    const value = byDate.get(isoDate) ?? { date: isoDate, sessions: 0, organicSessions: 0, generateLeadEvents: 0 };
    const sessions = metricValue(sessionsTable, row, 'sessions');
    value.sessions += sessions;
    if (dimensionValue(sessionsTable, row, 'sessionDefaultChannelGroup') === 'Organic Search') value.organicSessions += sessions;
    byDate.set(isoDate, value);
  }
  for (const row of analyticsRows(leadsTable)) {
    if (dateRangeIndex(leadsTable, row) !== 0) continue;
    const date = dimensionValue(leadsTable, row, 'date');
    if (!/^\d{8}$/.test(date)) continue;
    const isoDate = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
    const value = byDate.get(isoDate) ?? { date: isoDate, sessions: 0, organicSessions: 0, generateLeadEvents: 0 };
    value.generateLeadEvents += metricValue(leadsTable, row, 'eventCount');
    byDate.set(isoDate, value);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function analyticsRequest(
  ranges: SeoAnalyticsDateRanges,
  dimensions: string[],
  metrics: string[],
  options: { limit?: number; dimensionFilter?: unknown; orderByMetric?: string } = {},
) {
  return {
    dateRanges: [
      { startDate: ranges.startDate, endDate: ranges.endDate },
      { startDate: ranges.previousStartDate, endDate: ranges.previousEndDate },
    ],
    dimensions: dimensions.map((name) => ({ name })),
    metrics: metrics.map((name) => ({ name })),
    limit: String(options.limit ?? 1_000),
    ...(options.dimensionFilter ? { dimensionFilter: options.dimensionFilter } : {}),
    ...(options.orderByMetric ? {
      orderBys: [{ metric: { metricName: options.orderByMetric }, desc: true }],
    } : {}),
  };
}

async function queryAnalytics(
  propertyId: string,
  token: string,
  reports: unknown[],
  fetcher: typeof fetch,
): Promise<AnalyticsTable[]> {
  const url = `${ANALYTICS_ENDPOINT}/${encodeURIComponent(propertyId)}:batchRunReports`;
  const payload = await postGoogleJson<AnalyticsBatchPayload>(url, { requests: reports }, token, 'GA4', fetcher);
  if (!Array.isArray(payload.reports) || payload.reports.length !== reports.length) {
    throw new GoogleSeoAnalyticsError('GA4', null, 'GA4 returned an incomplete report batch.');
  }
  return payload.reports;
}

async function collectAnalytics(
  config: GoogleSeoConfig,
  token: string,
  ranges: SeoAnalyticsDateRanges,
  fetcher: typeof fetch,
): Promise<AnalyticsReport> {
  const propertyId = config.ga4PropertyId;
  if (!propertyId) throw new Error(config.ga4PropertyError || 'The GA4 property ID is not configured.');
  const requests = [
    analyticsRequest(ranges, [], ['activeUsers', 'sessions', 'engagedSessions', 'keyEvents']),
    analyticsRequest(ranges, ['date', 'sessionDefaultChannelGroup'], ['sessions', 'activeUsers', 'engagedSessions'], { limit: 2_000 }),
    analyticsRequest(ranges, ['sessionDefaultChannelGroup'], ['sessions', 'activeUsers', 'engagedSessions', 'keyEvents'], { limit: 100, orderByMetric: 'sessions' }),
    analyticsRequest(ranges, ['landingPagePlusQueryString'], ['sessions', 'activeUsers', 'keyEvents'], { limit: 100, orderByMetric: 'sessions' }),
    analyticsRequest(ranges, ['deviceCategory'], ['sessions', 'activeUsers'], { limit: 10, orderByMetric: 'sessions' }),
    analyticsRequest(ranges, ['country'], ['sessions', 'activeUsers'], { limit: 100, orderByMetric: 'sessions' }),
    analyticsRequest(ranges, ['date', 'sessionDefaultChannelGroup', 'eventName'], ['eventCount', 'keyEvents'], {
      limit: 2_000,
      dimensionFilter: {
        filter: {
          fieldName: 'eventName',
          stringFilter: { matchType: 'EXACT', value: 'generate_lead' },
        },
      },
    }),
    analyticsRequest(ranges, ['eventName'], ['eventCount'], {
      limit: MARKETING_CTA_CLICK_EVENTS.length,
      dimensionFilter: {
        filter: {
          fieldName: 'eventName',
          inListFilter: {
            values: [...MARKETING_CTA_CLICK_EVENTS],
            caseSensitive: true,
          },
        },
      },
    }),
  ];
  const batches = await Promise.all([
    queryAnalytics(propertyId, token, requests.slice(0, 4), fetcher),
    queryAnalytics(propertyId, token, requests.slice(4), fetcher),
  ]);
  const [totalsTable, dailyTable, channelsTable, landingTable, deviceTable, countryTable, leadsTable, ctaClicksTable] =
    [...batches[0], ...batches[1]];
  const totals = summarizeAnalyticsTotals(totalsTable);
  const channels = aggregateAnalyticsEntities(channelsTable, 'sessionDefaultChannelGroup');
  const landingPages = aggregateAnalyticsEntities(landingTable, 'landingPagePlusQueryString');
  const devices = aggregateAnalyticsEntities(deviceTable, 'deviceCategory');
  const countries = aggregateAnalyticsEntities(countryTable, 'country');
  const leadRows = analyticsRows(leadsTable);
  const leadsForRange = (rangeIndex: number) => leadRows.filter((row) => dateRangeIndex(leadsTable, row) === rangeIndex);
  const organicLeadEvents = (rangeIndex: number) => leadsForRange(rangeIndex)
    .filter((row) => dimensionValue(leadsTable, row, 'sessionDefaultChannelGroup') === 'Organic Search')
    .reduce((sum, row) => sum + metricValue(leadsTable, row, 'eventCount'), 0);
  const generateLeadKeyEvents = (rangeIndex: number) => leadsForRange(rangeIndex)
    .reduce((sum, row) => sum + metricValue(leadsTable, row, 'keyEvents'), 0);
  const generatedAt = new Date().toISOString();
  lastSuccessfulSync.analytics = generatedAt;
  const current = totals[0];
  const previous = totals[1];
  const organic = channels.find((channel) => channel.label === 'Organic Search');
  const currentLeadRows = leadsForRange(0);
  const ctaClicksForRange = (rangeIndex: number) => analyticsRows(ctaClicksTable)
    .filter((row) => dateRangeIndex(ctaClicksTable, row) === rangeIndex)
    .reduce((sum, row) => sum + metricValue(ctaClicksTable, row, 'eventCount'), 0);

  return {
    status: {
      state: 'connected',
      property: propertyId,
      message: 'GA4 read access verified by a successful Data API report.',
      lastSyncedAt: generatedAt,
    },
    dataAvailable: Boolean(current),
    ...ranges,
    totals: current,
    previousTotals: previous,
    organicSessions: organic?.sessions ?? (channels.length ? 0 : null),
    previousOrganicSessions: organic?.previousSessions ?? (channels.length ? 0 : null),
    ctaClickEvents: ctaClicksForRange(0),
    previousCtaClickEvents: ctaClicksForRange(1),
    generateLeadEvents: currentLeadRows.length
      ? currentLeadRows.reduce((sum, row) => sum + metricValue(leadsTable, row, 'eventCount'), 0)
      : 0,
    generateLeadKeyEvents: currentLeadRows.length ? generateLeadKeyEvents(0) : 0,
    organicGenerateLeadEvents: currentLeadRows.length ? organicLeadEvents(0) : 0,
    previousOrganicGenerateLeadEvents: leadsForRange(1).length ? organicLeadEvents(1) : 0,
    daily: buildAnalyticsDaily(dailyTable, leadsTable),
    channels,
    landingPages,
    devices,
    countries,
    limitations: [
      'GA4 uses the property reporting timezone. The API reports event/session attribution; it is not the Leads Database.',
      'generate_lead is counted only if GA4 received it. API-confirmed submission and visitor consent behavior are implemented in the site, but this report cannot independently prove each source request.',
      'Organic generate_lead events are attributed using GA4 sessionDefaultChannelGroup; this may differ from stored lead counts and is not merged with Search Console clicks.',
    ],
  };
}

function failedSearchConsole(
  ranges: SeoAnalyticsDateRanges,
  config: GoogleSeoConfig,
  error: unknown,
): SearchConsoleReport {
  const base = baseStatus('searchConsole', config);
  const failureMessage = error instanceof GoogleSeoAnalyticsError
    ? error.message
    : 'Search Console data could not be retrieved. Check the server logs for the sanitized failure category.';
  return {
    status: {
      ...base,
      state: 'error',
      message: failureMessage,
      lastSyncedAt: lastSuccessfulSync.searchConsole,
    },
    dataAvailable: false,
    ...ranges,
    totals: null,
    previousTotals: null,
    daily: [],
    topQueries: [],
    topPages: [],
    decliningPages: [],
    countries: [],
    devices: [],
    opportunities: [],
    historicalPages: [],
    limitations: ['No live Search Console results are available for this request.'],
  };
}

function failedAnalytics(
  ranges: SeoAnalyticsDateRanges,
  config: GoogleSeoConfig,
  error: unknown,
): AnalyticsReport {
  const base = baseStatus('analytics', config);
  const failureMessage = error instanceof GoogleSeoAnalyticsError
    ? error.message
    : 'GA4 data could not be retrieved. Check the server logs for the sanitized failure category.';
  return {
    status: {
      ...base,
      state: 'error',
      message: failureMessage,
      lastSyncedAt: lastSuccessfulSync.analytics,
    },
    dataAvailable: false,
    ...ranges,
    totals: null,
    previousTotals: null,
    organicSessions: null,
    previousOrganicSessions: null,
    ctaClickEvents: null,
    previousCtaClickEvents: null,
    generateLeadEvents: null,
    generateLeadKeyEvents: null,
    organicGenerateLeadEvents: null,
    previousOrganicGenerateLeadEvents: null,
    daily: [],
    channels: [],
    landingPages: [],
    devices: [],
    countries: [],
    limitations: ['No live GA4 results are available for this request.'],
  };
}

function disconnectedSearchConsole(ranges: SeoAnalyticsDateRanges, config: GoogleSeoConfig): SearchConsoleReport {
  return {
    status: baseStatus('searchConsole', config),
    dataAvailable: false,
    ...ranges,
    totals: null,
    previousTotals: null,
    daily: [],
    topQueries: [],
    topPages: [],
    decliningPages: [],
    countries: [],
    devices: [],
    opportunities: [],
    historicalPages: [],
    limitations: ['No Search Console API request has succeeded for the configured property.'],
  };
}

function disconnectedAnalytics(ranges: SeoAnalyticsDateRanges, config: GoogleSeoConfig): AnalyticsReport {
  return {
    status: baseStatus('analytics', config),
    dataAvailable: false,
    ...ranges,
    totals: null,
    previousTotals: null,
    organicSessions: null,
    previousOrganicSessions: null,
    ctaClickEvents: null,
    previousCtaClickEvents: null,
    generateLeadEvents: null,
    generateLeadKeyEvents: null,
    organicGenerateLeadEvents: null,
    previousOrganicGenerateLeadEvents: null,
    daily: [],
    channels: [],
    landingPages: [],
    devices: [],
    countries: [],
    limitations: ['No GA4 Data API request has succeeded for the configured property.'],
  };
}

function makeCacheKey(ranges: SeoAnalyticsDateRanges, config: GoogleSeoConfig): string {
  return [ranges.preset, ranges.startDate, ranges.endDate, config.searchConsoleProperty, config.ga4PropertyId]
    .join('|');
}

function pruneReportCache(now: number): void {
  for (const [key, entry] of reportCache) {
    if (entry.expiresAt <= now) reportCache.delete(key);
  }
  while (reportCache.size > 12) {
    const oldestKey = reportCache.keys().next().value;
    if (!oldestKey) break;
    reportCache.delete(oldestKey);
  }
}

async function loadGoogleSeoAnalyticsSnapshot(
  ranges: SeoAnalyticsDateRanges,
  config: GoogleSeoConfig,
  fetcher: typeof fetch,
  tokenProvider: (serviceAccount: GoogleServiceConfig) => Promise<string>,
): Promise<SeoAnalyticsSnapshot> {
  const now = Date.now();
  pruneReportCache(now);
  let token: string | undefined;
  const needsSearchConsole = Boolean(config.searchConsoleProperty && config.serviceAccount);
  const needsAnalytics = Boolean(config.ga4PropertyId && config.serviceAccount);
  if (needsSearchConsole || needsAnalytics) {
    if (!config.serviceAccount) throw new Error('Google service-account credentials are unavailable.');
    try {
      token = await tokenProvider(config.serviceAccount);
    } catch (error) {
      const searchConsole = config.searchConsoleProperty
        ? failedSearchConsole(ranges, config, error)
        : disconnectedSearchConsole(ranges, config);
      const analytics = config.ga4PropertyId
        ? failedAnalytics(ranges, config, error)
        : disconnectedAnalytics(ranges, config);
      return { generatedAt: new Date().toISOString(), ranges, searchConsole, analytics };
    }
  }

  const [searchConsole, analytics] = await Promise.all([
    needsSearchConsole && token
      ? collectSearchConsole(config, token, ranges, fetcher).catch((error: unknown) => failedSearchConsole(ranges, config, error))
      : Promise.resolve(disconnectedSearchConsole(ranges, config)),
    needsAnalytics && token
      ? collectAnalytics(config, token, ranges, fetcher).catch((error: unknown) => failedAnalytics(ranges, config, error))
      : Promise.resolve(disconnectedAnalytics(ranges, config)),
  ]);
  return { generatedAt: new Date().toISOString(), ranges, searchConsole, analytics };
}

export async function getGoogleSeoAnalyticsSnapshot(
  ranges: SeoAnalyticsDateRanges,
  options: {
    env?: NodeJS.ProcessEnv;
    fetcher?: typeof fetch;
    tokenProvider?: (serviceAccount: GoogleServiceConfig) => Promise<string>;
    bypassCache?: boolean;
  } = {},
): Promise<SeoAnalyticsSnapshot> {
  const config = readGoogleSeoConfig(options.env ?? process.env);
  const fetcher = options.fetcher ?? fetch;
  const tokenProvider = options.tokenProvider ?? getGoogleAccessToken;
  const cacheKey = makeCacheKey(ranges, config);
  const now = Date.now();
  pruneReportCache(now);
  const cached = reportCache.get(cacheKey);
  if (!options.bypassCache && cached && cached.expiresAt > now) return cached.snapshot;
  if (!options.bypassCache) {
    const inFlight = inFlightReports.get(cacheKey);
    if (inFlight) return inFlight;
  }

  const reportPromise = loadGoogleSeoAnalyticsSnapshot(ranges, config, fetcher, tokenProvider)
    .then((snapshot) => {
      if (!options.bypassCache &&
        (snapshot.searchConsole.status.state === 'connected' || snapshot.analytics.status.state === 'connected')) {
        reportCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, snapshot });
      }
      return snapshot;
    });
  if (options.bypassCache) return reportPromise;

  inFlightReports.set(cacheKey, reportPromise);
  try {
    return await reportPromise;
  } finally {
    if (inFlightReports.get(cacheKey) === reportPromise) inFlightReports.delete(cacheKey);
  }
}

export function createGoogleSeoAnalyticsHandlers(dependencies: {
  requireOwner: (req: Request, res: ExpressResponse) => boolean;
  getStatus?: () => ReturnType<typeof getGoogleSeoIntegrationStatus>;
  getSnapshot?: (ranges: SeoAnalyticsDateRanges) => Promise<SeoAnalyticsSnapshot>;
  getIndexingSnapshot?: () => Promise<SearchConsoleIndexingSnapshot>;
}) {
  const getStatus = dependencies.getStatus ?? getGoogleSeoIntegrationStatus;
  const getSnapshot = dependencies.getSnapshot ?? getGoogleSeoAnalyticsSnapshot;
  const getIndexingSnapshot = dependencies.getIndexingSnapshot ?? getGoogleSearchConsoleIndexingSnapshot;

  return {
    status(req: Request, res: ExpressResponse): void {
      if (!dependencies.requireOwner(req, res)) return;
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Vary', 'Cookie');
      res.json(getStatus());
    },
    async report(req: Request, res: ExpressResponse): Promise<void> {
      if (!dependencies.requireOwner(req, res)) return;
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Vary', 'Cookie');
      try {
        const ranges = resolveSeoAnalyticsDateRanges(
          req.query.range,
          req.query.startDate,
          req.query.endDate,
        );
        const snapshot = await getSnapshot(ranges);
        res.json(snapshot);
      } catch (error) {
        const status = error instanceof GoogleSeoAnalyticsError && error.statusCode === 400 ? 400 : 503;
        const message = error instanceof GoogleSeoAnalyticsError && status === 400
          ? error.message
          : 'The Google SEO analytics report could not be generated.';
        res.status(status).json({ message });
      }
    },
    async indexing(req: Request, res: ExpressResponse): Promise<void> {
      if (!dependencies.requireOwner(req, res)) return;
      res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
      res.setHeader('Vary', 'Cookie');
      try {
        res.json(await getIndexingSnapshot());
      } catch (error) {
        const status = error instanceof GoogleSeoAnalyticsError && error.statusCode === 400 ? 400 : 503;
        const message = error instanceof GoogleSeoAnalyticsError
          ? error.message
          : 'Search Console indexing information could not be loaded.';
        res.status(status).json({ message });
      }
    },
  };
}

export function isGoogleSeoAnalyticsOwnerAction(method: string, path: string): boolean {
  return (method === 'GET' &&
    (path === '/seo-analytics/status' || path === '/seo-analytics/report' ||
      path === '/seo-analytics/indexing' || path === '/seo-analytics/lead-counts')) ||
    (method === 'POST' && path === '/seo-analytics/check-urls');
}
