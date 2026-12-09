import assert from 'node:assert/strict';
import test from 'node:test';
import type { Request, Response } from 'express';
import {
  analyzeSearchOpportunities,
  classifySearchIntent,
  createGoogleSeoAnalyticsHandlers,
  getGoogleSeoIntegrationStatus,
  getGoogleSeoAnalyticsSnapshot,
  getGoogleSearchConsoleIndexingSnapshot,
  getGoogleSearchConsoleQueryPageReport,
  readGoogleSeoConfig,
  isNearGrowBrandedQuery,
  isGoogleSeoAnalyticsOwnerAction,
  resolveSeoAnalyticsDateRanges,
} from './googleSeoAnalytics.ts';

function mockResponse() {
  const result: { statusCode?: number; headers: Record<string, string>; body?: unknown } = { headers: {} };
  const response = {
    setHeader(name: string, value: string) {
      result.headers[name] = value;
      return this;
    },
    status(code: number) {
      result.statusCode = code;
      return this;
    },
    json(body: unknown) {
      result.body = body;
      return this;
    },
  };
  return { result, response: response as unknown as Response };
}

test('reporting presets use complete recent days and compare the immediately preceding equivalent range', () => {
  const ranges = resolveSeoAnalyticsDateRanges('7d', undefined, undefined, new Date('2026-12-02T12:00:00.000Z'));
  assert.equal(ranges.startDate, '2026-11-23');
  assert.equal(ranges.endDate, '2026-11-29');
  assert.equal(ranges.previousStartDate, '2026-11-16');
  assert.equal(ranges.previousEndDate, '2026-11-22');
});

test('six-month periods clamp month ends and custom dates reject future days', () => {
  const ranges = resolveSeoAnalyticsDateRanges('6m', undefined, undefined, new Date('2026-08-03T12:00:00.000Z'));
  assert.equal(ranges.endDate, '2026-07-31');
  assert.equal(ranges.startDate, '2026-01-31');
  assert.throws(
    () => resolveSeoAnalyticsDateRanges('custom', '2026-12-01', '2026-12-03', new Date('2026-12-02T12:00:00.000Z')),
    /future dates/,
  );
});

test('12-month periods preserve a rolling year and clamp leap/month-end dates', () => {
  const ranges = resolveSeoAnalyticsDateRanges('12m', undefined, undefined, new Date('2025-03-03T12:00:00.000Z'));
  assert.equal(ranges.endDate, '2025-02-28');
  assert.equal(ranges.startDate, '2024-02-28');
  assert.equal(ranges.previousStartDate, '2023-02-26');
  assert.equal(ranges.previousEndDate, '2024-02-27');
});

test('custom periods reject malformed, reversed, unsupported, and excessive date ranges', () => {
  assert.throws(() => resolveSeoAnalyticsDateRanges('custom', '2026-02-31', '2026-03-01'), /valid start and end/);
  assert.throws(() => resolveSeoAnalyticsDateRanges('custom', '2026-03-02', '2026-03-01'), /on or before/);
  assert.throws(() => resolveSeoAnalyticsDateRanges('custom', '2024-01-01', '2026-01-01'), /limited to/);
  assert.throws(() => resolveSeoAnalyticsDateRanges('random'), /supported reporting period/);
});

test('Google property configuration supports Search Console domain and first-party URL-prefix properties only', () => {
  const domainConfig = readGoogleSeoConfig({
    GOOGLE_SEARCH_CONSOLE_PROPERTY: 'sc-domain:neargrowads.com',
    GOOGLE_GA4_PROPERTY_ID: '565978280',
  });
  assert.equal(domainConfig.searchConsoleProperty, 'sc-domain:neargrowads.com');
  assert.equal(domainConfig.ga4PropertyId, '565978280');

  const prefixConfig = readGoogleSeoConfig({
    GOOGLE_SEARCH_CONSOLE_PROPERTY: 'https://www.neargrowads.com/blog/',
    GOOGLE_GA4_PROPERTY_ID: 'not-an-id',
  });
  assert.equal(prefixConfig.searchConsoleProperty, 'https://www.neargrowads.com/blog/');
  assert.equal(prefixConfig.ga4PropertyId, undefined);
  assert.match(prefixConfig.ga4PropertyError || '', /digits/);

  const unsafeConfig = readGoogleSeoConfig({
    GOOGLE_SEARCH_CONSOLE_PROPERTY: 'https://www.neargrowads.com.attacker.example/',
  });
  assert.equal(unsafeConfig.searchConsoleProperty, undefined);
  assert.match(unsafeConfig.searchConsolePropertyError || '', /NearGrow Ads/);
});

