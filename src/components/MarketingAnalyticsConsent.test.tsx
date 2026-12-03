import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { MarketingAnalyticsConsent } from './MarketingAnalyticsConsent';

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

test('does not show consent controls on private routes or when analytics UI is disabled', () => {
  assert.equal(renderConsent(null, false, '/partners/dashboard'), '');
  assert.equal(renderConsent(null, false, '/admin'), '');
  assert.equal(renderConsent(null, true, '/admin'), '');
});
