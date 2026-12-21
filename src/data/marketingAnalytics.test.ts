import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  GTM_NOSCRIPT_URL,
  getGtmNoscriptRedirectLocation,
  getPublicMarketingPagePath,
  isMarketingAnalyticsEnabled,
  MARKETING_ANALYTICS_CONSENT_KEY,
  MARKETING_ANALYTICS_CONSENT_COOKIE,
  getMarketingClickEvent,
  readMarketingAnalyticsConsent,
  saveMarketingAnalyticsConsent,
  trackMarketingClick,
  trackMarketingEvent,
  trackSuccessfulLeadSubmission,
  updateGoogleConsent,
} from './marketingAnalytics';
import { TOOL_SEO_PAGES } from './toolSeo';

function withBrowserMocks(
  run: (storage: Map<string, string>, consentEvents: unknown[][], dataLayer: unknown[]) => void,
  storageUnavailable = false,
  pathname = '/contact',
  origin = 'https://www.neargrowads.com',
): void {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const storage = new Map<string, string>();
  const sessionStorage = new Map<string, string>();
  const consentEvents: unknown[][] = [];
  const dataLayer: unknown[] = [];
  let cookie = '';
  const cookieDocument = {
    get cookie() {
      return cookie;
    },
    set cookie(value: string) {
      const nextCookie = value.split(';', 1)[0];
      const nextName = nextCookie.split('=', 1)[0];
      const remainingCookies = cookie.split(';').map((part) => part.trim())
        .filter((part) => part && part.split('=', 1)[0] !== nextName);
      cookie = [...remainingCookies, nextCookie].join('; ');
    },
  };
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem(key: string) {
          if (storageUnavailable) throw new Error('Storage unavailable');
          return storage.get(key) ?? null;
        },
        setItem(key: string, value: string) {
          if (storageUnavailable) throw new Error('Storage unavailable');
          storage.set(key, value);
        },
      },
      sessionStorage: {
        get length() {
          if (storageUnavailable) throw new Error('Storage unavailable');
          return sessionStorage.size;
        },
        getItem(key: string) {
          if (storageUnavailable) throw new Error('Storage unavailable');
          return sessionStorage.get(key) ?? null;
        },
        setItem(key: string, value: string) {
          if (storageUnavailable) throw new Error('Storage unavailable');
          sessionStorage.set(key, value);
        },
        key(index: number) {
          if (storageUnavailable) throw new Error('Storage unavailable');
          return [...sessionStorage.keys()][index] ?? null;
        },
        removeItem(key: string) {
          if (storageUnavailable) throw new Error('Storage unavailable');
          sessionStorage.delete(key);
        },
      },
      dataLayer,
      location: { protocol: origin.startsWith('https:') ? 'https:' : 'http:', pathname, origin },
      gtag: (...event: unknown[]) => consentEvents.push(event),
    },
  });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: cookieDocument });
  try {
    run(storage, consentEvents, dataLayer);
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
}

test('allows public website routes and normalizes trailing slashes', () => {
  assert.equal(getPublicMarketingPagePath('/'), '/');
  assert.equal(getPublicMarketingPagePath('/about/'), '/about');
  assert.equal(getPublicMarketingPagePath('/services/google-ads'), '/services/google-ads');
  assert.equal(getPublicMarketingPagePath('/blog/growth-guide'), '/blog/growth-guide');
  assert.equal(getPublicMarketingPagePath('/catalogue/google-ads'), '/catalogue/google-ads');
  assert.equal(getPublicMarketingPagePath('/tools'), '/tools');
  assert.equal(getPublicMarketingPagePath('/tools/photo-editor'), '/tools/photo-editor');
  assert.equal(getPublicMarketingPagePath('/houseofstrangers'), '/houseofstrangers');
  assert.equal(getPublicMarketingPagePath('/gmb-audit'), '/gmb-audit');
  for (const tool of TOOL_SEO_PAGES) {
    assert.equal(getPublicMarketingPagePath(`/tools/${tool.slug}`), `/tools/${tool.slug}`);
  }
});

test('excludes admin, partner-account, authentication, and unsupported routes', () => {
  for (const pathname of [
    '/admin',
    '/admin/accept-invite',
    '/partners/dashboard',
    '/partners/login',
    '/partners/register',
    '/partners/recovery',
    '/partners/portal-preview',
    '/partners/localdrop/private',
    '/unknown-route',
    '/blog/private%40example.com',
  ]) {
    assert.equal(getPublicMarketingPagePath(pathname), undefined, pathname);
  }
});

test('enables the production container only on the canonical production origin', () => {
  assert.equal(isMarketingAnalyticsEnabled('https://www.neargrowads.com', true, false), true);
  assert.equal(isMarketingAnalyticsEnabled('http://localhost:5173', true, false), false);
  assert.equal(isMarketingAnalyticsEnabled('https://preview.neargrowads.com', true, false), false);
  assert.equal(isMarketingAnalyticsEnabled('https://www.neargrowads.com', false, false), false);
  assert.equal(isMarketingAnalyticsEnabled('https://www.neargrowads.com', true, true), false);
});

test('route events cannot include query strings or fragments', () => {
  assert.equal(getPublicMarketingPagePath('/contact?email=private@example.com'), undefined);
  assert.equal(getPublicMarketingPagePath('/contact#phone'), undefined);
});

