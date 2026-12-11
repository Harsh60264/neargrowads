import { parseCsvRows } from './seoManagementModel';
import type { SearchConsoleUrlInspection } from '../../../shared/seoAnalytics';

export type GoogleIndexingStatus =
  | 'Indexed'
  | 'Crawled, currently not indexed'
  | 'Discovered, currently not indexed'
  | 'Duplicate, Google chose different canonical'
  | 'Alternate page with canonical'
  | 'Excluded intentionally'
  | 'Other Google indexing reason'
  | 'Unverified';

export interface SearchConsoleIndexingRecord {
  url: string;
  status: GoogleIndexingStatus;
  reason: string;
  userCanonical: string;
  googleCanonical: string;
  lastCrawl: string;
}

export interface SearchConsolePerformanceRecord {
  url: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number | null;
}

interface HeaderProfile {
  headerRowIndex: number;
  columns: string[];
  urlIndex: number;
}

function normalizedHeader(value: string): string {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
}

export function normalizeSearchConsoleUrl(value: string): string | undefined {
  const raw = value.trim();
  if (!raw) return undefined;
  try {
    const url = new URL(raw, 'https://www.neargrowads.com');
    if (!['http:', 'https:'].includes(url.protocol) ||
      !['www.neargrowads.com', 'neargrowads.com'].includes(url.hostname.toLocaleLowerCase()) ||
      url.username || url.password) return undefined;
    const pathname = url.pathname === '/' ? '/' : url.pathname.replace(/\/+$/, '');
    return `https://www.neargrowads.com${pathname}`;
  } catch {
    return undefined;
  }
}

function findHeaderProfile(
  rows: string[][],
  accepts: (header: string) => boolean,
): HeaderProfile {
  for (let headerRowIndex = 0; headerRowIndex < Math.min(rows.length, 12); headerRowIndex += 1) {
    const columns = rows[headerRowIndex].map((column) => column.trim());
    const urlIndex = columns.findIndex((column) => accepts(normalizedHeader(column)));
    if (urlIndex >= 0) return { headerRowIndex, columns, urlIndex };
  }
  throw new Error('The Search Console CSV must contain a URL, Page, or Top pages column.');
}

function findColumn(columns: string[], matches: (header: string) => boolean): number {
  return columns.findIndex((column) => matches(normalizedHeader(column)));
}

function cell(row: string[], index: number): string {
  return index < 0 ? '' : (row[index] ?? '').trim();
}

function canonicalColumn(columns: string[], kind: 'user' | 'google'): number {
  return findColumn(columns, (header) => kind === 'user'
    ? header.includes('userdeclaredcanonical') || header.includes('usercanonical')
    : header.includes('googleselectedcanonical') || header.includes('googlecanonical'));
}

function statusColumns(columns: string[]): Array<{ index: number; name: string }> {
  return columns.flatMap((column, index) => {
    const name = normalizedHeader(column);
    return ['indexingstatus', 'pageindexing', 'status', 'reason', 'indexingreason', 'reasonnotindexed', 'coveragestate', 'indexingstate', 'coverage']
      .some((candidate) => name.includes(candidate))
      ? [{ index, name }]
      : [];
  });
}

export function classifySearchConsoleStatus(
  text: string,
  userCanonical: string,
  googleCanonical: string,
  intentionallyExcluded: boolean,
): GoogleIndexingStatus {
  const normalized = text.toLocaleLowerCase().replace(/[\u2010-\u2015]/g, '-').replace(/\s+/g, ' ');
  const canonicalMismatch = Boolean(userCanonical && googleCanonical &&
    normalizeSearchConsoleUrl(userCanonical) !== normalizeSearchConsoleUrl(googleCanonical));
  if (normalized.includes('alternate') && normalized.includes('canonical')) return 'Alternate page with canonical';
  if (canonicalMismatch || (normalized.includes('duplicate') && normalized.includes('canonical'))) {
    return 'Duplicate, Google chose different canonical';
  }
  if (intentionallyExcluded && (normalized.includes('noindex') || normalized.includes('blocked by robots'))) {
    return 'Excluded intentionally';
  }
  if (normalized.includes('crawled') && normalized.includes('not indexed')) return 'Crawled, currently not indexed';
  if (normalized.includes('discovered') && normalized.includes('not indexed')) return 'Discovered, currently not indexed';
  if (normalized.includes('url is on google') || normalized === 'indexed' ||
    normalized.includes('submitted and indexed') || normalized.includes('indexed, not submitted')) {
    return 'Indexed';
  }
  if (intentionallyExcluded) return 'Excluded intentionally';
  return text.trim() ? 'Other Google indexing reason' : 'Unverified';
}

