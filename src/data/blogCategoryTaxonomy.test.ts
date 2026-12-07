import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyBlogCategoryAssignments,
  buildFinalBlogCategoryList,
  buildBlogCategoryMigrationPlan,
  EXISTING_BLOG_CATEGORY_MAPPINGS,
  RECOMMENDED_BLOG_CATEGORIES,
  type CurrentBlogCategoryArticle,
} from './blogCategoryTaxonomy';
import { BLOG_CATEGORIES } from './blogCategories';

const CURRENT_PRODUCTION_CATEGORIES = [
  ...BLOG_CATEGORIES.filter(({ slug }) => [
    'business-growth',
    'case-studies',
    'digital-marketing',
    'healthcare-marketing',
    'hotels-hospitality-marketing',
    'local-seo',
    'neargrow-ads-updates',
    'real-estate-marketing',
    'restaurant-marketing',
  ].includes(slug)),
  { name: 'Google Ads', slug: 'google-ads', description: 'Paid search strategy, campaign optimization and advertising insights.' },
  { name: 'Google Business Profile', slug: 'google-business-profile', description: 'Tips, optimization guides, suspension recovery, verification and ranking strategies.' },
  { name: 'Social Media Marketing', slug: 'social-media-marketing', description: 'Social content, campaigns and audience growth strategies.' },
];

function articleForMapping(index: number): CurrentBlogCategoryArticle {
  const mapping = EXISTING_BLOG_CATEGORY_MAPPINGS[index];
  const path = mapping.articleUrl ? new URL(mapping.articleUrl).pathname : `/blog/cms-resolved-${index}`;
  const slug = path.split('/').filter(Boolean).at(-1) || '';
  return {
    id: `cms-article-${index}`,
    slug,
    title: mapping.title,
    category: mapping.currentCategory,
    status: 'published',
  };
}

test('plans all seven assignments by CMS slug or unique title and provides exact rollback values', () => {
  const currentCategory = RECOMMENDED_BLOG_CATEGORIES[0];
  const plan = buildBlogCategoryMigrationPlan({
    categories: [currentCategory],
    articles: EXISTING_BLOG_CATEGORY_MAPPINGS.map((_, index) => articleForMapping(index)),
  });

  assert.equal(plan.conflictFree, true);
  assert.equal(plan.categoriesToReuse.length, 1);
  assert.equal(plan.categoriesToCreate.length, 11);
  assert.equal(plan.categoryUpdates.length, 0);
  assert.equal(plan.rollbackCategoryUpdates.length, 0);
  assert.equal(plan.assignments.length, 7);
  assert.equal(plan.rollbackAssignments.length, 7);
  assert.deepEqual(
    plan.assignments.map(({ before, after }) => [before, after]),
    EXISTING_BLOG_CATEGORY_MAPPINGS.map((mapping) => [mapping.currentCategory, mapping.recommendedCategory]),
  );
  assert.deepEqual(
    plan.rollbackAssignments.map(({ before, after }) => [before, after]),
    plan.assignments.map(({ after, before }) => [after, before]),
  );
  assert.equal(plan.assignments[4].slug, 'cms-resolved-4');
  assert.equal(plan.assignments[5].slug, 'cms-resolved-5');
});

test('reuses the three direct-match legacy categories and preserves other legacy entries', () => {
  const plan = buildBlogCategoryMigrationPlan({
    categories: CURRENT_PRODUCTION_CATEGORIES,
    articles: EXISTING_BLOG_CATEGORY_MAPPINGS.map((_, index) => articleForMapping(index)),
  });

  assert.equal(plan.conflictFree, true);
  assert.equal(plan.categoriesToReuse.length, 3);
  assert.equal(plan.categoryRenames.length, 3);
  assert.equal(plan.categoriesToCreate.length, 9);
  assert.equal(plan.categoriesPreserved.length, 9);
  assert.equal(plan.assignments.length, 7);
  assert.deepEqual(
    plan.categoryRenames.map(({ before, after }) => [before.name, after.name]).sort(),
    [
      ['Google Ads', 'Google Ads & PPC Advertising'],
      ['Google Business Profile', 'Google Business Profile & Local SEO'],
      ['Social Media Marketing', 'Meta Ads & Social Media Marketing'],
    ].sort(),
  );
  assert.deepEqual(
    plan.rollbackCategoryUpdates.map(({ slug }) => slug).sort(),
    [
      'google-ads-ppc-advertising',
      'google-business-profile-local-seo',
      'meta-ads-social-media-marketing',
    ].sort(),
  );
});

