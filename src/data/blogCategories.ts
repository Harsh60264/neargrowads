export interface BlogCategory {
  name: string;
  slug: string;
  description: string;
  displayOrder?: number;
}

export function sortBlogCategories<T extends BlogCategory>(categories: readonly T[]): T[] {
  return [...categories].sort((left, right) => {
    const leftOrder = typeof left.displayOrder === 'number' && Number.isInteger(left.displayOrder)
      ? left.displayOrder
      : Number.MAX_SAFE_INTEGER;
    const rightOrder = typeof right.displayOrder === 'number' && Number.isInteger(right.displayOrder)
      ? right.displayOrder
      : Number.MAX_SAFE_INTEGER;
    return leftOrder - rightOrder || left.name.localeCompare(right.name);
  });
}

export const BLOG_CATEGORIES: BlogCategory[] = [
  { name: 'Google Business Profile & Local SEO', slug: 'google-business-profile-local-seo', description: 'Service-specific blog cluster; keep existing URLs and metadata unchanged', displayOrder: 1 },
  { name: 'SEO & Content Marketing', slug: 'seo-content-marketing', description: 'Service-specific blog cluster; keep existing URLs and metadata unchanged', displayOrder: 2 },
  { name: 'Google Ads & PPC Advertising', slug: 'google-ads-ppc-advertising', description: 'Service-specific blog cluster; keep existing URLs and metadata unchanged', displayOrder: 3 },
  { name: 'Meta Ads & Social Media Marketing', slug: 'meta-ads-social-media-marketing', description: 'Service-specific blog cluster; keep existing URLs and metadata unchanged', displayOrder: 4 },
  { name: 'Website Design & Development', slug: 'website-design-development', description: 'Service-specific blog cluster; keep existing URLs and metadata unchanged', displayOrder: 5 },
  { name: 'Custom Software, Apps & ERP', slug: 'custom-software-apps-erp', description: 'Service-specific blog cluster; keep existing URLs and metadata unchanged', displayOrder: 6 },
  { name: 'AI Chatbots, Automation & Analytics', slug: 'ai-chatbots-automation-analytics', description: 'Service-specific blog cluster; keep existing URLs and metadata unchanged', displayOrder: 7 },
  { name: 'Cybersecurity & Data Protection', slug: 'cybersecurity-data-protection', description: 'Service-specific blog cluster; keep existing URLs and metadata unchanged', displayOrder: 8 },
  { name: 'Managed IT Services & Support', slug: 'managed-it-services-support', description: 'Service-specific blog cluster; keep existing URLs and metadata unchanged', displayOrder: 9 },
  { name: 'Business Consulting & Digital Transformation', slug: 'business-consulting-digital-transformation', description: 'Service-specific blog cluster; keep existing URLs and metadata unchanged', displayOrder: 10 },
  { name: 'Branding, Creative & Video Marketing', slug: 'branding-creative-video-marketing', description: 'Service-specific blog cluster; keep existing URLs and metadata unchanged', displayOrder: 11 },
  { name: 'WildCard Service & Local Advertising', slug: 'wildcard-service-local-advertising', description: 'Service-specific blog cluster; keep existing URLs and metadata unchanged', displayOrder: 12 },
  { name: 'Business Growth', slug: 'business-growth', description: 'Actionable growth tips for startups, local businesses and entrepreneurs.', displayOrder: 13 },
  { name: 'Case Studies', slug: 'case-studies', description: 'Real client success stories, rankings, leads and growth results.', displayOrder: 14 },
  { name: 'Digital Marketing', slug: 'digital-marketing', description: 'PPC, lead generation, campaign optimization and marketing strategy.', displayOrder: 15 },
  { name: 'Healthcare Marketing', slug: 'healthcare-marketing', description: 'Marketing solutions for doctors, clinics, hospitals and healthcare providers.', displayOrder: 16 },
  { name: 'Hotels & Hospitality Marketing', slug: 'hotels-hospitality-marketing', description: 'Digital growth strategies for hotels, hospitality brands and travel businesses.', displayOrder: 17 },
  { name: 'Local SEO', slug: 'local-seo', description: 'Local search visibility, maps optimization and multi-location SEO.', displayOrder: 18 },
  { name: 'NearGrow Ads Updates', slug: 'neargrow-ads-updates', description: 'Company news, announcements and updates from NearGrow Ads.', displayOrder: 19 },
  { name: 'Real Estate Marketing', slug: 'real-estate-marketing', description: 'Digital marketing strategies for real estate businesses and property brands.', displayOrder: 20 },
  { name: 'Restaurant Marketing', slug: 'restaurant-marketing', description: 'Customer acquisition and visibility strategies for restaurants and dining brands.', displayOrder: 21 },
];
