import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { applyPublicPageMetadata } from './publicPageMetadata';
import {
  buildHouseOfStrangersEventStructuredData,
  buildToolsCollectionStructuredData,
  HOUSE_OF_STRANGERS_PAGE_SEO,
  TOOLS_PAGE_SEO,
} from '../src/data/publicPageSeo';

const origin = 'https://www.neargrowads.com';
const indexHtml = await readFile(new URL('../index.html', import.meta.url), 'utf8');

function countMatches(html: string, expression: RegExp): number {
  return [...html.matchAll(expression)].length;
}

test('emits unique indexable House of Strangers metadata and current Event JSON-LD', () => {
  const canonicalUrl = `${origin}/houseofstrangers`;
  const event = buildHouseOfStrangersEventStructuredData(
    canonicalUrl,
    new Date('2026-12-20T12:00:00+05:30'),
  );
  assert.ok(event);

  const html = applyPublicPageMetadata(indexHtml, {
    title: HOUSE_OF_STRANGERS_PAGE_SEO.title,
    description: HOUSE_OF_STRANGERS_PAGE_SEO.description,
    noindex: false,
    canonicalUrl,
    imageUrl: new URL(HOUSE_OF_STRANGERS_PAGE_SEO.image, `${origin}/`).href,
    openGraphType: 'website',
    structuredData: event,
  });

  assert.match(html, new RegExp(`<title>${HOUSE_OF_STRANGERS_PAGE_SEO.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</title>`));
  assert.match(html, new RegExp(`<link rel="canonical" href="${canonicalUrl}"`));
  assert.match(html, new RegExp(`<meta property="og:url" content="${canonicalUrl}"`));
  assert.match(html, /<meta property="og:image" content="https:\/\/www\.neargrowads\.com\/houseofstrangers\/assets\/poster\.webp"/);
  assert.match(html, /<meta name="twitter:image" content="https:\/\/www\.neargrowads\.com\/houseofstrangers\/assets\/poster\.webp"/);
  assert.match(html, /<meta name="robots" content="index, follow"/);
  assert.match(html, /<meta property="og:title" content="House of Strangers:/);
  assert.match(html, /<meta\s+property="og:description"\s+content="House of Strangers:/);
  assert.match(html, /<meta name="twitter:title" content="House of Strangers:/);
  assert.match(html, /<meta\s+name="twitter:description"\s+content="House of Strangers:/);
  assert.equal(countMatches(html, /<title>/g), 1);
  assert.equal(countMatches(html, /<link\s+rel=["']canonical["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+name=["']description["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+name=["']robots["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+property=["']og:title["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+property=["']og:description["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+property=["']og:image["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+property=["']og:url["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+property=["']og:type["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+property=["']og:site_name["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+name=["']twitter:card["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+name=["']twitter:title["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+name=["']twitter:description["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+name=["']twitter:image["']/g), 1);
  assert.equal(countMatches(html, /<script type="application\/ld\+json">/g), 2);
  assert.match(html, /"@type":"Event"/);
  assert.doesNotMatch(html, /"offers":|"availability":/);
});

test('emits unique indexable Tools metadata with CollectionPage and BreadcrumbList JSON-LD', () => {
  const canonicalUrl = `${origin}/tools`;
  const html = applyPublicPageMetadata(indexHtml, {
    title: TOOLS_PAGE_SEO.title,
    description: TOOLS_PAGE_SEO.description,
    noindex: false,
    canonicalUrl,
    imageUrl: new URL(TOOLS_PAGE_SEO.image, `${origin}/`).href,
    openGraphType: 'website',
    structuredData: buildToolsCollectionStructuredData(origin, canonicalUrl),
  });

  assert.match(html, new RegExp(`<link rel="canonical" href="${canonicalUrl}"`));
  assert.match(html, new RegExp(`<meta property="og:url" content="${canonicalUrl}"`));
  assert.match(html, /<meta property="og:image" content="https:\/\/www\.neargrowads\.com\/neargrow-mark\.jpg"/);
  assert.match(html, /<meta name="twitter:image" content="https:\/\/www\.neargrowads\.com\/neargrow-mark\.jpg"/);
  assert.match(html, /<meta name="robots" content="index, follow"/);
  assert.match(html, /<meta property="og:title" content="20 Free Business &amp; Media Tools/);
  assert.match(html, /<meta\s+property="og:description"\s+content="Explore 20 free tools/);
  assert.match(html, /<meta name="twitter:title" content="20 Free Business &amp; Media Tools/);
  assert.match(html, /<meta\s+name="twitter:description"\s+content="Explore 20 free tools/);
  assert.equal(countMatches(html, /<title>/g), 1);
  assert.equal(countMatches(html, /<link\s+rel=["']canonical["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+name=["']description["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+name=["']robots["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+property=["']og:title["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+property=["']og:description["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+property=["']og:image["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+property=["']og:url["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+property=["']og:type["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+property=["']og:site_name["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+name=["']twitter:card["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+name=["']twitter:title["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+name=["']twitter:description["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+name=["']twitter:image["']/g), 1);
  assert.equal(countMatches(html, /<script type="application\/ld\+json">/g), 2);
  assert.match(html, /"@type":"CollectionPage"/);
  assert.match(html, /"@type":"BreadcrumbList"/);
  assert.match(html, /https:\/\/www\.neargrowads\.com\/tools/);
});
