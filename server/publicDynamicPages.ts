import type { RequestHandler } from 'express';

export const PARTNER_AUTH_PAGE_PATHS = [
  '/partners/portal-preview',
  '/partners/dashboard',
  '/partners/recovery',
  '/partners/register',
  '/partners/login',
] as const;

const partnerAuthPagePaths = new Set<string>(PARTNER_AUTH_PAGE_PATHS);

export const PUBLIC_DYNAMIC_PAGE_ROUTE_PATTERNS = [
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
  '/tools/*',
  '/admin',
  '/admin/*',
  '/partners/localdrop',
  ...PARTNER_AUTH_PAGE_PATHS,
  '/gmb-audit',
  '/services/*',
  '/catalogue/*',
  '/blog/*',
] as const;

const staticPagePaths = new Set<string>(PUBLIC_DYNAMIC_PAGE_ROUTE_PATTERNS.filter((path) => !path.includes('*')));

export interface RenderedPublicDynamicPage {
  found: boolean;
  html: string;
}

export function isPublicDynamicPagePath(pathname: string): boolean {
  return staticPagePaths.has(pathname) || pathname.startsWith('/admin/') ||
    pathname === '/partners/localdrop' || pathname === '/gmb-audit' || partnerAuthPagePaths.has(pathname) ||
    /^\/tools\/.+$/.test(pathname) ||
    /^\/(?:services|catalogue|blog)\/.+$/.test(pathname);
}

export function createPublicDynamicPageHandler(
  renderPage: (pathname: string) => Promise<RenderedPublicDynamicPage>,
): RequestHandler {
  return async (request, response): Promise<void> => {
    try {
      const page = await renderPage(request.path);
      response.setHeader('Cache-Control', 'no-store');
      response.status(page.found ? 200 : 404).type('html').send(page.html);
    } catch (error) {
      console.error('[NearGrow Ads] Public dynamic page could not be resolved.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      response.status(503).type('text/plain').send('The requested page is temporarily unavailable.');
    }
  };
}
