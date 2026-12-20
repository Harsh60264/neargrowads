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
  const bundle = await readFile(`${process.cwd()}/public/nga-tools/tools.js`, 'utf8');
  const installedCatalog = bundle.match(/wu=\[(.*?)\],Ed=/s);
  assert.ok(installedCatalog, 'Expected the supplied tool registry in the installed bundle.');
  const bundleIds = [...installedCatalog[1].matchAll(/\["([^"]+)","[^"]+"/g)].map((match) => match[1]);
  const ids = TOOL_SEO_PAGES.map((page) => page.id);
  const slugs = TOOL_SEO_PAGES.map((page) => page.slug);
  const titles = TOOL_SEO_PAGES.map((page) => page.title);
  const descriptions = TOOL_SEO_PAGES.map((page) => page.description);

  assert.equal(installedToolIds().length, 20);
  assert.equal(bundleIds.length, 20);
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
    assert.ok(page.introduction.length > 60, `${page.id} introductory content`);
    assert.equal(page.instructions.length, 3);
    assert.ok(page.features.length >= 3);
    assert.ok(page.faq.length >= 1);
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
