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

export const CONFIGURED_SEO_REDIRECTS: ConfiguredSeoRedirect[] = [
  {
    source: '/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen',
    destination: 'https://www.neargrowads.com/blog/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen',
    statusCode: 301,
  },
  {
    source: '/:path*',
    destination: 'https://www.neargrowads.com/:path*',
    statusCode: 308,
    host: 'neargrowads.com',
  },
  { source: '/google-ads-delhi', destination: '/services/google-ads', statusCode: 301 },
  { source: '/catalogue/gmb-audit', destination: '/gmb-audit', statusCode: 301 },
  { source: '/catalogue/gmb-audit/', destination: '/gmb-audit', statusCode: 301 },
  { source: '/catalogue/https-www-neargrowads-com-gmb-audit', destination: '/gmb-audit', statusCode: 301 },
  { source: '/catalogue/https-www-neargrowads-com-gmb-audit/', destination: '/gmb-audit', statusCode: 301 },
  { source: '/gmb-audit/', destination: '/gmb-audit', statusCode: 301 },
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
    try {
      const destinationUrl = new URL(destination, 'https://www.neargrowads.com');
      if (destinationUrl.protocol !== 'https:' || destinationUrl.hostname !== 'www.neargrowads.com') {
        issues.push(`Redirect leaves the canonical HTTPS origin: ${destination}`);
      }
      destinationPath = destinationUrl.pathname;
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
    if (!destination.includes(':path*') && destinationPath === source) {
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
