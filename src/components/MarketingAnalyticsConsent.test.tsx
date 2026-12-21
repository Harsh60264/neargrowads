import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { createPageViewPayload, MarketingAnalyticsConsent } from './MarketingAnalyticsConsent';

function renderConsent(
  consent: 'accepted' | 'rejected' | null,
  settingsOpen = false,
  pathname = '/contact',
  consentReady = true,
): string {
  return renderToStaticMarkup(
    <MarketingAnalyticsConsent
      consent={consent}
      enabled
      onConsentChange={() => undefined}
      onCloseSettings={() => undefined}
      pathname={pathname}
      consentReady={consentReady}
      settingsOpen={settingsOpen}
    />,
  );
}

test('shows a compact non-modal consent choice to new visitors without changing consent automatically', () => {
  const prompt = renderConsent(null);
  assert.match(prompt, /Your privacy choices/);
  assert.match(prompt, /Accept analytics/);
  assert.match(prompt, /Reject optional analytics/);
  assert.doesNotMatch(prompt, /aria-modal="true"/);

  const settings = renderConsent(null, true);
  assert.match(settings, /Cookie Settings/);
  assert.match(settings, /no choice is treated as rejection/i);
  assert.match(settings, /Accept analytics/);
  assert.match(settings, /Reject optional analytics/);
  assert.doesNotMatch(settings, /Your privacy choices/);
  assert.equal(renderConsent(null, false, '/contact', false), '');
  assert.equal(renderConsent('accepted'), '');
  assert.equal(renderConsent('rejected'), '');
});

test('allows visitors to reopen and change a saved choice through Cookie Settings', () => {
  const acceptedSettings = renderConsent('accepted', true);
  assert.match(acceptedSettings, /Cookie Settings/);
  assert.match(acceptedSettings, /Current choice: accepted/);
  assert.match(acceptedSettings, /Withdraw analytics consent/);
  const rejectedSettings = renderConsent('rejected', true);
  assert.match(rejectedSettings, /Current choice: rejected/);
  assert.match(rejectedSettings, /Accept analytics/);
});

test('builds page views from current metadata and the previous consented page without duplicates', () => {
  const previousPage = {
    path: '/',
    location: 'https://www.neargrowads.com/',
    title: 'NearGrow Ads | Digital Growth',
  };
  const currentPage = {
    path: '/services',
    location: 'https://www.neargrowads.com/services',
    title: 'Services | NearGrow Ads',
  };

  const origin = 'https://www.neargrowads.com';
  assert.deepEqual(createPageViewPayload(currentPage, previousPage, '', origin), {
    page_location: 'https://www.neargrowads.com/services',
    page_path: '/services',
    page_title: 'Services | NearGrow Ads',
    page_referrer: 'https://www.neargrowads.com/',
  });
  assert.deepEqual(createPageViewPayload(currentPage, null, 'https://search.example/search?q=private', origin), {
    page_location: 'https://www.neargrowads.com/services',
    page_path: '/services',
    page_title: 'Services | NearGrow Ads',
    page_referrer: 'https://search.example',
  });
  assert.deepEqual(createPageViewPayload(
    currentPage,
    null,
    'https://www.neargrowads.com/blog/guide?email=private#section',
    origin,
  )?.page_referrer, 'https://www.neargrowads.com/blog/guide');
  assert.deepEqual(createPageViewPayload(currentPage, null, 'https://www.neargrowads.com/admin/user?email=private', origin)
    ?.page_referrer, origin);
  assert.equal(createPageViewPayload(currentPage, currentPage, '', origin), undefined);
});

test('builds page views for tool and House of Strangers routes with their current path and title', () => {
  const previousPage = {
    path: '/tools',
    location: 'https://www.neargrowads.com/tools',
    title: '20 Free Business & Marketing Tools | NearGrow Ads',
  };
  const currentPage = {
    path: '/houseofstrangers',
    location: 'https://www.neargrowads.com/houseofstrangers',
    title: 'House of Strangers | New Year’s Eve Party in Janakpuri',
  };

  assert.deepEqual(
    createPageViewPayload(currentPage, previousPage, '', 'https://www.neargrowads.com'),
    {
      page_location: currentPage.location,
      page_path: currentPage.path,
      page_title: currentPage.title,
      page_referrer: previousPage.location,
    },
  );
});

test('does not show consent controls on private routes or when analytics UI is disabled', () => {
  assert.equal(renderConsent(null, false, '/partners/dashboard'), '');
  assert.equal(renderConsent(null, false, '/admin'), '');
  assert.equal(renderConsent(null, true, '/admin'), '');
});
