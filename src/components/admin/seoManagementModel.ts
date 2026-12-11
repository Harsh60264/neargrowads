export interface ConfiguredSeoRedirect {
  source: string;
  destination: string;
  statusCode: 301 | 308;
  host?: string;
}

export interface SitemapPageResult {
  url: string;
  status: number;
  title: string;
  description: string;
  canonical: string;
  robots: string;
  openGraphTitle?: string;
  openGraphDescription?: string;
  socialImage?: string;
}

export interface ServiceSeoHealthInput {
  title: string;
  slug: string;
  seoTitle?: string;
  seoDescription?: string;
  searchKeywords?: string[];
  faqs?: Array<{ question: string; answer: string }>;
  relatedServices?: string[];
  backgroundImageVariants?: Record<string, { altText?: string; url?: string }>;
}

export function getServiceSeoHealthScore(service: ServiceSeoHealthInput): {
  score: number;
  missing: string[];
} {
  let score = 0;
  const missing: string[] = [];
  if (service.seoTitle?.trim() || service.title.trim()) score += 20;
  else missing.push('SEO title');
  if (service.seoDescription?.trim()) score += 20;
  else missing.push('Meta description');
  if (service.searchKeywords?.length) score += 15;
  else missing.push('Search keywords');
  if (service.slug.trim()) score += 15;
  else missing.push('SEO-friendly slug');
  const hasAlt = Object.values(service.backgroundImageVariants ?? {}).some((variant) =>
    Boolean(variant?.url?.trim()) && Boolean(variant?.altText?.trim()),
  );
  if (hasAlt) score += 10;
  else missing.push('Image alt text');
  if (service.relatedServices?.length) score += 10;
  else missing.push('Related service links');
  if (service.faqs?.length) score += 10;
  else missing.push('Useful FAQs');
  return { score, missing };
}

export const CONFIGURED_SEO_REDIRECTS: ConfiguredSeoRedirect[] = [
  {
    source: '/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen',
    destination: 'https://www.neargrowads.com/blog/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen',
    statusCode: 301,
  },
  {
    source: '/how-to-run-google-meta-ads-guide',
    destination: 'https://www.neargrowads.com/blog/how-to-run-google-meta-ads-guide',
    statusCode: 301,
  },
  {
    source: '/google-ads-boost',
    destination: 'https://www.neargrowads.com/services/google-ads',
    statusCode: 301,
  },
  {
    source: '/gmb-optimization',
    destination: 'https://www.neargrowads.com/services/google-business-profile',
    statusCode: 301,
  },
  {
    source: '/gmb-services-across-india',
    destination: 'https://www.neargrowads.com/services/google-business-profile',
    statusCode: 301,
  },
  {
    source: '/gmb-optimization-andhra-pradesh',
    destination: 'https://www.neargrowads.com/services/google-business-profile',
    statusCode: 301,
  },
  {
    source: '/gmb-optimization-tamil-nadu',
    destination: 'https://www.neargrowads.com/services/google-business-profile',
    statusCode: 301,
  },
  {
    source: '/gmb-optimization-west-bengal',
    destination: 'https://www.neargrowads.com/services/google-business-profile',
    statusCode: 301,
  },
  {
    source: '/hi/local-seo',
    destination: 'https://www.neargrowads.com/services/local-seo',
    statusCode: 301,
  },
  {
    source: '/store',
    destination: 'https://www.neargrowads.com/catalogue',
    statusCode: 301,
  },
  {
    source: '/5-simple-instagram-tips-to-grow-your-business-in-2026',
    destination: 'https://www.neargrowads.com/services/social-media-marketing',
    statusCode: 301,
  },
  {
    source: '/local-seo',
    destination: 'https://www.neargrowads.com/services/local-seo',
    statusCode: 301,
  },
  {
    source: '/digital-marketing-blog',
    destination: 'https://www.neargrowads.com/blog',
    statusCode: 301,
  },
  {
    source: '/google-ads-delhi',
    destination: 'https://www.neargrowads.com/services/google-ads',
    statusCode: 301,
  },
  {
    source: '/catalogue/gmb-audit',
    destination: 'https://www.neargrowads.com/gmb-audit',
    statusCode: 301,
  },
  {
    source: '/catalogue/gmb-audit/',
    destination: 'https://www.neargrowads.com/gmb-audit',
    statusCode: 301,
  },
  {
    source: '/catalogue/https-www-neargrowads-com-gmb-audit',
    destination: 'https://www.neargrowads.com/gmb-audit',
    statusCode: 301,
  },
  {
    source: '/catalogue/https-www-neargrowads-com-gmb-audit/',
    destination: 'https://www.neargrowads.com/gmb-audit',
    statusCode: 301,
  },
  {
    source: '/gmb-audit/',
    destination: 'https://www.neargrowads.com/gmb-audit',
    statusCode: 301,
  },
  {
    source: '/partners',
    destination: 'https://www.neargrowads.com/partners/localdrop',
    statusCode: 308,
  },
  {
    source: '/partners/',
    destination: 'https://www.neargrowads.com/partners/localdrop',
    statusCode: 308,
  },
  {
    source: '/',
    destination: 'https://www.neargrowads.com/',
    statusCode: 308,
    host: 'neargrowads.com',
  },
  {
    source: '/:path*',
    destination: 'https://www.neargrowads.com/:path*',
    statusCode: 308,
    host: 'neargrowads.com',
  },
];

