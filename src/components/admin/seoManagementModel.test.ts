import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  analyzeSitemapPages,
  canAccessSeoManagement,
  CONFIGURED_SEO_REDIRECTS,
  getServiceSeoHealthScore,
  getRedirectConfigurationIssues,
  inspectAnalyticsCsv,
  parseCsvRows,
} from './seoManagementModel';

test('SEO redirect inventory stays aligned with Vercel redirect configuration', () => {
  const vercel = JSON.parse(readFileSync(new URL('../../../vercel.json', import.meta.url), 'utf8')) as {
    redirects: Array<{
      source: string;
      destination: string;
      statusCode: 301 | 308;
      has?: Array<{ type: string; value: string }>;
    }>;
  };
  const configured = vercel.redirects.map((redirect) => {
    const host = redirect.has?.find((condition) => condition.type === 'host')?.value.replaceAll('\\.', '.');
    return {
      source: redirect.source,
      destination: redirect.destination,
      statusCode: redirect.statusCode,
      ...(host ? { host } : {}),
    };
  });
  assert.deepEqual(CONFIGURED_SEO_REDIRECTS, configured);
  assert.deepEqual(getRedirectConfigurationIssues(CONFIGURED_SEO_REDIRECTS), []);
});

test('SEO Management access is restricted to the primary owner', () => {
  assert.equal(canAccessSeoManagement(true), true);
  assert.equal(canAccessSeoManagement(false), false);
  assert.equal(canAccessSeoManagement(undefined), false);
});

test('service SEO health exposes transparent weighted readiness criteria', () => {
  const healthy = getServiceSeoHealthScore({
    title: 'Security Monitoring',
    slug: 'security-monitoring',
    seoTitle: 'Security Monitoring Services | NearGrow Ads',
    seoDescription: 'Review agreed security alerts with clear business-hour coverage.',
    searchKeywords: ['security monitoring', 'alert monitoring'],
    faqs: [{ question: 'Is monitoring 24/7?', answer: 'Coverage is defined in the agreement.' }],
    relatedServices: ['application-security'],
    backgroundImageVariants: { light: { url: '/image.jpg', altText: 'Security monitoring illustration' } },
  });
  assert.equal(healthy.score, 100);
  assert.deepEqual(healthy.missing, []);

  const incomplete = getServiceSeoHealthScore({
    title: 'Unspecified Service',
    slug: 'unspecified-service',
  });
  assert.ok(incomplete.score < 100);
  assert.ok(incomplete.missing.includes('Meta description'));
  assert.ok(incomplete.missing.includes('Useful FAQs'));
});

