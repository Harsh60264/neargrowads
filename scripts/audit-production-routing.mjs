import { readFile, writeFile } from 'node:fs/promises';
import { parse } from 'parse5';
import { parseCsvRows } from '../src/components/admin/seoManagementModel.ts';

const ORIGIN = 'https://www.neargrowads.com';
const REPORTS = new URL('../reports/seo-indexing-recovery/', import.meta.url);
const INVENTORY = new URL('complete-url-inventory.csv', REPORTS);
const VARIANTS = new URL('alternate-redirect-checks.csv', REPORTS);
const OUTPUT = new URL('production-routing-recovery.csv', REPORTS);
const HEADERS = [
  'URL',
  'Route type',
  'Previous status',
  'New status',
  'Redirect destination',
  'Canonical URL',
  'Issue',
  'Resolution',
  'Verification result',
];

function parseRecords(text) {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ''));
  const headers = rows[0].map((value) => value.trim());
  return rows.slice(1).map((cells) =>
    Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ''])),
  );
}

function csvCell(value) {
  return `"${String(value ?? '').replaceAll('"', '""')}"`;
}

function normalizePath(pathname) {
  return pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
}

function sourceUrl(record) {
  const value = record.url || record.alternateUrl;
  if (!value) return undefined;
  try {
    return new URL(value, ORIGIN).href;
  } catch {
    return undefined;
  }
}

function canonicalFromHtml(html) {
  let canonical = '';
  const visit = (node) => {
    if (canonical) return;
    if (node.tagName === 'link') {
      const rel = node.attrs?.find((attribute) => attribute.name === 'rel')?.value;
      const href = node.attrs?.find((attribute) => attribute.name === 'href')?.value;
      if (rel?.toLowerCase().split(/\s+/).includes('canonical') && href) canonical = href;
    }
    for (const child of node.childNodes ?? []) visit(child);
  };
  visit(parse(html));
  return canonical;
}

function internalPageLinks(html) {
  const found = new Set();
  const visit = (node) => {
    if (node.tagName === 'a') {
      const href = node.attrs?.find((attribute) => attribute.name === 'href')?.value;
      if (href) {
        try {
          const target = new URL(href, ORIGIN);
          const path = normalizePath(target.pathname);
          if (['www.neargrowads.com', 'neargrowads.com'].includes(target.hostname.toLowerCase()) &&
            ['https:', 'http:'].includes(target.protocol) && !path.startsWith('/api/') &&
            !/\.[a-z0-9]{2,6}$/i.test(path)) found.add(path);
        } catch {
          // Ignore non-URL and browser-only anchor values.
        }
      }
    }
    for (const child of node.childNodes ?? []) visit(child);
  };
  visit(parse(html));
  return [...found];
}

async function requestFollowingRedirects(url, method = 'GET', body) {
  let currentUrl = url;
  let firstStatus = 0;
  let redirectDestination = '';
  let responseBody = '';
  let poweredBy = '';
  const visited = new Set();
  for (let hop = 0; hop <= 5; hop += 1) {
    if (visited.has(currentUrl)) return { firstStatus, finalStatus: 0, finalUrl: currentUrl, redirectDestination, body: responseBody, poweredBy, loop: true };
    visited.add(currentUrl);
    try {
      const response = await fetch(currentUrl, {
        method,
        body: method === 'GET' || method === 'HEAD' ? undefined : body,
        redirect: 'manual',
        signal: AbortSignal.timeout(15000),
        headers: {
          'Cache-Control': 'no-cache',
          'User-Agent': 'NearGrow Ads production route audit/1.0',
          ...(body ? { 'Content-Type': 'text/plain' } : {}),
        },
      });
      responseBody = await response.text();
      poweredBy = response.headers.get('x-powered-by') ?? '';
      if (hop === 0) firstStatus = response.status;
      const location = response.headers.get('location');
      if (!location || response.status < 300 || response.status >= 400) {
        return {
          firstStatus,
          finalStatus: response.status,
          finalUrl: currentUrl,
          redirectDestination,
          body: responseBody,
          poweredBy,
          loop: false,
        };
      }
      if (!redirectDestination) redirectDestination = new URL(location, currentUrl).href;
      currentUrl = new URL(location, currentUrl).href;
    } catch (error) {
      return {
        firstStatus,
        finalStatus: 0,
        finalUrl: currentUrl,
        redirectDestination,
        body: error instanceof Error ? error.message : String(error),
        poweredBy,
        loop: false,
      };
    }
  }
  return { firstStatus, finalStatus: 0, finalUrl: currentUrl, redirectDestination, body: 'Redirect limit exceeded.', poweredBy, loop: true };
}