export const PRIVATE_SEO_PATH_PREFIXES = ['/admin', '/api', '/partners/login', '/partners/register', '/partners/dashboard', '/partners/recovery'];

export function canAccessSeoManagement(isPrimaryOwner: boolean | undefined): boolean {
  return isPrimaryOwner === true;
}

export function isPrivateSeoPath(path: string): boolean {
  return PRIVATE_SEO_PATH_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

export function getRedirectConfigurationIssues(redirects: ConfiguredSeoRedirect[]): string[] {
  const issues: string[] = [];
  const sourceKeys = new Set<string>();
  const redirectDestinations: Array<{
    host: string;
    source: string;
    destinationPath: string;
    destinationHasPathParameter: boolean;
  }> = [];

  for (const redirect of redirects) {
    const source = redirect.source.trim();
    const destination = redirect.destination.trim();
    const sourceKey = `${redirect.host ?? ''}:${source}`;

    if (!source.startsWith('/') || source.startsWith('//') || source.includes('\\') || /[\u0000-\u001f]/.test(source)) {
      issues.push(`Unsafe redirect source: ${source || '(empty)'}`);
    }
    if (sourceKeys.has(sourceKey)) issues.push(`Duplicate redirect source: ${source}`);
    sourceKeys.add(sourceKey);
    if (isPrivateSeoPath(source.replace(/\/:\w+\*?$/, ''))) {
      issues.push(`Redirect source overlaps a private route: ${source}`);
    }

    let destinationPath: string;
    let destinationHost: string;
    try {
      const destinationUrl = new URL(destination, 'https://www.neargrowads.com');
      if (destinationUrl.protocol !== 'https:' || destinationUrl.hostname !== 'www.neargrowads.com') {
        issues.push(`Redirect leaves the canonical HTTPS origin: ${destination}`);
      }
      destinationPath = destinationUrl.pathname;
      destinationHost = destinationUrl.hostname;
      redirectDestinations.push({
        host: redirect.host ?? 'www.neargrowads.com',
        source,
        destinationPath,
        destinationHasPathParameter: destination.includes(':path*'),
      });
      if (destinationUrl.search || destinationUrl.hash) {
        issues.push(`Redirect destination contains a query or fragment: ${destination}`);
      }
    } catch {
      issues.push(`Invalid redirect destination: ${destination || '(empty)'}`);
      continue;
    }

    if (isPrivateSeoPath(destinationPath)) {
      issues.push(`Redirect destination overlaps a private route: ${destination}`);
    }
    if (!destination.includes(':path*') && destinationPath === source &&
      (!redirect.host || redirect.host === destinationHost)) {
      issues.push(`Redirect is a self-loop: ${source}`);
    }
  }

  for (const redirect of redirectDestinations) {
    if (redirect.destinationHasPathParameter) continue;
    const destinationPath = redirect.destinationPath;
    const chainedRule = redirectDestinations.find((candidate) =>
      candidate.host === redirect.host &&
      candidate.source === destinationPath &&
      candidate.source !== redirect.source,
    );
    if (chainedRule) {
      issues.push(`Redirect chain: ${redirect.source} points to ${redirect.destinationPath}, which is also redirected.`);
    }
  }

  return issues;
}

export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  let closedQuote = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
        closedQuote = true;
      } else {
        value += character;
      }
      continue;
    }

    if (character === '"') {
      if (value.length > 0 || closedQuote) throw new Error('The CSV contains a quote in an unquoted field.');
      quoted = true;
    } else if (character === ',') {
      row.push(value);
      value = '';
      closedQuote = false;
    } else if (character === '\r' || character === '\n') {
      row.push(value);
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      value = '';
      closedQuote = false;
      if (character === '\r' && text[index + 1] === '\n') index += 1;
    } else {
      if (closedQuote && !/\s/.test(character)) throw new Error('The CSV contains characters after a quoted field.');
      if (!closedQuote) value += character;
    }
  }

  if (quoted) throw new Error('The CSV contains an unclosed quoted field.');
  row.push(value);
  if (row.some((cell) => cell.length > 0)) rows.push(row);
  return rows;
}

