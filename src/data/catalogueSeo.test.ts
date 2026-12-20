import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCatalogueItemListStructuredData,
  buildCataloguePackageStructuredData,
  cataloguePackageSeoDescription,
  cataloguePackageSeoTitle,
} from './catalogueSeo';
import type { ServicePackage } from './serviceCatalogue';

const packageItem: ServicePackage = {
  id: '00000000-0000-4000-8000-000000000001',
  slug: 'security-monitoring-package',
  categoryId: 'category',
  packageCode: 'NGA-PKG-031',
  title: 'Security Monitoring',
  category: 'Cybersecurity & Data Protection',
  packageKind: 'service',
  summary: 'Review agreed security alerts during defined business hours.',
  description: 'Monthly security alert triage within an agreed scope.',
  priceInr: 9999,
  discountedPriceInr: null,
  billingType: 'monthly',
  imageUrl: '',
  deliverables: ['Periodic alert triage'],
  exclusions: ['24/7 SOC'],
  clientRequirements: ['Log access'],
  targetAudience: 'Small application teams',
  deliveryTimeline: '',
  faqs: [{ question: 'Is monitoring continuous 24/7?', answer: 'No, coverage is defined in the contract.' }],
  featured: false,
  catalogueBadge: null,
  quantitySupported: false,
  status: 'published',
};

test('creates package-specific title and concise commercial description', () => {
  assert.equal(cataloguePackageSeoTitle(packageItem), 'Security Monitoring Package | NearGrow Ads');
  const description = cataloguePackageSeoDescription(packageItem);
  assert.ok(description.includes('cybersecurity & data protection'));
  assert.ok(description.includes('monthly package'));
  assert.ok(description.endsWith('starting price.'));
  assert.ok(!description.includes('...'));
});

test('preserves long catalogue summaries instead of truncating them', () => {
  const summary = `${'Review agreed security alerts during defined business hours '.repeat(5)}without clipping`;
  const description = cataloguePackageSeoDescription({ ...packageItem, summary });

  assert.ok(description.startsWith(`${summary}.`));
  assert.ok(description.length > 158);
  assert.ok(description.endsWith('starting price.'));
});

test('creates a complete fallback sentence when a package summary is empty', () => {
  const description = cataloguePackageSeoDescription({ ...packageItem, summary: '  ' });

  assert.equal(
    description,
    'Explore the cybersecurity & data protection monthly package scope, deliverables and starting price.',
  );
});

test('builds package Service, Offer, Breadcrumb and FAQ structured data', () => {
  const schema = buildCataloguePackageStructuredData(
    'https://www.neargrowads.com',
    'https://www.neargrowads.com/catalogue/security-monitoring-package',
    packageItem,
  );
  const graph = schema['@graph'];
  assert.equal(schema['@context'], 'https://schema.org');
  assert.equal(graph[0]['@type'], 'Service');
  assert.equal((graph[0].offers as { price: number }).price, 9999);
  assert.equal(graph[1]['@type'], 'BreadcrumbList');
  assert.equal(graph[2]['@type'], 'FAQPage');
});

test('builds catalogue ItemList with unique public package routes', () => {
  const schema = buildCatalogueItemListStructuredData(
    'https://www.neargrowads.com',
    [packageItem],
  );
  assert.equal(schema.numberOfItems, 1);
  assert.deepEqual(schema.itemListElement, [{
    '@type': 'ListItem',
    position: 1,
    url: 'https://www.neargrowads.com/catalogue/security-monitoring-package',
    name: 'Security Monitoring',
  }]);
});