export function parseSearchConsoleIndexingCsv(
  text: string,
  intentionallyExcludedUrls: ReadonlySet<string> = new Set(),
): { records: Map<string, SearchConsoleIndexingRecord>; rowCount: number; unmatchedUrls: string[] } {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ''));
  if (!rows.length) throw new Error('The Search Console indexing CSV is empty.');
  const profile = findHeaderProfile(rows, (header) =>
    ['url', 'page', 'toppages', 'pageurl', 'urlinspected', 'inspectedurl'].includes(header));
  const statusFields = statusColumns(profile.columns);
  if (!statusFields.length) {
    throw new Error('The indexing CSV needs an indexing status, coverage state, or reason column; a URL-only export cannot verify status.');
  }
  const userCanonicalIndex = canonicalColumn(profile.columns, 'user');
  const googleCanonicalIndex = canonicalColumn(profile.columns, 'google');
  const lastCrawlIndex = findColumn(profile.columns, (header) =>
    header.includes('lastcrawl') || header.includes('lastcrawled') || header.includes('lastcrawltime'));
  const records = new Map<string, SearchConsoleIndexingRecord>();
  const unmatchedUrls: string[] = [];
  let rowCount = 0;

  for (const row of rows.slice(profile.headerRowIndex + 1)) {
    if (!row.some((value) => value.trim())) continue;
    if (row.length !== profile.columns.length) throw new Error('The indexing CSV has a row that does not match its header.');
    const rawUrl = cell(row, profile.urlIndex);
    const url = normalizeSearchConsoleUrl(rawUrl);
    if (!url) {
      unmatchedUrls.push(rawUrl || '(empty URL)');
      continue;
    }
    rowCount += 1;
    const userCanonical = cell(row, userCanonicalIndex);
    const googleCanonical = cell(row, googleCanonicalIndex);
    const reason = statusFields
      .map(({ index, name }) => `${name}: ${cell(row, index)}`)
      .filter((value) => !value.endsWith(': '))
      .join('; ');
    records.set(url, {
      url,
      status: classifySearchConsoleStatus(
        reason,
        userCanonical,
        googleCanonical,
        intentionallyExcludedUrls.has(url),
      ),
      reason,
      userCanonical,
      googleCanonical,
      lastCrawl: cell(row, lastCrawlIndex),
    });
  }
  if (rowCount === 0) throw new Error('No valid NearGrow Ads URLs were found in the indexing CSV.');
  return { records, rowCount, unmatchedUrls };
}

function parseMetric(value: string, label: string): number {
  const parsed = Number(value.trim().replaceAll(',', '').replace(/%$/, ''));
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`The performance CSV has an invalid ${label} value.`);
  return parsed;
}

export function mapSearchConsoleInspection(
  inspection: SearchConsoleUrlInspection,
  intentionallyExcluded: boolean,
): SearchConsoleIndexingRecord {
  const reason = [inspection.coverageState, inspection.indexingState]
    .filter((value): value is string => Boolean(value))
    .join('; ');
  return {
    url: normalizeSearchConsoleUrl(inspection.url) ?? inspection.url,
    status: inspection.error
      ? 'Unverified'
      : classifySearchConsoleStatus(
        reason,
        inspection.userCanonical ?? '',
        inspection.googleCanonical ?? '',
        intentionallyExcluded,
      ),
    reason: inspection.error ? `Inspection unavailable: ${inspection.error}` : reason,
    userCanonical: inspection.userCanonical ?? '',
    googleCanonical: inspection.googleCanonical ?? '',
    lastCrawl: inspection.lastCrawlTime ?? '',
  };
}

export function parseSearchConsolePerformanceCsv(
  text: string,
): { records: Map<string, SearchConsolePerformanceRecord>; rowCount: number; unmatchedUrls: string[] } {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ''));
  if (!rows.length) throw new Error('The Search Console performance CSV is empty.');
  const profile = findHeaderProfile(rows, (header) =>
    ['url', 'page', 'toppages', 'pageurl', 'landingpage', 'landingpagequerystring'].includes(header));
  const clicksIndex = findColumn(profile.columns, (header) => header === 'clicks' || header.includes('clicks'));
  const impressionsIndex = findColumn(profile.columns, (header) => header === 'impressions' || header.includes('impressions'));
  const ctrIndex = findColumn(profile.columns, (header) => header === 'ctr' || header.includes('clickthroughrate'));
  const positionIndex = findColumn(profile.columns, (header) => header === 'position' || header.includes('averageposition'));
  if (clicksIndex < 0 || impressionsIndex < 0) {
    throw new Error('The performance CSV must include URL/Page, Clicks, and Impressions columns.');
  }
  const records = new Map<string, SearchConsolePerformanceRecord>();
  const unmatchedUrls: string[] = [];
  let rowCount = 0;

  for (const row of rows.slice(profile.headerRowIndex + 1)) {
    if (!row.some((value) => value.trim())) continue;
    if (row.length !== profile.columns.length) throw new Error('The performance CSV has a row that does not match its header.');
    const rawUrl = cell(row, profile.urlIndex);
    const url = normalizeSearchConsoleUrl(rawUrl);
    if (!url) {
      unmatchedUrls.push(rawUrl || '(empty URL)');
      continue;
    }
    const clicks = parseMetric(cell(row, clicksIndex), 'Clicks');
    const impressions = parseMetric(cell(row, impressionsIndex), 'Impressions');
    const rawCtr = cell(row, ctrIndex);
    const ctr = rawCtr.endsWith('%')
      ? parseMetric(rawCtr, 'CTR')
      : parseMetric(rawCtr, 'CTR') * (Number(rawCtr) <= 1 ? 100 : 1);
    const positionValue = positionIndex >= 0 && cell(row, positionIndex)
      ? parseMetric(cell(row, positionIndex), 'Position')
      : null;
    rowCount += 1;
    const previous = records.get(url);
    const totalClicks = clicks + (previous?.clicks ?? 0);
    const totalImpressions = impressions + (previous?.impressions ?? 0);
    const weightedPosition = positionValue === null
      ? previous?.position ?? null
      : previous?.position === null || previous?.position === undefined || totalImpressions === 0
        ? positionValue
        : ((previous.position * previous.impressions) + (positionValue * impressions)) / totalImpressions;
    records.set(url, {
      url,
      clicks: totalClicks,
      impressions: totalImpressions,
      ctr: totalImpressions > 0 ? (totalClicks / totalImpressions) * 100 : ctr,
      position: weightedPosition,
    });
  }
  if (rowCount === 0) throw new Error('No valid NearGrow Ads page URLs were found in the performance CSV.');
  return { records, rowCount, unmatchedUrls };
}
