import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getPublicSeoMetadata,
  normalizePublicSeoPath,
  PUBLIC_SEO_METADATA,
} from './publicSeoMetadata';

test('contains only complete proposed metadata for all 161 mapped paths', () => {
  assert.equal(Object.keys(PUBLIC_SEO_METADATA).length, 161);
  for (const [pathname, metadata] of Object.entries(PUBLIC_SEO_METADATA)) {
    assert.ok(pathname.startsWith('/'));
    assert.deepEqual(Object.keys(metadata).sort(), ['description', 'title']);
    assert.ok(metadata.title.trim());
    assert.ok(metadata.description.trim());
  }
});

test('normalizes query strings and trailing slashes without changing route keys', () => {
  assert.equal(normalizePublicSeoPath('/services/local-seo/?utm_source=test'), '/services/local-seo');
  assert.equal(normalizePublicSeoPath('/?utm_source=test'), '/');
  assert.equal(getPublicSeoMetadata('/services/?utm_source=test')?.title, PUBLIC_SEO_METADATA['/services'].title);
});

test('includes policy metadata while leaving indexing policy outside the map', () => {
  assert.ok(getPublicSeoMetadata('/privacy-policy'));
  assert.ok(getPublicSeoMetadata('/terms-and-conditions'));
  assert.equal('noindex' in PUBLIC_SEO_METADATA['/privacy-policy'], false);
  assert.equal('noindex' in PUBLIC_SEO_METADATA['/terms-and-conditions'], false);
});
