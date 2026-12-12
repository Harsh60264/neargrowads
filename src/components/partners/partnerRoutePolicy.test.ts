import assert from 'node:assert/strict';
import test from 'node:test';
import { isPartnerFlowPath } from './partnerRoutePolicy';

test('hides floating assistants throughout partner authentication and workspace routes', () => {
  for (const pathname of [
    '/partners/login',
    '/partners/register',
    '/partners/recovery',
    '/partners/dashboard',
    '/partners/portal-preview',
  ]) {
    assert.equal(isPartnerFlowPath(pathname), true, pathname);
  }
  assert.equal(isPartnerFlowPath('/'), false);
  assert.equal(isPartnerFlowPath('/partners/localdrop'), false);
});
