import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldNoindexPublicPath } from './publicSeoPolicy';

test('keeps server-excluded utility, legal, admin, and partner routes noindex after hydration', () => {
  for (const pathname of [
    '/admin',
    '/admin/seo-management',
    '/thank-you',
    '/privacy-policy',
    '/terms-and-conditions',
    '/partners/login',
    '/partners/dashboard',
  ]) {
    assert.equal(shouldNoindexPublicPath(pathname), true, `${pathname} should remain noindex`);
  }
});

test('leaves public customer routes indexable unless they are CMS previews', () => {
  for (const pathname of [
    '/',
    '/services',
    '/services/local-seo',
    '/blog',
    '/blog/article',
    '/partners/localdrop',
    '/houseofstrangers',
    '/tools',
  ]) {
    assert.equal(shouldNoindexPublicPath(pathname), false, `${pathname} should remain indexable`);
  }
  assert.equal(shouldNoindexPublicPath('/blog/article', true), true);
});

test('noindexes every public route in a Vercel Preview environment', () => {
  for (const pathname of [
    '/',
    '/about',
    '/contact',
    '/services',
    '/catalogue',
    '/blog',
    '/houseofstrangers',
    '/tools',
  ]) {
    assert.equal(shouldNoindexPublicPath(pathname, false, true), true);
  }
});