async function mapLimit(items, limit, callback) {
  const results = new Array(items.length);
  let nextIndex = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await callback(items[index], index);
    }
  }));
  return results;
}

function routeLayer(result) {
  if (result.poweredBy.toLowerCase() === 'express') return 'Express application';
  if (result.body.includes('NOT_FOUND')) return 'Vercel edge';
  return 'Unidentified response layer';
}

function makeAuditRow(testCase, result) {
  const canonicalUrl = canonicalFromHtml(result.body);
  const finalPath = new URL(result.finalUrl, ORIGIN).pathname;
  let verification = '';
  if (result.loop) {
    verification = 'FAIL: redirect loop or redirect limit exceeded';
  } else if (testCase.expectedStatus === 404) {
    const initialMatches = testCase.expectedInitialStatus === undefined || result.firstStatus === testCase.expectedInitialStatus;
    verification = testCase.routeType === 'crawlable internal link'
      ? `FAIL: internal href resolves to 404 (${routeLayer(result)})`
      : result.finalStatus === 404 && initialMatches
        ? `PASS: expected 404 preserved (${routeLayer(result)})`
        : `FAIL: expected 404 with initial ${testCase.expectedInitialStatus ?? 'any'}, got ${result.firstStatus} -> ${result.finalStatus}`;
  } else if (testCase.expectedCanonical) {
    const expected = new URL(testCase.expectedCanonical, ORIGIN);
    const matchesCanonical = canonicalUrl === expected.href;
    const matchesDestination = new URL(result.finalUrl).origin === expected.origin &&
      normalizePath(finalPath) === normalizePath(expected.pathname);
    const hasGoodStatus = result.finalStatus === 200 &&
      (testCase.expectedInitialStatus === undefined || result.firstStatus === testCase.expectedInitialStatus);
    verification = hasGoodStatus && matchesDestination && matchesCanonical
      ? `PASS: ${result.firstStatus}${result.firstStatus !== result.finalStatus ? ` -> ${result.finalStatus}` : ''}, self-canonical confirmed`
      : `FAIL: initial ${result.firstStatus}, final ${result.finalStatus}, destination ${result.finalUrl}, canonical ${canonicalUrl || 'missing'}`;
  } else {
    const finalMatches = testCase.expectedFinalStatus === undefined
      ? result.finalStatus >= 200 && result.finalStatus < 300
      : result.finalStatus === testCase.expectedFinalStatus;
    const initialMatches = testCase.expectedInitialStatus === undefined || result.firstStatus === testCase.expectedInitialStatus;
    verification = finalMatches && initialMatches
      ? `PASS: final ${result.finalStatus}${result.firstStatus !== result.finalStatus ? ` after ${result.firstStatus}` : ''}`
      : `FAIL: expected initial ${testCase.expectedInitialStatus ?? 'any'} / final ${testCase.expectedFinalStatus ?? '2xx'}, got ${result.firstStatus} -> ${result.finalStatus} (${routeLayer(result)})`;
  }
  return {
    URL: testCase.url,
    'Route type': testCase.routeType,
    'Previous status': testCase.previousStatus,
    'New status': result.firstStatus,
    'Redirect destination': result.redirectDestination,
    'Canonical URL': canonicalUrl || testCase.expectedCanonical || '',
    Issue: testCase.issue,
    Resolution: testCase.resolution,
    'Verification result': verification,
  };
}

