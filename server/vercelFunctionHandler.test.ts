import assert from 'node:assert/strict';
import test from 'node:test';
import { getVercelInitializationDiagnostic, restoreOriginalApiUrl } from './vercelFunctionHandler';

test('reports Preview configuration variable names without leaking error messages', () => {
  const diagnostic = getVercelInitializationDiagnostic(
    Object.assign(new Error('contains a secret value'), {
      name: 'PreviewConfigurationError',
      configurationVariable: 'SUPABASE_SERVICE_ROLE_KEY',
    }),
  );

  assert.deepEqual(diagnostic, {
    errorName: 'PreviewConfigurationError',
    errorCategory: 'preview_configuration',
    configurationVariable: 'SUPABASE_SERVICE_ROLE_KEY',
  });
  assert.equal(JSON.stringify(diagnostic).includes('secret'), false);
});

test('categorizes unknown initialization failures without logging their messages', () => {
  const diagnostic = getVercelInitializationDiagnostic(new Error('contains a credential'));

  assert.deepEqual(diagnostic, {
    errorName: 'Error',
    errorCategory: 'application_initialization',
  });
  assert.equal(JSON.stringify(diagnostic).includes('credential'), false);
});

test('restores nested API path and preserves the original query string', () => {
  const req = {
    url: '/api/handler?__vercel_original_api_path=%2Fapi%2Fadmin%2Fsession&filter=published&tag=one&tag=two',
  };

  assert.equal(restoreOriginalApiUrl(req), true);
  assert.equal(req.url, '/api/admin/session?filter=published&tag=one&tag=two');
});

test('restores the Nearby mobile and admin API paths through the shared Vercel rewrite', () => {
  const requests = [
    {
      url: '/api/handler?__vercel_original_api_path=%2Fapi%2Fnearby-listings&kind=offer&area=Central',
      expected: '/api/nearby-listings?kind=offer&area=Central',
    },
    {
      url: `/api/handler?__vercel_original_api_path=${encodeURIComponent(`/api/nearby-listings/${'00000000-0000-4000-8000-000000000001'}`)}`,
      expected: '/api/nearby-listings/00000000-0000-4000-8000-000000000001',
    },
    {
      url: '/api/handler?__vercel_original_api_path=%2Fapi%2Fadmin%2Fnearby-listings',
      expected: '/api/admin/nearby-listings',
    },
    {
      url: `/api/handler?__vercel_original_api_path=${encodeURIComponent('/api/admin/nearby-listings/00000000-0000-4000-8000-000000000001')}`,
      expected: '/api/admin/nearby-listings/00000000-0000-4000-8000-000000000001',
    },
  ];

  for (const { url, expected } of requests) {
    const req = { url };
    assert.equal(restoreOriginalApiUrl(req), true);
    assert.equal(req.url, expected);
  }
});

test('restores the explicit sitemap rewrite path', () => {
  const req = {
    url: '/api/handler?__vercel_original_api_path=%2Fsitemap.xml',
  };

  assert.equal(restoreOriginalApiUrl(req), true);
  assert.equal(req.url, '/sitemap.xml');
});

test('restores only known public dynamic page families', () => {
  for (const path of [
    '/',
    '/services',
    '/catalogue',
    '/work',
    '/about',
    '/blog',
    '/contact',
    '/get-started',
    '/privacy-policy',
    '/terms-and-conditions',
    '/thank-you',
    '/houseofstrangers',
    '/tools/photo-editor',
    '/admin',
    '/admin/security-monitoring',
    '/partners/portal-preview',
    '/partners/dashboard',
    '/partners/recovery',
    '/partners/register',
    '/partners/login',
    '/services/google-ads',
    '/catalogue/published-package',
    '/gmb-audit',
    '/blog/published-article',
  ]) {
    const req = { url: `/api/handler?__vercel_original_api_path=${encodeURIComponent(path)}` };

    assert.equal(restoreOriginalApiUrl(req), true);
    assert.equal(req.url, path);
  }
});

test('does not dispatch requests without an internal API path marker', () => {
  const req = { url: '/api/handler?filter=published' };

  assert.equal(restoreOriginalApiUrl(req), false);
  assert.equal(req.url, '/api/handler?filter=published');
});

test('rejects internal paths outside API and explicit page rewrites', () => {
  const req = {
    url: '/api/handler?__vercel_original_api_path=%2Fprivate',
  };

  assert.equal(restoreOriginalApiUrl(req), false);
  assert.equal(req.url, '/api/handler?__vercel_original_api_path=%2Fprivate');
});

test('rejects non-public paths passed as dynamic page rewrites', () => {
  for (const path of ['/hi', '/partners/unknown', '/services/', '/other/slug', '/services/a?x=1', '/services/a#top']) {
    const req = { url: `/api/handler?__vercel_original_api_path=${encodeURIComponent(path)}` };

    assert.equal(restoreOriginalApiUrl(req), false);
  }
});
