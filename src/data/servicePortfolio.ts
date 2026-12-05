import type { WebsiteService } from './websiteServices';

export interface WebsiteServiceCategory {
  slug: string;
  title: string;
  icon: string;
  displayOrder: number;
  showInMegaMenu: boolean;
  active?: boolean;
}

export const SERVICE_CATEGORIES: WebsiteServiceCategory[] = [
  { slug: 'digital-marketing-advertising', title: 'Digital Marketing & Advertising', icon: 'Megaphone', displayOrder: 0, showInMegaMenu: true },
  { slug: 'software-engineering-development', title: 'Software Engineering & Development', icon: 'Code2', displayOrder: 1, showInMegaMenu: true },
  { slug: 'ai-business-automation', title: 'AI & Business Automation', icon: 'Bot', displayOrder: 2, showInMegaMenu: true },
  { slug: 'cybersecurity-data-protection', title: 'Cybersecurity & Data Protection', icon: 'ShieldCheck', displayOrder: 3, showInMegaMenu: true },
  { slug: 'managed-it-services-support', title: 'Managed IT Services & Support', icon: 'Server', displayOrder: 4, showInMegaMenu: true },
  { slug: 'business-consulting-digital-transformation', title: 'Business Consulting & Digital Transformation', icon: 'BriefcaseBusiness', displayOrder: 5, showInMegaMenu: true },
  { slug: 'wildcard-advertising-network', title: 'Wildcard Service & Advertising Network', icon: 'Layers3', displayOrder: 6, showInMegaMenu: true },
];

export const BUSINESS_TYPES = [
  { id: 'local-businesses', label: 'Local businesses' },
  { id: 'multi-location', label: 'Multi-location businesses' },
  { id: 'ecommerce', label: 'E-commerce brands' },
  { id: 'b2b', label: 'B2B organizations' },
  { id: 'startups', label: 'Startups' },
  { id: 'professional-services', label: 'Professional services' },
  { id: 'enterprise', label: 'Enterprise teams' },
] as const;

const LEGACY_SERVICE_CATEGORIES: Record<string, string> = {
  'google-business-profile': 'digital-marketing-advertising',
  'local-seo': 'digital-marketing-advertising',
  'google-ads': 'digital-marketing-advertising',
  'social-media-marketing': 'digital-marketing-advertising',
  'seo-content-marketing': 'digital-marketing-advertising',
  'marketing-consultation': 'digital-marketing-advertising',
  'website-development': 'software-engineering-development',
  'ai-automation': 'ai-business-automation',
};

export function defaultServiceCategoryId(slug: string): string {
  return LEGACY_SERVICE_CATEGORIES[slug] ?? SERVICE_CATEGORIES[0].slug;
}

export function serviceCategoryId(service: Pick<WebsiteService, 'slug' | 'categoryId'>): string {
  return service.categoryId && SERVICE_CATEGORIES.some((category) => category.slug === service.categoryId)
    ? service.categoryId
    : defaultServiceCategoryId(service.slug);
}

export function orderedServiceCategories(categories?: WebsiteServiceCategory[]): WebsiteServiceCategory[] {
  const configured = new Map((categories ?? []).map((category) => [category.slug, category]));
  return SERVICE_CATEGORIES
    .map((category) => ({ ...category, ...configured.get(category.slug) }))
    .filter((category) => category.active !== false)
    .sort((left, right) => left.displayOrder - right.displayOrder || left.slug.localeCompare(right.slug));
}

export interface WebsiteServiceFilters {
  query: string;
  categoryId: string;
  businessType: string;
}

export function filterWebsiteServices(
  services: WebsiteService[],
  filters: WebsiteServiceFilters,
): WebsiteService[] {
  const query = filters.query.trim().toLocaleLowerCase();
  return services.filter((service) => {
    if (filters.categoryId !== 'all' && serviceCategoryId(service) !== filters.categoryId) return false;
    if (filters.businessType && !service.businessTypes?.includes(filters.businessType)) return false;
    if (!query) return true;
    const category = SERVICE_CATEGORIES.find((item) => item.slug === serviceCategoryId(service));
    const searchable = [
      service.title,
      service.shortDescription,
      service.introduction ?? '',
      service.problemStatement ?? '',
      service.badge,
      category?.title ?? '',
      ...(service.deliverables ?? []),
      ...(service.scope ?? []),
      ...(service.approach ?? []),
      ...(service.engagementOptions ?? []),
      ...(service.faqs ?? []).flatMap((faq) => [faq.question, faq.answer]),
      ...(service.searchKeywords ?? []),
      ...(service.businessTypes ?? []),
    ].join(' ').toLocaleLowerCase();
    return searchable.includes(query);
  });
}

export function countPublishedServicesByCategory(
  services: WebsiteService[],
  includeDrafts = false,
): Map<string, number> {
  return services.reduce((counts, service) => {
    if (service.status === 'published' || (includeDrafts && service.status === 'draft')) {
      const categoryId = serviceCategoryId(service);
      counts.set(categoryId, (counts.get(categoryId) ?? 0) + 1);
    }
    return counts;
  }, new Map<string, number>());
}
