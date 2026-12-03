import assert from 'node:assert/strict';
import test from 'node:test';
import {
  captureFirstTouchCampaign,
  classifyLeadAttribution,
  getLeadTracking,
  normalizeFirstLandingPage,
  normalizeReferrerDomain,
} from './leadTracking';

test('keeps first-touch campaign values available after internal navigation', () => {
  const values = new Map<string, string>();
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      location: {
        pathname: '/services/google-ads',
        hostname: 'www.neargrowads.com',
      },
      sessionStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
      },
    },
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { referrer: 'https://search.example.test/?q=private-query' },
  });

  try {
    captureFirstTouchCampaign(
      '?utm_source=campaign&utm_medium=email&utm_campaign=autumn',
      '/services/google-ads',
      'https://search.example.test/?q=private-query',
    );
    captureFirstTouchCampaign(
      '?utm_source=later',
      '/services/local-seo',
      'https://www.neargrowads.com/contact',
    );
    assert.deepEqual(getLeadTracking('/contact', ''), {
      sourcePage: '/contact',
      utmSource: 'campaign',
      utmMedium: 'email',
      utmCampaign: 'autumn',
      firstLandingPage: '/services/google-ads',
      referrerDomain: 'search.example.test',
    });
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

test('rejects landing URLs with query strings and referrer values that are not hostnames', () => {
  assert.equal(normalizeFirstLandingPage('/get-started?token=private'), undefined);
  assert.equal(normalizeFirstLandingPage('https://example.test/services/google-ads'), undefined);
  assert.equal(normalizeReferrerDomain('https://example.test/path?token=private'), undefined);
  assert.equal(normalizeReferrerDomain('example.test:443'), undefined);
  assert.equal(normalizeReferrerDomain('www.neargrowads.com'), undefined);
});

test('classifies attribution only when campaign or referrer evidence supports it', () => {
  assert.equal(classifyLeadAttribution({ utmMedium: 'cpc' }), 'paid');
  assert.equal(classifyLeadAttribution({ utmMedium: 'organic' }), 'organic');
  assert.equal(classifyLeadAttribution({ utmMedium: 'social' }), 'social');
  assert.equal(classifyLeadAttribution({ utmMedium: 'direct' }), 'direct');
  assert.equal(classifyLeadAttribution({ referrerDomain: 'm.facebook.com' }), 'social');
  assert.equal(classifyLeadAttribution({ referrerDomain: 'partner.example' }), 'referral');
  assert.equal(classifyLeadAttribution({ referrerDomain: 'google.com' }), 'unknown');
  assert.equal(classifyLeadAttribution({}), 'unknown');
});
