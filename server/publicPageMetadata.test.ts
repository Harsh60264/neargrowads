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
import { TOOL_SEO_PAGES } from '../src/data/toolSeo';
import { homePageNode, homeSeo } from '../src/components/home-discovery/homeSeo';

const origin = 'https://www.neargrowads.com';
const indexHtml = await readFile(new URL('../index.html', import.meta.url), 'utf8');

function countMatches(html: string, expression: RegExp): number {
  return [...html.matchAll(expression)].length;
}

test('emits homepage search and social metadata while merging one WebPage into the site graph', () => {
  const html = applyPublicPageMetadata(indexHtml, {
    title: homeSeo.title,
    description: homeSeo.description,
    noindex: false,
    canonicalUrl: homeSeo.canonical,
    imageUrl: homeSeo.image,
    imageAlt: homeSeo.imageAlt,
    imageWidth: homeSeo.imageWidth,
    imageHeight: homeSeo.imageHeight,
    openGraphType: 'website',
    structuredData: homePageNode,
  });
  const graphScript = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(graphScript);
  const graph = JSON.parse(graphScript[1]) as { '@graph': Array<{ '@id'?: string; '@type'?: string }> };

  assert.match(html, /<title>NearGrow Ads \| Digital Marketing, Software &amp; AI Services<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/www\.neargrowads\.com\/"/);
  assert.match(html, /<meta name="robots" content="index, follow"/);
  assert.match(html, /<meta property="og:image:alt" content="Grow your business with NearGrow Ads/);
  assert.match(html, /<meta property="og:image:width" content="1200"/);
  assert.match(html, /<meta property="og:image:height" content="630"/);
  assert.equal(countMatches(html, /<title>/g), 1);
  assert.equal(countMatches(html, /<link\s+rel=["']canonical["']/g), 1);
  assert.equal(countMatches(html, /<meta\s+property=["']og:title["']/g), 1);
  assert.equal(countMatches(html, /<script type="application\/ld\+json">/g), 1);
  assert.equal(graph['@graph'].filter((item) => item['@id'] === homePageNode['@id']).length, 1);
  assert.ok(graph['@graph'].some((item) => item['@type'] === 'Organization'));
  assert.ok(graph['@graph'].some((item) => item['@type'] === 'WebSite'));
});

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
  assert.match(html, /"performer":\{"@type":"Person","name":"Sandeep Singh","sameAs":"https:\/\/www\.instagram\.com\/sandy_singh011\/\?hl=en"\}/);
  assert.match(html, /"organizer":\{"@type":"Organization","@id":"https:\/\/www\.neargrowads\.com\/houseofstrangers#organizer","name":"House of Strangers"/);
  assert.match(html, /"sameAs":\["https:\/\/www\.instagram\.com\/houseofstrangers\.delhi\/"\]/);
  assert.doesNotMatch(html, /"offers":|"availability":/);
  assert.doesNotMatch(html, /"endDate":/);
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
  assert.match(html, new RegExp(`<meta property="og:title" content="${TOOL_SEO_PAGES.length} Free Business &amp; Media Tools`));
  assert.match(html, new RegExp(`<meta\\s+property="og:description"\\s+content="Explore ${TOOL_SEO_PAGES.length} free tools`));
  assert.match(html, new RegExp(`<meta name="twitter:title" content="${TOOL_SEO_PAGES.length} Free Business &amp; Media Tools`));
  assert.match(html, new RegExp(`<meta\\s+name="twitter:description"\\s+content="Explore ${TOOL_SEO_PAGES.length} free tools`));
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
