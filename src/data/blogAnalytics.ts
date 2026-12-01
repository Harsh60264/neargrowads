export interface BlogArticleViewCount {
  articleId: string;
  totalViews: number;
  viewsToday: number;
  viewsLast7Days: number;
  viewsLast30Days: number;
  trackingStartedAt: string;
}

export interface BlogAnalyticsSummary {
  trackingStartedAt: string;
  articles: BlogArticleViewCount[];
}

export interface BlogArticleAnalytics extends BlogArticleViewCount {
  publishedDate: string | null;
  dailyViews: { date: string; views: number }[];
}

export const BLOG_VIEW_DEDUPLICATION_MS = 30 * 60 * 1000;

export function getBlogViewEventId(
  articleId: string,
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  now = Date.now(),
  createId = () => crypto.randomUUID(),
): string {
  const key = `neargrow-blog-view:${articleId}`;
  const stored = storage.getItem(key);
  if (stored) {
    try {
      const event = JSON.parse(stored) as { id?: unknown; expiresAt?: unknown };
      if (typeof event.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(event.id) &&
        typeof event.expiresAt === 'number' && event.expiresAt > now &&
        event.expiresAt <= now + BLOG_VIEW_DEDUPLICATION_MS) return event.id;
    } catch {
      // Replace malformed session-only deduplication state with a fresh event id.
    }
  }
  const id = createId();
  storage.setItem(key, JSON.stringify({ id, expiresAt: now + BLOG_VIEW_DEDUPLICATION_MS }));
  return id;
}

export function formatBlogViewCount(value: number): string {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value);
}

export function validBlogViewCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}
