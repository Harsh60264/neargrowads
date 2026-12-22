import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { catalog } from '../components/home-discovery/catalog';
import {
  buildToolStructuredData,
  getToolPathById,
  getToolSeoBySlug,
  installedToolIds,
  TOOL_SEO_PAGES,
} from './toolSeo';

test('defines one unique, useful SEO page for every installed tool', async () => {
  const wordCount = (value: string) => value.trim().split(/\s+/).length;
  const bundle = await readFile(`${process.cwd()}/public/nga-tools/tools.js`, 'utf8');
  const installedCatalog = bundle.match(/wu=\[(.*?)\],Ed=/s);
  assert.ok(installedCatalog, 'Expected the supplied tool registry in the installed bundle.');
  const bundleIds = [...installedCatalog[1].matchAll(/\["([^"]+)","[^"]+"/g)].map((match) => match[1]);
  const ids = TOOL_SEO_PAGES.map((page) => page.id);
  const slugs = TOOL_SEO_PAGES.map((page) => page.slug);
  const titles = TOOL_SEO_PAGES.map((page) => page.title);
  const descriptions = TOOL_SEO_PAGES.map((page) => page.description);

  assert.ok(installedToolIds().length > 0);
  assert.equal(bundleIds.length, installedToolIds().length);
  assert.deepEqual(ids, bundleIds);
  assert.deepEqual(ids, catalog.tools.map(([id]) => id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(slugs).size, slugs.length);
  assert.equal(new Set(titles).size, titles.length);
  assert.equal(new Set(descriptions).size, descriptions.length);

  for (const page of TOOL_SEO_PAGES) {
    assert.ok(page.title.length >= 30 && page.title.length <= 90, `${page.id} title length`);
    assert.ok(page.description.length >= 80 && page.description.length <= 170, `${page.id} description length`);
    assert.ok(page.h1.length > 10, `${page.id} H1`);
    if (page.id !== 'market') {
      assert.ok(page.seoHeading?.trim(), `${page.id} SEO heading`);
      assert.ok(wordCount(page.introduction) >= 40 && wordCount(page.introduction) <= 60, `${page.id} introduction length`);
      assert.ok(wordCount(page.useCase) >= 30 && wordCount(page.useCase) <= 40, `${page.id} benefits/use case length`);
      assert.ok(page.features.length >= 3 && page.features.length <= 4, `${page.id} feature count`);
    } else {
      assert.equal('seoHeading' in page, false);
      assert.ok(page.introduction.length > 60, `${page.id} existing introduction`);
      assert.ok(page.useCase.length > 40, `${page.id} existing benefits/use case`);
    }
    assert.ok(page.example.length > 40, `${page.id} example`);
    assert.equal(page.instructions.length, 3);
    assert.ok(page.features.length >= 3);
    assert.ok(page.faq.length >= 3 && page.faq.length <= 5, `${page.id} FAQ count`);
    assert.equal(new Set(page.faq.map(({ question }) => question)).size, page.faq.length, `${page.id} FAQ questions are unique`);
    assert.ok(page.related.length >= 1);
    assert.ok(getToolPathById(page.id)?.startsWith('/tools/'));
    for (const related of page.related) {
      assert.ok(ids.includes(related), `${page.id} relates to an installed tool`);
    }
  }
});

test('uses accurate page lookups and emits self-canonical breadcrumb relationships', () => {
  assert.equal(getToolPathById('photo-studio'), '/tools/photo-editor');
  assert.equal(getToolPathById('video-editor'), '/tools/video-editor');
  assert.equal(getToolPathById('not-installed'), undefined);
  assert.equal(getToolSeoBySlug('not-installed'), undefined);

  const page = getToolSeoBySlug('reminders');
  assert.ok(page);
  const origin = 'https://www.neargrowads.com';
  const canonical = `${origin}/tools/reminders`;
  const data = buildToolStructuredData(origin, canonical, page);
  const webPage = data['@graph'][0];
  const breadcrumb = data['@graph'][1];

  assert.equal(webPage['@type'], 'WebPage');
  assert.equal(webPage.url, canonical);
  assert.equal(webPage.isPartOf['@id'], `${origin}/tools#webpage`);
  assert.equal(breadcrumb['@type'], 'BreadcrumbList');
  assert.equal(breadcrumb.itemListElement?.[2]?.item, canonical);
});

test('describes Marketplace Profit using its supported marketplaces and actual calculator outputs', () => {
  const page = getToolSeoBySlug('marketplace-profit');
  assert.ok(page);

  assert.match(page.title, /Meesho, Flipkart & Amazon/);
  assert.match(page.description, /Meesho, Flipkart and Amazon/);
  assert.match(page.introduction, /Meesho, Flipkart and Amazon/);
  assert.ok(page.features.some((feature) => feature.includes('Meesho, Flipkart and Amazon')));
  assert.ok(page.features.some((feature) => feature.includes('settlement, net profit, margin')));
  assert.ok(page.features.some((feature) => feature.includes('PDF, Excel and Word')));
  assert.ok(page.faq.some(({ answer }) => answer.includes('editable examples')));
});
