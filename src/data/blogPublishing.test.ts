import assert from 'node:assert/strict';
import test from 'node:test';
import type { BlogPost } from './blogData';
import { BLOG_CATEGORIES } from './blogCategories';
import {
  ALL_BLOG_INSIGHTS_CATEGORY,
  buildPublicBlogCategoryFilterOptions,
  blogHasBeenUpdatedSincePublication,
  buildBlogCategoryFilterOptions,
  countPublishedBlogPostsByCategory,
  filterBlogPostsByCategory,
  preserveBlogPublicationDate,
  publicationDateInputValue,
  reconcileFeaturedBlogPosts,
  resolvePublicBlogCategory,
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

test('public category filters count published articles and omit empty, draft-only, and hidden-only categories', () => {
  const categories = [
    { name: 'Google Business Profile & Local SEO' },
    { name: 'Google Ads & PPC Advertising' },
    { name: 'Unused category' },
    { name: 'Draft-only category' },
    { name: 'Hidden-only category' },
  ];
  const options = buildPublicBlogCategoryFilterOptions(categories, [
    { category: 'Google Business Profile & Local SEO', status: 'published' },
    { category: 'Google Business Profile & Local SEO', status: 'published' },
    { category: 'Google Business Profile & Local SEO', status: 'published' },
    { category: 'Google Ads & PPC Advertising', status: 'published' },
    { category: 'Draft-only category', status: 'draft' },
    { category: 'Hidden-only category', status: 'hidden' },
  ]);

  assert.deepEqual(options, [
    { name: 'Google Business Profile & Local SEO', articleCount: 3 },
    { name: 'Google Ads & PPC Advertising', articleCount: 1 },
  ]);
});

test('public filters appear on first publish and disappear when the last article is unpublished or reassigned', () => {
  const categories = [{ name: 'Google Ads' }, { name: 'Website Design' }];
  const draft = { category: 'Google Ads', status: 'draft' };
  assert.deepEqual(buildPublicBlogCategoryFilterOptions(categories, [draft]), []);

  const published = { category: 'Google Ads', status: 'published' };
  assert.deepEqual(buildPublicBlogCategoryFilterOptions(categories, [published]), [
    { name: 'Google Ads', articleCount: 1 },
  ]);
  assert.deepEqual(buildPublicBlogCategoryFilterOptions(categories, [
    { ...published, category: 'Website Design' },
  ]), [
    { name: 'Website Design', articleCount: 1 },
  ]);
  assert.deepEqual(buildPublicBlogCategoryFilterOptions(categories, [draft]), []);
});

test('stale public category selections safely resolve to All Insights', () => {
  const options = buildPublicBlogCategoryFilterOptions(
    [{ name: 'Google Ads' }],
    [{ category: 'Google Ads', status: 'published' }],
  );
  assert.equal(resolvePublicBlogCategory('Google Ads', options), 'Google Ads');
  assert.equal(resolvePublicBlogCategory('Empty category', options), ALL_BLOG_INSIGHTS_CATEGORY);
  assert.equal(resolvePublicBlogCategory(ALL_BLOG_INSIGHTS_CATEGORY, options), ALL_BLOG_INSIGHTS_CATEGORY);
});

test('admin category counts retain all 21 CMS categories after the seven-article migration', () => {
  const publishedArticle = (category: string) => ({ category, status: 'published' as const });
  const posts = [
    ...Array.from({ length: 3 }, () => publishedArticle('Google Business Profile & Local SEO')),
    publishedArticle('Google Ads & PPC Advertising'),
    publishedArticle('Website Design & Development'),
    publishedArticle('AI Chatbots, Automation & Analytics'),
    publishedArticle('Branding, Creative & Video Marketing'),
  ];
  const counts = countPublishedBlogPostsByCategory(BLOG_CATEGORIES, posts);

  assert.equal(counts.length, 21);
  assert.deepEqual(
    counts.filter((category) => category.articleCount > 0).map(({ name, articleCount }) => [name, articleCount]),
    [
      ['Google Business Profile & Local SEO', 3],
      ['Google Ads & PPC Advertising', 1],
      ['Website Design & Development', 1],
      ['AI Chatbots, Automation & Analytics', 1],
      ['Branding, Creative & Video Marketing', 1],
    ],
  );
  assert.equal(counts.filter((category) => category.articleCount === 0).length, 16);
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
