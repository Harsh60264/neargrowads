import assert from 'node:assert/strict';
import test from 'node:test';
import { buildBlogBreadcrumbStructuredData } from './blogBreadcrumbStructuredData';

test('builds a canonical home-to-blog-to-article breadcrumb', () => {
  const origin = 'https://www.neargrowads.com';
  const canonicalUrl = `${origin}/blog/google-business-profile-optimization-guide`;

  assert.deepEqual(buildBlogBreadcrumbStructuredData(
    origin,
    canonicalUrl,
    'Google Business Profile Optimization Guide',
  ), {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    '@id': `${canonicalUrl}#breadcrumb`,
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: `${origin}/blog` },
      { '@type': 'ListItem', position: 3, name: 'Google Business Profile Optimization Guide', item: canonicalUrl },
    ],
  });
});