export type AnalyticsCsvKind =
  | 'ga4-page-title'
  | 'ga4-page-path'
  | 'ga4-search-console-landing-pages'
  | 'ga4-search-console-queries'
  | 'unrecognized';

export interface InspectedAnalyticsCsv {
  kind: AnalyticsCsvKind;
  sourceLabel: string;
  headerRowIndex: number;
  columns: string[];
  dataRows: string[][];
  validation: 'validated' | 'unrecognized';
}

function normalizedCsvName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function csvProfile(fileName: string): {
  kind: AnalyticsCsvKind;
  sourceLabel: string;
  dimensionIncludes: string[];
  source: 'ga4' | 'gsc-linked';
} {
  const name = normalizedCsvName(fileName);
  if (name.includes('pagesandscreenspagetitleandscreenclass')) {
    return {
      kind: 'ga4-page-title',
      sourceLabel: 'GA4 Pages and screens · Page title and screen class',
      dimensionIncludes: ['pagetitleandscreenclass'],
      source: 'ga4',
    };
  }
  if (name.includes('pagesandscreenspagepathandscreenclass')) {
    return {
      kind: 'ga4-page-path',
      sourceLabel: 'GA4 Pages and screens · Page path and screen class',
      dimensionIncludes: ['pagepathandscreenclass'],
      source: 'ga4',
    };
  }
  if (name.includes('googleorganicsearchtrafficlandingpage')) {
    return {
      kind: 'ga4-search-console-landing-pages',
      sourceLabel: 'GA4 Search Console report · Google organic landing pages',
      dimensionIncludes: ['landingpagequerystring', 'landingpage'],
      source: 'gsc-linked',
    };
  }
  if (name.includes('queriesorganicgooglesearchquery')) {
    return {
      kind: 'ga4-search-console-queries',
      sourceLabel: 'GA4 Search Console report · Organic Google Search queries',
      dimensionIncludes: ['organicgooglesearchquery', 'searchquery', 'topqueries'],
      source: 'gsc-linked',
    };
  }
  return {
    kind: 'unrecognized',
    sourceLabel: 'Unrecognized CSV export',
    dimensionIncludes: [],
    source: 'ga4',
  };
}

function csvMetricKind(header: string): 'clicks' | 'impressions' | 'ctr' | 'position' | 'count' | undefined {
  const value = normalizedCsvName(header);
  if (value === 'ctr' || value.includes('clickthroughrate')) return 'ctr';
  if (value.includes('averageposition') || value === 'position') return 'position';
  if (value.includes('impression')) return 'impressions';
  if (value.includes('click')) return 'clicks';
  if (['views', 'activeusers', 'totalusers', 'sessions', 'engagedsessions', 'eventcount', 'keyevents'].some((metric) => value.includes(metric))) return 'count';
  return undefined;
}

function parseCsvMetric(value: string, kind: NonNullable<ReturnType<typeof csvMetricKind>>): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const percentage = trimmed.endsWith('%');
  const parsed = Number((percentage ? trimmed.slice(0, -1) : trimmed).replaceAll(',', ''));
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  if (kind === 'ctr' && parsed > 100) return undefined;
  return parsed;
}

