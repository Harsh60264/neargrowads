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

export interface BlogCategoryFilterOption {
  name: string;
  articleCount: number;
}

export const ALL_BLOG_INSIGHTS_CATEGORY = 'All Insights';

export function countPublishedBlogPostsByCategory<T extends { name: string }>(
  categories: readonly T[],
  posts: readonly (Pick<BlogPost, 'category'> & { status?: BlogPost['status'] })[],
): Array<T & { articleCount: number }> {
  const counts = new Map<string, number>();
  for (const post of posts) {
    if (post.status !== 'published') continue;
    const key = post.category.trim().toLocaleLowerCase();
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return categories.map((category) => ({
    ...category,
    articleCount: counts.get(category.name.trim().toLocaleLowerCase()) ?? 0,
  }));
}

export function buildBlogCategoryFilterOptions(
  categories: readonly { name: string }[],
  posts: readonly Pick<BlogPost, 'category'>[],
): BlogCategoryFilterOption[] {
  const options = new Map<string, BlogCategoryFilterOption>();
  for (const category of categories) {
    const name = category.name.trim();
    const key = name.toLocaleLowerCase();
    if (name && !options.has(key)) options.set(key, { name, articleCount: 0 });
  }

  for (const post of posts) {
    const name = post.category.trim();
    const key = name.toLocaleLowerCase();
    if (!name) continue;
    const option = options.get(key);
    if (option) {
      option.articleCount += 1;
    } else {
      options.set(key, { name, articleCount: 1 });
    }
  }

  const configured = new Set(categories.map((category) => category.name.trim().toLocaleLowerCase()).filter(Boolean));
  const configuredOptions: BlogCategoryFilterOption[] = [];
  const legacyOptions: BlogCategoryFilterOption[] = [];
  for (const option of options.values()) {
    (configured.has(option.name.toLocaleLowerCase()) ? configuredOptions : legacyOptions).push(option);
  }
  legacyOptions.sort((left, right) => left.name.localeCompare(right.name));
  return [...configuredOptions, ...legacyOptions];
}

export function buildPublicBlogCategoryFilterOptions(
  categories: readonly { name: string }[],
  posts: readonly (Pick<BlogPost, 'category'> & { status?: string })[],
): BlogCategoryFilterOption[] {
  const publiclyPublishedPosts = posts.filter((post) =>
    post.status === undefined || post.status === 'published',
  );
  return buildBlogCategoryFilterOptions(categories, publiclyPublishedPosts)
    .filter((category) => category.articleCount > 0);
}

export function resolvePublicBlogCategory(
  selectedCategory: string,
  availableCategories: readonly BlogCategoryFilterOption[],
): string {
  if (selectedCategory.toLocaleLowerCase() === ALL_BLOG_INSIGHTS_CATEGORY.toLocaleLowerCase()) {
    return ALL_BLOG_INSIGHTS_CATEGORY;
  }
  return availableCategories.find((category) =>
    category.name.trim().toLocaleLowerCase() === selectedCategory.trim().toLocaleLowerCase(),
  )?.name ?? ALL_BLOG_INSIGHTS_CATEGORY;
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
