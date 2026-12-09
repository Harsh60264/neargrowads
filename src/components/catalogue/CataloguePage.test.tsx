import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CataloguePage } from './CataloguePage';
import type { ServiceCatalogueCategory, ServicePackage } from '../../data/serviceCatalogue';

const category: ServiceCatalogueCategory = {
  id: 'category-a',
  name: 'Software Engineering',
  slug: 'software-engineering',
  description: '',
  displayOrder: 1,
  active: true,
  showInCatalogue: true,
};

const packageItem: ServicePackage = {
  id: 'package-a',
  slug: 'managed-technology-services-package',
  categoryId: category.id,
  packageCode: 'NGA-PKG-001',
  title: 'Managed Technology Services Package',
  category: category.name,
  packageKind: 'service',
  summary: 'Ongoing managed technology support for business systems.',
  description: 'A defined support package with clear deliverables.',
  priceInr: 1000,
  discountedPriceInr: null,
  billingType: 'monthly',
  imageUrl: '',
  deliverables: ['Technical support'],
  exclusions: [],
  clientRequirements: [],
  targetAudience: 'Growing businesses',
  deliveryTimeline: '',
  faqs: [],
  featured: false,
  catalogueBadge: null,
  quantitySupported: false,
  status: 'published',
};

const catalogueData = {
  packages: [packageItem],
  categories: [category],
  whatsappNumber: '919289810149',
};

test('catalogue publishes crawlable package links grouped by category', () => {
  const markup = renderToStaticMarkup(createElement(CataloguePage, {
    onNavigate: () => undefined,
    initialCatalogue: catalogueData,
  }));

  assert.match(markup, /Browse all published packages by category/);
  assert.match(markup, /aria-label="Software Engineering packages"/);
  assert.match(markup, /href="\/catalogue\/managed-technology-services-package"/);
});

test('package routes render one package-specific H1 without catalogue listing content', () => {
  const markup = renderToStaticMarkup(createElement(CataloguePage, {
    slug: packageItem.slug,
    canonicalPath: `/catalogue/${packageItem.slug}`,
    onNavigate: () => undefined,
    initialCatalogue: catalogueData,
  }));

  assert.equal([...markup.matchAll(/<h1\b/g)].length, 1);
  assert.match(markup, /<h1[^>]*>Managed Technology Services Package<\/h1>/);
  assert.doesNotMatch(markup, /Digital Marketing Services/);
  assert.match(markup, /href="\/catalogue"/);
});