test('no-script GTM fallback requires consent and a same-origin public referrer', () => {
  const cookie = `${MARKETING_ANALYTICS_CONSENT_COOKIE}=accepted`;
  const origin = 'https://www.neargrowads.com';
  assert.equal(getGtmNoscriptRedirectLocation(cookie, `${origin}/about`, origin), GTM_NOSCRIPT_URL);
  assert.equal(getGtmNoscriptRedirectLocation(cookie, 'http://localhost:3000/about', 'http://localhost:3000'), undefined);
  assert.equal(getGtmNoscriptRedirectLocation(undefined, `${origin}/about`, origin), undefined);
  assert.equal(getGtmNoscriptRedirectLocation(cookie, `${origin}/partners/dashboard`, origin), undefined);
  assert.equal(getGtmNoscriptRedirectLocation(cookie, `${origin}/contact?token=private`, origin), undefined);
  assert.equal(getGtmNoscriptRedirectLocation(cookie, 'https://attacker.example/about', origin), undefined);
});

test('consent-gated script and no-script fallback use the same GTM container', () => {
  const indexHtml = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const configuredIds = [...indexHtml.matchAll(/GTM-[A-Z0-9]+/g)].map(([id]) => id);
  const noScriptId = new URL(GTM_NOSCRIPT_URL).searchParams.get('id');

  assert.ok(noScriptId);
  assert.ok(configuredIds.length > 0);
  assert.ok(configuredIds.every((id) => id === noScriptId));
});

test('persists accepted and rejected consent choices for future page loads', () => {
  withBrowserMocks((storage) => {
    assert.equal(readMarketingAnalyticsConsent(), null);
    saveMarketingAnalyticsConsent('accepted');
    assert.equal(storage.get(MARKETING_ANALYTICS_CONSENT_KEY), 'accepted');
    assert.equal(readMarketingAnalyticsConsent(), 'accepted');
    saveMarketingAnalyticsConsent('rejected');
    assert.equal(storage.get(MARKETING_ANALYTICS_CONSENT_KEY), 'rejected');
    assert.equal(readMarketingAnalyticsConsent(), 'rejected');
  });
});

test('uses the consent cookie when browser storage is unavailable', () => {
  withBrowserMocks(() => {
    saveMarketingAnalyticsConsent('rejected');
    assert.equal(readMarketingAnalyticsConsent(), 'rejected');
  }, true);
});

test('updates Google consent grants and withdraws with analytics only', () => {
  withBrowserMocks((_storage, consentEvents) => {
    updateGoogleConsent('accepted');
    updateGoogleConsent('rejected');
    assert.deepEqual(consentEvents, [
      ['consent', 'update', {
        analytics_storage: 'granted',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
      }],
      ['consent', 'update', {
        analytics_storage: 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
      }],
    ]);
  });
});

test('recognizes only supported CTA events and contact destinations', () => {
  assert.equal(getMarketingClickEvent('consultation_click', undefined), 'consultation_click');
  assert.equal(getMarketingClickEvent(undefined, 'tel:+919289810149'), 'phone_click');
  assert.equal(getMarketingClickEvent(undefined, 'mailto:info@neargrowads.in'), 'email_click');
  assert.equal(getMarketingClickEvent(undefined, 'https://wa.me/919289810149?text=hello'), 'whatsapp_click');
  assert.equal(getMarketingClickEvent(undefined, '/get-started'), 'consultation_click');
  assert.equal(getMarketingClickEvent('unknown_event', 'https://attacker.example/wa.me'), undefined);
});

test('sends public interaction events only after analytics consent', () => {
  withBrowserMocks((_storage, _consentEvents, dataLayer) => {
    assert.equal(trackMarketingEvent('phone_click'), false);
    assert.deepEqual(dataLayer, []);

    saveMarketingAnalyticsConsent('accepted');
    assert.equal(trackMarketingEvent('phone_click'), true);
    assert.deepEqual(dataLayer, [{ event: 'phone_click', page_path: '/contact' }]);
    saveMarketingAnalyticsConsent('rejected');
    assert.equal(trackMarketingEvent('phone_click'), false);
    assert.deepEqual(dataLayer, [{ event: 'phone_click', page_path: '/contact' }]);
  });

  withBrowserMocks((_storage, _consentEvents, dataLayer) => {
    saveMarketingAnalyticsConsent('accepted');
    assert.equal(trackMarketingEvent('phone_click'), false);
    assert.deepEqual(dataLayer, []);
  }, false, '/admin');

  withBrowserMocks((_storage, _consentEvents, dataLayer) => {
    saveMarketingAnalyticsConsent('accepted');
    assert.equal(trackMarketingEvent('phone_click'), false);
    assert.deepEqual(dataLayer, []);
  }, false, '/about', 'http://localhost:5173');
});

test('deduplicates rapid CTA clicks and confirmed lead events without sending lead identifiers', () => {
  withBrowserMocks((_storage, _consentEvents, dataLayer) => {
    saveMarketingAnalyticsConsent('accepted');
    const target = {};
    assert.equal(trackMarketingClick('whatsapp_click', target), true);
    assert.equal(trackMarketingClick('whatsapp_click', target), false);

    const submissionId = 'c2b9ecf2-5244-4c33-9ef8-9d6277b8bf5c';
    assert.equal(trackSuccessfulLeadSubmission(submissionId, true), true);
    assert.equal(trackSuccessfulLeadSubmission(submissionId, true), false);
    assert.deepEqual(dataLayer, [
      { event: 'whatsapp_click', page_path: '/contact' },
      { event: 'generate_lead', page_path: '/contact', form_submission_status: 'successful' },
      { event: 'service_enquiry', page_path: '/contact' },
    ]);
  });
});
