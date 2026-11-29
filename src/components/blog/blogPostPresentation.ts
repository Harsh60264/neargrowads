import type { BlogPost } from '../../data/blogData';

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
