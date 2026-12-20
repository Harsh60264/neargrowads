import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')) as {
  trailingSlash?: boolean;
  redirects: Array<{ source: string; destination: string; statusCode?: number }>;
  rewrites: Array<{ source: string; destination: string }>;
};

test('Vercel normalizes trailing slashes without changing canonical route rewrites', () => {
  assert.equal(config.trailingSlash, false);
  for (const source of [
    '/services', '/services/:path*', '/catalogue/:path*', '/blog/:path*', '/api/:path*', '/houseofstrangers',
    '/tools', '/tools/:path*',
  ]) {
    assert.ok(config.rewrites.some((rewrite) => rewrite.source === source), `Expected existing rewrite ${source}`);
  }
  assert.ok(!config.rewrites.some((rewrite) => ['/(.*)', '/:path*', '/:path+'].includes(rewrite.source)));
});

test('the public and admin Nearby APIs use the shared authenticated Vercel function route', () => {
  assert.ok(config.rewrites.some((rewrite) =>
    rewrite.source === '/api/:path*' &&
    rewrite.destination === '/api/handler?__vercel_original_api_path=/api/:path*',
  ));
});

test('the Partners root resolves to the existing public WildCard landing page', () => {
  for (const source of ['/partners', '/partners/']) {
    assert.ok(config.redirects.some((redirect) =>
      redirect.source === source &&
      redirect.destination === 'https://www.neargrowads.com/partners/localdrop' &&
      redirect.statusCode === 308,
    ), `Expected a permanent canonical redirect for ${source}`);
  }
});
