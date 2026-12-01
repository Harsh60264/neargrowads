import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOG_VIEW_DEDUPLICATION_MS, formatBlogViewCount, getBlogViewEventId, validBlogViewCount } from './blogAnalytics';

class MemoryStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
}

test('formats recorded views using readable Indian digit grouping', () => {
  assert.equal(formatBlogViewCount(0), '0');
  assert.equal(formatBlogViewCount(1245), '1,245');
});

test('accepts only safe non-negative integer view counts', () => {
  assert.equal(validBlogViewCount(0), true);
  assert.equal(validBlogViewCount(Number.MAX_SAFE_INTEGER), true);
  assert.equal(validBlogViewCount(-1), false);
  assert.equal(validBlogViewCount(1.5), false);
  assert.equal(validBlogViewCount(Number.MAX_SAFE_INTEGER + 1), false);
  assert.equal(validBlogViewCount('12'), false);
});

test('deduplicates article refreshes for a tab session and expires the event after thirty minutes', () => {
  const storage = new MemoryStorage();
  const firstId = 'c0a80123-4567-489a-8abc-0123456789ab';
  const secondId = 'd0a80123-4567-489a-8abc-0123456789ab';

  assert.equal(getBlogViewEventId('article-1234', storage, 1_000, () => firstId), firstId);
  assert.equal(getBlogViewEventId('article-1234', storage, 2_000, () => secondId), firstId);
  assert.equal(
    getBlogViewEventId('article-1234', storage, 1_000 + BLOG_VIEW_DEDUPLICATION_MS, () => secondId),
    secondId,
  );
});
