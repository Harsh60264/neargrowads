import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { serviceCategoryId } from '../src/data/servicePortfolio.ts';
import { readLocalServicesPortfolioPreview } from './servicesPortfolioPreview.ts';

test('local service portfolio preview contains eight existing services and 51 unpublished proposals', async () => {
  const { services, categories } = await readLocalServicesPortfolioPreview();

  assert.equal(services.length, 59);
  assert.equal(services.filter((service) => service.status === 'published').length, 8);
  assert.equal(services.filter((service) => service.status === 'draft').length, 51);
  assert.equal(categories.length, 7);
  assert.equal(new Set(services.map((service) => service.slug)).size, 59);
  assert.equal(services.find((service) => service.slug === 'ai-chatbot-development')?.status, 'draft');
  assert.equal(services.find((service) => service.slug === 'ai-automation')?.status, 'published');
});

test('local service portfolio preview does not introduce excluded cloud, ML, or autonomous-agent offers', async () => {
  const { services } = await readLocalServicesPortfolioPreview();
  const excludedTerms = /\bcloud\b|\bmachine learning\b|\bML\b|autonomous AI agent/i;

  assert.ok(services.every((service) =>
    !excludedTerms.test(`${service.title} ${service.shortDescription}`),
  ));
});

test('local preview prioritizes commercial services and the approved Mega Menu sequence', async () => {
  const { services } = await readLocalServicesPortfolioPreview();

  assert.deepEqual(services.slice(0, 14).map((service) => service.slug), [
    'google-business-profile',
    'local-seo',
    'google-ads',
    'social-media-marketing',
    'seo-content-marketing',
    'meta-ads-performance-marketing',
    'brand-identity-creative-design',
    'website-development',
    'custom-software-development',
    'mobile-app-development',
    'ecommerce-development',
    'ai-chatbot-development',
    'ai-automation',
    'annual-maintenance-contracts',
  ]);

  const menuPriorities: Record<string, string[]> = {
    'digital-marketing-advertising': [
      'google-business-profile',
      'local-seo',
      'google-ads',
      'social-media-marketing',
      'seo-content-marketing',
      'meta-ads-performance-marketing',
      'brand-identity-creative-design',
      'marketing-consultation',
    ],
    'software-engineering-development': [
      'website-development',
      'custom-software-development',
      'mobile-app-development',
      'ecommerce-development',
      'crm-business-management-systems',
      'erp-development',
      'api-development-integration',
      'ui-ux-design',
    ],
    'ai-business-automation': ['ai-chatbot-development', 'ai-automation'],
    'cybersecurity-data-protection': [
      'website-security-assessment',
      'application-security',
      'api-security',
      'vulnerability-assessment',
      'security-monitoring',
      'data-protection-solutions',
      'cybersecurity-consulting',
      'identity-access-management',
    ],
    'managed-it-services-support': [
      'annual-maintenance-contracts',
      'website-maintenance',
      'application-support',
      'technical-support-services',
      'database-support',
      'managed-technology-services',
      'it-infrastructure-monitoring',
      'dedicated-development-teams',
    ],
    'business-consulting-digital-transformation': [
      'digital-transformation-consulting',
      'it-strategy-consulting',
      'business-process-consulting',
      'startup-technology-consulting',
      'business-intelligence-analytics',
      'technology-modernization',
      'market-research-intelligence',
      'customer-experience-consulting',
    ],
    'wildcard-advertising-network': [
      'wildcard-advertising',
      'hyperlocal-advertising',
      'brand-activation',
      'offline-campaign-management',
      'delivery-partner-network',
      'local-business-promotion',
      'advertising-distribution',
      'campaign-reporting',
    ],
  };

  for (const [categoryId, expectedSlugs] of Object.entries(menuPriorities)) {
    assert.deepEqual(
      services.filter((service) => service.categoryId === categoryId).slice(0, 8).map((service) => service.slug),
      expectedSlugs,
      `${categoryId} Mega Menu order`,
    );
  }

  assert.deepEqual(
    services.filter((service) => service.icon === 'BriefcaseBusiness').map((service) => service.slug),
    [],
  );
});

