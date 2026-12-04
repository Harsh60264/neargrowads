import { BLOG_POSTS, type BlogPost } from '../../data/blogData';

const publishedArticleServiceFallbacks: Record<string, string> = {
  'google-business-profile-optimization-for-local-growth': 'google-business-profile',
  'local-seo-vs-google-ads-guide': 'google-ads',
  'practical-ai-automation-for-small-business': 'ai-automation',
  'how-to-run-google-meta-ads-guide': 'google-ads',
};
const articlesWithoutRelevantService = new Set([
  'who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen',
]);

const STOP_WORDS = new Set([
  'about', 'after', 'also', 'been', 'being', 'between', 'from', 'have', 'into',
  'more', 'over', 'should', 'that', 'their', 'them', 'there', 'these', 'they',
  'this', 'through', 'under', 'very', 'what', 'when', 'where', 'which', 'while',
  'with', 'would', 'your',
]);

function tokens(value: string): Set<string> {
  return new Set(
    (value.toLowerCase().match(/[a-z0-9]{4,}/g) || []).filter((token) => !STOP_WORDS.has(token)),
  );
}

export function displayBlogSectionHeading(heading: string): string {
  return heading.replace(/^\s*(?:\d+(?:\.\d+)*[.)]\s*)+/, '').trim();
}

export interface BlogArticleHeading {
  id: string;
  title: string;
  level: 2 | 3 | 4;
  sectionIndex: number;
  paragraphIndex?: number;
  paragraphHeadingIndex?: number;
}

function stripHtml(value: string): string {
  const decodeCodePoint = (code: number) =>
    Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code: string) => decodeCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code: string) => decodeCodePoint(Number.parseInt(code, 16)))
    .replace(/\s+/g, ' ');
}

function headingSlug(value: string): string {
  return displayBlogSectionHeading(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'section';
}

export function buildBlogArticleHeadings(
  sections: readonly BlogPost['contentSections'][number][],
): BlogArticleHeading[] {
  const headings: Omit<BlogArticleHeading, 'id'>[] = [];

  sections.forEach((section, sectionIndex) => {
    const sectionTitle = displayBlogSectionHeading(section.heading);
    if (sectionTitle) headings.push({ title: sectionTitle, level: 2, sectionIndex });

    section.paragraphs.forEach((paragraph, paragraphIndex) => {
      const alignment = paragraph.match(/^:::align-(?:left|center|right)\n([\s\S]*?)\n:::$/);
      const content = alignment?.[1] ?? paragraph;
      const markdownHeading = content.match(/^(#{2,4})\s+(.+)$/);
      if (markdownHeading) {
        headings.push({
          title: stripHtml(markdownHeading[2]).trim(),
          level: markdownHeading[1].length as 2 | 3 | 4,
          sectionIndex,
          paragraphIndex,
          paragraphHeadingIndex: 0,
        });
        return;
      }

      const htmlHeadings = /<h([2-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
      let htmlMatch: RegExpExecArray | null;
      let paragraphHeadingIndex = 0;
      while ((htmlMatch = htmlHeadings.exec(content))) {
        const currentHeadingIndex = paragraphHeadingIndex++;
        const title = stripHtml(htmlMatch[2]).trim();
        if (!title) continue;
        headings.push({
          title,
          level: Number(htmlMatch[1]) as 2 | 3 | 4,
          sectionIndex,
          paragraphIndex,
          paragraphHeadingIndex: currentHeadingIndex,
        });
      }
    });
  });

  const slugCounts = new Map<string, number>();
  return headings.map((heading) => {
    const slug = headingSlug(heading.title);
    const occurrence = (slugCounts.get(slug) ?? 0) + 1;
    slugCounts.set(slug, occurrence);
    return {
      ...heading,
      id: `article-section-${slug}${occurrence > 1 ? `-${occurrence}` : ''}`,
    };
  });
}

function normalizeFaqText(value: string): string {
  return stripHtml(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function excludeFaqsAlreadyInArticle(
  faqs: readonly { question: string; answer: string }[],
  sections: readonly BlogPost['contentSections'][number][],
): { question: string; answer: string }[] {
  const articleText = normalizeFaqText(sections.flatMap((section) => [section.heading, ...section.paragraphs]).join(' '));
  return faqs.filter((faq) => {
    const question = normalizeFaqText(faq.question);
    return !question || !articleText.includes(question);
  });
}

export function resolveRelatedServiceSlug(post: Pick<BlogPost, 'slug' | 'relatedServiceSlug'>): string {
  if (articlesWithoutRelevantService.has(post.slug)) return '';

  const configuredSlug = post.relatedServiceSlug.trim();
  if (configuredSlug) return configuredSlug;

  return BLOG_POSTS.find((seedPost) => seedPost.slug === post.slug)?.relatedServiceSlug.trim() ||
    publishedArticleServiceFallbacks[post.slug] ||
    '';
}

export function selectRelatedBlogPosts(
  currentPost: BlogPost,
  posts: readonly BlogPost[],
  limit = 3,
): BlogPost[] {
  const currentCategory = currentPost.category.trim().toLocaleLowerCase();
  const currentTokens = tokens(`${currentPost.title} ${currentPost.excerpt}`);
  const currentKeywords = new Set((currentPost.focusKeywords || []).map((keyword) => keyword.trim().toLocaleLowerCase()).filter(Boolean));

  return posts
    .map((post, index) => {
      if (post.slug === currentPost.slug || post.status === 'draft') return { post, index, score: 0 };

      const postTokens = tokens(`${post.title} ${post.excerpt}`);
      const postKeywords = new Set((post.focusKeywords || []).map((keyword) => keyword.trim().toLocaleLowerCase()).filter(Boolean));
      const sharedTokens = [...currentTokens].filter((token) => postTokens.has(token)).length;
      const sharedKeywords = [...currentKeywords].filter((keyword) => postKeywords.has(keyword)).length;
      const sameCategory = currentCategory && post.category.trim().toLocaleLowerCase() === currentCategory;
      const score = (sameCategory ? 12 : 0) + sharedKeywords * 4 + Math.min(sharedTokens, 8);

      return { post, index, score };
    })
    .filter(({ post, score }) => post.slug !== currentPost.slug && post.status !== 'draft' && score > 0)
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .slice(0, Math.max(0, limit))
    .map(({ post }) => post);
}
