import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { Footer } from './Footer';

test('places Cookie Settings beside the privacy link in the footer legal row', () => {
  const markup = renderToStaticMarkup(
    <Footer onNavigate={() => undefined} onOpenCookieSettings={() => undefined} />,
  );
  const privacyIndex = markup.indexOf('Privacy Policy');
  const settingsIndex = markup.indexOf('Cookie Settings');
  const termsIndex = markup.indexOf('Terms &amp; Conditions');

  assert.ok(privacyIndex >= 0);
  assert.ok(settingsIndex > privacyIndex);
  assert.ok(termsIndex > settingsIndex);
});

test('keeps the public contact actions and collapsible footer groups available', () => {
  const markup = renderToStaticMarkup(
    <Footer onNavigate={() => undefined} onOpenCookieSettings={() => undefined} />,
  );

  assert.match(markup, /ng-footer-contact-button/);
  assert.match(markup, /Wildcard Service/);
  assert.match(markup, /aria-controls="footer-links-core-services"/);
  assert.match(markup, /aria-controls="footer-links-tech-strategy"/);
  assert.match(markup, /aria-controls="footer-links-agency"/);
});

test('keeps brand details, three navigation columns, and legal actions in the shared footer', () => {
  const markup = renderToStaticMarkup(
    <Footer onNavigate={() => undefined} onOpenCookieSettings={() => undefined} />,
  );

  assert.match(markup, /class="ng-footer-main"/);
  assert.equal((markup.match(/class="ng-footer-group"/g) || []).length, 3);
  assert.match(markup, /class="ng-footer-company"/);
  assert.match(markup, /class="ng-footer-legal-meta"/);
  assert.match(markup, /class="ng-footer-copyright"/);
  assert.match(markup, /class="ng-footer-legal-links"/);
});
