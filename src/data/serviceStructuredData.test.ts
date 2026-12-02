import assert from 'node:assert/strict';
import test from 'node:test';
import { buildServiceStructuredData } from './serviceStructuredData';

const serviceInput = {
  origin: 'https://www.neargrowads.com',
  canonicalUrl: 'https://www.neargrowads.com/services/local-seo',
  name: 'SEO & International Search',
  description: 'Build organic visibility across multiple markets.',
};

test('builds service and breadcrumb data using the canonical URL and organization identifier', () => {
  const schema = buildServiceStructuredData({ ...serviceInput, faqs: [] });
  const graph = schema['@graph'];

  assert.equal(schema['@context'], 'https://schema.org');
  assert.equal(graph.length, 2);
  assert.deepEqual(graph[0], {
    '@type': 'Service',
    '@id': `${serviceInput.canonicalUrl}#service`,
    name: serviceInput.name,
    description: serviceInput.description,
    url: serviceInput.canonicalUrl,
    provider: { '@id': `${serviceInput.origin}/#organization` },
    areaServed: { '@type': 'Country', name: 'India' },
  });
  assert.deepEqual(graph[1], {
    '@type': 'BreadcrumbList',
    '@id': `${serviceInput.canonicalUrl}#breadcrumb`,
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${serviceInput.origin}/` },
      { '@type': 'ListItem', position: 2, name: 'Services', item: `${serviceInput.origin}/services` },
      { '@type': 'ListItem', position: 3, name: serviceInput.name, item: serviceInput.canonicalUrl },
    ],
  });
});

test('includes only complete FAQ entries in FAQ structured data', () => {
  const schema = buildServiceStructuredData({
    ...serviceInput,
    faqs: [
      { question: 'How does the service work?', answer: 'The service is scoped to the business.' },
      { question: ' ', answer: 'An answer without a question.' },
      { question: 'A question without an answer?', answer: '' },
    ],
  });

  assert.deepEqual(schema['@graph'][2], {
    '@type': 'FAQPage',
    '@id': `${serviceInput.canonicalUrl}#faq`,
    mainEntity: [{
      '@type': 'Question',
      name: 'How does the service work?',
      acceptedAnswer: { '@type': 'Answer', text: 'The service is scoped to the business.' },
    }],
  });
});