test('Google environment status reports variable presence only and supports escaped PEM newlines', () => {
  const missing = getGoogleSeoIntegrationStatus({});
  assert.deepEqual(missing.configuration, {
    serviceAccountEmail: 'missing',
    serviceAccountPrivateKey: 'missing',
    searchConsoleProperty: 'missing',
    ga4PropertyId: 'missing',
  });

  const privateKey = '-----BEGIN PRIVATE KEY-----\\nprivate-material\\n-----END PRIVATE KEY-----';
  const configured = getGoogleSeoIntegrationStatus({
    GOOGLE_SERVICE_ACCOUNT_EMAIL: 'owner-supplied@example.iam.gserviceaccount.com',
    GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: privateKey,
    GOOGLE_SEARCH_CONSOLE_PROPERTY: 'sc-domain:neargrowads.com',
    GOOGLE_GA4_PROPERTY_ID: '565978280',
  });
  assert.deepEqual(configured.configuration, {
    serviceAccountEmail: 'configured',
    serviceAccountPrivateKey: 'configured',
    searchConsoleProperty: 'configured',
    ga4PropertyId: 'configured',
  });
  assert.ok(!JSON.stringify(configured).includes('private-material'));
  assert.equal(
    readGoogleSeoConfig({ GOOGLE_SERVICE_ACCOUNT_EMAIL: 'service@example.com', GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: privateKey })
      .serviceAccount?.privateKey,
    '-----BEGIN PRIVATE KEY-----\nprivate-material\n-----END PRIVATE KEY-----',
  );
});

test('SEO analytics owner-action registry contains only the intended methods and paths', () => {
  assert.equal(isGoogleSeoAnalyticsOwnerAction('GET', '/seo-analytics/status'), true);
  assert.equal(isGoogleSeoAnalyticsOwnerAction('GET', '/seo-analytics/report'), true);
  assert.equal(isGoogleSeoAnalyticsOwnerAction('GET', '/seo-analytics/indexing'), true);
  assert.equal(isGoogleSeoAnalyticsOwnerAction('GET', '/seo-analytics/lead-counts'), true);
  assert.equal(isGoogleSeoAnalyticsOwnerAction('GET', '/seo-analytics/query-pages'), false);
  assert.equal(isGoogleSeoAnalyticsOwnerAction('POST', '/seo-analytics/check-urls'), true);
  assert.equal(isGoogleSeoAnalyticsOwnerAction('POST', '/seo-analytics/query-pages'), true);
  assert.equal(isGoogleSeoAnalyticsOwnerAction('POST', '/seo-analytics/report'), false);
  assert.equal(isGoogleSeoAnalyticsOwnerAction('GET', '/seo-analytics/unknown'), false);
});

test('read-only Search Console indexing sync maps sitemap and canonical inspection data without exposing credentials', async () => {
  const currentSitemapPaths = [
    '/', '/services', '/services/google-business-profile', '/services/local-seo',
    '/services/google-ads', '/services/social-media-marketing', '/services/website-development',
    '/services/seo-content-marketing', '/services/ai-automation', '/services/marketing-consultation',
    '/blog', '/blog/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen',
    '/blog/google-business-profile-optimization-for-local-growth', '/blog/google-business-profile-optimization-guide',
    '/blog/local-seo-vs-google-ads-guide', '/blog/mobile-website-conversion-mistakes',
    '/blog/practical-ai-automation-for-small-business', '/blog/how-to-run-google-meta-ads-guide',
    '/about', '/catalogue', '/work', '/contact', '/get-started', '/partners/localdrop',
    '/catalogue/google-maps-optimization-sprint', '/gmb-audit',
  ];
  const sitemapUrls = currentSitemapPaths.map((path) => `https://www.neargrowads.com${path}`);
  const sitemapXml = `<urlset>${sitemapUrls.map((url) => `<url><loc>${url}</loc></url>`).join('')}</urlset>`;
  const env = {
    GOOGLE_SERVICE_ACCOUNT_EMAIL: 'readonly@near-grow-test.iam.gserviceaccount.com',
    GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: '-----BEGIN PRIVATE KEY----- test-only -----END PRIVATE KEY-----',
    GOOGLE_SEARCH_CONSOLE_PROPERTY: 'sc-domain:neargrowads.com',
  };
  let sitemapRequests = 0;
  let inspectionRequests = 0;
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer mock-access-token');
    if (url.endsWith('/sitemaps')) {
      sitemapRequests += 1;
      assert.equal(init?.method, 'GET');
      return new Response(JSON.stringify({
        sitemap: [{
          path: 'https://www.neargrowads.com/sitemap.xml',
          lastSubmitted: '2026-11-30T00:00:00Z',
          lastDownloaded: '2026-12-01T00:00:00Z',
          isPending: false,
          isSitemapsIndex: false,
          errors: 0,
          warnings: 1,
          contents: [{ type: 'web', submitted: 25, indexed: 24 }],
        }],
      }), { status: 200 });
    }

    if (url.includes('/urlInspection/index:inspect')) {
      inspectionRequests += 1;
      assert.equal(init?.method, 'POST');
      const body = JSON.parse(String(init?.body)) as { inspectionUrl: string; siteUrl: string };
      assert.equal(body.siteUrl, 'sc-domain:neargrowads.com');
      assert.ok(body.inspectionUrl.startsWith('https://www.neargrowads.com/'));
      return new Response(JSON.stringify({
        inspectionResult: {
          indexStatusResult: {
            indexingState: 'INDEXING_ALLOWED',
            coverageState: 'Submitted and indexed',
            robotsTxtState: 'ALLOWED',
            pageFetchState: 'SUCCESSFUL',
            googleCanonical: body.inspectionUrl,
            userCanonical: body.inspectionUrl,
            lastCrawlTime: '2026-11-29T12:00:00Z',
            sitemap: ['https://www.neargrowads.com/sitemap.xml'],
          },
        },
      }), { status: 200 });
    }
    throw new Error(`Unexpected mocked API URL: ${url}`);
  };
  const publicSitemapFetcher: typeof fetch = async (input, init) => {
    assert.equal(String(input), 'https://www.neargrowads.com/sitemap.xml');
    assert.equal(init?.redirect, 'error');
    return new Response(sitemapXml, { status: 200, headers: { 'Content-Type': 'application/xml' } });
  };

  const snapshot = await getGoogleSearchConsoleIndexingSnapshot({
    env,
    fetcher,
    publicSitemapFetcher,
    tokenProvider: async () => 'mock-access-token',
    bypassCache: true,
  });

  assert.equal(snapshot.sitemapState, 'available');
  assert.equal(snapshot.publicSitemapState, 'available');
  assert.equal(snapshot.sitemaps[0]?.path, 'https://www.neargrowads.com/sitemap.xml');
  assert.equal(snapshot.sitemaps[0]?.contents[0]?.indexed, 24);
  assert.equal(snapshot.inspections.length, inspectionRequests);
  assert.deepEqual(snapshot.publicSitemapUrls, sitemapUrls);
  assert.equal(snapshot.inspections.length, 25);
  assert.equal(snapshot.urlsAwaitingInspection.length, 1);
  assert.equal(snapshot.urlsAwaitingInspection[0], sitemapUrls[25]);
  assert.ok(snapshot.inspections.every((inspection) => sitemapUrls.includes(inspection.url)));
  assert.ok(!snapshot.publicSitemapUrls.includes('https://www.neargrowads.com/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen'));
  assert.ok(snapshot.inspections.every((inspection) => inspection.indexingState === 'INDEXING_ALLOWED'));
  assert.equal(sitemapRequests, 1);
  assert.equal(inspectionRequests, 25);
  assert.equal(JSON.stringify(snapshot).includes('test-only'), false);
});

