import { sortBlogCategories, type BlogCategory } from './blogCategories';

export interface RecommendedBlogCategory extends BlogCategory {
  plannedTopicCount: number;
}

const categoryDescription = 'Service-specific blog cluster; keep existing URLs and metadata unchanged';

export const RECOMMENDED_BLOG_CATEGORIES: RecommendedBlogCategory[] = [
  { name: 'Google Business Profile & Local SEO', slug: 'google-business-profile-local-seo', description: categoryDescription, displayOrder: 1, plannedTopicCount: 10 },
  { name: 'SEO & Content Marketing', slug: 'seo-content-marketing', description: categoryDescription, displayOrder: 2, plannedTopicCount: 9 },
  { name: 'Google Ads & PPC Advertising', slug: 'google-ads-ppc-advertising', description: categoryDescription, displayOrder: 3, plannedTopicCount: 10 },
  { name: 'Meta Ads & Social Media Marketing', slug: 'meta-ads-social-media-marketing', description: categoryDescription, displayOrder: 4, plannedTopicCount: 10 },
  { name: 'Website Design & Development', slug: 'website-design-development', description: categoryDescription, displayOrder: 5, plannedTopicCount: 10 },
  { name: 'Custom Software, Apps & ERP', slug: 'custom-software-apps-erp', description: categoryDescription, displayOrder: 6, plannedTopicCount: 9 },
  { name: 'AI Chatbots, Automation & Analytics', slug: 'ai-chatbots-automation-analytics', description: categoryDescription, displayOrder: 7, plannedTopicCount: 10 },
  { name: 'Cybersecurity & Data Protection', slug: 'cybersecurity-data-protection', description: categoryDescription, displayOrder: 8, plannedTopicCount: 8 },
  { name: 'Managed IT Services & Support', slug: 'managed-it-services-support', description: categoryDescription, displayOrder: 9, plannedTopicCount: 8 },
  { name: 'Business Consulting & Digital Transformation', slug: 'business-consulting-digital-transformation', description: categoryDescription, displayOrder: 10, plannedTopicCount: 11 },
  { name: 'Branding, Creative & Video Marketing', slug: 'branding-creative-video-marketing', description: categoryDescription, displayOrder: 11, plannedTopicCount: 8 },
  { name: 'WildCard Service & Local Advertising', slug: 'wildcard-service-local-advertising', description: categoryDescription, displayOrder: 12, plannedTopicCount: 8 },
];

export const RECOMMENDED_CATEGORY_RENAMES = [
  {
    existingName: 'Google Business Profile',
    existingSlug: 'google-business-profile',
    targetSlug: 'google-business-profile-local-seo',
  },
  {
    existingName: 'Google Ads',
    existingSlug: 'google-ads',
    targetSlug: 'google-ads-ppc-advertising',
  },
  {
    existingName: 'Social Media Marketing',
    existingSlug: 'social-media-marketing',
    targetSlug: 'meta-ads-social-media-marketing',
  },
] as const;

export interface ExistingBlogCategoryMapping {
  title: string;
  currentCategory: string;
  recommendedCategory: string;
  articleUrl?: string;
}

