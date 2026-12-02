import type { Request, Response as ExpressResponse } from 'express';
import { LEAD_EXPORT_TIME_ZONE } from './leadExport.ts';
import { resolveSeoAnalyticsDateRanges } from './googleSeoAnalytics.ts';

export interface SeoLeadCountResult {
  count: number;
  storage: 'supabase' | 'memory';
}

export function createSeoLeadCountHandler(dependencies: {
  requireOwner: (req: Request, res: ExpressResponse) => boolean;
  getCount: (startDate: string, endDate: string) => Promise<SeoLeadCountResult>;
  onError?: (error: unknown) => void;
}) {
  return async (req: Request, res: ExpressResponse): Promise<void> => {
    if (!dependencies.requireOwner(req, res)) return;
    res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
    res.setHeader('Vary', 'Cookie');

    if (typeof req.query.startDate !== 'string' || typeof req.query.endDate !== 'string') {
      res.status(400).json({ message: 'Provide a valid start and end date.' });
      return;
    }

    let ranges: ReturnType<typeof resolveSeoAnalyticsDateRanges>;
    try {
      ranges = resolveSeoAnalyticsDateRanges('custom', req.query.startDate, req.query.endDate);
    } catch {
      res.status(400).json({ message: 'Choose a valid, non-future date range of no more than 400 days.' });
      return;
    }

    try {
      const result = await dependencies.getCount(ranges.startDate, ranges.endDate);
      if (!Number.isSafeInteger(result.count) || result.count < 0 ||
        !['supabase', 'memory'].includes(result.storage)) {
        throw new Error('The aggregate lead count response was invalid.');
      }
      res.json({
        startDate: ranges.startDate,
        endDate: ranges.endDate,
        timeZone: LEAD_EXPORT_TIME_ZONE,
        count: result.count,
        storage: result.storage,
      });
    } catch (error) {
      dependencies.onError?.(error);
      res.status(503).json({ message: 'Aggregate lead counts are temporarily unavailable.' });
    }
  };
}