test('catalogue URL Inspection checks one explicit 25-URL batch without inspecting unrelated sitemap URLs', async () => {
  const packageUrls = Array.from({ length: 27 }, (_, index) =>
    `https://www.neargrowads.com/catalogue/package-${index + 1}`,
  );
  const sitemapUrls = [
    'https://www.neargrowads.com/',
    'https://www.neargrowads.com/services/local-seo',
    ...packageUrls.slice(0, 10),
    'https://www.neargrowads.com/gmb-audit',
    ...packageUrls.slice(10),
  ];
  const sitemapXml = `<urlset>${sitemapUrls.map((url) => `<url><loc>${url}</loc></url>`).join('')}</urlset>`;
  const env = {
    GOOGLE_SERVICE_ACCOUNT_EMAIL: 'readonly@near-grow-test.iam.gserviceaccount.com',
    GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: '-----BEGIN PRIVATE KEY----- test-only -----END PRIVATE KEY-----',
    GOOGLE_SEARCH_CONSOLE_PROPERTY: 'sc-domain:neargrowads.com',
  };
  const requestedUrls: string[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith('/sitemaps')) return new Response(JSON.stringify({ sitemap: [] }), { status: 200 });
    if (url.includes('/urlInspection/index:inspect')) {
      const body = JSON.parse(String(init?.body ?? '{}')) as { inspectionUrl: string };
      requestedUrls.push(body.inspectionUrl);
      return new Response(JSON.stringify({
        inspectionResult: { indexStatusResult: { coverageState: 'Submitted and indexed' } },
      }), { status: 200 });
    }
    throw new Error(`Unexpected mocked API URL: ${url}`);
  };
  const publicSitemapFetcher: typeof fetch = async () => new Response(sitemapXml, { status: 200 });

  const snapshot = await getGoogleSearchConsoleIndexingSnapshot({
    env,
    fetcher,
    publicSitemapFetcher,
    tokenProvider: async () => 'mock-access-token',
    inspectionScope: 'catalogue',
    inspectionOffset: 25,
    bypassCache: true,
  });

  assert.equal(snapshot.inspectionScope, 'catalogue');
  assert.equal(snapshot.inspectionOffset, 25);
  assert.deepEqual(requestedUrls, sitemapUrls.filter((url) =>
    new URL(url).pathname.startsWith('/catalogue/') || new URL(url).pathname === '/gmb-audit',
  ).slice(25, 50));
  assert.equal(snapshot.inspections.length, 3);
  assert.ok(snapshot.inspections.every((inspection) => inspection.url.includes('/catalogue/') || inspection.url.endsWith('/gmb-audit')));
  assert.deepEqual(snapshot.urlsAwaitingInspection, []);
});