export const EXISTING_BLOG_CATEGORY_MAPPINGS: ExistingBlogCategoryMapping[] = [
  {
    title: 'Google Ads vs Meta Ads: How Small Businesses Can Choose',
    currentCategory: 'Google Ads',
    recommendedCategory: 'Google Ads & PPC Advertising',
    articleUrl: 'https://www.neargrowads.com/blog/how-to-run-google-meta-ads-guide',
  },
  {
    title: "Who Invented Advertising? The Fascinating Story Behind Every Ad You've Ever Seen",
    currentCategory: 'Digital Marketing',
    recommendedCategory: 'Branding, Creative & Video Marketing',
    articleUrl: 'https://www.neargrowads.com/blog/who-invented-advertising-the-fascinating-story-behind-every-ad-youve-ever-seen',
  },
  {
    title: 'Google Business Profile Optimization: A Guide for Local Businesses',
    currentCategory: 'Business Growth',
    recommendedCategory: 'Google Business Profile & Local SEO',
    articleUrl: 'https://www.neargrowads.com/blog/google-business-profile-optimization-for-local-growth',
  },
  {
    title: 'Google Business Profile Optimization: A Playbook for Growing Brands',
    currentCategory: 'Google Maps & Multi-Location Search',
    recommendedCategory: 'Google Business Profile & Local SEO',
    articleUrl: 'https://www.neargrowads.com/blog/google-business-profile-optimization-guide',
  },
  {
    title: 'Local SEO vs. Google Ads: Which Strategy Should Your Business Prioritize?',
    currentCategory: 'Marketing Strategy',
    recommendedCategory: 'Google Business Profile & Local SEO',
  },
  {
    title: '5 Subtle Website Flaws That Silently Kill Inquiries on Mobile Devices',
    currentCategory: 'Website Development',
    recommendedCategory: 'Website Design & Development',
  },
  {
    title: 'Practical AI Automation for Small Businesses',
    currentCategory: 'AI & Automation',
    recommendedCategory: 'AI Chatbots, Automation & Analytics',
    articleUrl: 'https://www.neargrowads.com/blog/practical-ai-automation-for-small-business',
  },
];

export type CurrentBlogCategoryRecord = BlogCategory;

export interface CurrentBlogCategoryArticle {
  id: string;
  slug: string;
  title: string;
  category: string;
  status: 'draft' | 'published';
}

export interface PlannedBlogCategoryAssignment {
  articleId: string;
  slug: string;
  title: string;
  before: string;
  after: string;
}

export interface PlannedBlogCategoryUpdate {
  slug: string;
  before: BlogCategory;
  after: BlogCategory;
}

export interface BlogCategoryMigrationPlan {
  categoriesToReuse: BlogCategory[];
  categoriesToCreate: BlogCategory[];
  categoriesPreserved: BlogCategory[];
  categoryUpdates: PlannedBlogCategoryUpdate[];
  categoryRenames: PlannedBlogCategoryUpdate[];
  rollbackCategoryUpdates: PlannedBlogCategoryUpdate[];
  categoryConflicts: string[];
  assignments: PlannedBlogCategoryAssignment[];
  rollbackAssignments: PlannedBlogCategoryAssignment[];
  articleConflicts: string[];
  titleWarnings: string[];
  conflictFree: boolean;
}

export function buildFinalBlogCategoryList(
  categories: readonly BlogCategory[],
  plan: BlogCategoryMigrationPlan,
): BlogCategory[] | undefined {
  if (!plan.conflictFree) return undefined;
  const updatesBySlug = new Map(plan.categoryUpdates.map((update) => [update.slug, update.after]));
  const renamedSlugs = new Set(plan.categoryRenames.map((rename) => rename.before.slug));
  const finalCategories = [
    ...categories.map((category) => updatesBySlug.get(category.slug) ?? category),
    ...plan.categoriesToCreate,
  ];
  const recommendedSlugs = new Set(RECOMMENDED_BLOG_CATEGORIES.map((category) => category.slug));
  const strategic = finalCategories
    .filter((category) => recommendedSlugs.has(category.slug))
    .map((category) => {
      const recommended = RECOMMENDED_BLOG_CATEGORIES.find((item) => item.slug === category.slug);
      return recommended ? { ...category, displayOrder: recommended.displayOrder } : category;
    });
  const legacy = finalCategories
    .filter((category) => !recommendedSlugs.has(category.slug) && !renamedSlugs.has(category.slug))
    .sort((left, right) => left.name.localeCompare(right.name))
    .map((category, index) => ({ ...category, displayOrder: RECOMMENDED_BLOG_CATEGORIES.length + index + 1 }));
  const result = sortBlogCategories([...strategic, ...legacy]);
  if (new Set(result.map((category) => category.slug)).size !== result.length ||
    new Set(result.map((category) => normalized(category.name))).size !== result.length ||
    RECOMMENDED_BLOG_CATEGORIES.some((recommended) =>
      result.filter((category) => category.slug === recommended.slug && category.name === recommended.name).length !== 1,
    )) return undefined;
  return result;
}

