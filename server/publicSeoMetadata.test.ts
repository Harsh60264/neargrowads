import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { applyProposedPublicSeoMetadata } from './publicSeoMetadata';
import { getPublicSeoMetadata } from '../src/data/publicSeoMetadata';

const hash = (value: string) => createHash('sha256').update(value).digest('hex');

test('applies proposals only to fields that still match the audit baseline', () => {
  const baseline = {
    '/services/local-seo': {
      title: hash('Audit title'),
      description: hash('Audit description'),
    },
  };
  const resolved = applyProposedPublicSeoMetadata('/services/local-seo/', {
    found: true,
    title: 'CMS-edited title',
    description: 'Audit description',
    image: '',
    noindex: false,
  }, baseline);

  assert.equal(resolved.title, 'CMS-edited title');
  assert.equal(resolved.description, getPublicSeoMetadata('/services/local-seo')?.description);
});

test('does not apply proposed metadata to an unresolved route', () => {
  const resolved = {
    found: false,
    title: 'Page Not Found | NearGrow Ads',
    description: 'The requested page is not available.',
    image: '',
    noindex: true,
  };

  assert.deepEqual(applyProposedPublicSeoMetadata('/services/local-seo', resolved), resolved);
});

test('preserves noindex policy while applying the mapped policy-page metadata', () => {
  const resolved = applyProposedPublicSeoMetadata('/privacy-policy', {
    found: true,
    title: 'Current policy title',
    description: 'Current policy description',
    image: '',
    noindex: true,
  }, {});

  assert.equal(resolved.title, getPublicSeoMetadata('/privacy-policy')?.title);
  assert.equal(resolved.description, getPublicSeoMetadata('/privacy-policy')?.description);
  assert.equal(resolved.noindex, true);
});

test('uses catalogue proposals despite the old generated-description baseline', () => {
  const resolved = applyProposedPublicSeoMetadata('/catalogue/security-monitoring-package', {
    found: true,
    title: 'Old package title',
    description: 'Old truncated package description',
    image: '',
    noindex: false,
  });
  const proposed = getPublicSeoMetadata('/catalogue/security-monitoring-package');

  assert.equal(resolved.title, proposed?.title);
  assert.equal(resolved.description, proposed?.description);
});