test('Search Console indexing preserves independent sitemap and URL inspection errors', async () => {
  const env = {
    GOOGLE_SERVICE_ACCOUNT_EMAIL: 'readonly@near-grow-test.iam.gserviceaccount.com',
    GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: '-----BEGIN PRIVATE KEY----- test-only -----END PRIVATE KEY-----',
    GOOGLE_SEARCH_CONSOLE_PROPERTY: 'sc-domain:neargrowads.com',
  };
  const fetcher: typeof fetch = async (input) => {
    const url = String(input);
    return url.endsWith('/sitemaps')
      ? new Response('{}', { status: 403 })
      : new Response('{}', { status: 200 });
  };
  const publicSitemapFetcher: typeof fetch = async () => new Response(
    '<urlset><url><loc>https://www.neargrowads.com/</loc></url></urlset>',
    { status: 200 },
  );

  const snapshot = await getGoogleSearchConsoleIndexingSnapshot({
    env,
    fetcher,
    publicSitemapFetcher,
    tokenProvider: async () => 'mock-access-token',
    bypassCache: true,
  });

  assert.equal(snapshot.sitemapState, 'unavailable');
  assert.equal(snapshot.sitemapError, 'Search Console denied read access. Verify the service-account property permission and API enablement.');
  assert.equal(snapshot.publicSitemapState, 'available');
  assert.ok(snapshot.inspections.every((inspection) => inspection.error?.includes('incomplete URL Inspection')));
});

test('integration status stays disconnected until credentials and property access are verified', () => {
  const status = getGoogleSeoIntegrationStatus({});
  assert.equal(status.searchConsole.state, 'not-configured');
  assert.equal(status.analytics.state, 'not-configured');
  assert.equal(status.searchConsole.lastSyncedAt, null);
});