export function applyBlogCategoryAssignments<T extends CurrentBlogCategoryArticle>(
  articles: readonly T[],
  assignments: readonly PlannedBlogCategoryAssignment[],
): T[] | undefined {
  const assignmentById = new Map<string, PlannedBlogCategoryAssignment>();
  const slugs = new Set<string>();
  for (const assignment of assignments) {
    if (assignmentById.has(assignment.articleId) || slugs.has(assignment.slug)) return undefined;
    assignmentById.set(assignment.articleId, assignment);
    slugs.add(assignment.slug);
  }
  const matchedIds = new Set<string>();
  const articleIds = new Set<string>();
  for (const article of articles) {
    if (articleIds.has(article.id)) return undefined;
    articleIds.add(article.id);
    const assignment = assignmentById.get(article.id);
    if (!assignment) continue;
    if (assignment.slug !== article.slug || assignment.title !== article.title ||
      article.status !== 'published' || assignment.before !== article.category) {
      return undefined;
    }
    matchedIds.add(article.id);
  }
  if (matchedIds.size !== assignments.length) return undefined;
  return articles.map((article) => {
    const assignment = assignmentById.get(article.id);
    return assignment ? { ...article, category: assignment.after } : article;
  });
}

function normalized(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function categorySnapshot(category: BlogCategory): BlogCategory {
  return {
    name: category.name,
    slug: category.slug,
    description: category.description,
    ...(category.displayOrder !== undefined ? { displayOrder: category.displayOrder } : {}),
  };
}

function slugFromBlogUrl(value: string): string | undefined {
  try {
    const url = new URL(value);
    const match = url.pathname.match(/^\/blog\/([^/]+)\/?$/);
    return url.protocol === 'https:' && match ? decodeURIComponent(match[1]) : undefined;
  } catch {
    return undefined;
  }
}

export function buildBlogCategoryMigrationPlan(input: {
  categories: readonly CurrentBlogCategoryRecord[];
  articles: readonly CurrentBlogCategoryArticle[];
  mappings?: readonly ExistingBlogCategoryMapping[];
}): BlogCategoryMigrationPlan {
  const mappings = input.mappings ?? EXISTING_BLOG_CATEGORY_MAPPINGS;
  const categoriesToReuse: BlogCategory[] = [];
  const categoriesToCreate: BlogCategory[] = [];
  const categoryUpdates: PlannedBlogCategoryUpdate[] = [];
  const categoryRenames: PlannedBlogCategoryUpdate[] = [];
  const categoryConflicts: string[] = [];

  for (const recommended of RECOMMENDED_BLOG_CATEGORIES) {
    const rename = RECOMMENDED_CATEGORY_RENAMES.find((item) => item.targetSlug === recommended.slug);
    const matches = input.categories.filter((category) =>
      category.slug === recommended.slug ||
      normalized(category.name) === normalized(recommended.name) ||
      (rename !== undefined && category.slug === rename.existingSlug),
    );
    if (matches.length > 1) {
      categoryConflicts.push(`${recommended.name}: multiple existing categories match its name or slug.`);
    } else if (matches.length === 1) {
      const existing = matches[0];
      const isExactMatch = existing.slug === recommended.slug && normalized(existing.name) === normalized(recommended.name);
      const isApprovedRename = rename !== undefined &&
        existing.slug === rename.existingSlug &&
        normalized(existing.name) === normalized(rename.existingName);
      if (!isExactMatch && !isApprovedRename) {
        categoryConflicts.push(`${recommended.name}: existing category name/slug mismatch requires review.`);
      } else {
        const before = categorySnapshot(existing);
        categoriesToReuse.push(before);
        const after: BlogCategory = {
          name: recommended.name,
          slug: recommended.slug,
          description: recommended.description,
          displayOrder: recommended.displayOrder,
        };
        if (isApprovedRename) {
          const update = { slug: existing.slug, before, after };
          categoryRenames.push(update);
          categoryUpdates.push(update);
        } else if (before.description !== after.description || before.displayOrder !== after.displayOrder) {
          categoryUpdates.push({ slug: existing.slug, before, after });
        }
      }
    } else {
      categoriesToCreate.push({
        name: recommended.name,
        slug: recommended.slug,
        description: recommended.description,
        displayOrder: recommended.displayOrder,
      });
    }
  }

  const assignments: PlannedBlogCategoryAssignment[] = [];
  const articleConflicts: string[] = [];
  const titleWarnings: string[] = [];
  const usedArticleIds = new Set<string>();

  for (const rename of categoryRenames) {
    for (const article of input.articles.filter((item) => normalized(item.category) === normalized(rename.before.name))) {
      const covered = mappings.some((mapping) => {
        const mappingSlug = mapping.articleUrl ? slugFromBlogUrl(mapping.articleUrl) : undefined;
        return (mappingSlug ? mappingSlug === article.slug : normalized(mapping.title) === normalized(article.title)) &&
          normalized(mapping.recommendedCategory) === normalized(rename.after.name);
      });
      if (!covered) {
        categoryConflicts.push(`${rename.before.name}: category rename would affect an article outside the approved mapping (${article.slug}).`);
      }
    }
  }

  for (const mapping of mappings) {
    const target = RECOMMENDED_BLOG_CATEGORIES.find(
      (category) => normalized(category.name) === normalized(mapping.recommendedCategory),
    );
    if (!target) {
      articleConflicts.push(`${mapping.title}: recommended category is not in the approved taxonomy.`);
      continue;
    }

    const requestedSlug = mapping.articleUrl ? slugFromBlogUrl(mapping.articleUrl) : undefined;
    if (mapping.articleUrl && !requestedSlug) {
      articleConflicts.push(`${mapping.title}: supplied article URL is not a valid HTTPS blog URL.`);
      continue;
    }
    const matches = input.articles.filter((article) => requestedSlug
      ? article.slug === requestedSlug
      : normalized(article.title) === normalized(mapping.title));
    if (matches.length !== 1) {
      articleConflicts.push(`${mapping.title}: expected one CMS article match; found ${matches.length}.`);
      continue;
    }

    const article = matches[0];
    const titleMatches = normalized(article.title) === normalized(mapping.title);
    if (!article.id.trim() || article.status !== 'published' ||
      (!requestedSlug && !titleMatches) ||
      normalized(article.category) !== normalized(mapping.currentCategory)) {
      articleConflicts.push(`${mapping.title}: CMS ID, title, published status, or current category did not match the mapping.`);
      continue;
    }
    if (requestedSlug && !titleMatches) {
      titleWarnings.push(`${mapping.title}: canonical slug matched, but the live title is "${article.title}". The live title will be preserved.`);
    }
    if (usedArticleIds.has(article.id)) {
      articleConflicts.push(`${mapping.title}: the same CMS article ID was matched more than once.`);
      continue;
    }
    usedArticleIds.add(article.id);
    assignments.push({
      articleId: article.id,
      slug: article.slug,
      title: article.title,
      before: article.category,
      after: target.name,
    });
  }

  const changes = assignments.filter((assignment) => assignment.before !== assignment.after);
  const rollbackAssignments = changes.map((assignment) => ({
    ...assignment,
    before: assignment.after,
    after: assignment.before,
  }));
  const rollbackCategoryUpdates = categoryUpdates.map((update) => ({
    slug: update.after.slug,
    before: update.after,
    after: update.before,
  }));
  const renamedCategorySlugs = new Set(categoryRenames.map((rename) => rename.before.slug));
  const categoriesPreserved = input.categories
    .filter((category) => !renamedCategorySlugs.has(category.slug) &&
      !RECOMMENDED_BLOG_CATEGORIES.some((recommended) =>
        category.slug === recommended.slug || normalized(category.name) === normalized(recommended.name),
      ))
    .map(categorySnapshot);
  return {
    categoriesToReuse,
    categoriesToCreate,
    categoriesPreserved,
    categoryUpdates,
    categoryRenames,
    rollbackCategoryUpdates,
    categoryConflicts,
    assignments,
    rollbackAssignments,
    articleConflicts,
    titleWarnings,
    conflictFree: categoryConflicts.length === 0 && articleConflicts.length === 0,
  };
}
