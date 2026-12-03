import assert from 'node:assert/strict';
import test from 'node:test';
import type { Request, Response } from 'express';
import {
  analyzeSearchOpportunities,
  createGoogleSeoAnalyticsHandlers,
  getGoogleSeoIntegrationStatus,
  getGoogleSeoAnalyticsSnapshot,
  getGoogleSearchConsoleIndexingSnapshot,
  readGoogleSeoConfig,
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
  assert.equal(isGoogleSeoAnalyticsOwnerAction('POST', '/seo-analytics/check-urls'), true);
  assert.equal(isGoogleSeoAnalyticsOwnerAction('POST', '/seo-analytics/report'), false);
  assert.equal(isGoogleSeoAnalyticsOwnerAction('GET', '/seo-analytics/unknown'), false);
});

test('read-only Search Console indexing sync maps sitemap and canonical inspection data without exposing credentials', async () => {
  const currentSitemapPaths = [
    '/',
    '/services',
    '/catalogue',
    '/work',
    '/about',
    '/blog',
    '/contact',
    '/get-started',
    '/partners/localdrop',
    '/services/google-business-profile',
    '/services/local-seo',
    '/services/google-ads',
    '/services/social-media-marketing',
    '/services/website-development',
    '/services/seo-content-marketing',
    '/services/ai-automation',
    '/services/marketing-consultation',
    '/blog/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen',
    '/blog/google-business-profile-optimization-for-local-growth',
    '/blog/google-business-profile-optimization-guide',
    '/blog/local-seo-vs-google-ads-guide',
    '/blog/mobile-website-conversion-mistakes',
    '/blog/practical-ai-automation-for-small-business',
    '/blog/how-to-run-google-meta-ads-guide',
    '/catalogue/google-maps-optimization-sprint',
    '/gmb-audit',
  ];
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

  const snapshot = await getGoogleSearchConsoleIndexingSnapshot({
    env,
    fetcher,
    tokenProvider: async () => 'mock-access-token',
    bypassCache: true,
  });

  assert.equal(snapshot.sitemapState, 'available');
  assert.equal(snapshot.sitemaps[0]?.path, 'https://www.neargrowads.com/sitemap.xml');
  assert.equal(snapshot.sitemaps[0]?.contents[0]?.indexed, 24);
  assert.equal(snapshot.inspections.length, inspectionRequests);
  assert.ok(currentSitemapPaths.every((path) =>
    snapshot.inspections.some((inspection) => inspection.url === `https://www.neargrowads.com${path}`),
  ));
  assert.ok(snapshot.inspections.some((inspection) => inspection.url.endsWith('/store')));
  assert.ok(snapshot.inspections.every((inspection) => inspection.indexingState === 'INDEXING_ALLOWED'));
  assert.equal(sitemapRequests, 1);
  assert.ok(inspectionRequests >= 10);
  assert.equal(JSON.stringify(snapshot).includes('test-only'), false);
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

  const snapshot = await getGoogleSearchConsoleIndexingSnapshot({
    env,
    fetcher,
    tokenProvider: async () => 'mock-access-token',
    bypassCache: true,
  });

  assert.equal(snapshot.sitemapState, 'unavailable');
  assert.equal(snapshot.sitemapError, 'Search Console denied read access. Verify the service-account property permission and API enablement.');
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
        const dimensionHeaders = [{ name: 'dateRange' }, ...dimensions.map((name) => ({ name }))];
        const makeRow = (rangeIndex: number, labels: string[], values: Record<string, number>) => ({
          dimensionValues: [`date_range_${rangeIndex}`, ...labels].map((value) => ({ value })),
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
            if (JSON.stringify(request.dimensionFilter).includes('whatsapp_click')) {
              return [makeRow(rangeIndex, ['whatsapp_click'], { eventCount: rangeIndex ? 3 : 6 })];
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

  assert.equal(report.analytics.status.state, 'connected');
  assert.equal(report.analytics.totals?.sessions, 100);
  assert.equal(report.analytics.previousTotals?.sessions, 80);
  assert.equal(report.analytics.organicSessions, 70);
  assert.equal(report.analytics.previousOrganicSessions, 50);
  assert.equal(report.analytics.ctaClickEvents, 6);
  assert.equal(report.analytics.previousCtaClickEvents, 3);
  assert.equal(report.analytics.generateLeadEvents, 2);
  assert.equal(report.analytics.organicGenerateLeadEvents, 2);
  const serialized = JSON.stringify(report);
  assert.ok(!serialized.includes('private@example.com'));
  assert.ok(!serialized.includes('redact-me'));
  assert.ok(!serialized.includes('mock-access-token'));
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
  });
  const request = { query: { range: '28d' } } as unknown as Request;
  const statusResponse = mockResponse();
  handlers.status(request, statusResponse.response);
  const reportResponse = mockResponse();
  await handlers.report(request, reportResponse.response);
  const indexingResponse = mockResponse();
  await handlers.indexing(request, indexingResponse.response);
  assert.equal(statusResponse.result.statusCode, 403);
  assert.equal(reportResponse.result.statusCode, 403);
  assert.equal(indexingResponse.result.statusCode, 403);
  assert.equal(reportCalls, 0);
  assert.equal(indexingCalls, 0);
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