test('live report mapping preserves source-specific current/comparison metrics and redacts landing-page query strings', async () => {
  const ranges = resolveSeoAnalyticsDateRanges('7d', undefined, undefined, new Date('2026-12-02T12:00:00.000Z'));
  const env = {
    GOOGLE_SERVICE_ACCOUNT_EMAIL: 'readonly@near-grow-test.iam.gserviceaccount.com',
    GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: '-----BEGIN PRIVATE KEY----- test-only -----END PRIVATE KEY-----',
    GOOGLE_SEARCH_CONSOLE_PROPERTY: 'sc-domain:neargrowads.com',
    GOOGLE_GA4_PROPERTY_ID: '565978280',
  };
  const response = (payload: unknown) => new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
  const ctaBreakdownDimensions: string[][] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url.includes('searchAnalytics/query')) {
      const request = JSON.parse(String(init?.body)) as { startDate: string; dimensions: string[] };
      const previous = request.startDate === ranges.previousStartDate;
      const dimensions = request.dimensions.join(',');
      if (!dimensions) {
        return response({ rows: [{
          clicks: previous ? 5 : 10,
          impressions: previous ? 100 : 200,
          ctr: previous ? 0.05 : 0.05,
          position: previous ? 8 : 6,
        }] });
      }
      if (dimensions === 'date') return response({ rows: [{ keys: ['2026-11-29'], clicks: 4, impressions: 80, ctr: 0.05, position: 5 }] });
      if (dimensions === 'query') return response({ rows: [{ keys: ['digital marketing agency'], clicks: previous ? 2 : 4, impressions: 120, ctr: 0.03, position: 8 }] });
      if (dimensions === 'page') {
        return response({ rows: [{
          keys: [`https://www.neargrowads.com/services?contact=private@example.com`],
          clicks: previous ? 8 : 6,
          impressions: 150,
          ctr: 0.04,
          position: 7,
        }] });
      }
      if (dimensions === 'country') return response({ rows: [{ keys: ['IND'], clicks: 4, impressions: 80, ctr: 0.05, position: 6 }] });
      if (dimensions === 'device') return response({ rows: [{ keys: ['MOBILE'], clicks: 3, impressions: 70, ctr: 0.04, position: 7 }] });
      if (dimensions === 'query,page') {
        return response({ rows: [{
          keys: ['digital marketing agency services', 'https://www.neargrowads.com/services?token=redact-me'],
          clicks: 4,
          impressions: 120,
          ctr: 0.02,
          position: 8,
        }] });
      }
      return response({ rows: [] });
    }

    if (url.includes(':batchRunReports')) {
      const body = JSON.parse(String(init?.body)) as {
        requests: Array<{
          dimensions: Array<{ name: string }>;
          metrics: Array<{ name: string }>;
          dimensionFilter?: unknown;
        }>;
      };
      const reports = body.requests.map((request) => {
        const dimensions = request.dimensions.map((item) => item.name);
        const metrics = request.metrics.map((item) => item.name);
        if (dimensions.includes('eventName') && metrics.includes('eventCount') &&
          JSON.stringify(request.dimensionFilter ?? {}).includes('whatsapp_click')) {
          ctaBreakdownDimensions.push(dimensions);
        }
        const dimensionHeaders = dimensions.includes('dateRange')
          ? dimensions.map((name) => ({ name }))
          : [{ name: 'dateRange' }, ...dimensions.map((name) => ({ name }))];
        const makeRow = (rangeIndex: number, labels: string[], values: Record<string, number>) => ({
          dimensionValues: (dimensions.includes('dateRange')
            ? labels
            : [`date_range_${rangeIndex}`, ...labels]).map((value) => ({ value })),
          metricValues: metrics.map((name) => ({ value: String(values[name] ?? 0) })),
        });
        const rows = [0, 1].flatMap((rangeIndex) => {
          if (dimensions.length === 0) {
            return [makeRow(rangeIndex, [], {
              activeUsers: rangeIndex ? 45 : 60,
              sessions: rangeIndex ? 80 : 100,
              engagedSessions: rangeIndex ? 50 : 70,
              keyEvents: rangeIndex ? 2 : 4,
            })];
          }
          if (dimensions.includes('eventName')) {
            if (dimensions.includes('dateRange')) {
              return [
                makeRow(rangeIndex, ['whatsapp_click', `date_range_${rangeIndex}`], { eventCount: rangeIndex ? 3 : 6 }),
                makeRow(rangeIndex, ['service_enquiry', `date_range_${rangeIndex}`], { eventCount: rangeIndex ? 1 : 2 }),
              ];
            }
            if (JSON.stringify(request.dimensionFilter).includes('whatsapp_click')) {
              return [
                makeRow(rangeIndex, ['whatsapp_click'], { eventCount: rangeIndex ? 3 : 6 }),
                makeRow(rangeIndex, ['service_enquiry'], { eventCount: rangeIndex ? 1 : 2 }),
              ];
            }
            return [makeRow(rangeIndex, ['20261129', 'Organic Search', 'generate_lead'], {
              eventCount: rangeIndex ? 1 : 2,
              keyEvents: rangeIndex ? 1 : 2,
            })];
          }
          if (dimensions.includes('date')) {
            return [makeRow(rangeIndex, ['20261129', 'Organic Search'], {
              sessions: rangeIndex ? 50 : 70,
              activeUsers: rangeIndex ? 35 : 48,
              engagedSessions: rangeIndex ? 30 : 52,
            })];
          }
          if (dimensions.includes('sessionDefaultChannelGroup')) {
            return [
              makeRow(rangeIndex, ['Organic Search'], {
                sessions: rangeIndex ? 50 : 70,
                activeUsers: rangeIndex ? 35 : 48,
                engagedSessions: rangeIndex ? 30 : 52,
                keyEvents: rangeIndex ? 1 : 2,
              }),
              makeRow(rangeIndex, ['Direct'], {
                sessions: 30,
                activeUsers: 20,
                engagedSessions: 20,
                keyEvents: 0,
              }),
            ];
          }
          if (dimensions.includes('landingPagePlusQueryString')) {
            if (JSON.stringify(request.dimensionFilter ?? {}).includes('Organic Search')) {
              return [makeRow(rangeIndex, ['/organic-services'], {
                sessions: rangeIndex ? 4 : 9,
                activeUsers: rangeIndex ? 3 : 7,
                engagedSessions: rangeIndex ? 2 : 6,
                keyEvents: rangeIndex ? 1 : 2,
              })];
            }
            return [makeRow(rangeIndex, ['/services'], {
              sessions: rangeIndex ? 10 : 20,
              activeUsers: rangeIndex ? 8 : 15,
              keyEvents: rangeIndex ? 1 : 2,
            })];
          }
          if (dimensions.includes('deviceCategory')) {
            return [makeRow(rangeIndex, ['mobile'], { sessions: 60, activeUsers: 40 })];
          }
          if (dimensions.includes('country')) {
            return [makeRow(rangeIndex, ['India'], { sessions: 55, activeUsers: 37 })];
          }
          return [];
        });
        return { dimensionHeaders, metricHeaders: metrics.map((name) => ({ name })), rows };
      });
      return response({ reports });
    }
    throw new Error(`Unexpected mocked API URL: ${url}`);
  };

  const report = await getGoogleSeoAnalyticsSnapshot(ranges, {
    env,
    fetcher,
    tokenProvider: async () => 'mock-access-token',
    bypassCache: true,
  });
  assert.equal(report.searchConsole.status.state, 'connected');
  assert.equal(report.searchConsole.totals?.clicks, 10);
  assert.equal(report.searchConsole.previousTotals?.clicks, 5);
  assert.equal(report.searchConsole.topPages[0]?.label, 'https://www.neargrowads.com/services');
  assert.equal(report.searchConsole.historicalPages[0]?.clicks, 8);
  assert.equal(report.searchConsole.opportunities[0]?.page, 'https://www.neargrowads.com/services');
  assert.equal(report.searchConsole.decliningPages[0]?.clicksChangePercent, -25);

  assert.equal(report.analytics.status.state, 'connected', report.analytics.status.message);
  assert.equal(report.analytics.totals?.sessions, 100);
  assert.equal(report.analytics.previousTotals?.sessions, 80);
  assert.equal(report.analytics.organicSessions, 70);
  assert.equal(report.analytics.previousOrganicSessions, 50);
  assert.equal(report.analytics.organicLandingPages[0]?.label, '/organic-services');
  assert.equal(report.analytics.organicLandingPages[0]?.sessions, 9);
  assert.equal(report.analytics.ctaClickEvents, 6);
  assert.equal(report.analytics.previousCtaClickEvents, 3);
  assert.equal(ctaBreakdownDimensions.length, 1);
  assert.ok(!ctaBreakdownDimensions[0].includes('dateRange'));
  assert.deepEqual(report.analytics.ctaEvents?.find((item) => item.eventName === 'whatsapp_click'), {
    eventName: 'whatsapp_click',
    count: 6,
    previousCount: 3,
  });
  assert.deepEqual(report.analytics.ctaEvents?.find((item) => item.eventName === 'service_enquiry'), {
    eventName: 'service_enquiry',
    count: 2,
    previousCount: 1,
  });
  assert.equal(report.analytics.generateLeadEvents, 2);
  assert.equal(report.analytics.organicGenerateLeadEvents, 2);
  const serialized = JSON.stringify(report);
  assert.ok(!serialized.includes('private@example.com'));
  assert.ok(!serialized.includes('redact-me'));
  assert.ok(!serialized.includes('mock-access-token'));
});