test('production migration display orders match the approved 59-service preview', async () => {
  const { services, categories } = await readLocalServicesPortfolioPreview();
  const migration = await readFile(new URL('../supabase/migrations/20261218153000_expand_website_service_portfolio.sql', import.meta.url), 'utf8');

  const categoryOrderBlock = migration.match(
    /category_service_orders\(category_id, slugs\) AS \(\s*([\s\S]*?)\n\),\s*category_service_ranks/,
  )?.[1];
  assert.ok(categoryOrderBlock, 'The migration must define persisted category service order.');

  const categoryOrders = new Map<string, string[]>();
  for (const match of categoryOrderBlock.matchAll(/\('([^']+)', ARRAY\[([\s\S]*?)\]::text\[\]\)/g)) {
    const categoryId = match[1];
    const slugList = match[2];
    assert.ok(categoryId && slugList);
    const slugs = [...slugList.matchAll(/'([^']+)'/g)].map((slug) => slug[1]);
    categoryOrders.set(categoryId, slugs);
  }
  assert.equal(categoryOrders.size, 7);
  assert.equal(new Set([...categoryOrders.values()].flat()).size, 59);

  const priorityBlock = migration.match(
    /priority_order\(slug, display_order\) AS \(\s*([\s\S]*?)\n\),\s*prepared AS/,
  )?.[1];
  assert.ok(priorityBlock, 'The migration must persist the approved card priorities.');
  const priorities = new Map<string, number>();
  for (const match of priorityBlock.matchAll(/\('([^']+)',\s*(\d+)\)/g)) {
    const slug = match[1];
    const order = match[2];
    assert.ok(slug && order);
    priorities.set(slug, Number(order));
  }

  const legacyBlock = migration.match(
    /WITH legacy_categories\([\s\S]*?display_order\) AS \(\s*VALUES([\s\S]*?)\)\s*UPDATE public\.website_services/,
  )?.[1];
  assert.ok(legacyBlock, 'The migration must explicitly order existing services.');
  const persistedOrders = new Map<string, number>();
  for (const match of legacyBlock.matchAll(/^\s*\('([^']+)',.*,\s*(\d+)\),?$/gm)) {
    const slug = match[1];
    const order = match[2];
    assert.ok(slug && order);
    persistedOrders.set(slug, Number(order));
  }
  assert.equal(persistedOrders.size, 8);

  const categoryRank = new Map(categories.map((category, index) => [category.slug, index]));
  const categoryServiceRanks = new Map(
    [...categoryOrders].flatMap(([categoryId, slugs]) =>
      slugs.map((slug, index) => [`${categoryId}:${slug}`, index] as const),
    ),
  );
  const draftsInCategoryOrder = services
    .filter((service) => service.status === 'draft')
    .sort((left, right) => {
      const leftCategory = serviceCategoryId(left);
      const rightCategory = serviceCategoryId(right);
      return (categoryRank.get(leftCategory) ?? Number.MAX_SAFE_INTEGER) -
        (categoryRank.get(rightCategory) ?? Number.MAX_SAFE_INTEGER) ||
        (categoryServiceRanks.get(`${leftCategory}:${left.slug}`) ?? Number.MAX_SAFE_INTEGER) -
        (categoryServiceRanks.get(`${rightCategory}:${right.slug}`) ?? Number.MAX_SAFE_INTEGER);
    });

  let priorityCount = 0;
  for (const [index, service] of draftsInCategoryOrder.entries()) {
    const priority = priorities.get(service.slug);
    if (priority !== undefined) {
      persistedOrders.set(service.slug, priority);
      priorityCount += 1;
    } else {
      persistedOrders.set(service.slug, 14 + index + 1 - priorityCount);
    }
  }

  assert.equal(priorities.size, 7);
  assert.equal(persistedOrders.size, 59);
  const persistedSequence = [...persistedOrders]
    .sort((left, right) => left[1] - right[1])
    .map(([slug]) => slug);
  assert.equal(new Set(persistedOrders.values()).size, 59);
  assert.deepEqual(persistedSequence, services.map((service) => service.slug));
});
