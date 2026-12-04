import assert from 'node:assert/strict';
import test from 'node:test';
import type { BlogPost } from '../../data/blogData';
import { buildBlogArticleHeadings, displayBlogSectionHeading, excludeFaqsAlreadyInArticle, resolveRelatedServiceSlug, selectRelatedBlogPosts } from './blogPostPresentation';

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

test('builds stable article heading anchors for sections and CMS rich-text headings', () => {
  const headings = buildBlogArticleHeadings([
    {
      heading: '1. Getting started',
      paragraphs: ['## First steps', '<h3>Helpful <em>details</em></h3><p>Body</p>', '<h2></h2><h3>Heading after empty</h3>'],
    },
    {
      heading: 'Getting started',
      paragraphs: [],
    },
  ]);

  assert.deepEqual(headings.map(({ id, title, level }) => ({ id, title, level })), [
    { id: 'article-section-getting-started', title: 'Getting started', level: 2 },
    { id: 'article-section-first-steps', title: 'First steps', level: 2 },
    { id: 'article-section-helpful-details', title: 'Helpful details', level: 3 },
    { id: 'article-section-heading-after-empty', title: 'Heading after empty', level: 3 },
    { id: 'article-section-getting-started-2', title: 'Getting started', level: 2 },
  ]);
  assert.equal(headings[1].paragraphIndex, 0);
  assert.equal(headings[2].paragraphHeadingIndex, 0);
  assert.equal(headings[3].paragraphHeadingIndex, 1);
});

test('does not repeat FAQs already present in the main article body', () => {
  const sections = [{
    heading: 'Common questions',
    paragraphs: ['<p>Is local search useful for a small business?</p>'],
  }];
  const faqs = [
    { question: 'Is local search useful for a small business?', answer: 'Yes.' },
    { question: 'How often should a profile be checked?', answer: 'Review it regularly.' },
    { question: 'プロフィールはどう確認しますか？', answer: '定期的に確認してください。' },
  ];

  assert.deepEqual(excludeFaqsAlreadyInArticle(faqs, sections), [faqs[1], faqs[2]]);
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

test('resolves contextual service links for published articles without overriding an explicit CMS relation', () => {
  assert.equal(resolveRelatedServiceSlug(article({
    slug: 'google-business-profile-optimization-for-local-growth',
    relatedServiceSlug: '',
  })), 'google-business-profile');
  assert.equal(resolveRelatedServiceSlug(article({
    slug: 'mobile-website-conversion-mistakes',
    relatedServiceSlug: '',
  })), 'website-development');
  assert.equal(resolveRelatedServiceSlug(article({
    slug: 'google-business-profile-optimization-for-local-growth',
    relatedServiceSlug: 'marketing-consultation',
  })), 'marketing-consultation');
  assert.equal(resolveRelatedServiceSlug(article({
    slug: 'who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen',
    relatedServiceSlug: 'google-business-profile',
  })), '');
  assert.equal(resolveRelatedServiceSlug(article({
    slug: 'local-seo-vs-google-ads-guide',
    relatedServiceSlug: '',
  })), 'google-ads');
  assert.equal(resolveRelatedServiceSlug(article({
    slug: 'how-to-run-google-meta-ads-guide',
    relatedServiceSlug: '',
  })), 'google-ads');
});