test('SEO Management preserves light-theme styling and is attached to the admin route', () => {
  const styles = readFileSync(new URL('../../index.css', import.meta.url), 'utf8');
  const adminPage = readFileSync(new URL('./AdminPage.tsx', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
  assert.match(styles, /html\[data-theme='light'\] \.admin-portal \.admin-seo-management/);
  assert.match(adminPage, /canAccessSeoManagement\(session\.user\?\.isPrimaryOwner\)/);
  assert.match(app, /currentPath === '\/admin\/seo-management'/);
});

test('redirect safety checks reject external targets, loops, duplicate sources, and private routes', () => {
  assert.deepEqual(getRedirectConfigurationIssues([
    {
      source: '/',
      destination: 'https://www.neargrowads.com/',
      statusCode: 308,
      host: 'neargrowads.com',
    },
  ]), []);

  const issues = getRedirectConfigurationIssues([
    { source: '/old', destination: 'https://attacker.example/path', statusCode: 301 },
    { source: '/old', destination: '/old', statusCode: 301 },
    { source: '/admin/login', destination: '/', statusCode: 301 },
    { source: '/safe', destination: '/api/private', statusCode: 308 },
    { source: '/first', destination: '/middle', statusCode: 301 },
    { source: '/middle', destination: '/last', statusCode: 301 },
  ]);
  assert.equal(issues.length, 6);
  assert.ok(issues.some((issue) => issue.includes('canonical HTTPS origin')));
  assert.ok(issues.some((issue) => issue.includes('Duplicate redirect source')));
  assert.ok(issues.some((issue) => issue.includes('self-loop')));
  assert.ok(issues.some((issue) => issue.includes('private route')));
  assert.ok(issues.some((issue) => issue.includes('Redirect chain')));
});

test('CSV preview parser supports escaped quotes and embedded line breaks and rejects malformed fields', () => {
  assert.deepEqual(parseCsvRows('Page,Query\r\n"/blog/a","a ""quoted"" query"\r\n"/blog/b","line one\nline two"'), [
    ['Page', 'Query'],
    ['/blog/a', 'a "quoted" query'],
    ['/blog/b', 'line one\nline two'],
  ]);
  assert.throws(() => parseCsvRows('Name\n"unclosed'), /unclosed quoted field/);
});

test('known GA4 Pages and screens exports validate headers, numeric fields, and report preambles', () => {
  const rows = parseCsvRows([
    'Pages and screens: Page title and screen class',
    'Page title and screen class,Views,Active users,Event count,Key events',
    'Home,150,80,200,3',
  ].join('\n'));
  const report = inspectAnalyticsCsv('Pages_and_screens_Page_title_and_screen_class.csv', rows);
  assert.equal(report.kind, 'ga4-page-title');
  assert.equal(report.validation, 'validated');
  assert.equal(report.headerRowIndex, 1);
  assert.equal(report.dataRows.length, 1);
  assert.throws(() => inspectAnalyticsCsv('Pages_and_screens_Page_title_and_screen_class.csv', [
    ['Page title and screen class', 'Views'],
    ['Home', 'not-a-number'],
  ]), /invalid Views/);
});

test('known Google organic-search reports validate query/page dimensions and click metrics', () => {
  const landingPages = inspectAnalyticsCsv(
    'Google_organic_search_traffic_Landing_page_+_query_string.csv',
    parseCsvRows('Landing page + query string,Organic Google Search clicks,Organic Google Search impressions,Organic Google Search click through rate,Organic Google Search average position\n/services,10,200,5%,4.5'),
  );
  assert.equal(landingPages.kind, 'ga4-search-console-landing-pages');
  assert.equal(landingPages.validation, 'validated');

  const queries = inspectAnalyticsCsv(
    'Queries_Organic_Google_Search_query.csv',
    parseCsvRows('Organic Google Search query,Organic Google Search clicks,Organic Google Search impressions\nlocal SEO,3,40'),
  );
  assert.equal(queries.kind, 'ga4-search-console-queries');
  assert.equal(queries.dataRows[0][0], 'local SEO');
  assert.throws(() => inspectAnalyticsCsv(
    'Queries_Organic_Google_Search_query.csv',
    parseCsvRows('Organic Google Search query,Organic Google Search clicks\nlocal SEO,3'),
  ), /must include clicks and impressions/);
});

test('unrecognized CSV exports remain local previews and are not described as validated reports', () => {
  const report = inspectAnalyticsCsv('other-export.csv', parseCsvRows('Dimension,Value\nA,1'));
  assert.equal(report.validation, 'unrecognized');
  assert.equal(report.sourceLabel, 'Unrecognized CSV export');
});

test('sitemap audit distinguishes missing, duplicate and invalid metadata without treating sitemap inclusion as indexing', () => {
  const analysis = analyzeSitemapPages([
    {
      url: 'https://www.neargrowads.com/services',
      status: 200,
      title: 'Services',
      description: 'Our services',
      canonical: 'https://www.neargrowads.com/services',
      robots: 'index, follow',
    },
    {
      url: 'https://www.neargrowads.com/contact',
      status: 200,
      title: 'Services',
      description: '',
      canonical: 'https://neargrowads.com/contact',
      robots: 'noindex, nofollow',
    },
    {
      url: 'https://attacker.example/private',
      status: 200,
      title: '',
      description: '',
      canonical: '',
      robots: '',
    },
  ], 'https://www.neargrowads.com');

  assert.equal(analysis.indexableCount, 1);
  assert.equal(analysis.nonIndexableCount, 1);
  assert.deepEqual(analysis.invalidUrls, ['https://attacker.example/private']);
  assert.deepEqual(analysis.missingTitles, []);
  assert.deepEqual(analysis.missingDescriptions, ['https://www.neargrowads.com/contact']);
  assert.deepEqual(analysis.duplicateTitles, ['https://www.neargrowads.com/services', 'https://www.neargrowads.com/contact']);
  assert.deepEqual(analysis.invalidCanonicals, ['https://www.neargrowads.com/contact']);
});