test('filtered query-page reporting applies real Search Console filters, comparisons, intent and conservative review rules', async () => {
  const ranges = resolveSeoAnalyticsDateRanges('28d', undefined, undefined, new Date('2026-12-02T12:00:00.000Z'));
  const env = {
    GOOGLE_SERVICE_ACCOUNT_EMAIL: 'readonly@near-grow-test.iam.gserviceaccount.com',
    GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: '-----BEGIN PRIVATE KEY----- test-only -----END PRIVATE KEY-----',
    GOOGLE_SEARCH_CONSOLE_PROPERTY: 'sc-domain:neargrowads.com',
  };
  const currentRows = [
    { keys: ['local SEO agency services', 'https://www.neargrowads.com/services/local-seo', 'usa', 'MOBILE'], clicks: 0, impressions: 100, ctr: 0, position: 8 },
    { keys: ['local SEO agency services', 'http://neargrowads.com/services/local-seo', 'usa', 'MOBILE'], clicks: 0, impressions: 10, ctr: 0, position: 10 },
    { keys: ['local SEO agency services', 'https://www.neargrowads.com/services/marketing-consultation', 'usa', 'MOBILE'], clicks: 0, impressions: 20, ctr: 0, position: 9 },
    { keys: ['local SEO tips for owners', 'https://www.neargrowads.com/blog/local-seo-vs-google-ads-guide', 'usa', 'MOBILE'], clicks: 5, impressions: 50, ctr: 0.1, position: 8 },
    { keys: ['local SEO for small business', 'https://www.neargrowads.com/services/local-seo', 'usa', 'MOBILE'], clicks: 3, impressions: 60, ctr: 0.05, position: 8 },
    { keys: ['local SEO management guide', 'https://www.neargrowads.com/blog/local-seo-vs-google-ads-guide', 'usa', 'MOBILE'], clicks: 4, impressions: 60, ctr: 0.0667, position: 8 },
    { keys: ['how local SEO works', 'https://www.neargrowads.com/blog/local-seo-vs-google-ads-guide', 'usa', 'MOBILE'], clicks: 2, impressions: 60, ctr: 0.0333, position: 9 },
    { keys: ['local SEO service area checklist', 'https://www.neargrowads.com/blog/local-seo-vs-google-ads-guide', 'usa', 'MOBILE'], clicks: 3, impressions: 60, ctr: 0.05, position: 9 },
  ];
  const previousRows = [
    { keys: ['local SEO agency services', 'https://www.neargrowads.com/services/local-seo', 'usa', 'MOBILE'], clicks: 1, impressions: 80, ctr: 0.0125, position: 9 },
  ];
  const requestBodies: Array<{ dimensions: string[]; startDate: string; filters: Array<{ dimension: string; operator: string; expression: string }> }> = [];
  const fetcher: typeof fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as {
      startDate: string;
      dimensions: string[];
      dimensionFilterGroups?: Array<{ filters: Array<{ dimension: string; operator: string; expression: string }> }>;
    };
    const filters = body.dimensionFilterGroups?.[0]?.filters ?? [];
    requestBodies.push({ dimensions: body.dimensions, startDate: body.startDate, filters });
    const previous = body.startDate === ranges.previousStartDate;
    const rows = previous ? previousRows : currentRows;
    const dimensions = body.dimensions.join(',');
    let responseRows: typeof currentRows;
    if (!dimensions) {
      responseRows = [{
        keys: [],
        clicks: previous ? 1 : 17,
        impressions: previous ? 80 : 420,
        ctr: previous ? 0.0125 : 17 / 420,
        position: previous ? 9 : 8.5,
      }];
    } else if (dimensions === 'query,page,country,device') {
      responseRows = rows;
    } else if (dimensions === 'query') {
      responseRows = [...new Map(rows.map((row) => [row.keys[0], row])).values()].map((row) => ({ ...row, keys: [row.keys[0]] }));
    } else if (dimensions === 'page') {
      responseRows = [...new Map(rows.map((row) => [row.keys[1], row])).values()].map((row) => ({ ...row, keys: [row.keys[1]] }));
    } else {
      responseRows = [];
    }
    return new Response(JSON.stringify({ rows: responseRows }), { status: 200 });
  };

  const report = await getGoogleSearchConsoleQueryPageReport(
    ranges,
    { country: 'USA', device: 'mobile', query: 'local' },
    { minimumImpressions: 10, ctrBelowCohortPercent: 75 },
    { env, fetcher, tokenProvider: async () => 'mock-access-token', bypassCache: true },
  );
  assert.equal(requestBodies.length, 8);
  assert.ok(requestBodies.every(({ filters }) =>
    filters.some((item) => item.dimension === 'country' && item.expression === 'usa') &&
    filters.some((item) => item.dimension === 'device' && item.expression === 'MOBILE') &&
    filters.some((item) => item.dimension === 'query' && item.operator === 'contains' && item.expression === 'local'),
  ));
  assert.equal(report.dataAvailable, true);
  assert.equal(report.totals?.impressions, 420);
  assert.equal(report.rows.length, 7);
  assert.equal(report.rowLimitReached, false);

  const target = report.rows.find((row) => row.page.endsWith('/services/local-seo') && row.query === 'local SEO agency services');
  assert.ok(target);
  assert.equal(target.searchIntent, 'commercial-investigation');
  assert.equal(target.isBranded, false);
  assert.equal(target.relevantService, 'Local SEO');
  assert.equal(target.previousMetrics?.impressions, 80);
  assert.equal(target.impressions, 110);
  assert.equal(target.impressionsChangePercent, 37.5);
  assert.equal(target.potentialCannibalization, true);
  assert.ok(target.opportunities.some((item) => item.includes('zero clicks')));
  assert.ok(target.opportunities.some((item) => item.startsWith('CTR is below')));
  assert.ok(target.opportunities.some((item) => item.includes('not proof of harmful cannibalization')));

  assert.equal(classifySearchIntent('NearGrow Ads services'), 'navigational');
  assert.equal(classifySearchIntent('hire Google Ads management'), 'transactional');
  assert.equal(classifySearchIntent('best local SEO agency'), 'commercial-investigation');
  assert.equal(classifySearchIntent('how to improve local SEO'), 'informational');
  assert.equal(classifySearchIntent('algorithm update'), 'unknown');
  assert.equal(isNearGrowBrandedQuery('near grow ads contact'), true);
  assert.ok(!JSON.stringify(report).includes('test-only'));
});

