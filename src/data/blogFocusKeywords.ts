export const MAX_BLOG_FOCUS_KEYWORDS = 30;
export const MAX_BLOG_FOCUS_KEYWORD_LENGTH = 80;

export type BlogFocusKeywordsResult =
  | { ok: true; keywords: string[] }
  | { ok: false; error: string };

export function normalizeBlogFocusKeywordValues(value: unknown): BlogFocusKeywordsResult {
  if (!Array.isArray(value) || !value.every((keyword): keyword is string => typeof keyword === 'string')) {
    return { ok: false, error: 'Focus keywords must be a list of text values.' };
  }

  const keywords: string[] = [];
  const seen = new Set<string>();
  for (const rawKeyword of value) {
    const keyword = rawKeyword.trim();
    if (!keyword) continue;
    if (keyword.length > MAX_BLOG_FOCUS_KEYWORD_LENGTH) {
      return { ok: false, error: `Each focus keyword must be ${MAX_BLOG_FOCUS_KEYWORD_LENGTH} characters or fewer.` };
    }

    const normalized = keyword.toLowerCase();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    keywords.push(keyword);
    if (keywords.length > MAX_BLOG_FOCUS_KEYWORDS) {
      return { ok: false, error: `Use no more than ${MAX_BLOG_FOCUS_KEYWORDS} focus keywords.` };
    }
  }

  return { ok: true, keywords };
}

export function parseBlogFocusKeywordInputs(primary: string, secondary: string): BlogFocusKeywordsResult {
  const secondaryKeywords = secondary.split(',');
  if (!primary.trim() && secondaryKeywords.some((keyword) => keyword.trim())) {
    return { ok: false, error: 'Enter a primary focus keyword before adding secondary keywords.' };
  }
  return normalizeBlogFocusKeywordValues([primary, ...secondaryKeywords]);
}
