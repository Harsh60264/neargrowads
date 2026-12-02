import type { Request, Response } from 'express';

const PRODUCTION_ORIGIN = 'https://www.neargrowads.com';
const RATE_LIMIT_MS = 5 * 60 * 1000;
const MAX_URLS_PER_REQUEST = 25;

interface ProductionUrlResult {
  path: string;
  status: number;
  destination?: string;
}

export function createSeoHistoricalUrlCheckHandler(dependencies: {
  requireOwner: (req: Request, res: Response) => boolean;
  fetcher?: typeof fetch;
  now?: () => number;
}) {
  const fetcher = dependencies.fetcher ?? fetch;
  const now = dependencies.now ?? Date.now;
  let lastCheckStartedAt = 0;

  return async (req: Request, res: Response): Promise<void> => {
    if (!dependencies.requireOwner(req, res)) return;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Vary', 'Cookie');

    const body = req.body as { paths?: unknown } | undefined;
    if (!Array.isArray(body?.paths) || body.paths.length < 1 || body.paths.length > MAX_URLS_PER_REQUEST) {
      res.status(400).json({ message: `Submit between 1 and ${MAX_URLS_PER_REQUEST} production URL paths.` });
      return;
    }

    const paths: string[] = [];
    for (const value of body.paths) {
      if (typeof value !== 'string' || value.length > 2_048 ||
        !value.startsWith('/') || value.startsWith('//') ||
        /[?#\\\u0000-\u001f]/.test(value)) {
        res.status(400).json({ message: 'Only same-site URL paths without query strings or fragments can be checked.' });
        return;
      }
      const url = new URL(value, PRODUCTION_ORIGIN);
      if (url.origin !== PRODUCTION_ORIGIN || url.pathname !== value) {
        res.status(400).json({ message: 'Only normalized production URL paths can be checked.' });
        return;
      }
      if (!paths.includes(url.pathname)) paths.push(url.pathname);
    }

    const cooldownRemaining = RATE_LIMIT_MS - (now() - lastCheckStartedAt);
    if (lastCheckStartedAt && cooldownRemaining > 0) {
      res.setHeader('Retry-After', String(Math.ceil(cooldownRemaining / 1_000)));
      res.status(429).json({ message: 'Production URL checks are limited to one batch every five minutes.' });
      return;
    }
    lastCheckStartedAt = now();

    const results: ProductionUrlResult[] = [];
    for (let index = 0; index < paths.length; index += 3) {
      const batch = await Promise.all(paths.slice(index, index + 3).map(async (path): Promise<ProductionUrlResult> => {
        const url = `${PRODUCTION_ORIGIN}${path}`;
        try {
          const response = await fetcher(url, {
            method: 'GET',
            redirect: 'manual',
            credentials: 'omit',
            cache: 'no-store',
            signal: AbortSignal.timeout(8_000),
          });
          const location = response.headers.get('location');
          if (!location) return { path, status: response.status };
          const destination = new URL(location, url);
          return {
            path,
            status: response.status,
            destination: `${destination.host}${destination.pathname}`,
          };
        } catch {
          return { path, status: 0 };
        }
      }));
      results.push(...batch);
    }

    res.json({ checkedAt: new Date(now()).toISOString(), results });
  };
}
