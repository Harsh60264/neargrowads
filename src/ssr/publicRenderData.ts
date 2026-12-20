import type { ManagedBlogPost } from '../data/blogApi';
import type { CaseStudy } from '../data/caseStudiesData';
import type { SiteContent } from '../data/siteContent';
import type { ServiceCatalogueCategory, ServicePackage } from '../data/serviceCatalogue';
import type { WebsiteService } from '../data/websiteServices';
import type { WebsiteServiceCategory } from '../data/servicePortfolio';

export interface PublicCatalogueData {
  packages: ServicePackage[];
  categories: ServiceCatalogueCategory[];
  whatsappNumber: string;
}

export interface PublicInitialRenderData {
  pathname: string;
  siteContent: SiteContent;
  publicSeoMetadata?: {
    title: string;
    description: string;
  };
  blogPosts?: ManagedBlogPost[];
  websiteServices?: WebsiteService[];
  serviceCategories?: WebsiteServiceCategory[];
  caseStudies?: CaseStudy[];
  catalogue?: PublicCatalogueData;
}
