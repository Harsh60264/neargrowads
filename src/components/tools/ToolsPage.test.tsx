import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import { ToolsPage } from './ToolsPage';

test('server-rendered Tools markup includes useful no-script page content', () => {
  const html = renderToStaticMarkup(createElement(ToolsPage));

  assert.match(html, /<noscript>/);
  assert.match(html, /20 free tools for business, design and marketing/);
  assert.match(html, /Design &amp; media/);
  assert.match(html, /QR &amp; sharing/);
  assert.match(html, /GST Calculator/);
  assert.match(html, /Marketplace Profit/);
});
