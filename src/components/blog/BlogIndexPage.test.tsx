import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BLOG_CATEGORIES } from '../../data/blogCategories';
import type { BlogPost } from '../../data/blogData';
import { BlogIndexPage } from './BlogIndexPage';

function article(
  slug: string,
  category: string,
  status: BlogPost['status'] = 'published',
): BlogPost {
  return {
    slug,
    title: `Article ${slug}`,
    excerpt: `Useful information about ${category}.`,
    category,
    readTime: '3 min read',
    publishedDate: '2026-12-01',
    author: { name: 'Author', role: 'Editor' },
    contentSections: [],
    relatedServiceSlug: '',
    metaDescription: '',
    status,
  };
}

test('public filters show only categories with published articles and All Insights includes every published article', () => {
  const posts = [
    article('business-profile-one', 'Google Business Profile & Local SEO'),
    article('business-profile-two', 'Google Business Profile & Local SEO'),
    article('business-profile-three', 'Google Business Profile & Local SEO'),
    article('google-ads', 'Google Ads & PPC Advertising'),
    article('draft', 'Draft-only category', 'draft'),
  ];
  const markup = renderToStaticMarkup(createElement(BlogIndexPage, {
    onNavigate: () => undefined,
    posts,
    categories: BLOG_CATEGORIES,
    theme: 'dark',
  }));

  assert.match(markup, /All Insights<span[^>]*>4<\/span>/);
  assert.match(markup, /Google Business Profile &amp; Local SEO<span[^>]*>3<\/span>/);
  assert.match(markup, /Google Ads &amp; PPC Advertising<span[^>]*>1<\/span>/);
  assert.doesNotMatch(markup, /Unused category/);
  assert.doesNotMatch(markup, /Draft-only category/);
  for (const post of posts.filter((item) => item.status === 'published')) {
    assert.ok(markup.includes(post.title), `${post.title} should be visible under All Insights`);
  }
});

test('the normal global empty state remains when no public articles exist', () => {
  const markup = renderToStaticMarkup(createElement(BlogIndexPage, {
    onNavigate: () => undefined,
    posts: [article('draft', 'Draft-only category', 'draft')],
    categories: BLOG_CATEGORIES,
    theme: 'light',
  }));

  assert.match(markup, /All Insights<span[^>]*>0<\/span>/);
  assert.match(markup, /More articles are on the way\./);
  assert.doesNotMatch(markup, /Draft-only category/);
});