test('filtered query-page reports distinguish unavailable rows, validate first-party filters, cache and sanitize rate limits', async () => {
  const ranges = resolveSeoAnalyticsDateRanges('7d', undefined, undefined, new Date('2026-12-02T12:00:00.000Z'));
  const env = {
    GOOGLE_SERVICE_ACCOUNT_EMAIL: 'readonly@near-grow-test.iam.gserviceaccount.com',
    GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: '-----BEGIN PRIVATE KEY----- test-only -----END PRIVATE KEY-----',
    GOOGLE_SEARCH_CONSOLE_PROPERTY: 'sc-domain:neargrowads.com',
  };
  await assert.rejects(
    getGoogleSearchConsoleQueryPageReport(ranges, { page: 'https://example.com/unsafe' }, {}, { env }),
    /NearGrow Ads URL/,
  );

  let fetchCount = 0;
  const fetcher: typeof fetch = async () => {
    fetchCount += 1;
    return new Response(JSON.stringify({ rows: [] }), { status: 200 });
  };
  const options = { env, fetcher, tokenProvider: async () => 'mock-access-token' };
  const [first, second] = await Promise.all([
    getGoogleSearchConsoleQueryPageReport(ranges, {}, {}, options),
    getGoogleSearchConsoleQueryPageReport(ranges, {}, {}, options),
  ]);
  assert.strictEqual(first, second);
  assert.equal(fetchCount, 8);
  assert.equal(first.dataAvailable, false);
  assert.equal(first.totals, null);
  assert.equal(first.rows.length, 0);
  assert.deepEqual(first.topQueries, []);
  await getGoogleSearchConsoleQueryPageReport(ranges, {}, {}, options);
  assert.equal(fetchCount, 8);

  let rateLimitCalls = 0;
  await assert.rejects(
    getGoogleSearchConsoleQueryPageReport(ranges, {}, {}, {
      env,
      bypassCache: true,
      tokenProvider: async () => 'mock-access-token',
      fetcher: async (_input, init) => {
        const request = JSON.parse(String(init?.body)) as { startDate: string; dimensions: string[] };
        if (!request.dimensions.length && request.startDate === ranges.startDate) {
          rateLimitCalls += 1;
          return new Response(JSON.stringify({ error: { message: 'private upstream detail' } }), { status: 429 });
        }
        return new Response(JSON.stringify({ rows: [] }), { status: 200 });
      },
    }),
    /quota was reached/,
  );
  assert.equal(rateLimitCalls, 2);
});

test('Google API errors are surfaced without forwarding provider error bodies', async () => {
  const ranges = resolveSeoAnalyticsDateRanges('7d');
  const fetcher: typeof fetch = async () => new Response(
    JSON.stringify({ error: { message: 'credential leaked in upstream detail' } }),
    { status: 403 },
  );
  const report = await getGoogleSeoAnalyticsSnapshot(ranges, {
    env: {
      GOOGLE_SERVICE_ACCOUNT_EMAIL: 'readonly@near-grow-test.iam.gserviceaccount.com',
      GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: '-----BEGIN PRIVATE KEY----- test-only -----END PRIVATE KEY-----',
      GOOGLE_SEARCH_CONSOLE_PROPERTY: 'sc-domain:neargrowads.com',
    },
    fetcher,
    tokenProvider: async () => 'mock-access-token',
    bypassCache: true,
  });
  assert.equal(report.searchConsole.status.state, 'error');
  assert.match(report.searchConsole.status.message, /denied read access/);
  assert.ok(!JSON.stringify(report).includes('credential leaked'));
});

