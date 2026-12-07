import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOG_CATEGORIES, sortBlogCategories } from './blogCategories';
import { EXISTING_BLOG_CATEGORY_MAPPINGS, RECOMMENDED_BLOG_CATEGORIES } from './blogCategoryTaxonomy';

test('recommended taxonomy has 12 unique CMS slugs and covers all 111 planned topics', () => {
  assert.equal(RECOMMENDED_BLOG_CATEGORIES.length, 12);
  assert.equal(new Set(RECOMMENDED_BLOG_CATEGORIES.map((category) => category.slug)).size, 12);
  assert.equal(RECOMMENDED_BLOG_CATEGORIES.reduce((total, category) => total + category.plannedTopicCount, 0), 111);
  assert.deepEqual(
    RECOMMENDED_BLOG_CATEGORIES.map(({ name, slug }) => [name, slug]),
    [
      ['Google Business Profile & Local SEO', 'google-business-profile-local-seo'],
      ['SEO & Content Marketing', 'seo-content-marketing'],
      ['Google Ads & PPC Advertising', 'google-ads-ppc-advertising'],
      ['Meta Ads & Social Media Marketing', 'meta-ads-social-media-marketing'],
      ['Website Design & Development', 'website-design-development'],
      ['Custom Software, Apps & ERP', 'custom-software-apps-erp'],
      ['AI Chatbots, Automation & Analytics', 'ai-chatbots-automation-analytics'],
      ['Cybersecurity & Data Protection', 'cybersecurity-data-protection'],
      ['Managed IT Services & Support', 'managed-it-services-support'],
      ['Business Consulting & Digital Transformation', 'business-consulting-digital-transformation'],
      ['Branding, Creative & Video Marketing', 'branding-creative-video-marketing'],
      ['WildCard Service & Local Advertising', 'wildcard-service-local-advertising'],
    ],
  );
});

test('source mapping contains seven assignments and leaves two article URLs for CMS resolution', () => {
  assert.equal(EXISTING_BLOG_CATEGORY_MAPPINGS.length, 7);
  assert.equal(EXISTING_BLOG_CATEGORY_MAPPINGS.filter((mapping) => !mapping.articleUrl).length, 2);
});

test('sorts category display order first and uses names for stable ties or legacy categories', () => {
  const categories = sortBlogCategories([
    { name: 'Zeta', slug: 'zeta', description: '', displayOrder: 2 },
    { name: 'Legacy', slug: 'legacy', description: '' },
    { name: 'Alpha', slug: 'alpha', description: '', displayOrder: 1 },
    { name: 'Beta', slug: 'beta', description: '', displayOrder: 2 },
  ]);
  assert.deepEqual(categories.map((category) => category.name), ['Alpha', 'Beta', 'Zeta', 'Legacy']);
});

test('default category data contains the approved taxonomy and retains historical categories', () => {
  assert.equal(BLOG_CATEGORIES.length, 21);
  assert.equal(new Set(BLOG_CATEGORIES.map(({ name }) => name.toLocaleLowerCase())).size, 21);
  assert.equal(new Set(BLOG_CATEGORIES.map(({ slug }) => slug)).size, 21);
  assert.ok(RECOMMENDED_BLOG_CATEGORIES.every(({ slug }) => BLOG_CATEGORIES.some((category) => category.slug === slug)));
  assert.ok(['Business Growth', 'Case Studies', 'Digital Marketing', 'Healthcare Marketing', 'Local SEO']
    .every((name) => BLOG_CATEGORIES.some((category) => category.name === name)));
});