export function inspectAnalyticsCsv(fileName: string, rows: string[][]): InspectedAnalyticsCsv {
  if (!rows.length) throw new Error('The CSV is empty.');
  const profile = csvProfile(fileName);
  if (profile.kind === 'unrecognized') {
    return {
      kind: profile.kind,
      sourceLabel: profile.sourceLabel,
      headerRowIndex: 0,
      columns: rows[0],
      dataRows: rows.slice(1),
      validation: 'unrecognized',
    };
  }

  const headerRowIndex = rows.slice(0, 6).findIndex((row) =>
    row.some((cell) => profile.dimensionIncludes.some((candidate) => normalizedCsvName(cell).includes(candidate))) &&
    row.some((cell) => csvMetricKind(cell) !== undefined),
  );
  if (headerRowIndex < 0) {
    throw new Error(`The ${profile.sourceLabel} report header was not found. Check that the selected file is the expected Google export.`);
  }
  const columns = rows[headerRowIndex].map((column) => column.trim());
  const normalizedColumns = columns.map(normalizedCsvName);
  const dimensionIndex = normalizedColumns.findIndex((column) =>
    profile.dimensionIncludes.some((candidate) => column.includes(candidate)),
  );
  if (dimensionIndex < 0) throw new Error('The expected report dimension column is missing.');

  const metricIndexes = columns
    .map((column, index) => ({ index, kind: csvMetricKind(column) }))
    .filter((item): item is { index: number; kind: NonNullable<typeof item.kind> } => item.kind !== undefined);
  const metricKinds = new Set(metricIndexes.map((metric) => metric.kind));
  if (profile.source === 'gsc-linked' && (!metricKinds.has('clicks') || !metricKinds.has('impressions'))) {
    throw new Error('The Google organic-search report must include clicks and impressions columns.');
  }
  if (profile.source === 'ga4' && !metricIndexes.length) {
    throw new Error('The GA4 Pages and screens report must include at least one recognized numeric metric.');
  }
  const dataRows = rows.slice(headerRowIndex + 1).filter((row) => row.some((cell) => cell.trim()));
  if (dataRows.some((row) => row.length !== columns.length)) {
    throw new Error('The CSV data rows do not match the detected report header.');
  }
  for (const [rowIndex, row] of dataRows.entries()) {
    for (const metric of metricIndexes) {
      if (parseCsvMetric(row[metric.index] ?? '', metric.kind) === undefined) {
        throw new Error(`The CSV has an invalid ${columns[metric.index]} value on data row ${rowIndex + 1}.`);
      }
    }
  }
  return {
    kind: profile.kind,
    sourceLabel: profile.sourceLabel,
    headerRowIndex,
    columns,
    dataRows,
    validation: 'validated',
  };
}

export function analyzeSitemapPages(
  results: SitemapPageResult[],
  canonicalOrigin: string,
): {
  duplicateUrls: string[];
  invalidUrls: string[];
  missingTitles: string[];
  missingDescriptions: string[];
  duplicateTitles: string[];
  duplicateDescriptions: string[];
  invalidCanonicals: string[];
  indexableCount: number;
  nonIndexableCount: number;
} {
  const normalizedOrigin = new URL(canonicalOrigin).origin;
  const urlCounts = new Map<string, number>();
  const titleUrls = new Map<string, string[]>();
  const descriptionUrls = new Map<string, string[]>();
  const invalidUrls: string[] = [];
  const missingTitles: string[] = [];
  const missingDescriptions: string[] = [];
  const invalidCanonicals: string[] = [];
  let indexableCount = 0;
  let nonIndexableCount = 0;

  for (const result of results) {
    let url: URL;
    try {
      url = new URL(result.url);
      if (url.origin !== normalizedOrigin || url.username || url.password || url.search || url.hash) {
        invalidUrls.push(result.url);
        continue;
      }
    } catch {
      invalidUrls.push(result.url);
      continue;
    }

    const normalizedUrl = url.href.replace(/\/$/, url.pathname === '/' ? '/' : '');
    urlCounts.set(normalizedUrl, (urlCounts.get(normalizedUrl) ?? 0) + 1);
    if (result.status === 200 && !result.robots.toLowerCase().includes('noindex')) indexableCount += 1;
    else nonIndexableCount += 1;

    const title = result.title.trim();
    if (!title) missingTitles.push(result.url);
    else {
      const key = title.toLowerCase();
      titleUrls.set(key, [...(titleUrls.get(key) ?? []), result.url]);
    }

    const description = result.description.trim();
    if (!description) missingDescriptions.push(result.url);
    else {
      const key = description.toLowerCase();
      descriptionUrls.set(key, [...(descriptionUrls.get(key) ?? []), result.url]);
    }

    try {
      const canonical = new URL(result.canonical, normalizedOrigin);
      if (canonical.origin !== normalizedOrigin || canonical.href !== url.href) invalidCanonicals.push(result.url);
    } catch {
      invalidCanonicals.push(result.url);
    }
  }

  return {
    duplicateUrls: [...urlCounts].filter(([, count]) => count > 1).map(([url]) => url),
    invalidUrls,
    missingTitles,
    missingDescriptions,
    duplicateTitles: [...titleUrls.values()].filter((urls) => urls.length > 1).flat(),
    duplicateDescriptions: [...descriptionUrls.values()].filter((urls) => urls.length > 1).flat(),
    invalidCanonicals,
    indexableCount,
    nonIndexableCount,
  };
}
