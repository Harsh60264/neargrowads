import assert from 'node:assert/strict';
import test from 'node:test';
import type { BlogPost } from '../../data/blogData';
import { displayBlogSectionHeading, selectRelatedBlogPosts } from './blogPostPresentation';

function article(overrides: Partial<BlogPost> = {}): BlogPost {
  return {
    slug: 'current-article',
    title: 'Local SEO for Growing Businesses',
    excerpt: 'A practical guide to local search visibility.',
    category: 'Search Marketing',
    readTime: '5 min read',
    publishedDate: 'January 1, 2026',
    author: { name: 'NearGrow Ads', role: 'Growth Team' },
    contentSections: [],
    relatedServiceSlug: '',
    metaDescription: '',
    ...overrides,
  };
}

test('removes only leading numeric section markers for table-of-contents labels', () => {
  assert.equal(displayBlogSectionHeading('2. How local search works'), 'How local search works');
  assert.equal(displayBlogSectionHeading('3.1) What changed'), 'What changed');
  assert.equal(displayBlogSectionHeading('2026 search trends'), '2026 search trends');
});

test('ranks related published posts, excludes the current and drafts, and honors the limit', () => {
  const current = article();
  const sameCategory = article({ slug: 'same-category', title: 'A different guide', excerpt: 'A separate topic.' });
  const relevant = article({
    slug: 'shared-keywords',
    title: 'Local search visibility tips',
    excerpt: 'Improve visibility for local business searches.',
    category: 'Other',
  });
  const draft = article({ slug: 'draft', status: 'draft', category: current.category });
  const unrelated = article({
    slug: 'unrelated',
    title: 'An unrelated subject',
    excerpt: 'Nothing in common.',
    category: 'Other',
  });

  assert.deepEqual(selectRelatedBlogPosts(current, [current, relevant, sameCategory, draft, unrelated], 2), [sameCategory, relevant]);
});

test('hides an empty related list when no published content is relevant', () => {
  const current = article();
  const unrelated = article({
    slug: 'unrelated',
    title: 'An unrelated subject',
    excerpt: 'Nothing in common.',
    category: 'Other',
  });

  assert.deepEqual(selectRelatedBlogPosts(current, [current, unrelated]), []);
});
