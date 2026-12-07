import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_BLOG_FOCUS_KEYWORD_LENGTH,
  MAX_BLOG_FOCUS_KEYWORDS,
  normalizeBlogFocusKeywordValues,
  parseBlogFocusKeywordInputs,
} from './blogFocusKeywords';

test('parses pasted comma-separated phrases, trims blanks, and deduplicates case-insensitively', () => {
  const result = parseBlogFocusKeywordInputs(
    'Google Business Profile optimization',
    ' Google Business Profile management, , how to optimize Google Business Profile, GOOGLE BUSINESS PROFILE MANAGEMENT ',
  );
  assert.deepEqual(result, {
    ok: true,
    keywords: [
      'Google Business Profile optimization',
      'Google Business Profile management',
      'how to optimize Google Business Profile',
    ],
  });
});

test('preserves a primary phrase including spaces and comma characters', () => {
  assert.deepEqual(parseBlogFocusKeywordInputs('local SEO, for small businesses', ''), {
    ok: true,
    keywords: ['local SEO, for small businesses'],
  });
});

test('requires a primary keyword when secondary phrases are entered', () => {
  const result = parseBlogFocusKeywordInputs('', 'Google Maps SEO, local SEO');
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /primary focus keyword/i);
});

test('rejects keywords longer than the CMS limit without truncating them', () => {
  const result = normalizeBlogFocusKeywordValues(['x'.repeat(MAX_BLOG_FOCUS_KEYWORD_LENGTH + 1)]);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /80 characters or fewer/);
});

test('rejects more unique keywords than the CMS limit', () => {
  const result = normalizeBlogFocusKeywordValues(
    Array.from({ length: MAX_BLOG_FOCUS_KEYWORDS + 1 }, (_, index) => `keyword ${index}`),
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /no more than 30/);
});

test('normalizes empty and duplicate stored values without losing phrase boundaries', () => {
  assert.deepEqual(normalizeBlogFocusKeywordValues(['  local SEO  ', '', 'LOCAL SEO', 'Google Maps SEO']), {
    ok: true,
    keywords: ['local SEO', 'Google Maps SEO'],
  });
});
