import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  analyzeSitemapPages,
  canAccessSeoManagement,
  CONFIGURED_SEO_REDIRECTS,
  getRedirectConfigurationIssues,
  parseCsvRows,
} from './seoManagementModel';

test('SEO redirect inventory stays aligned with Vercel redirect configuration', () => {
  const vercel = JSON.parse(readFileSync(new URL('../../../vercel.json', import.meta.url), 'utf8')) as {
    redirects: Array<{
      source: string;
      destination: string;
      statusCode: 301 | 308;
      has?: Array<{ type: string; value: string }>;
    }>;
  };
  const configured = vercel.redirects.map((redirect) => {
    const host = redirect.has?.find((condition) => condition.type === 'host')?.value.replaceAll('\\.', '.');
    return {
      source: redirect.source,
      destination: redirect.destination,
      statusCode: redirect.statusCode,
      ...(host ? { host } : {}),
    };
  });
  assert.deepEqual(CONFIGURED_SEO_REDIRECTS, configured);
  assert.deepEqual(getRedirectConfigurationIssues(CONFIGURED_SEO_REDIRECTS), []);
});

test('SEO Management access is restricted to the primary owner', () => {
  assert.equal(canAccessSeoManagement(true), true);
  assert.equal(canAccessSeoManagement(false), false);
  assert.equal(canAccessSeoManagement(undefined), false);
});

test('SEO Management preserves light-theme styling and is attached to the admin route', () => {
  const styles = readFileSync(new URL('../../index.css', import.meta.url), 'utf8');
  const adminPage = readFileSync(new URL('./AdminPage.tsx', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
  assert.match(styles, /html\[data-theme='light'\] \.admin-portal \.admin-seo-management/);
  assert.match(adminPage, /canAccessSeoManagement\(session\.user\?\.isPrimaryOwner\)/);
  assert.match(app, /currentPath === '\/admin\/seo-management'/);
});

test('redirect safety checks reject external targets, loops, duplicate sources, and private routes', () => {
  const issues = getRedirectConfigurationIssues([
    { source: '/old', destination: 'https://attacker.example/path', statusCode: 301 },
    { source: '/old', destination: '/old', statusCode: 301 },
    { source: '/admin/login', destination: '/', statusCode: 301 },
    { source: '/safe', destination: '/api/private', statusCode: 308 },
    { source: '/first', destination: '/middle', statusCode: 301 },
    { source: '/middle', destination: '/last', statusCode: 301 },
  ]);
  assert.equal(issues.length, 6);
  assert.ok(issues.some((issue) => issue.includes('canonical HTTPS origin')));
  assert.ok(issues.some((issue) => issue.includes('Duplicate redirect source')));
  assert.ok(issues.some((issue) => issue.includes('self-loop')));
  assert.ok(issues.some((issue) => issue.includes('private route')));
  assert.ok(issues.some((issue) => issue.includes('Redirect chain')));
});

test('CSV preview parser supports escaped quotes and embedded line breaks and rejects malformed fields', () => {
  assert.deepEqual(parseCsvRows('Page,Query\r\n"/blog/a","a ""quoted"" query"\r\n"/blog/b","line one\nline two"'), [
    ['Page', 'Query'],
    ['/blog/a', 'a "quoted" query'],
    ['/blog/b', 'line one\nline two'],
  ]);
  assert.throws(() => parseCsvRows('Name\n"unclosed'), /unclosed quoted field/);
});

test('sitemap audit distinguishes missing, duplicate and invalid metadata without treating sitemap inclusion as indexing', () => {
  const analysis = analyzeSitemapPages([
    {
      url: 'https://www.neargrowads.com/services',
      status: 200,
      title: 'Services',
      description: 'Our services',
      canonical: 'https://www.neargrowads.com/services',
      robots: 'index, follow',
    },
    {
      url: 'https://www.neargrowads.com/contact',
      status: 200,
      title: 'Services',
      description: '',
      canonical: 'https://neargrowads.com/contact',
      robots: 'noindex, nofollow',
    },
    {
      url: 'https://attacker.example/private',
      status: 200,
      title: '',
      description: '',
      canonical: '',
      robots: '',
    },
  ], 'https://www.neargrowads.com');

  assert.equal(analysis.indexableCount, 1);
  assert.equal(analysis.nonIndexableCount, 1);
  assert.deepEqual(analysis.invalidUrls, ['https://attacker.example/private']);
  assert.deepEqual(analysis.missingTitles, []);
  assert.deepEqual(analysis.missingDescriptions, ['https://www.neargrowads.com/contact']);
  assert.deepEqual(analysis.duplicateTitles, ['https://www.neargrowads.com/services', 'https://www.neargrowads.com/contact']);
  assert.deepEqual(analysis.invalidCanonicals, ['https://www.neargrowads.com/contact']);
});
