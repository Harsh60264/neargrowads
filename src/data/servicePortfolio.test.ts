import assert from 'node:assert/strict';
import test from 'node:test';
import type { WebsiteService } from './websiteServices';
import {
  countPublishedServicesByCategory,
  filterWebsiteServices,
  orderedServiceCategories,
} from './servicePortfolio';

function service(overrides: Partial<WebsiteService>): WebsiteService {
  return {
    id: 'service-1',
    slug: 'workflow-automation',
    title: 'Workflow Automation',
    categoryId: 'ai-business-automation',
    badge: 'Business Systems',
    shortDescription: 'Automate repetitive business tasks.',
    icon: 'Bot',
    deliverables: ['Lead routing plan'],
    searchKeywords: ['workflow'],
    businessTypes: ['startups'],
    primaryCtaLabel: 'Request a quotation',
    primaryCtaLink: '/get-started',
    secondaryCtaLabel: '',
    secondaryCtaLink: '',
    backgroundImageUrl: '',
    backgroundEnabled: false,
    backgroundFit: 'cover',
    backgroundOpacity: 100,
    backgroundPositionX: 50,
    backgroundPositionY: 50,
    displayOrder: 0,
    status: 'published',
    ...overrides,
  };
}

test('service filters combine query, category, and business type', () => {
  const published = [
    service({}),
    service({
      id: 'service-2',
      slug: 'custom-software',
      title: 'Custom Software',
      categoryId: 'software-engineering-development',
      businessTypes: ['enterprise'],
      deliverables: ['API integration'],
    }),
  ];

  assert.deepEqual(filterWebsiteServices(published, {
    query: 'API',
    categoryId: 'software-engineering-development',
    businessType: 'enterprise',
  }).map((item) => item.slug), ['custom-software']);
  assert.deepEqual(filterWebsiteServices(published, {
    query: 'API',
    categoryId: 'ai-business-automation',
    businessType: 'enterprise',
  }), []);
  assert.deepEqual(filterWebsiteServices(published, {
    query: 'automation',
    categoryId: 'all',
    businessType: '',
  }).map((item) => item.slug), ['workflow-automation']);
});

test('published category counts exclude draft and archived services', () => {
  const counts = countPublishedServicesByCategory([
    service({}),
    service({ id: 'draft', status: 'draft' }),
    service({ id: 'archived', status: 'archived' }),
    service({ id: 'second', slug: 'chatbot', categoryId: 'ai-business-automation' }),
  ]);

  assert.equal(counts.get('ai-business-automation'), 2);
  assert.equal(counts.has('software-engineering-development'), false);
});

test('category ordering applies persisted order and excludes inactive categories', () => {
  const categories = orderedServiceCategories([
    { slug: 'ai-business-automation', title: 'AI & Business Automation', icon: 'Bot', displayOrder: 0, showInMegaMenu: true },
    { slug: 'software-engineering-development', title: 'Software Engineering & Development', icon: 'Code2', displayOrder: 1, showInMegaMenu: true, active: false },
  ]);

  assert.equal(categories[0].slug, 'ai-business-automation');
  assert.equal(categories.some((category) => category.slug === 'software-engineering-development'), false);
  assert.equal(categories.length, 6);
});
