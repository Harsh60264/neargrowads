import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { PrivacyPolicy } from './PrivacyPolicy';

test('describes opt-in analytics and persistent cookie settings accurately', () => {
  const markup = renderToStaticMarkup(<PrivacyPolicy onNavigate={() => undefined} />);

  assert.match(markup, /Optional analytics are off unless you explicitly accept them in Cookie Settings in the footer/);
  assert.match(markup, /No choice is treated as rejection, and the site does not show an automatic analytics prompt/);
  assert.match(markup, /change or withdraw your choice at any time using Cookie Settings in the footer/);
  assert.match(markup, /Admin, partner dashboard, and authentication routes are excluded/);
});