test('builds the final 21-category set and changes only approved article category fields', () => {
  const articles = EXISTING_BLOG_CATEGORY_MAPPINGS.map((_, index) => ({
    ...articleForMapping(index),
    content: `original article body ${index}`,
    publishedDate: `published-${index}`,
    updatedAt: `updated-${index}`,
    metaTitle: `original metadata ${index}`,
  }));
  const plan = buildBlogCategoryMigrationPlan({ categories: CURRENT_PRODUCTION_CATEGORIES, articles });
  const finalCategories = buildFinalBlogCategoryList(CURRENT_PRODUCTION_CATEGORIES, plan);
  const updatedArticles = applyBlogCategoryAssignments(articles, plan.assignments);

  assert.ok(finalCategories);
  assert.equal(finalCategories.length, 21);
  assert.deepEqual(finalCategories.map(({ displayOrder }) => displayOrder), Array.from({ length: 21 }, (_, index) => index + 1));
  assert.ok(RECOMMENDED_BLOG_CATEGORIES.every((recommended) =>
    finalCategories.some((category) => category.name === recommended.name && category.slug === recommended.slug),
  ));
  assert.ok(plan.categoriesPreserved.every((existing) =>
    finalCategories.some((category) => category.name === existing.name && category.slug === existing.slug),
  ));
  assert.ok(updatedArticles);
  assert.deepEqual(
    updatedArticles.map((article, index) => ({ ...article, category: articles[index].category })),
    articles,
  );
  assert.deepEqual(updatedArticles.map(({ category }) => category), plan.assignments.map(({ after }) => after));
  assert.ok(plan.assignments.every(({ slug }) => articles.some((article) => article.slug === slug)));
});

test('rejects category assignments when an article identity, status, or category is stale', () => {
  const article = articleForMapping(0);
  const assignment = {
    articleId: article.id,
    slug: article.slug,
    title: article.title,
    before: article.category,
    after: RECOMMENDED_BLOG_CATEGORIES[2].name,
  };
  assert.equal(applyBlogCategoryAssignments([{ ...article, category: 'Changed category' }], [assignment]), undefined);
  assert.equal(applyBlogCategoryAssignments([{ ...article, title: 'Changed title' }], [assignment]), undefined);
  assert.equal(applyBlogCategoryAssignments([{ ...article, status: 'draft' }], [assignment]), undefined);
  assert.equal(applyBlogCategoryAssignments([article, { ...article }], [assignment]), undefined);
});

test('uses a verified canonical slug when the live title differs and records a warning', () => {
  const articles = EXISTING_BLOG_CATEGORY_MAPPINGS.map((_, index) => articleForMapping(index));
  articles[6] = {
    ...articles[6],
    title: 'Pragmatic AI Automation for Small Businesses: What Actually Works Today',
  };
  const plan = buildBlogCategoryMigrationPlan({
    categories: [],
    articles,
    mappings: [EXISTING_BLOG_CATEGORY_MAPPINGS[6]],
  });

  assert.equal(plan.conflictFree, true);
  assert.equal(plan.assignments[0].articleId, articles[6].id);
  assert.equal(plan.assignments[0].title, articles[6].title);
  assert.equal(plan.titleWarnings.length, 1);
});

test('blocks a plan when a CMS article does not match the published source mapping', () => {
  const article = articleForMapping(0);
  const plan = buildBlogCategoryMigrationPlan({
    categories: [],
    articles: [{ ...article, category: 'Unexpected category' }],
    mappings: [EXISTING_BLOG_CATEGORY_MAPPINGS[0]],
  });

  assert.equal(plan.conflictFree, false);
  assert.equal(plan.assignments.length, 0);
  assert.equal(plan.articleConflicts.length, 1);
});

test('blocks ambiguous title matches for mappings without a supplied URL', () => {
  const index = EXISTING_BLOG_CATEGORY_MAPPINGS.findIndex((mapping) => !mapping.articleUrl);
  const article = articleForMapping(index);
  const plan = buildBlogCategoryMigrationPlan({
    categories: [],
    articles: [article, { ...article, id: 'duplicate-cms-article' }],
    mappings: [EXISTING_BLOG_CATEGORY_MAPPINGS[index]],
  });

  assert.equal(plan.conflictFree, false);
  assert.equal(plan.assignments.length, 0);
  assert.match(plan.articleConflicts[0], /found 2/);
});

test('records category metadata changes with a reversible before-and-after plan', () => {
  const recommended = RECOMMENDED_BLOG_CATEGORIES[0];
  const plan = buildBlogCategoryMigrationPlan({
    categories: [{
      name: recommended.name,
      slug: recommended.slug,
      description: 'Existing description',
      displayOrder: 20,
    }],
    articles: [],
    mappings: [],
  });

  assert.equal(plan.categoryUpdates.length, 1);
  assert.equal(plan.categoryUpdates[0].before.description, 'Existing description');
  assert.equal(plan.categoryUpdates[0].after.description, recommended.description);
  assert.deepEqual(plan.rollbackCategoryUpdates[0], {
    slug: recommended.slug,
    before: plan.categoryUpdates[0].after,
    after: plan.categoryUpdates[0].before,
  });
});
