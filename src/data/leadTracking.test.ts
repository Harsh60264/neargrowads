import assert from 'node:assert/strict';
import test from 'node:test';
import {
  captureFirstTouchCampaign,
  classifyLeadAttribution,
  getLeadTracking,
  normalizeCampaignValue,
  normalizeFirstLandingPage,
  normalizeLeadSourcePage,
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
    assert.deepEqual(getLeadTracking('/contact', '?utm_source=last-click&utm_medium=cpc&utm_campaign=last-click'), {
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
  assert.equal(normalizeLeadSourcePage('/get-started?token=private'), '/');
  assert.equal(normalizeLeadSourcePage('NEO Chatbot'), 'NEO Chatbot');
});

test('keeps campaign labels while dropping values that look like personal or secret data', () => {
  assert.equal(normalizeCampaignValue('Google Ads'), 'Google-Ads');
  assert.equal(normalizeCampaignValue('autumn_sale-2026'), 'autumn_sale-2026');
  assert.equal(normalizeCampaignValue('visitor@example.test'), undefined);
  assert.equal(normalizeCampaignValue('https://example.test/?token=private'), undefined);
  assert.equal(normalizeCampaignValue('access_token_private'), undefined);
  assert.equal(normalizeCampaignValue('a1b2c3d4-e5f6-4789-a123-123456789abc'), undefined);
  assert.equal(normalizeCampaignValue('x'.repeat(48)), undefined);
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