async function main() {
  const [inventoryText, variantsText] = await Promise.all([
    readFile(INVENTORY, 'utf8'),
    readFile(VARIANTS, 'utf8'),
  ]);
  const inventory = parseRecords(inventoryText);
  const variants = parseRecords(variantsText);
  const livePages = inventory.filter((row) =>
    row.httpStatus === '200' && row.canonicalUrl === row.url,
  );
  const liveByPath = new Map(livePages.map((row) => [new URL(row.url).pathname, row]));
  const historical404ByPath = new Set(inventory
    .filter((row) => row.httpStatus === '404')
    .map((row) => new URL(row.url).pathname));
  const aliasTargets = new Map(variants
    .filter((row) => row.variantKind === 'configured path redirect' && row.url && row.destination)
    .map((row) => [new URL(row.url).pathname, row.destination]));
  aliasTargets.set('/partners', `${ORIGIN}/partners/localdrop`);
  const testCases = [];
  const canonicalHtml = new Map();

  for (const page of livePages) {
    testCases.push({
      url: page.url,
      routeType: `${page.pageKind} canonical`,
      previousStatus: page.httpStatus,
      expectedCanonical: page.url,
      expectedInitialStatus: 200,
      issue: '',
      resolution: 'Canonical route should render directly with its self-canonical.',
      captureHtml: true,
    });
  }

  for (const variant of variants) {
    const url = sourceUrl(variant);
    if (!url) continue;
    const path = new URL(url).pathname;
    const basePath = normalizePath(path);
    const matchingAlias = aliasTargets.get(basePath);
    const canonicalPage = liveByPath.get(variant.canonicalUrl ? new URL(variant.canonicalUrl).pathname : basePath);
    const expectedCanonical = canonicalPage?.url || matchingAlias || '';
    const expectedStatus = !expectedCanonical && historical404ByPath.has(basePath) ? 404 : undefined;
    const routeType = variant.variantKind || 'known URL variant';
    const wasBroken = variant.observedStatus === '404' && Boolean(expectedCanonical);
    testCases.push({
      url,
      routeType,
      previousStatus: variant.observedStatus,
      expectedCanonical: expectedStatus ? '' : expectedCanonical,
      expectedStatus,
      issue: wasBroken ? `Previously returned ${variant.observedStatus} for an alternate URL of a live route.` : '',
      resolution: expectedStatus
        ? 'Preserve the historical 404; this URL is not a current public route.'
        : expectedCanonical
          ? 'Redirect to the established canonical route without changing page content.'
          : 'Recheck this legacy variant; do not make an unverified URL indexable.',
      captureHtml: false,
    });
  }

  for (const path of ['/partners', '/partners/']) {
    testCases.push({
      url: new URL(path, ORIGIN).href,
      routeType: 'Partners parent alias',
      previousStatus: 404,
      expectedCanonical: `${ORIGIN}/partners/localdrop`,
      expectedInitialStatus: 308,
      issue: 'Confirmed Vercel-generated 404; there is no /partners parent route.',
      resolution: 'Permanently redirect to the existing public WildCard landing page.',
      captureHtml: false,
    });
  }

  const canonicalResults = await mapLimit(
    testCases.filter((testCase) => testCase.captureHtml),
    8,
    async (testCase) => {
      const result = await requestFollowingRedirects(testCase.url);
      canonicalHtml.set(new URL(testCase.url).pathname, result.body);
      return result;
    },
  );
  let canonicalResultIndex = 0;
  for (const testCase of testCases) {
    if (testCase.captureHtml) testCase.result = canonicalResults[canonicalResultIndex++];
  }

  const linkSources = new Map();
  for (const page of inventory.filter((row) => row.isSitemap === 'true')) {
    const sourcePath = new URL(page.url).pathname;
    const html = canonicalHtml.get(sourcePath);
    if (!html) continue;
    for (const path of internalPageLinks(html)) {
      if (!linkSources.has(path)) linkSources.set(path, new Set());
      linkSources.get(path).add(sourcePath);
    }
  }
  const internalLinkCases = [...linkSources].map(([path, sources]) => ({
      url: new URL(path, ORIGIN).href,
      routeType: 'crawlable internal link',
      previousStatus: liveByPath.get(path)?.httpStatus ?? 'NOT IN CANONICAL INVENTORY',
      expectedCanonical: liveByPath.get(path)?.url || aliasTargets.get(path) || '',
      expectedStatus: historical404ByPath.has(path) && !aliasTargets.has(path) ? 404 : undefined,
      issue: `Inbound HTML href from ${[...sources].join('; ')}`,
      resolution: 'Verify the rendered internal href resolves to a live canonical route.',
      captureHtml: false,
    }));
  testCases.push(...internalLinkCases);
  testCases.push(
    {
      url: `${ORIGIN}/api/health/`,
      routeType: 'API trailing-slash GET',
      previousStatus: 'NOT IN PRIOR URL AUDIT',
      expectedFinalStatus: 200,
      expectedInitialStatus: 308,
      issue: '',
      resolution: 'Normalize the URL while preserving the existing health endpoint response.',
      captureHtml: false,
    },
    {
      url: `${ORIGIN}/api/health/`,
      routeType: 'API trailing-slash POST method-preservation control',
      method: 'POST',
      body: 'routing regression probe',
      previousStatus: 'NOT IN PRIOR URL AUDIT',
      expectedStatus: 404,
      expectedInitialStatus: 308,
      expectedLayer: 'Express application',
      issue: '',
      resolution: 'A 308 must preserve POST; the GET-only health route should remain a 404 for POST.',
      captureHtml: false,
    },
    ...[
      ['/__routing-recovery-not-found__', 'Vercel unmatched URL negative control', 'Vercel edge'],
      ['/services/__routing-recovery-not-found__', 'Application route negative control', 'Express application'],
      ['/blog/__routing-recovery-not-found__', 'Blog route negative control', 'Express application'],
      ['/catalogue/__routing-recovery-not-found__', 'Catalogue route negative control', 'Express application'],
      ['/api/__routing-recovery-not-found__', 'API route negative control', 'Express application'],
      ['/api/__routing-recovery-not-found__/', 'API missing trailing-slash negative control', 'Express application'],
      ['/__routing-recovery-not-found__/', 'Vercel trailing-slash negative control', 'Vercel edge'],
      ['/Services', 'Case-sensitive route negative control', 'Vercel edge'],
    ].map(([path, routeType, expectedLayer]) => ({
      url: new URL(path, ORIGIN).href,
      routeType,
      previousStatus: 'NOT IN PRIOR URL AUDIT',
      expectedStatus: 404,
      expectedInitialStatus: path.endsWith('/') ? 308 : undefined,
      expectedLayer,
      issue: '',
      resolution: 'Preserve the 404 for an invalid, missing, or incorrectly-cased URL.',
      captureHtml: false,
    })),
  );

  const variantResults = await mapLimit(
    testCases.filter((testCase) => !testCase.result),
    8,
    async (testCase) => requestFollowingRedirects(testCase.url, testCase.method, testCase.body),
  );
  let variantResultIndex = 0;
  const rows = testCases.map((testCase) => {
    const result = testCase.result ?? variantResults[variantResultIndex++];
    const row = makeAuditRow(testCase, result);
    if (testCase.expectedLayer && row['Verification result'].startsWith('PASS') &&
      !row['Verification result'].includes(testCase.expectedLayer)) {
      row['Verification result'] = `FAIL: expected ${testCase.expectedLayer}; ${row['Verification result']}`;
    }
    return row;
  });

  const [robots, sitemap] = await Promise.all([
    requestFollowingRedirects(`${ORIGIN}/robots.txt`),
    requestFollowingRedirects(`${ORIGIN}/sitemap.xml`),
  ]);
  const sitemapLocations = [...sitemap.body.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/gi)]
    .map((match) => match[1].trim().replaceAll('&amp;', '&'));
  const sitemapUrls = new Set(sitemapLocations);
  const robotsReferencesSitemap = robots.body.split(/\r?\n/).some((line) =>
    line.trim().toLowerCase() === `sitemap: ${ORIGIN}/sitemap.xml`.toLowerCase(),
  );
  rows.push({
    URL: `${ORIGIN}/robots.txt`,
    'Route type': 'robots.txt',
    'Previous status': '200',
    'New status': robots.firstStatus,
    'Redirect destination': robots.redirectDestination,
    'Canonical URL': '',
    Issue: '',
    Resolution: 'Keep robots.txt available and reference the canonical sitemap.',
    'Verification result': robots.finalStatus === 200 && robotsReferencesSitemap
      ? 'PASS: HTTP 200 and canonical sitemap reference present'
      : `FAIL: final ${robots.finalStatus}; sitemap reference ${robotsReferencesSitemap}`,
  });
  const expectedSitemapUrls = new Set(livePages.filter((page) => page.isSitemap === 'true').map((page) => page.url));
  const missingSitemapUrls = [...expectedSitemapUrls].filter((url) => !sitemapUrls.has(url));
  const extraSitemapUrls = [...sitemapUrls].filter((url) => !expectedSitemapUrls.has(url));
  const duplicateSitemapCount = sitemapLocations.length - sitemapUrls.size;
  rows.push({
    URL: `${ORIGIN}/sitemap.xml`,
    'Route type': 'XML sitemap',
    'Previous status': '200',
    'New status': sitemap.firstStatus,
    'Redirect destination': sitemap.redirectDestination,
    'Canonical URL': '',
    Issue: missingSitemapUrls.length || extraSitemapUrls.length || duplicateSitemapCount
      ? `${missingSitemapUrls.length} missing; ${extraSitemapUrls.length} extra; ${duplicateSitemapCount} duplicate locations.`
      : '',
    Resolution: 'All current sitemap routes must be present once and use canonical URLs.',
    'Verification result': sitemap.finalStatus === 200 && missingSitemapUrls.length === 0 &&
      extraSitemapUrls.length === 0 && duplicateSitemapCount === 0
      ? `PASS: HTTP 200; ${sitemapUrls.size} unique canonical locations; current route coverage verified`
      : `FAIL: final ${sitemap.finalStatus}; ${missingSitemapUrls.length} missing, ${extraSitemapUrls.length} extra, ${duplicateSitemapCount} duplicate`,
  });

  await writeFile(OUTPUT, [
    HEADERS.map(csvCell).join(','),
    ...rows.map((row) => HEADERS.map((header) => csvCell(row[header])).join(',')),
  ].join('\r\n') + '\r\n');

  const failed = rows.filter((row) => row['Verification result'].startsWith('FAIL'));
  const previous404s = rows.filter((row) => String(row['Previous status']) === '404');
  const fixed404s = testCases.filter((testCase, index) =>
    String(testCase.previousStatus) === '404' &&
    testCase.expectedStatus !== 404 &&
    Number(rows[index]['New status']) >= 300 &&
    Number(rows[index]['New status']) < 400 &&
    rows[index]['Verification result'].startsWith('PASS'),
  );
  const historical404sPreserved = testCases.filter((testCase, index) =>
    String(testCase.previousStatus) === '404' &&
    testCase.expectedStatus === 404 &&
    rows[index]['Verification result'].startsWith('PASS'),
  );
  const expected404s = rows.filter((row) => row['Verification result'].startsWith('PASS: expected 404'));
  console.log(JSON.stringify({
    checkedAt: new Date().toISOString(),
    canonicalRoutes: livePages.length,
    priorVariants: variants.length,
    internalLinkTargets: internalLinkCases.length,
    totalChecks: rows.length,
    previously404Rows: previous404s.length,
    previously404Fixed: fixed404s.length,
    historical404sPreserved: historical404sPreserved.length,
    expected404sPreserved: expected404s.length,
    failures: failed.length,
    report: decodeURIComponent(OUTPUT.pathname),
    failuresPreview: failed.slice(0, 10).map((row) => ({
      url: row.URL,
      routeType: row['Route type'],
      result: row['Verification result'],
    })),
  }, null, 2));
  if (failed.length) process.exitCode = 1;
}

await main();
