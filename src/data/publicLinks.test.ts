import assert from 'node:assert/strict';
import test from 'node:test';
import { followPublicDestination, isSafePublicDestination } from './publicLinks';

test('allows the public GMB Audit route as an internal CMS destination', () => {
  assert.equal(isSafePublicDestination('/gmb-audit'), true);
  assert.equal(isSafePublicDestination('/gmb-audit?email=private@example.com'), true);
});

test('allows public Wildcard Service and Partner Login destinations without allowing protected partner routes', () => {
  assert.equal(isSafePublicDestination('/partners/localdrop'), true);
  assert.equal(isSafePublicDestination('/partners/localdrop?tab=business#partner-interest'), true);
  assert.equal(isSafePublicDestination('/partners/login'), true);
  assert.equal(isSafePublicDestination('/partners/dashboard'), false);
  assert.equal(isSafePublicDestination('/partners/register'), false);
});

test('allows and routes the public House of Strangers destination', () => {
  assert.equal(isSafePublicDestination('/houseofstrangers'), true);

  const destinations: string[] = [];
  followPublicDestination('/houseofstrangers', (path) => destinations.push(path));

  assert.deepEqual(destinations, ['/houseofstrangers']);
});

test('allows and routes the public Tools destination, including tool deep links', () => {
  assert.equal(isSafePublicDestination('/tools'), true);
  assert.equal(isSafePublicDestination('/tools?tool=gst'), true);

  const destinations: string[] = [];
  followPublicDestination('/tools?tool=gst', (path) => destinations.push(path));

  assert.deepEqual(destinations, ['/tools?tool=gst']);
});

test('routes allowed partner destinations through the client navigation callback', () => {
  const destinations: string[] = [];
  const onNavigate = (path: string) => destinations.push(path);

  followPublicDestination('/partners/localdrop?tab=business#partner-interest', onNavigate);
  followPublicDestination('/partners/login', onNavigate);
  followPublicDestination('/partners/dashboard', onNavigate);

  assert.deepEqual(destinations, [
    '/partners/localdrop?tab=business#partner-interest',
    '/partners/login',
  ]);
});
