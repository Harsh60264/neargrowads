import type { BlogPost } from './blogData';

type PublishableBlogPost = Pick<BlogPost, 'slug' | 'publishedDate'> & {
  status?: BlogPost['status'];
  isFeatured?: boolean;
};

function publicationTimestamp(value: string): number {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : Number.NEGATIVE_INFINITY;
}

export function sortBlogPostsByPublicationDate<T extends PublishableBlogPost>(posts: readonly T[]): T[] {
  return [...posts].sort((left, right) => {
    const leftTimestamp = publicationTimestamp(left.publishedDate);
    const rightTimestamp = publicationTimestamp(right.publishedDate);
    if (leftTimestamp !== rightTimestamp) return rightTimestamp > leftTimestamp ? 1 : -1;
    return left.slug < right.slug ? -1 : left.slug > right.slug ? 1 : 0;
  });
}

export function selectFeaturedBlogPost<T extends PublishableBlogPost>(
  posts: readonly T[],
): { post: T | undefined; manuallyFeatured: boolean } {
  const publishedPosts = sortBlogPostsByPublicationDate(posts.filter((post) => post.status !== 'draft'));
  const manuallyFeaturedPost = publishedPosts.find((post) => post.isFeatured === true);
  return {
    post: manuallyFeaturedPost ?? publishedPosts[0],
    manuallyFeatured: Boolean(manuallyFeaturedPost),
  };
}

export function filterBlogPostsByCategory<T extends Pick<BlogPost, 'category'>>(
  posts: readonly T[],
  category: string,
): T[] {
  const normalizedCategory = category.trim().toLocaleLowerCase();
  return posts.filter((post) => post.category.trim().toLocaleLowerCase() === normalizedCategory);
}

export function reconcileFeaturedBlogPosts<T extends PublishableBlogPost>(
  existingPosts: readonly T[],
  nextPosts: readonly T[],
  changedSlug: string,
): T[] {
  const previousFeatured = selectFeaturedBlogPost(existingPosts);
  const previousFeaturedSlug = previousFeatured.manuallyFeatured ? previousFeatured.post?.slug : undefined;
  const changedPost = nextPosts.find((post) => post.slug === changedSlug);
  const nextFeaturedSlug = changedPost?.status !== 'draft' && changedPost?.isFeatured
    ? changedPost.slug
    : previousFeaturedSlug === changedSlug ? undefined : previousFeaturedSlug;

  return nextPosts.map((post) => {
    const isFeatured = post.slug === nextFeaturedSlug;
    return post.isFeatured === isFeatured ? post : { ...post, isFeatured };
  });
}

export function publicationDateInputValue(value: string): string {
  const trimmed = value.trim();
  const isoDate = trimmed.match(/^(\d{4}-\d{2}-\d{2})(?:$|T)/)?.[1];
  if (isoDate) return isoDate;

  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function blogHasBeenUpdatedSincePublication(publishedDate: string, updatedAt?: string): boolean {
  if (!updatedAt) return false;
  const published = publicationDateInputValue(publishedDate);
  const updated = publicationDateInputValue(updatedAt);
  return Boolean(published && updated && published !== updated);
}

export function preserveBlogPublicationDate(existingDate: string, requestedDate: unknown): string {
  return typeof requestedDate === 'string' && requestedDate.trim()
    ? requestedDate.slice(0, 80)
    : existingDate;
}