test('concurrent report requests share one Google API batch and are cached', async () => {
  let fetchCount = 0;
  const ranges = resolveSeoAnalyticsDateRanges('7d');
  const env = {
    GOOGLE_SERVICE_ACCOUNT_EMAIL: 'readonly@near-grow-test.iam.gserviceaccount.com',
    GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: '-----BEGIN PRIVATE KEY----- test-only -----END PRIVATE KEY-----',
    GOOGLE_SEARCH_CONSOLE_PROPERTY: 'https://www.neargrowads.com/',
  };
  const fetcher: typeof fetch = async () => {
    fetchCount += 1;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return new Response(JSON.stringify({ rows: [{ clicks: 1, impressions: 2, ctr: 0.5, position: 1 }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const options = { env, fetcher, tokenProvider: async () => 'mock-access-token' };
  const [first, second] = await Promise.all([
    getGoogleSeoAnalyticsSnapshot(ranges, options),
    getGoogleSeoAnalyticsSnapshot(ranges, options),
  ]);
  assert.equal(fetchCount, 10);
  assert.equal(first, second);
  await getGoogleSeoAnalyticsSnapshot(ranges, options);
  assert.equal(fetchCount, 10);
});

test('SEO analytics endpoints reject non-owner access before returning status or requesting Google data', async () => {
  let reportCalls = 0;
  let indexingCalls = 0;
  let queryPageCalls = 0;
  const handlers = createGoogleSeoAnalyticsHandlers({
    requireOwner: (_request, response) => {
      response.status(403).json({ message: 'forbidden' });
      return false;
    },
    getSnapshot: async () => {
      reportCalls += 1;
      throw new Error('Should not be called for a non-owner.');
    },
    getIndexingSnapshot: async () => {
      indexingCalls += 1;
      throw new Error('Should not be called for a non-owner.');
    },
    getQueryPageReport: async () => {
      queryPageCalls += 1;
      throw new Error('Should not be called for a non-owner.');
    },
  });
  const request = { query: { range: '28d' }, body: { range: '28d' } } as unknown as Request;
  const statusResponse = mockResponse();
  handlers.status(request, statusResponse.response);
  const reportResponse = mockResponse();
  await handlers.report(request, reportResponse.response);
  const indexingResponse = mockResponse();
  await handlers.indexing(request, indexingResponse.response);
  const queryPageResponse = mockResponse();
  await handlers.queryPages(request, queryPageResponse.response);
  assert.equal(statusResponse.result.statusCode, 403);
  assert.equal(reportResponse.result.statusCode, 403);
  assert.equal(indexingResponse.result.statusCode, 403);
  assert.equal(queryPageResponse.result.statusCode, 403);
  assert.equal(reportCalls, 0);
  assert.equal(indexingCalls, 0);
  assert.equal(queryPageCalls, 0);
});

test('catalogue URL Inspection endpoint accepts only owner-authorized fixed-size batches', async () => {
  let received: { inspectionScope?: string; inspectionOffset?: number } | undefined;
  const handlers = createGoogleSeoAnalyticsHandlers({
    requireOwner: () => true,
    getIndexingSnapshot: async (options) => {
      received = options;
      return { inspections: [] } as unknown as Awaited<ReturnType<typeof getGoogleSearchConsoleIndexingSnapshot>>;
    },
  });
  const validResponse = mockResponse();
  await handlers.indexing({ query: { scope: 'catalogue', offset: '25' } } as unknown as Request, validResponse.response);
  assert.ok(validResponse.result.body);
  assert.deepEqual(received, { inspectionScope: 'catalogue', inspectionOffset: 25 });

  const invalidResponse = mockResponse();
  await handlers.indexing({ query: { scope: 'catalogue', offset: '1' } } as unknown as Request, invalidResponse.response);
  assert.equal(invalidResponse.result.statusCode, 400);
});

test('opportunity suggestions use returned Search Console metrics and label wording heuristics', () => {
  const opportunities = analyzeSearchOpportunities([
    { keys: ['local SEO agency services', 'https://www.neargrowads.com/services/local-seo'], clicks: 4, impressions: 120, ctr: 0.02, position: 8 },
    { keys: ['how to improve local SEO', 'https://www.neargrowads.com/services/local-seo'], clicks: 5, impressions: 40, ctr: 0.125, position: 14 },
    { keys: ['near grow ads', 'https://www.neargrowads.com/'], clicks: 3, impressions: 25, ctr: 0.12, position: 1 },
  ], 0.08);

  const commercial = opportunities.find((row) => row.query === 'local SEO agency services');
  assert.ok(commercial);
  assert.ok(commercial.opportunities.some((item) => item.includes('High impressions')));
  assert.ok(commercial.opportunities.some((item) => item.includes('Commercial-intent candidate')));
  assert.ok(commercial.opportunities.some((item) => item.includes('position is between 4 and 20')));
  assert.ok(commercial.opportunities.some((item) => item.includes('Non-branded candidate')));
  assert.ok(!opportunities.some((row) => row.query === 'near grow ads' && row.opportunities.some((item) => item.includes('Non-branded candidate'))));
});
