import assert from 'node:assert/strict';
import test from 'node:test';
import type { BlogPost } from './blogData';
import {
  blogHasBeenUpdatedSincePublication,
  buildBlogCategoryFilterOptions,
  countPublishedBlogPostsByCategory,
  filterBlogPostsByCategory,
  preserveBlogPublicationDate,
  publicationDateInputValue,
  reconcileFeaturedBlogPosts,
  selectFeaturedBlogPost,
  sortBlogPostsByPublicationDate,
} from './blogPublishing';

function article(
  slug: string,
  publishedDate: string,
  overrides: Partial<BlogPost> = {},
): BlogPost {
  return {
    slug,
    title: slug,
    excerpt: 'A practical article.',
    category: 'Growth',
    readTime: '3 min read',
    publishedDate,
    author: { name: 'Author', role: 'Editor' },
    contentSections: [],
    relatedServiceSlug: '',
    metaDescription: '',
    ...overrides,
  };
}

test('sorts by publication date rather than edit date with deterministic ties', () => {
  const posts = [
    article('z-same-day', '2026-10-02', { updatedAt: '2026-12-01T10:00:00.000Z' }),
    article('older', '2026-09-20'),
    article('a-same-day', '2026-10-02', { updatedAt: '2026-10-03T10:00:00.000Z' }),
  ];

  assert.deepEqual(sortBlogPostsByPublicationDate(posts).map((post) => post.slug), [
    'a-same-day',
    'z-same-day',
    'older',
  ]);
});

test('chooses a manual published feature and otherwise labels the newest post as fallback', () => {
  const newest = article('newest', '2026-12-03');
  const olderFeatured = article('older-featured', '2026-10-10', { isFeatured: true });
  const draft = article('draft', '2026-12-04', { status: 'draft', isFeatured: true });

  assert.deepEqual(selectFeaturedBlogPost([newest, olderFeatured, draft]), {
    post: olderFeatured,
    manuallyFeatured: true,
  });
  assert.deepEqual(selectFeaturedBlogPost([newest, draft]), {
    post: newest,
    manuallyFeatured: false,
  });
  assert.deepEqual(selectFeaturedBlogPost([draft]), {
    post: undefined,
    manuallyFeatured: false,
  });
});

test('switches and removes the single manual featured slot and clears it when unpublished', () => {
  const first = article('first', '2026-10-10', { isFeatured: true });
  const second = article('second', '2026-11-10');
  const third = article('third', '2026-12-10');

  const switched = reconcileFeaturedBlogPosts(
    [first, second, third],
    [first, { ...second, isFeatured: true }, third],
    second.slug,
  );
  assert.deepEqual(switched.filter((post) => post.isFeatured).map((post) => post.slug), ['second']);

  const removed = reconcileFeaturedBlogPosts(
    switched,
    switched.map((post) => post.slug === second.slug ? { ...post, isFeatured: false } : post),
    second.slug,
  );
  assert.equal(removed.some((post) => post.isFeatured), false);

  const unpublished = reconcileFeaturedBlogPosts(
    [first, second],
    [{ ...first, status: 'draft', isFeatured: false }, second],
    first.slug,
  );
  assert.equal(unpublished.some((post) => post.isFeatured), false);

  const deleted = reconcileFeaturedBlogPosts(
    switched,
    switched.filter((post) => post.slug !== second.slug),
    second.slug,
  );
  assert.equal(deleted.some((post) => post.isFeatured), false);
  assert.equal(selectFeaturedBlogPost(JSON.parse(JSON.stringify(switched)) as BlogPost[]).post?.slug, 'second');
});

test('filters category names without case or surrounding-space mismatches', () => {
  const posts = [
    article('one', '2026-10-10', { category: ' Google Maps ' }),
    article('two', '2026-10-09', { category: 'Marketing' }),
  ];

  assert.deepEqual(filterBlogPostsByCategory(posts, 'google maps').map((post) => post.slug), ['one']);
});

test('builds filters for empty CMS categories and counts matching articles case-insensitively', () => {
  const options = buildBlogCategoryFilterOptions(
    [{ name: 'Empty category' }, { name: 'Google Ads' }, { name: 'google ads' }],
    [
      { category: 'Google Ads' },
      { category: 'Legacy category' },
      { category: ' google ads ' },
    ],
  );
  assert.deepEqual(options, [
    { name: 'Empty category', articleCount: 0 },
    { name: 'Google Ads', articleCount: 2 },
    { name: 'Legacy category', articleCount: 1 },
  ]);
});

test('category counts include only published articles while retaining empty categories', () => {
  const counts = countPublishedBlogPostsByCategory(
    [{ name: 'Google Ads', slug: 'google-ads' }, { name: 'Unused', slug: 'unused' }],
    [
      { category: 'Google Ads', status: 'published' },
      { category: 'google ads', status: 'draft' },
      { category: 'Google Ads', status: 'published' },
    ],
  );
  assert.deepEqual(counts, [
    { name: 'Google Ads', slug: 'google-ads', articleCount: 2 },
    { name: 'Unused', slug: 'unused', articleCount: 0 },
  ]);
});

test('publication date edits use calendar dates and ordinary edits keep the stored publication date', () => {
  assert.equal(publicationDateInputValue('October 10, 2026'), '2026-10-10');
  assert.equal(publicationDateInputValue('2026-10-10T09:00:00.000Z'), '2026-10-10');
  assert.equal(publicationDateInputValue('not a date'), '');
  assert.equal(blogHasBeenUpdatedSincePublication('2026-10-10', '2026-10-11T09:00:00.000Z'), true);
  assert.equal(blogHasBeenUpdatedSincePublication('2026-10-10', '2026-10-10T09:00:00.000Z'), false);
  assert.equal(preserveBlogPublicationDate('October 10, 2026', undefined), 'October 10, 2026');
  assert.equal(preserveBlogPublicationDate('October 10, 2026', '2026-10-11'), '2026-10-11');
});
