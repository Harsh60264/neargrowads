import type { ManagedBlogPost } from '../data/blogApi';
import type { CaseStudy } from '../data/caseStudiesData';
import type { SiteContent } from '../data/siteContent';
import type { ServiceCatalogueCategory, ServicePackage } from '../data/serviceCatalogue';
import type { WebsiteService } from '../data/websiteServices';

export interface PublicCatalogueData {
  packages: ServicePackage[];
  categories: ServiceCatalogueCategory[];
  whatsappNumber: string;
}

export interface PublicInitialRenderData {
  pathname: string;
  siteContent: SiteContent;
  blogPosts?: ManagedBlogPost[];
  websiteServices?: WebsiteService[];
  caseStudies?: CaseStudy[];
  catalogue?: PublicCatalogueData;
}
