import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getPublicSeoMetadata,
  normalizePublicSeoPath,
  PRESERVED_PUBLIC_SEO_METADATA,
  PUBLIC_SEO_METADATA,
  resolvePublicSeoMetadataForPath,
} from './publicSeoMetadata';
import { TOOL_SEO_PAGES } from './toolSeo';

test('contains complete proposed metadata for the 159 in-scope mapped paths', () => {
  assert.equal(Object.keys(PUBLIC_SEO_METADATA).length, 159);
  for (const [pathname, metadata] of Object.entries(PUBLIC_SEO_METADATA)) {
    assert.ok(pathname.startsWith('/'));
    assert.deepEqual(Object.keys(metadata).sort(), ['description', 'title']);
    assert.ok(metadata.title.trim());
    assert.ok(metadata.description.trim());
  }
});

test('preserves the two screenshot articles at their existing live metadata', () => {
  assert.deepEqual(PRESERVED_PUBLIC_SEO_METADATA, {
    '/blog/how-to-run-google-meta-ads-guide': {
      title: 'Google Ads vs Meta Ads for Small Businesses',
      description: 'Should you reach people searching on Google or browsing Instagram and Facebook? Compare goals, budgets and ways to measure real enquiries.',
    },
    '/blog/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen': {
      title: 'Who Invented Advertising? A Brief History of Ads',
      description: 'Follow advertising from an ancient Egyptian notice to the first web banner and see how businesses have caught people’s attention over time.',
    },
  });
  assert.equal(Object.keys(PRESERVED_PUBLIC_SEO_METADATA).length, 2);
  assert.equal(
    getPublicSeoMetadata('/blog/google-ads-vs-meta-ads-how-small-businesses-can-choose'),
    undefined,
  );
});

test('normalizes query strings and trailing slashes without changing route keys', () => {
  assert.equal(normalizePublicSeoPath('/services/local-seo/?utm_source=test'), '/services/local-seo');
  assert.equal(normalizePublicSeoPath('/?utm_source=test'), '/');
  assert.equal(getPublicSeoMetadata('/services/?utm_source=test')?.title, PUBLIC_SEO_METADATA['/services'].title);
});

test('uses tool-specific metadata for every installed tool route and derives the listing count', () => {
  for (const page of TOOL_SEO_PAGES) {
    assert.deepEqual(getPublicSeoMetadata(`/tools/${page.slug}`), {
      title: page.title,
      description: page.description,
    });
  }

  const toolsPage = getPublicSeoMetadata('/tools');
  assert.ok(toolsPage);
  assert.match(toolsPage.title, new RegExp(String(TOOL_SEO_PAGES.length)));
  assert.match(toolsPage.description, new RegExp(`from ${TOOL_SEO_PAGES.length} free tools`));
});

test('resolves browser history routes from their own path, not stale metadata', () => {
  const catalogueMetadata = {
    pathname: '/catalogue',
    title: 'Cached catalogue title',
    description: 'Cached catalogue description',
  };

  assert.deepEqual(
    resolvePublicSeoMetadataForPath('/services', catalogueMetadata),
    {
      ...PUBLIC_SEO_METADATA['/services'],
      pathname: '/services',
    },
  );
  assert.deepEqual(
    resolvePublicSeoMetadataForPath('/catalogue', catalogueMetadata),
    catalogueMetadata,
  );
});

test('keeps distinct metadata for every current blog article on direct and history routes', () => {
  const blogPaths = [
    '/blog/instagram-marketing-tips-small-business-2027',
    '/blog/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen',
    '/blog/google-business-profile-optimization-for-local-growth',
    '/blog/google-business-profile-optimization-guide',
    '/blog/local-seo-vs-google-ads-guide',
    '/blog/mobile-website-conversion-mistakes',
    '/blog/practical-ai-automation-for-small-business',
    '/blog/how-to-run-google-meta-ads-guide',
  ];
  const resolved = blogPaths.map((pathname) => {
    const metadata = getPublicSeoMetadata(pathname);
    assert.ok(metadata, `Expected metadata for ${pathname}`);
    assert.deepEqual(
      resolvePublicSeoMetadataForPath(`${pathname}/?utm_source=review`, {
        pathname: '/blog',
        title: 'Stale blog-index title',
        description: 'Stale blog-index description',
      }),
      { ...metadata, pathname },
    );
    return metadata;
  });

  assert.equal(new Set(resolved.map(({ title }) => title)).size, blogPaths.length);
  assert.equal(new Set(resolved.map(({ description }) => description)).size, blogPaths.length);
});

test('includes policy metadata while leaving indexing policy outside the map', () => {
  assert.ok(getPublicSeoMetadata('/privacy-policy'));
  assert.ok(getPublicSeoMetadata('/terms-and-conditions'));
  assert.equal('noindex' in PUBLIC_SEO_METADATA['/privacy-policy'], false);
  assert.equal('noindex' in PUBLIC_SEO_METADATA['/terms-and-conditions'], false);
});
