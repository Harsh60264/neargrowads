import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import express from 'express';
import test from 'node:test';
import {
  createPublicDynamicPageHandler,
  isPublicDynamicPagePath,
  PUBLIC_DYNAMIC_PAGE_ROUTE_PATTERNS,
} from './publicDynamicPages';

test('publishes hardened public headers and an accessible SSR shell', async () => {
  const [configSource, appSource, serverSource] = await Promise.all([
    readFile(`${process.cwd()}/vercel.json`, 'utf8'),
    readFile(`${process.cwd()}/src/App.tsx`, 'utf8'),
    readFile(`${process.cwd()}/server.ts`, 'utf8'),
  ]);
  const config = JSON.parse(configSource) as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
  const publicHeaders = config.headers.find((entry) => entry.source === '/(.*)');
  assert.ok(publicHeaders);
  const headers = new Map(publicHeaders.headers.map((header) => [header.key, header.value]));
  assert.equal(headers.get('Strict-Transport-Security'), 'max-age=63072000; includeSubDomains');
  assert.equal(headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(headers.get('X-Frame-Options'), 'SAMEORIGIN');
  assert.equal(headers.get('Permissions-Policy'), 'camera=(), microphone=(), geolocation=(), payment=(self)');
  assert.equal(headers.get('Referrer-Policy'), 'strict-origin-when-cross-origin');
  assert.ok(headers.get('Content-Security-Policy-Report-Only')?.includes("frame-ancestors 'self'"));

  assert.match(appSource, /href="#main-content"/);
  assert.match(appSource, /id="main-content"/);
  assert.match(appSource, /Skip to main content/);
  assert.match(serverSource, /using the verified frontend fallback/);
  assert.match(serverSource, /existsSync\(appShellPath\)/);
  assert.match(serverSource, /process\.env\.VERCEL_ENV === 'preview'/);
  assert.match(serverSource, /PGRST205/);
  assert.match(serverSource, /SERVICE_CATEGORIES\.map/);
});

test('configures exact 301 redirects and validates dynamic routes before SPA fallbacks', async () => {
  const config = JSON.parse(await readFile(`${process.cwd()}/vercel.json`, 'utf8')) as {
    buildCommand: string;
    redirects: {
      source: string;
      destination: string;
      statusCode: number;
      has?: { type: string; value: string }[];
    }[];
    functions: Record<string, { includeFiles: string }>;
    rewrites: { source: string; destination: string }[];
  };

  assert.deepEqual(config.redirects, [
    {
      source: '/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen',
      destination: 'https://www.neargrowads.com/blog/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen',
      statusCode: 301,
    },
    {
      source: '/how-to-run-google-meta-ads-guide',
      destination: 'https://www.neargrowads.com/blog/how-to-run-google-meta-ads-guide',
      statusCode: 301,
    },
    {
      source: '/google-ads-boost',
      destination: 'https://www.neargrowads.com/services/google-ads',
      statusCode: 301,
    },
    {
      source: '/gmb-optimization',
      destination: 'https://www.neargrowads.com/services/google-business-profile',
      statusCode: 301,
    },
    {
      source: '/gmb-services-across-india',
      destination: 'https://www.neargrowads.com/services/google-business-profile',
      statusCode: 301,
    },
    {
      source: '/gmb-optimization-andhra-pradesh',
      destination: 'https://www.neargrowads.com/services/google-business-profile',
      statusCode: 301,
    },
    {
      source: '/gmb-optimization-tamil-nadu',
      destination: 'https://www.neargrowads.com/services/google-business-profile',
      statusCode: 301,
    },
    {
      source: '/gmb-optimization-west-bengal',
      destination: 'https://www.neargrowads.com/services/google-business-profile',
      statusCode: 301,
    },
    {
      source: '/hi/local-seo',
      destination: 'https://www.neargrowads.com/services/local-seo',
      statusCode: 301,
    },
    {
      source: '/store',
      destination: 'https://www.neargrowads.com/catalogue',
      statusCode: 301,
    },
    {
      source: '/5-simple-instagram-tips-to-grow-your-business-in-2026',
      destination: 'https://www.neargrowads.com/services/social-media-marketing',
      statusCode: 301,
    },
    {
      source: '/local-seo',
      destination: 'https://www.neargrowads.com/services/local-seo',
      statusCode: 301,
    },
    {
      source: '/digital-marketing-blog',
      destination: 'https://www.neargrowads.com/blog',
      statusCode: 301,
    },
    {
      source: '/google-ads-delhi',
      destination: 'https://www.neargrowads.com/services/google-ads',
      statusCode: 301,
    },
    {
      source: '/catalogue/gmb-audit',
      destination: 'https://www.neargrowads.com/gmb-audit',
      statusCode: 301,
    },
    {
      source: '/catalogue/gmb-audit/',
      destination: 'https://www.neargrowads.com/gmb-audit',
      statusCode: 301,
    },
    {
      source: '/catalogue/https-www-neargrowads-com-gmb-audit',
      destination: 'https://www.neargrowads.com/gmb-audit',
      statusCode: 301,
    },
    {
      source: '/catalogue/https-www-neargrowads-com-gmb-audit/',
      destination: 'https://www.neargrowads.com/gmb-audit',
      statusCode: 301,
    },
    {
      source: '/gmb-audit/',
      destination: 'https://www.neargrowads.com/gmb-audit',
      statusCode: 301,
    },
    {
      source: '/partners',
      destination: 'https://www.neargrowads.com/partners/localdrop',
      statusCode: 308,
    },
    {
      source: '/partners/',
      destination: 'https://www.neargrowads.com/partners/localdrop',
      statusCode: 308,
    },
    {
      source: '/',
      has: [{ type: 'host', value: 'neargrowads\\.com' }],
      destination: 'https://www.neargrowads.com/',
      statusCode: 308,
    },
    {
      source: '/:path*',
      has: [{ type: 'host', value: 'neargrowads\\.com' }],
      destination: 'https://www.neargrowads.com/:path*',
      statusCode: 308,
    },
  ]);
  const apexRootRedirectIndex = config.redirects.findIndex((redirect) =>
    redirect.source === '/' && redirect.has?.some((condition) => condition.type === 'host'),
  );
  const apexCatchallRedirectIndex = config.redirects.findIndex((redirect) =>
    redirect.source === '/:path*' && redirect.has?.some((condition) => condition.type === 'host'),
  );
  assert.ok(apexRootRedirectIndex >= 0 && apexRootRedirectIndex < apexCatchallRedirectIndex);
  assert.equal(config.buildCommand, 'npm run build:vercel');
  assert.equal(config.functions['api/handler.ts']?.includeFiles, 'dist/{app-shell.html,server/**}');
  assert.ok(!config.redirects.some((redirect) =>
    ['/gmb-optimization-bihar', '/gst-registration-delhi', '/refund-policy', '/jyoti-neargrow-ads-team'].includes(redirect.source),
  ));
  assert.ok(config.redirects.some((redirect) =>
    redirect.source === '/store' &&
    redirect.destination === 'https://www.neargrowads.com/catalogue' &&
    redirect.statusCode === 301,
  ));
  for (const source of [
    '/gmb-optimization-andhra-pradesh',
    '/gmb-optimization-tamil-nadu',
    '/gmb-optimization-west-bengal',
  ]) {
    assert.ok(config.redirects.some((redirect) =>
      redirect.source === source &&
      redirect.destination === 'https://www.neargrowads.com/services/google-business-profile' &&
      redirect.statusCode === 301,
    ));
  }

  const routes = new Map(config.rewrites.map((rewrite, index) => [rewrite.source, { ...rewrite, index }]));
  assert.equal(routes.get('/')?.destination, '/api/handler?__vercel_original_api_path=/');
  for (const pathname of [
    '/services', '/catalogue', '/blog', '/admin', '/work', '/about', '/contact',
    '/get-started', '/privacy-policy', '/terms-and-conditions', '/thank-you', '/houseofstrangers', '/tools',
  ]) {
    assert.equal(routes.get(pathname)?.destination,
      `/api/handler?__vercel_original_api_path=${pathname}`);
  }
  assert.equal(routes.get('/api/:path*')?.destination,
    '/api/handler?__vercel_original_api_path=/api/:path*');
  assert.equal(routes.get('/gmb-audit')?.destination,
    '/api/handler?__vercel_original_api_path=/gmb-audit');
  assert.equal(routes.get('/tools')?.destination,
    '/api/handler?__vercel_original_api_path=/tools');
  assert.equal(routes.get('/admin/:path*')?.destination,
    '/api/handler?__vercel_original_api_path=/admin/:path*');

  for (const prefix of ['/services', '/catalogue', '/blog']) {
    const rootRoute = routes.get(prefix);
    const dynamicRoute = routes.get(`${prefix}/:path*`);
    assert.ok(rootRoute && dynamicRoute);
    assert.ok(rootRoute.index < dynamicRoute.index);
    assert.equal(dynamicRoute.destination, `/api/handler?__vercel_original_api_path=${prefix}/:path*`);
  }
  const toolRoutes = routes.get('/tools/:path*');
  assert.ok(toolRoutes);
  assert.ok((routes.get('/tools')?.index ?? Number.MAX_SAFE_INTEGER) < toolRoutes.index);
  assert.equal(toolRoutes.destination, '/api/handler?__vercel_original_api_path=/tools/:path*');
  assert.deepEqual(routes.get('/sitemap.xml')?.destination,
    '/api/handler?__vercel_original_api_path=/sitemap.xml');
  assert.deepEqual(routes.get('/partners/localdrop')?.destination,
    '/api/handler?__vercel_original_api_path=/partners/localdrop');
  const serviceCatchAll = routes.get('/services/:path*');
  assert.ok(serviceCatchAll);
  for (const pathname of [
    '/partners/portal-preview',
    '/partners/dashboard',
    '/partners/recovery',
    '/partners/register',
    '/partners/login',
  ]) {
    const route = routes.get(pathname);
    assert.ok(route);
    assert.equal(route.destination, `/api/handler?__vercel_original_api_path=${pathname}`);
    assert.ok(route.index < serviceCatchAll.index);
  }
});

test('matches only routes inside the public dynamic page families', () => {
  for (const pathname of [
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
    '/tools',
    '/tools/photo-editor',
    '/admin',
    '/admin/explore-nearby',
    '/admin/security-monitoring',
    '/partners/localdrop',
    '/partners/portal-preview',
    '/partners/dashboard',
    '/partners/recovery',
    '/partners/register',
    '/partners/login',
    '/services/slug',
    '/services/slug/child',
    '/catalogue/slug',
    '/blog/slug',
    '/gmb-audit',
  ]) {
    assert.equal(isPublicDynamicPagePath(pathname), true);
  }
  for (const pathname of ['/partners', '/partners/other', '/services/', '/hi', '/sitemap.xml']) {
    assert.equal(isPublicDynamicPagePath(pathname), false);
  }
});

test('routes all public dynamic families through a status-aware page handler', async (context) => {
  const app = express();
  const renderedPaths: string[] = [];
  app.get([...PUBLIC_DYNAMIC_PAGE_ROUTE_PATTERNS], createPublicDynamicPageHandler(async (pathname) => {
    renderedPaths.push(pathname);
    return { found: true, html: '<!doctype html><div id="root"></div>' };
  }));
  const server = app.listen(0, '127.0.0.1');
  context.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  for (const pathname of [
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
    '/tools',
    '/tools/photo-editor',
    '/admin',
    '/admin/explore-nearby',
    '/admin/security-monitoring',
    '/partners/localdrop',
    '/partners/portal-preview',
    '/partners/dashboard',
    '/partners/recovery',
    '/partners/register',
    '/partners/login',
    '/services/service-slug',
    '/catalogue/package-slug',
    '/blog/article-slug',
    '/gmb-audit',
  ]) {
    const response: globalThis.Response = await fetch(`http://127.0.0.1:${address.port}${pathname}`);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /id="root"/);
  }
  assert.deepEqual(renderedPaths, [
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
    '/tools',
    '/tools/photo-editor',
    '/admin',
    '/admin/explore-nearby',
    '/admin/security-monitoring',
    '/partners/localdrop',
    '/partners/portal-preview',
    '/partners/dashboard',
    '/partners/recovery',
    '/partners/register',
    '/partners/login',
    '/services/service-slug',
    '/catalogue/package-slug',
    '/blog/article-slug',
    '/gmb-audit',
  ]);
});

test('returns 404 only when content resolution succeeds and finds no page', async (context) => {
  const app = express();
  app.get('/services/*', createPublicDynamicPageHandler(async () => ({
    found: false,
    html: '<!doctype html><title>Page Not Found</title>',
  })));
  const server = app.listen(0, '127.0.0.1');
  context.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  const response: globalThis.Response = await fetch(`http://127.0.0.1:${address.port}/services/missing`);
  assert.equal(response.status, 404);
  assert.match(await response.text(), /Page Not Found/);
});

test('returns 503 instead of a false 404 when content resolution fails', async (context) => {
  const app = express();
  app.get('/blog/*', createPublicDynamicPageHandler(async () => {
    throw new Error('Temporary CMS outage');
  }));
  const server = app.listen(0, '127.0.0.1');
  context.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  const response: globalThis.Response = await fetch(`http://127.0.0.1:${address.port}/blog/article`);
  assert.equal(response.status, 503);
  assert.equal(await response.text(), 'The requested page is temporarily unavailable.');
});
