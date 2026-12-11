import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mapSearchConsoleInspection,
  normalizeSearchConsoleUrl,
  parseSearchConsoleIndexingCsv,
  parseSearchConsolePerformanceCsv,
} from './seoIndexingRecoveryModel';

test('normalizes only NearGrow-owned canonical URL variants', () => {
  assert.equal(normalizeSearchConsoleUrl('http://neargrowads.com/blog/a/?utm_source=gsc'), 'https://www.neargrowads.com/blog/a');
  assert.equal(normalizeSearchConsoleUrl('/services/local-seo/'), 'https://www.neargrowads.com/services/local-seo');
  assert.equal(normalizeSearchConsoleUrl('https://example.com/blog/a'), undefined);
  assert.equal(normalizeSearchConsoleUrl('javascript:alert(1)'), undefined);
});

test('classifies Google indexing states and flags a different selected canonical', () => {
  const parsed = parseSearchConsoleIndexingCsv([
    'URL,Indexing status,Reason,User-declared canonical,Google-selected canonical,Last crawled',
    'https://www.neargrowads.com/a,Indexed,URL is on Google,https://www.neargrowads.com/a,https://www.neargrowads.com/a,2026-12-01',
    'https://www.neargrowads.com/b,Not indexed,Crawled - currently not indexed,https://www.neargrowads.com/b,https://www.neargrowads.com/b,2026-12-01',
    'https://www.neargrowads.com/c,Not indexed,Discovered - currently not indexed,https://www.neargrowads.com/c,https://www.neargrowads.com/c,',
    'https://www.neargrowads.com/d,Not indexed,Duplicate; Google chose different canonical,https://www.neargrowads.com/d,https://www.neargrowads.com/a,2026-12-01',
    'https://www.neargrowads.com/e,Not indexed,Alternate page with proper canonical tag,https://www.neargrowads.com/a,https://www.neargrowads.com/a,2026-12-01',
    'https://www.neargrowads.com/f,Not indexed,Excluded by noindex tag,https://www.neargrowads.com/f,https://www.neargrowads.com/f,2026-12-01',
    'https://www.neargrowads.com/g,Not indexed,Soft 404,https://www.neargrowads.com/g,https://www.neargrowads.com/g,2026-12-01',
  ].join('\n'), new Set(['https://www.neargrowads.com/f']));

  assert.equal(parsed.rowCount, 7);
  assert.equal(parsed.records.get('https://www.neargrowads.com/a')?.status, 'Indexed');
  assert.equal(parsed.records.get('https://www.neargrowads.com/b')?.status, 'Crawled, currently not indexed');
  assert.equal(parsed.records.get('https://www.neargrowads.com/c')?.status, 'Discovered, currently not indexed');
  assert.equal(parsed.records.get('https://www.neargrowads.com/d')?.status, 'Duplicate, Google chose different canonical');
  assert.equal(parsed.records.get('https://www.neargrowads.com/e')?.status, 'Alternate page with canonical');
  assert.equal(parsed.records.get('https://www.neargrowads.com/f')?.status, 'Excluded intentionally');
  assert.equal(parsed.records.get('https://www.neargrowads.com/g')?.status, 'Other Google indexing reason');
});

test('rejects aggregate indexing reports without page-level URLs or status columns', () => {
  assert.throws(() => parseSearchConsoleIndexingCsv('Page indexing,Pages\nNot indexed,20'), /must contain a URL/);
  assert.throws(() => parseSearchConsoleIndexingCsv('URL,Last crawled\nhttps:\/\/www.neargrowads.com\/a,2026-12-01'), /cannot verify status/);
});

test('maps official URL Inspection results and preserves failures as unverified', () => {
  const alternate = mapSearchConsoleInspection({
    url: 'https://www.neargrowads.com/alternate',
    indexingState: 'INDEXING_ALLOWED',
    coverageState: 'Alternate page with proper canonical tag',
    robotsTxtState: 'ALLOWED',
    pageFetchState: 'SUCCESSFUL',
    googleCanonical: 'https://www.neargrowads.com/canonical',
    userCanonical: 'https://www.neargrowads.com/canonical',
    lastCrawlTime: '2026-12-01T10:00:00Z',
    sitemaps: [],
  }, false);
  assert.equal(alternate.status, 'Alternate page with canonical');
  assert.equal(alternate.lastCrawl, '2026-12-01T10:00:00Z');

  const failed = mapSearchConsoleInspection({
    url: 'https://www.neargrowads.com/failed',
    indexingState: null,
    coverageState: null,
    robotsTxtState: null,
    pageFetchState: null,
    googleCanonical: null,
    userCanonical: null,
    lastCrawlTime: null,
    sitemaps: [],
    error: 'Inspection failed.',
  }, false);
  assert.equal(failed.status, 'Unverified');
  assert.match(failed.reason, /Inspection unavailable/);
});

test('imports Search Console page performance and normalizes CTR and canonical URLs', () => {
  const parsed = parseSearchConsolePerformanceCsv([
    'Top pages,Clicks,Impressions,CTR,Position',
    'https://neargrowads.com/services/local-seo/,12,240,5%,4.5',
    'https://www.neargrowads.com/services/local-seo,3,60,0.05,5.5',
    'https://other.example/page,2,20,10%,7',
  ].join('\n'));

  assert.equal(parsed.rowCount, 2);
  assert.equal(parsed.records.size, 1);
  assert.deepEqual(parsed.records.get('https://www.neargrowads.com/services/local-seo'), {
    url: 'https://www.neargrowads.com/services/local-seo',
    clicks: 15,
    impressions: 300,
    ctr: 5,
    position: 4.7,
  });
  assert.deepEqual(parsed.unmatchedUrls, ['https://other.example/page']);
});
