import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldRunPageTransition } from './adminNavigation';

test('CMS navigation and browser history skip the blocking page transition', () => {
  assert.equal(shouldRunPageTransition('/admin/client-workspace', '/admin/explore-nearby'), false);
  assert.equal(shouldRunPageTransition('/admin/explore-nearby', '/admin/client-workspace'), false);
  assert.equal(shouldRunPageTransition('/services', '/admin/client-workspace'), false);
  assert.equal(shouldRunPageTransition('/admin/explore-nearby', '/services'), false);
});

test('non-CMS navigation retains the existing page transition', () => {
  assert.equal(shouldRunPageTransition('/services', '/catalogue'), true);
  assert.equal(shouldRunPageTransition('/administrator', '/services'), true);
});
