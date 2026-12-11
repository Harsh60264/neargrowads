import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Check, Clock3, ExternalLink, FileSearch, LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import { DEFAULT_SITE_CONTENT, type ManagedPage, type SiteContent } from '../../data/siteContent';
import type { ManagedBlogPost } from '../../data/blogApi';
import { blogAuthorDisplayName } from '../../data/blogData';
import type { CaseStudy } from '../../data/caseStudiesData';
import type { WebsiteService } from '../../data/websiteServices';
import { SERVICES } from '../../data/servicesData';
import { publicServicePackagePath, type ServicePackage } from '../../data/serviceCatalogue';
import { cataloguePackageSeoDescription, cataloguePackageSeoTitle } from '../../data/catalogueSeo';
import type { SearchConsoleIndexingSnapshot, SearchConsoleUrlInspection } from '../../../shared/seoAnalytics';
import {
  analyzeSitemapPages,
  CONFIGURED_SEO_REDIRECTS,
  getServiceSeoHealthScore,
  inspectAnalyticsCsv,
  parseCsvRows,
  type SitemapPageResult,
} from './seoManagementModel';
import { AdminSeoSearchPerformance } from './AdminSeoSearchPerformance';
import { AdminSeoIndexingRecovery } from './AdminSeoIndexingRecovery';

type SeoTab = 'overview' | 'pages' | 'services' | 'blogs' | 'catalogue' | 'sitemap' | 'redirects' | 'technical' | 'search' | 'indexing-recovery' | 'activity';

const TABS: Array<{ id: SeoTab; label: string }> = [
  { id: 'overview', label: 'SEO Overview' },
  { id: 'pages', label: 'Page SEO' },
  { id: 'services', label: 'Services SEO' },
  { id: 'blogs', label: 'Blog SEO' },
  { id: 'catalogue', label: 'Catalogue SEO' },
  { id: 'sitemap', label: 'Sitemap' },
  { id: 'redirects', label: 'Redirects' },
  { id: 'technical', label: 'Technical Issues' },
  { id: 'search', label: 'Search Performance' },
  { id: 'indexing-recovery', label: 'Indexing Recovery' },
  { id: 'activity', label: 'SEO Activity History' },
];

const PAGE_LABELS: Array<{ key: ManagedPage; name: string; path: string }> = [
  { key: 'home', name: 'Homepage', path: '/' },
  { key: 'services', name: 'Services overview', path: '/services' },
  { key: 'catalogue', name: 'Catalogue', path: '/catalogue' },
  { key: 'work', name: 'Work & case studies', path: '/work' },
  { key: 'about', name: 'About', path: '/about' },
  { key: 'blog', name: 'Blog listing', path: '/blog' },
  { key: 'contact', name: 'Contact', path: '/contact' },
];

const STATIC_PUBLIC_PAGES = [
  { name: 'Get Started', path: '/get-started', title: 'Get Started | NearGrow Ads' },
  { name: 'WildCard delivery partners', path: '/partners/localdrop', title: 'NearGrow WildCard | Delivery Partner Opportunities | NearGrow Ads' },
];

interface Inventory {
  siteContent: SiteContent;
  publishedAt: string | null;
  blogs: ManagedBlogPost[];
  services: WebsiteService[];
  caseStudies: CaseStudy[];
  packages: ServicePackage[];
}

interface SeoPageRow {
  name: string;
  path: string;
  title: string;
  description: string;
  canonical: string;
  openGraphTitle: string;
  openGraphDescription: string;
  socialImage: string;
  source: string;
  updatedAt: string;
  status: 'published' | 'code-managed';
}

interface SitemapAudit {
  httpStatus: number;
  urlCount: number;
  checkedAt: string;
  pageResults: SitemapPageResult[];
  includedTypes: string[];
  error?: string;
}

interface ContentRevision {
  id: number;
  action: string;
  actorLabel: string;
  createdAt: string;
}

interface CatalogueTechnicalPage {
  id: string;
  url: string;
  status: number;
  title: string;
  description: string;
  canonical: string;
  robots: string;
  h1: string;
  h1Count: number;
  h1MatchesPackage: boolean;
  sitemapIncluded: boolean;
  indexable: boolean;
  serviceOfferSchema: boolean;
  directoryLinks: number;
  duplicateTitle: boolean;
  duplicateH1: boolean;
  error?: string;
}

interface CatalogueTechnicalAudit {
  checkedAt: string;
  sitemapStatus: number;
  pages: CatalogueTechnicalPage[];
}

interface JsonResponse {
  message?: string;
}

let lastSitemapAuditStartedAt = 0;

function catalogueInspectionStatus(inspection?: SearchConsoleUrlInspection): string {
  if (!inspection) return 'Not inspected by Search Console';
  if (inspection.error) return 'Inspection unavailable';
  if (inspection.googleCanonical && inspection.userCanonical &&
    inspection.googleCanonical !== inspection.userCanonical) return 'Canonical mismatch';
  return inspection.coverageState || inspection.indexingState || 'Unknown';
}

function csvCell(value: string | number | boolean): string {
  return `"${String(value).replaceAll('"', '""')}"`;
}

async function readJson<T>(response: Response, endpoint: string): Promise<T> {
  let data: T & JsonResponse;
  try {
    data = await response.json() as T & JsonResponse;
  } catch {
    throw new Error(`${endpoint} returned a non-JSON response (${response.status}).`);
  }
  if (!response.ok) {
    const message = response.status === 401
      ? 'Your admin session has expired. Sign in again to continue.'
      : response.status === 403
        ? 'Your account does not have permission to view this SEO data.'
        : data.message || `${endpoint} failed (${response.status}).`;
    throw new Error(message);
  }
  return data;
}

async function loadInventory(signal: AbortSignal): Promise<Inventory> {
  const [contentResponse, blogsResponse, servicesResponse, caseStudiesResponse, catalogueResponse] = await Promise.all([
    fetch('/api/admin/site-content', { credentials: 'same-origin', cache: 'no-store', signal }),
    fetch('/api/admin/blogs', { credentials: 'same-origin', cache: 'no-store', signal }),
    fetch('/api/services', { credentials: 'same-origin', cache: 'no-store', signal }),
    fetch('/api/case-studies', { credentials: 'same-origin', cache: 'no-store', signal }),
    fetch('/api/catalogue', { credentials: 'omit', cache: 'no-store', signal }),
  ]);
  const [content, blogs, services, caseStudies, catalogue] = await Promise.all([
    readJson<{ published?: SiteContent; content?: SiteContent; publishedAt?: string | null }>(contentResponse, 'Page SEO settings'),
    readJson<{ posts: ManagedBlogPost[] }>(blogsResponse, 'Blog inventory'),
    readJson<{ services: WebsiteService[] }>(servicesResponse, 'Published services'),
    readJson<{ caseStudies: CaseStudy[] }>(caseStudiesResponse, 'Published case studies'),
    readJson<{ packages: ServicePackage[] }>(catalogueResponse, 'Published catalogue packages'),
  ]);
  const siteContent = content.published ?? content.content;
  if (!siteContent) throw new Error('The Page Content Manager returned no published SEO settings.');
  if (!Array.isArray(blogs.posts) || !Array.isArray(services.services) || !Array.isArray(caseStudies.caseStudies) || !Array.isArray(catalogue.packages)) {
    throw new Error('One or more SEO inventory APIs returned an incomplete list.');
  }
  return {
    siteContent,
    publishedAt: content.publishedAt ?? null,
    blogs: blogs.posts,
    services: services.services.filter((service) => service.status === 'published'),
    caseStudies: caseStudies.caseStudies.filter((study) => study.status === 'published'),
    packages: catalogue.packages.filter((item) => item.status === 'published'),
  };
}

function readPageMetadata(html: string, url: string): SitemapPageResult {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  return {
    url,
    status: 200,
    title: parsed.querySelector('title')?.textContent?.trim() ?? '',
    description: parsed.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() ?? '',
    canonical: parsed.querySelector('link[rel="canonical"]')?.getAttribute('href')?.trim() ?? '',
    robots: parsed.querySelector('meta[name="robots"]')?.getAttribute('content')?.trim() ?? '',
    openGraphTitle: parsed.querySelector('meta[property="og:title"]')?.getAttribute('content')?.trim() ?? '',
    openGraphDescription: parsed.querySelector('meta[property="og:description"]')?.getAttribute('content')?.trim() ?? '',
    socialImage: parsed.querySelector('meta[property="og:image"]')?.getAttribute('content')?.trim() ?? '',
  };
}

async function requestSitemapPage(url: string): Promise<SitemapPageResult> {
  const response = await fetch(url, {
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'manual',
  });
  if (response.status !== 200) {
    return { url, status: response.status, title: '', description: '', canonical: '', robots: '' };
  }
  return readPageMetadata(await response.text(), url);
}

function routeType(path: string): string {
  if (path === '/services' || path.startsWith('/services/')) return 'Services';
  if (path === '/blog' || path.startsWith('/blog/')) return 'Blogs';
  if (path === '/catalogue' || path.startsWith('/catalogue/')) return 'Catalogue';
  if (path === '/partners/localdrop') return 'Partner opportunities';
  if (path === '/gmb-audit') return 'Service catalogue';
  return 'Core pages';
}

function formatDate(value: string | null | undefined): string {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Not recorded'
    : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function isValidCsvDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function titleFromService(service: WebsiteService): string {
  return `${service.title} | NearGrow Ads`;
}

function blogRecommendations(post: ManagedBlogPost): string[] {
  const recommendations: string[] = [];
  if (!post.metaTitle?.trim()) recommendations.push('Add a dedicated SEO title; the article title is currently used as a fallback.');
  if (!post.metaDescription?.trim()) recommendations.push('Add a meta description; the excerpt is currently used as a fallback.');
  if (!post.featuredImage) recommendations.push('Add a featured image for social previews.');
  if (post.featuredImage && !post.featuredImageAltText?.trim()) recommendations.push('Add descriptive alt text for the featured image.');
  if (!post.author?.name?.trim()) recommendations.push('Assign a visible author.');
  if (!(post.contentSections ?? []).some((section) => section.heading.trim())) recommendations.push('Add descriptive section headings.');
  const content = (post.contentSections ?? []).flatMap((section) => section.paragraphs).join(' ');
  if (!/<a\b[^>]*href=["']\//i.test(content)) recommendations.push('Review whether a useful internal link to a related service or guide fits this article.');
  if (!post.publishedDate) recommendations.push('Confirm the publication date is present.');
  if (!post.updatedAt) recommendations.push('Record an updated date when the article is substantively refreshed.');
  return recommendations;
}

export function AdminSeoManagement({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [activeTab, setActiveTab] = useState<SeoTab>('overview');
  const [inventory, setInventory] = useState<Inventory | null>(null);
  const [loading, setLoading] = useState(true);
  const [inventoryError, setInventoryError] = useState('');
  const [inventoryReloadCount, setInventoryReloadCount] = useState(0);
  const [sitemapAudit, setSitemapAudit] = useState<SitemapAudit | null>(null);
  const [validatingSitemap, setValidatingSitemap] = useState(false);
  const [sitemapError, setSitemapError] = useState('');
  const [catalogueAudit, setCatalogueAudit] = useState<CatalogueTechnicalAudit | null>(null);
  const [auditingCatalogue, setAuditingCatalogue] = useState(false);
  const [catalogueAuditError, setCatalogueAuditError] = useState('');
  const [catalogueInspections, setCatalogueInspections] = useState<Record<string, SearchConsoleUrlInspection>>({});
  const [catalogueInspectionOffset, setCatalogueInspectionOffset] = useState(0);
  const [loadingCatalogueInspection, setLoadingCatalogueInspection] = useState(false);
  const [catalogueInspectionError, setCatalogueInspectionError] = useState('');
  const [catalogueInspectionCheckedAt, setCatalogueInspectionCheckedAt] = useState('');
  const [redirectResults, setRedirectResults] = useState<Record<string, string>>({});
  const [verifyingRedirects, setVerifyingRedirects] = useState(false);
  const [redirectError, setRedirectError] = useState('');
  const [revisions, setRevisions] = useState<ContentRevision[] | null>(null);
  const [revisionsError, setRevisionsError] = useState('');
  const [loadingRevisions, setLoadingRevisions] = useState(false);
  const [csvReport, setCsvReport] = useState<{
    fileName: string;
    rowCount: number;
    columns: string[];
    preview: string[][];
    sourceLabel: string;
    validation: 'validated' | 'unrecognized';
    startDate: string;
    endDate: string;
  } | null>(null);
  const [csvStartDate, setCsvStartDate] = useState('');
  const [csvEndDate, setCsvEndDate] = useState('');
  const [csvError, setCsvError] = useState('');

  const refreshInventory = () => {
    setInventory(null);
    setCatalogueAudit(null);
    setCatalogueAuditError('');
    setCatalogueInspectionError('');
    setCatalogueInspections({});
    setCatalogueInspectionOffset(0);
    setCatalogueInspectionCheckedAt('');
    setInventoryReloadCount((count) => count + 1);
  };

  const runCatalogueTechnicalAudit = useCallback(async () => {
    if (!inventory || auditingCatalogue) return;
    setAuditingCatalogue(true);
    setCatalogueAuditError('');
    setCatalogueAudit(null);
    try {
      const [sitemapResponse, directoryResponse] = await Promise.all([
        fetch('/sitemap.xml', { credentials: 'omit', cache: 'no-store' }),
        fetch('/catalogue', { credentials: 'omit', cache: 'no-store' }),
      ]);
      if (!sitemapResponse.ok) throw new Error(`Sitemap request failed (${sitemapResponse.status}).`);
      if (!directoryResponse.ok) throw new Error(`Catalogue page request failed (${directoryResponse.status}).`);
      const sitemapXml = new DOMParser().parseFromString(await sitemapResponse.text(), 'application/xml');
      if (sitemapXml.querySelector('parsererror')) throw new Error('The sitemap response is not valid XML.');
      const sitemapUrls = new Set([...sitemapXml.querySelectorAll('url > loc')]
        .map((element) => element.textContent?.trim() ?? ''));
      const directoryDocument = new DOMParser().parseFromString(await directoryResponse.text(), 'text/html');
      const origin = window.location.origin;
      const catalogueLinks = new Map<string, number>();
      directoryDocument.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((anchor) => {
        try {
          const target = new URL(anchor.href, origin);
          if (target.origin === origin) catalogueLinks.set(target.href, (catalogueLinks.get(target.href) ?? 0) + 1);
        } catch {
          return;
        }
      });

      const pageResults: CatalogueTechnicalPage[] = [];
      for (let index = 0; index < inventory.packages.length; index += 4) {
        const batch = inventory.packages.slice(index, index + 4);
        pageResults.push(...await Promise.all(batch.map(async (item): Promise<CatalogueTechnicalPage> => {
          const path = publicServicePackagePath(item);
          const url = new URL(path, origin).href;
          try {
            const response = await fetch(url, {
              credentials: 'omit',
              cache: 'no-store',
              redirect: 'manual',
            });
            const html = response.status === 200 ? await response.text() : '';
            const page = new DOMParser().parseFromString(html, 'text/html');
            const title = page.querySelector('title')?.textContent?.trim() ?? '';
            const description = page.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() ?? '';
            const canonicalValue = page.querySelector('link[rel="canonical"]')?.getAttribute('href')?.trim() ?? '';
            const canonical = canonicalValue ? new URL(canonicalValue, url).href : '';
            const robots = [
              page.querySelector('meta[name="robots"]')?.getAttribute('content') ?? '',
              response.headers.get('x-robots-tag') ?? '',
            ].filter(Boolean).join('; ');
            const h1s = [...page.querySelectorAll('h1')].map((heading) => heading.textContent?.trim() ?? '');
            const schemas = [...page.querySelectorAll('script[type="application/ld+json"]')].flatMap((script) => {
              try {
                const schema = JSON.parse(script.textContent ?? '') as { '@graph'?: Array<Record<string, unknown>>; '@type'?: string };
                return schema['@graph'] ?? [schema];
              } catch {
                return [];
              }
            });
            const service = schemas.find((schema) => schema['@type'] === 'Service' && schema.name === item.title);
            const offer = service?.offers as { url?: string } | undefined;
            const pageTitleKey = title.toLocaleLowerCase();
            const h1Key = h1s[0]?.toLocaleLowerCase() ?? '';
            return {
              id: item.id,
              url,
              status: response.status,
              title,
              description,
              canonical,
              robots,
              h1: h1s[0] ?? '',
              h1Count: h1s.length,
              sitemapIncluded: sitemapUrls.has(url),
              indexable: response.status === 200 && !/noindex/i.test(robots),
              serviceOfferSchema: service?.url === url && offer?.url === url,
              h1MatchesPackage: h1s.length === 1 && h1s[0] === item.title,
              directoryLinks: catalogueLinks.get(url) ?? 0,
              duplicateTitle: inventory.packages.filter((candidate) =>
                cataloguePackageSeoTitle(candidate).toLocaleLowerCase() === pageTitleKey,
              ).length > 1,
              duplicateH1: inventory.packages.filter((candidate) =>
                candidate.title.toLocaleLowerCase() === h1Key,
              ).length > 1,
            };
          } catch (reason) {
            return {
              id: item.id,
              url,
              status: 0,
              title: '',
              description: '',
              canonical: '',
              robots: '',
              h1: '',
              h1Count: 0,
              h1MatchesPackage: false,
              sitemapIncluded: sitemapUrls.has(url),
              indexable: false,
              serviceOfferSchema: false,
              directoryLinks: catalogueLinks.get(url) ?? 0,
              duplicateTitle: false,
              duplicateH1: false,
              error: reason instanceof Error ? reason.message : 'The package page request failed.',
            };
          }
        })));
      }

      const titleCounts = new Map<string, number>();
      const h1Counts = new Map<string, number>();
      pageResults.forEach((result) => {
        if (result.title) titleCounts.set(result.title.toLocaleLowerCase(), (titleCounts.get(result.title.toLocaleLowerCase()) ?? 0) + 1);
        if (result.h1) h1Counts.set(result.h1.toLocaleLowerCase(), (h1Counts.get(result.h1.toLocaleLowerCase()) ?? 0) + 1);
      });
      setCatalogueAudit({
        checkedAt: new Date().toISOString(),
        sitemapStatus: sitemapResponse.status,
        pages: pageResults.map((result) => ({
          ...result,
          duplicateTitle: Boolean(result.title && (titleCounts.get(result.title.toLocaleLowerCase()) ?? 0) > 1),
          duplicateH1: Boolean(result.h1 && (h1Counts.get(result.h1.toLocaleLowerCase()) ?? 0) > 1),
        })),
      });
    } catch (reason) {
      setCatalogueAuditError(reason instanceof Error ? reason.message : 'Catalogue technical audit failed.');
    } finally {
      setAuditingCatalogue(false);
    }
  }, [auditingCatalogue, inventory]);

  useEffect(() => {
    if (activeTab === 'catalogue' && inventory && !catalogueAudit && !catalogueAuditError && !auditingCatalogue) {
      void runCatalogueTechnicalAudit();
    }
  }, [activeTab, auditingCatalogue, catalogueAudit, catalogueAuditError, inventory, runCatalogueTechnicalAudit]);

  const inspectCatalogueBatch = async () => {
    if (loadingCatalogueInspection || !inventory || catalogueInspectionOffset >= inventory.packages.length) return;
    setLoadingCatalogueInspection(true);
    setCatalogueInspectionError('');
    try {
      const response = await fetch(
        `/api/admin/seo-analytics/indexing?scope=catalogue&offset=${catalogueInspectionOffset}`,
        { credentials: 'same-origin', cache: 'no-store' },
      );
      const snapshot = await readJson<SearchConsoleIndexingSnapshot>(response, 'Catalogue Search Console inspection');
      const batch = Object.fromEntries(snapshot.inspections.map((inspection) => [inspection.url, inspection]));
      setCatalogueInspections((current) => ({ ...current, ...batch }));
      setCatalogueInspectionCheckedAt(snapshot.checkedAt);
      setCatalogueInspectionOffset((current) => current + snapshot.inspectionLimit);
    } catch (reason) {
      setCatalogueInspectionError(reason instanceof Error ? reason.message : 'Search Console package inspections are unavailable.');
    } finally {
      setLoadingCatalogueInspection(false);
    }
  };

  const downloadCatalogueAuditCsv = () => {
    if (!catalogueAudit || !inventory) return;
    const header = [
      'Package', 'URL', 'HTTP status', 'Sitemap included', 'Canonical URL', 'Canonical correct',
      'Robots directives', 'Indexable', 'Title', 'H1', 'H1 count', 'Duplicate title',
      'Duplicate H1', 'Service and Offer schema', 'Catalogue internal links',
      'H1 matches package title', 'Google Search Console status', 'Google-selected canonical', 'Recommended action',
    ];
    const rows = catalogueAudit.pages.map((result) => {
      const item = inventory.packages.find((candidate) => candidate.id === result.id);
      const inspection = catalogueInspections[result.url];
      const actions = [
        result.status !== 200 ? `Resolve HTTP ${result.status || 'request failure'}` : '',
        !result.sitemapIncluded ? 'Restore the canonical URL to the dynamic sitemap' : '',
        result.canonical !== result.url ? 'Correct the page self-canonical' : '',
        !result.indexable ? 'Remove unintended noindex or resolve non-200 response' : '',
        !result.title ? 'Add or restore the package-specific HTML title' : '',
        !result.description ? 'Add or restore the package-specific meta description' : '',
        result.duplicateTitle ? 'Review duplicate SEO title' : '',
        !result.h1MatchesPackage || result.duplicateH1 || result.h1Count !== 1 ? 'Ensure one unique package-specific H1' : '',
        !result.serviceOfferSchema ? 'Correct package Service/Offer structured data' : '',
        result.directoryLinks === 0 ? 'Add a crawlable category/catalogue link' : '',
        !inspection ? 'Check URL Inspection through the authorized Search Console dashboard' : '',
        inspection && !inspection.error && catalogueInspectionStatus(inspection) === 'Canonical mismatch'
          ? 'Review Google-selected canonical in Search Console; do not assume URL Inspection guarantees indexing'
          : '',
        inspection?.error ? 'Retry read-only Search Console inspection after access is available' : '',
      ].filter(Boolean);
      return [
        item?.title ?? 'Unknown package',
        result.url,
        result.status,
        result.sitemapIncluded,
        result.canonical,
        result.canonical === result.url,
        result.robots,
        result.indexable,
        result.title,
        result.h1,
        result.h1Count,
        result.duplicateTitle,
        result.duplicateH1,
        result.serviceOfferSchema,
        result.directoryLinks,
        result.h1MatchesPackage,
        catalogueInspectionStatus(inspection),
        inspection?.googleCanonical ?? '',
        actions.join('; ') || 'No technical issue found; monitor actual Google evidence and content quality.',
      ].map(csvCell).join(',');
    });
    const blob = new Blob([[header.map(csvCell).join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = `catalogue-indexing-readiness-${new Date(catalogueAudit.checkedAt).toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(downloadUrl);
  };

  useEffect(() => {
    setLoading(true);
    setInventoryError('');
    const controller = new AbortController();
    let active = true;
    void loadInventory(controller.signal)
      .then((data) => { if (active) setInventory(data); })
      .catch((reason: unknown) => {
        if (active && !(reason instanceof DOMException && reason.name === 'AbortError')) {
          setInventoryError(reason instanceof Error ? reason.message : 'The SEO inventory could not be loaded.');
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => {
      active = false;
      controller.abort();
    };
  }, [inventoryReloadCount]);

  const pageRows = useMemo<SeoPageRow[]>(() => {
    const baseOrigin = 'https://www.neargrowads.com';
    const rows: SeoPageRow[] = PAGE_LABELS.map(({ key, name, path }) => {
      const seo = inventory?.siteContent.seo[key] ?? DEFAULT_SITE_CONTENT.seo[key];
      return {
        name,
        path,
        title: seo.title,
        description: seo.description,
        canonical: `${baseOrigin}${path}`,
        openGraphTitle: seo.title,
        openGraphDescription: seo.description,
        socialImage: seo.ogImage || 'Default brand image',
        source: 'Page Content Manager',
        updatedAt: inventory?.publishedAt ? `Page content last published ${formatDate(inventory.publishedAt)}` : 'No publication date supplied',
        status: 'published',
      };
    });

    STATIC_PUBLIC_PAGES.forEach((page) => rows.push({
      name: page.name,
      path: page.path,
      title: page.title,
      description: '',
      canonical: `${baseOrigin}${page.path}`,
      openGraphTitle: page.title,
      openGraphDescription: '',
      socialImage: 'Default brand image',
      source: 'Application code',
      updatedAt: 'Code-managed',
      status: 'code-managed',
    }));

    (inventory?.services ?? []).forEach((service) => {
      const staticService = SERVICES.find((item) => item.slug === service.slug);
      const title = staticService?.seoTitle || titleFromService(service);
      const description = staticService?.seoDescription || service.shortDescription;
      rows.push({
        name: service.title,
        path: `/services/${service.slug}`,
        title,
        description,
        canonical: `${baseOrigin}/services/${service.slug}`,
        openGraphTitle: title,
        openGraphDescription: description,
        socialImage: 'Default brand image',
        source: 'Published Services CMS + application code',
        updatedAt: 'Not supplied by the service record',
        status: 'published',
      });
    });

    (inventory?.blogs ?? []).filter((post) => post.status === 'published').forEach((post) => {
      const title = post.metaTitle?.trim() || post.title;
      const description = post.metaDescription?.trim() || post.excerpt;
      rows.push({
        name: post.title,
        path: `/blog/${post.slug}`,
        title,
        description,
        canonical: `${baseOrigin}/blog/${post.slug}`,
        openGraphTitle: post.socialTitle?.trim() || title,
        openGraphDescription: description,
        socialImage: post.socialImage || post.featuredImage || 'Default brand image',
        source: 'Blog Management',
        updatedAt: formatDate(post.updatedAt || post.publishedDate),
        status: 'published',
      });
    });

    (inventory?.packages ?? []).forEach((item) => {
      const path = publicServicePackagePath(item);
      rows.push({
        name: item.title,
        path,
        title: cataloguePackageSeoTitle(item),
        description: cataloguePackageSeoDescription(item),
        canonical: `${baseOrigin}${path}`,
        openGraphTitle: cataloguePackageSeoTitle(item),
        openGraphDescription: cataloguePackageSeoDescription(item),
        socialImage: item.imageUrl || 'Default brand image',
        source: 'Published Catalogue CMS + application code',
        updatedAt: formatDate(item.updatedAt),
        status: 'published',
      });
    });

    return rows;
  }, [inventory]);

  const audit = useMemo(
    () => sitemapAudit ? analyzeSitemapPages(sitemapAudit.pageResults, 'https://www.neargrowads.com') : null,
    [sitemapAudit],
  );

  const runSitemapAudit = async () => {
    const now = Date.now();
    const cooldownRemaining = 5 * 60 * 1000 - (now - lastSitemapAuditStartedAt);
    if (cooldownRemaining > 0) {
      const minutes = Math.ceil(cooldownRemaining / 60_000);
      setSitemapError(`The controlled sitemap audit can run once every five minutes. Try again in about ${minutes} minute${minutes === 1 ? '' : 's'}.`);
      return;
    }
    lastSitemapAuditStartedAt = now;
    setValidatingSitemap(true);
    setSitemapError('');
    setSitemapAudit(null);
    try {
      const response = await fetch('/sitemap.xml', { credentials: 'omit', cache: 'no-store' });
      if (!response.ok) throw new Error(`Sitemap request failed (${response.status}).`);
      const xmlText = await response.text();
      if (xmlText.length > 1_000_000) throw new Error('The sitemap exceeds the 1 MB safety limit; no page checks were started.');
      const xml = new DOMParser().parseFromString(xmlText, 'application/xml');
      if (xml.querySelector('parsererror')) throw new Error('The sitemap response is not valid XML.');
      const locations = [...xml.querySelectorAll('url > loc')].map((element) => element.textContent?.trim() ?? '');
      if (locations.length > 50) throw new Error(`The sitemap contains ${locations.length} URLs; the controlled audit limit is 50. No page checks were started.`);

      const validUrls: string[] = [];
      const invalidUrls: string[] = [];
      for (const location of locations) {
        try {
          const url = new URL(location);
          if (url.origin !== window.location.origin || url.username || url.password || url.search || url.hash) {
            invalidUrls.push(location);
          } else {
            validUrls.push(url.href);
          }
        } catch {
          invalidUrls.push(location);
        }
      }

      const pageResults: SitemapPageResult[] = [];
      for (let index = 0; index < validUrls.length; index += 4) {
        const batch = validUrls.slice(index, index + 4);
        const batchResults = await Promise.all(batch.map(async (url) => {
          try {
            return await requestSitemapPage(url);
          } catch {
            return { url, status: 0, title: '', description: '', canonical: '', robots: '' };
          }
        }));
        pageResults.push(...batchResults);
      }

      const combinedResults = [
        ...pageResults,
        ...invalidUrls.map((url) => ({ url, status: 0, title: '', description: '', canonical: '', robots: '' })),
      ];
      const includedTypes = [...new Set(validUrls.map((url) => routeType(new URL(url).pathname)))];
      setSitemapAudit({
        httpStatus: response.status,
        urlCount: locations.length,
        checkedAt: new Date().toISOString(),
        pageResults: [
          ...combinedResults,
        ],
        includedTypes,
      });
    } catch (reason) {
      setSitemapError(reason instanceof Error ? reason.message : 'Sitemap validation failed.');
    } finally {
      setValidatingSitemap(false);
    }
  };

  const verifyRedirects = async () => {
    setVerifyingRedirects(true);
    setRedirectError('');
    const results: Record<string, string> = {};
    for (const redirect of CONFIGURED_SEO_REDIRECTS) {
      if (redirect.host) {
        results[redirect.source] = 'Host-specific: verify from a non-www request';
        continue;
      }
      try {
        const response = await fetch(redirect.source, {
          method: 'GET',
          credentials: 'omit',
          cache: 'no-store',
          redirect: 'manual',
        });
        const location = response.headers.get('location');
        const expected = new URL(redirect.destination, window.location.origin).href;
        const actual = location ? new URL(location, window.location.origin).href : '';
        results[redirect.source] = response.status === redirect.statusCode && actual === expected
          ? `Verified ${response.status} to ${actual}`
          : `Mismatch: HTTP ${response.status}${location ? ` to ${actual}` : ''}`;
      } catch (reason) {
        results[redirect.source] = reason instanceof Error ? `Request failed: ${reason.message}` : 'Request failed.';
      }
    }
    setRedirectResults(results);
    setVerifyingRedirects(false);
  };

  const loadRevisions = async () => {
    setLoadingRevisions(true);
    setRevisionsError('');
    try {
      const response = await fetch('/api/admin/site-content/revisions', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const data = await readJson<{ revisions?: ContentRevision[] }>(response, 'SEO revision history');
      if (!Array.isArray(data.revisions)) throw new Error('The content API returned no revision history.');
      setRevisions(data.revisions);
    } catch (reason) {
      setRevisionsError(reason instanceof Error ? reason.message : 'SEO revision history could not be loaded.');
    } finally {
      setLoadingRevisions(false);
    }
  };

  const importCsvReport = async (file: File | undefined) => {
    setCsvReport(null);
    setCsvError('');
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv') || file.size > 5 * 1024 * 1024) {
      setCsvError('Choose a CSV report no larger than 5 MB.');
      return;
    }
    if (!isValidCsvDate(csvStartDate) || !isValidCsvDate(csvEndDate) ||
      csvStartDate > csvEndDate) {
      setCsvError('Enter the report’s inclusive start and end dates before importing.');
      return;
    }
    try {
      const text = (await file.text()).replace(/^\uFEFF/, '');
      const rows = parseCsvRows(text);
      const inspected = inspectAnalyticsCsv(file.name, rows);
      if (!inspected.columns.some((column) => column.trim()) || !inspected.dataRows.length) {
        throw new Error('The CSV must include a header row and at least one data row.');
      }
      if (inspected.validation === 'unrecognized' &&
        inspected.dataRows.some((row) => row.length !== inspected.columns.length)) {
        throw new Error('The CSV data rows do not match the header column count.');
      }
      setCsvReport({
        fileName: file.name,
        rowCount: inspected.dataRows.length,
        columns: inspected.columns,
        preview: inspected.dataRows.slice(0, 5),
        sourceLabel: inspected.sourceLabel,
        validation: inspected.validation,
        startDate: csvStartDate,
        endDate: csvEndDate,
      });
    } catch (reason) {
      setCsvError(reason instanceof Error ? reason.message : 'The CSV report could not be parsed.');
    }
  };

  const publicPageCount = inventory ? pageRows.length : null;
  const publishedBlogs = inventory?.blogs.filter((post) => post.status === 'published') ?? [];
  const pageMissingTitles = audit?.missingTitles.length ?? null;
  const pageMissingDescriptions = audit?.missingDescriptions.length ?? null;
  const duplicateMetadata = (audit?.duplicateTitles.length ?? 0) + (audit?.duplicateDescriptions.length ?? 0);
  const invalidCanonicals = audit?.invalidCanonicals.length ?? null;
  const indexablePages = audit?.indexableCount ?? null;
  const nonIndexablePages = audit?.nonIndexableCount ?? null;
  const failedSitemapResponses = sitemapAudit?.pageResults.filter((result) => result.status !== 200).length ?? null;
  const technicalIssueCount = audit && sitemapAudit
    ? audit.invalidUrls.length + audit.duplicateUrls.length + audit.missingTitles.length +
      audit.missingDescriptions.length + audit.duplicateTitles.length +
      audit.duplicateDescriptions.length + audit.invalidCanonicals.length +
      (failedSitemapResponses ?? 0)
    : null;

  const metric = (label: string, value: string | number, detail: string) => (
    <article key={label} className="min-w-0 rounded-2xl border border-[#304135] bg-[#131D16] p-4">
      <p className="text-[11px] font-medium text-[#A9B8AD]">{label}</p>
      <p className="mt-1 break-words text-xl font-bold text-[#ECF3EE]">{value}</p>
      <p className="mt-1 text-[10px] leading-4 text-[#819087]">{detail}</p>
    </article>
  );

  const panel = 'rounded-2xl border border-[#304135] bg-[#131D16] p-4 sm:p-5';
  const button = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#405648] px-3 py-2 text-xs font-semibold text-[#D7E3D9] transition hover:border-[#67D8B7] hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50';
  const rowsFromAudit = new Map<string, SitemapPageResult>();
  (sitemapAudit?.pageResults ?? []).forEach((result) => {
    try {
      const url = new URL(result.url, 'https://www.neargrowads.com');
      if (url.origin === 'https://www.neargrowads.com') rowsFromAudit.set(url.pathname, result);
    } catch {
      return;
    }
  });
  const showError = (message: string) => message && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-950/25 p-3 text-xs leading-5 text-rose-200">{message}</p>;

  return (
    <section className="admin-seo-management min-w-0 space-y-5 text-[#ECF3EE]" aria-label="SEO Management">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">SEO Management</h2>
          <p className="mt-1 max-w-3xl text-xs leading-5 text-[#A9B8AD]">Read-only inventory and controlled checks. Existing CMS editors remain the source of truth for saved metadata; code-managed settings are identified below.</p>
        </div>
        <button type="button" className={button} onClick={() => void refreshInventory()} disabled={loading}>
          {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Refresh inventory
        </button>
      </div>

      <nav aria-label="SEO Management sections" className="flex min-w-0 flex-wrap gap-2">
        {TABS.map((tab) => (
          <button
            type="button"
            key={tab.id}
            aria-current={activeTab === tab.id ? 'page' : undefined}
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-10 rounded-xl border px-3 py-2 text-xs font-semibold transition ${activeTab === tab.id ? 'border-[#67D8B7] bg-[#67D8B7]/10 text-[#A4F2CE]' : 'border-[#304135] text-[#A9B8AD] hover:text-white'}`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {inventoryError && showError(inventoryError)}

      {activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {metric('Public pages in current inventory', publicPageCount ?? '—', 'Includes current published service, blog, and catalogue routes; sitemap audit is the URL source of truth.')}
            {metric('Indexable pages', indexablePages ?? 'Not audited', indexablePages === null ? 'Run the controlled sitemap audit.' : 'HTTP 200 with no noindex directive in the checked sitemap set.')}
            {metric('Non-indexable sitemap URLs', nonIndexablePages ?? 'Not audited', 'Sitemap membership is not proof of Google indexing.')}
            {metric('Published services', inventory ? inventory.services.length : '—', 'Current response from the published services API.')}
            {metric('Published catalogue packages', inventory ? inventory.packages.length : '—', 'Current published package inventory.')}
            {metric('Published blogs', inventory ? publishedBlogs.length : '—', 'Current authorized Blog Management records.')}
            {metric('Published case studies', inventory ? inventory.caseStudies.length : '—', 'Current published case-study API records.')}
            {metric('Pages missing SEO titles', pageMissingTitles ?? 'Not audited', pageMissingTitles === null ? 'Checked during the controlled sitemap audit.' : 'From page titles returned by the live page audit.')}
            {metric('Pages missing meta descriptions', pageMissingDescriptions ?? 'Not audited', pageMissingDescriptions === null ? 'Checked during the controlled sitemap audit.' : 'From meta descriptions returned by the live page audit.')}
            {metric('Duplicate titles / descriptions', audit ? duplicateMetadata : 'Not audited', 'Duplicate values are reported separately in Technical Issues.')}
            {metric('Invalid canonical URLs', invalidCanonicals ?? 'Not audited', 'Checked against each sitemap URL during the live page audit.')}
            {metric('Technical SEO issues', technicalIssueCount ?? 'Not audited', 'Counted from the last controlled sitemap and metadata check.')}
            {metric('Broken internal links', 'Not checked', 'Link targets are not crawled by this dashboard.')}
            {metric('Sitemap URL count', sitemapAudit ? sitemapAudit.urlCount : 'Not audited', 'Sitemap URLs are not a Google indexing report.')}
            {metric('Last completed audit', sitemapAudit ? formatDate(sitemapAudit.checkedAt) : 'Not run', 'Timestamp is local to this admin session.')}
            {metric('Configured redirects', CONFIGURED_SEO_REDIRECTS.length, 'Code-managed Vercel redirects; this dashboard does not edit deployment config.')}
          </div>
          <div className={`${panel} flex flex-wrap items-start gap-3`}>
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#67D8B7]" />
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-bold">Audit evidence</h3>
              <p className="mt-1 text-xs leading-5 text-[#A9B8AD]">
                {sitemapAudit ? `Last completed page check: ${formatDate(sitemapAudit.checkedAt)} · sitemap HTTP ${sitemapAudit.httpStatus}.` : 'No sitemap or page metadata audit has been run in this session.'}
                {' '}Broken internal links, Google indexing status, Search Console data, and GA4 data are not verified here.
              </p>
            </div>
            <button type="button" className={button} onClick={() => { setActiveTab('sitemap'); void runSitemapAudit(); }} disabled={validatingSitemap}>
              <FileSearch className="h-4 w-4" /> Run controlled audit
            </button>
          </div>
        </div>
      )}

      {activeTab === 'pages' && (
        <div className="space-y-3">
          <div className={panel}>
            <h3 className="text-sm font-bold">Page SEO inventory</h3>
            <p className="mt-1 text-xs leading-5 text-[#A9B8AD]">SEO titles, descriptions, canonical tags and social fields below are read-only previews. Edit supported fields in the existing Page Content Manager; the other fields are code-managed.</p>
            <button type="button" onClick={() => onNavigate('/admin/content')} className={`${button} mt-3`}>Open Page Content Manager <ArrowUpRight className="h-3.5 w-3.5" /></button>
          </div>
          {loading && <p className="text-xs text-[#A9B8AD]" role="status">Loading current CMS records…</p>}
          {pageRows.map((row) => {
            const result = rowsFromAudit.get(row.path);
            const title = result ? result.title || 'Missing from returned page HTML' : row.title || 'Not supplied by current code/CMS';
            const description = result ? result.description || 'Missing from returned page HTML' : row.description || 'Not supplied by current code/CMS';
            const canonical = result ? result.canonical || 'Missing from returned page HTML' : row.canonical;
            return (
              <article key={row.path} className={`${panel} min-w-0`}>
                <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="break-words text-sm font-bold">{row.name}</h4>
                    <a className="mt-1 inline-flex min-w-0 max-w-full items-center gap-1 break-all text-[11px] text-[#89DDAA] hover:underline" href={`${window.location.origin}${row.path}`} target="_blank" rel="noreferrer">
                      {window.location.origin}{row.path}<ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  </div>
                  <span className="shrink-0 rounded-full border border-[#405648] px-2 py-1 text-[10px] text-[#B8C7BC]">{row.source}</span>
                </div>
                <dl className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
                  {[
                    ['SEO title', title],
                    ['Meta description', description],
                    ['Canonical URL', canonical],
                    ['Open Graph title', result ? result.openGraphTitle || 'Missing from returned page HTML' : row.openGraphTitle || 'Code-managed'],
                    ['Open Graph description', result ? result.openGraphDescription || 'Missing from returned page HTML' : row.openGraphDescription || 'Code-managed'],
                    ['Social image', result ? result.socialImage || 'Missing from returned page HTML' : row.socialImage],
                    ['Indexing status', result ? (result.status === 200 && !result.robots.toLowerCase().includes('noindex') ? 'Indexable response; not an indexing guarantee' : `Not indexable · ${result.robots || `HTTP ${result.status}`}`) : 'Not verified'],
                    ['Sitemap eligibility', sitemapAudit ? (result ? 'Included in the checked sitemap' : 'Not present in the checked sitemap') : 'Not audited'],
                    ['Last updated', row.updatedAt],
                  ].map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#819087]">{label}</dt>
                      <dd className="mt-1 break-words text-xs leading-5 text-[#D7E3D9]">{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-4 rounded-xl border border-[#304135] bg-[#0F1711] p-3">
                  <p className="text-[10px] font-semibold text-[#819087]">Illustrative search result preview — Google may select different text</p>
                  <p className="mt-2 break-words text-sm text-[#9BC6FF]">{title}</p>
                  <p className="mt-1 break-all text-[10px] text-[#A9B8AD]">{new URL(row.path, window.location.origin).href}</p>
                  <p className="mt-1 break-words text-xs leading-5 text-[#C5CEC7]">{description}</p>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {activeTab === 'blogs' && (
        <div className="space-y-4">
          <div className={panel}>
            <h3 className="text-sm font-bold">Blog SEO checks</h3>
            <p className="mt-1 text-xs leading-5 text-[#A9B8AD]">This inventory is read from published CMS records. No article copy is changed or published here. Detailed saved-content SEO checks, actual view counts and article analytics remain in Blog Management.</p>
            <button type="button" onClick={() => onNavigate('/admin/blog')} className={`${button} mt-3`}>Open Blog Management &amp; SEO Health <ArrowUpRight className="h-3.5 w-3.5" /></button>
          </div>
          {loading && <p className="text-xs text-[#A9B8AD]" role="status">Loading published articles…</p>}
          {publishedBlogs.map((post) => {
            const suggestions = blogRecommendations(post);
            return (
              <article key={post.id || post.slug} className={`${panel} min-w-0`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="break-words text-sm font-bold">{post.title}</h4>
                    <p className="mt-1 break-all text-[11px] text-[#89DDAA]">{window.location.origin}/blog/{post.slug}</p>
                  </div>
                  <a href={`/blog/${encodeURIComponent(post.slug)}`} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#405648] px-2 text-[10px] font-semibold text-[#D7E3D9]">View <ExternalLink className="h-3 w-3" /></a>
                </div>
                <div className="mt-3 grid gap-2 text-[11px] text-[#B8C7BC] sm:grid-cols-2">
                  <p>SEO title: {post.metaTitle?.trim() ? 'Set' : 'Uses article title'}</p>
                  <p>Meta description: {post.metaDescription?.trim() ? 'Set' : 'Uses excerpt'}</p>
                  <p>Headings: {(post.contentSections ?? []).filter((section) => section.heading.trim()).length} section headings</p>
                  <p>Canonical: code-generated self URL</p>
                  <p>Featured image: {post.featuredImage ? 'Present' : 'Missing'}</p>
                  <p>Featured image alt: {post.featuredImageAltText?.trim() ? 'Present' : 'Missing / not specified'}</p>
                  <p>Author: {blogAuthorDisplayName(post.author)}</p>
                  <p>Published: {post.publishedDate || 'Missing'} · Updated: {post.updatedAt ? formatDate(post.updatedAt) : 'Not recorded'}</p>
                  <p>Article schema: generated by the public SSR route; not checked against Google indexing.</p>
                  <p>Indexing eligibility: published record; verify its live robots and sitemap status using the controlled audit.</p>
                </div>
                <p className="mt-3 break-words text-[11px] leading-5 text-[#B8C7BC]"><strong>Internal links:</strong> {/<a\b[^>]*href=["']\//i.test((post.contentSections ?? []).flatMap((section) => section.paragraphs).join(' ')) ? 'At least one first-party link detected.' : 'No first-party link detected in saved paragraph HTML.'}</p>
                {suggestions.length > 0 ? (
                  <ul className="mt-3 list-disc space-y-1 break-words pl-5 text-[11px] leading-5 text-amber-200">{suggestions.map((suggestion) => <li key={suggestion}>{suggestion}</li>)}</ul>
                ) : <p className="mt-3 inline-flex items-center gap-1 text-[11px] text-emerald-300"><Check className="h-3.5 w-3.5" /> No basic metadata/content checks need attention.</p>}
              </article>
            );
          })}
          {!loading && !inventoryError && publishedBlogs.length === 0 && <p className={panel}>No published blog records were returned by the authorized CMS API.</p>}
        </div>
      )}

      {activeTab === 'services' && (
        <div className="space-y-4">
          <div className={`${panel} flex flex-wrap items-start justify-between gap-3`}>
            <div className="min-w-0">
              <h3 className="text-sm font-bold">Published Services SEO</h3>
              <p className="mt-2 text-xs leading-5 text-[#A9B8AD]">SEO readiness for every published CMS service. The score is transparent: title 20, description 20, keywords 15, SEO-friendly slug 15, image alt text 10, related services 10, and FAQs 10.</p>
            </div>
            <button type="button" className={button} onClick={() => onNavigate('/admin/services')}>Open Services Management <ArrowUpRight className="h-3.5 w-3.5" /></button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {metric('Published services', inventory ? inventory.services.length : '—', 'From the live published Services CMS API.')}
            {metric('Complete SEO titles', inventory ? inventory.services.filter((service) => (service.seoTitle || '').trim()).length : '—', 'Dedicated titles where configured; otherwise a safe code fallback is used.')}
            {metric('Complete descriptions', inventory ? inventory.services.filter((service) => (service.seoDescription || '').trim()).length : '—', 'Dedicated descriptions where configured.')}
            {metric('Indexing evidence', 'Not claimed', 'Internal readiness is not Google indexing; use verified Search Console URL data separately.')}
          </div>
          {loading && <p className="text-xs text-[#A9B8AD]" role="status">Loading published Services inventory…</p>}
          {!loading && (inventory?.services ?? []).map((service) => {
            const staticService = SERVICES.find((item) => item.slug === service.slug);
            const title = staticService?.seoTitle || service.seoTitle || `${service.title} | NearGrow Ads`;
            const description = staticService?.seoDescription || service.seoDescription || service.shortDescription;
            const health = getServiceSeoHealthScore({
              title: service.title,
              slug: service.slug,
              seoTitle: title,
              seoDescription: description,
              searchKeywords: service.searchKeywords,
              faqs: service.faqs?.length ? service.faqs : staticService?.faqs,
              relatedServices: service.relatedServices?.length ? service.relatedServices : staticService?.relatedServices,
              backgroundImageVariants: service.backgroundImageVariants,
            });
            const liveResult = sitemapAudit?.pageResults.find((result) => result.url === `https://www.neargrowads.com/services/${service.slug}`);
            return (
              <article key={service.id} className={`${panel} min-w-0`}>
                <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="break-words text-sm font-bold">{service.title}</h4>
                    <a href={`/services/${service.slug}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex max-w-full items-center gap-1 break-all text-[11px] text-[#89DDAA] hover:underline">
                      https://www.neargrowads.com/services/{service.slug}<ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  </div>
                  <div className="text-right">
                    <span className="block text-lg font-extrabold text-[#A4F2CE]">{health.score}/100</span>
                    <span className="text-[10px] text-[#A9B8AD]">Internal readiness</span>
                  </div>
                </div>
                <dl className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
                  {[
                    ['SEO title', title],
                    ['Meta description', description],
                    ['Canonical', `https://www.neargrowads.com/services/${service.slug}`],
                    ['Keywords', service.searchKeywords?.length ? service.searchKeywords.join(', ') : 'Not recorded'],
                    ['Image alt text', service.backgroundImageVariants ? 'Check image variants in Services Management' : 'Add descriptive alt text in Services Management'],
                    ['Related services', service.relatedServices?.length ? service.relatedServices.join(', ') : 'Not configured'],
                    ['FAQs', service.faqs?.length ? `${service.faqs.length} FAQ entries` : 'No FAQ entries configured'],
                    ['Sitemap / HTTP', liveResult ? `HTTP ${liveResult.status || 'request failed'} · ${liveResult.robots || 'robots not returned'}` : 'Run the controlled sitemap audit'],
                    ['Missing checks', health.missing.length ? health.missing.join(', ') : 'No basic readiness checks missing'],
                    ['Indexing status', 'Not verified; sitemap or 200 status is not Search Console indexing evidence'],
                  ].map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#819087]">{label}</dt>
                      <dd className="mt-1 break-words text-xs leading-5 text-[#D7E3D9]">{value}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            );
          })}
          {!loading && inventory?.services.length === 0 && <p className={panel}>No published CMS service records were returned.</p>}
        </div>
      )}

      {activeTab === 'catalogue' && (
        <div className="space-y-4">
          <div className={`${panel} flex flex-wrap items-start justify-between gap-3`}>
            <div className="min-w-0">
              <h3 className="text-sm font-bold">Catalogue package SEO</h3>
              <p className="mt-2 text-xs leading-5 text-[#A9B8AD]">Titles and descriptions are generated from each published package record for consistent code-managed metadata. Package content and commercial fields remain editable in Catalogue Management.</p>
            </div>
            <button type="button" className={button} onClick={() => onNavigate('/admin/service-store')}>Open Catalogue Management <ArrowUpRight className="h-3.5 w-3.5" /></button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {metric('Published packages', inventory ? inventory.packages.length : '—', 'Only published inventory is indexed.')}
            {metric('Generated SEO titles', inventory ? inventory.packages.filter((item) => cataloguePackageSeoTitle(item).trim().length > 0).length : '—', 'One unique title formula per package.')}
            {metric('Generated descriptions', inventory ? inventory.packages.filter((item) => cataloguePackageSeoDescription(item).trim().length > 0).length : '—', 'Commercial, concise and package-specific.')}
            {metric('Missing uploaded artwork', inventory ? inventory.packages.filter((item) => !item.imageUrl.trim()).length : '—', 'Uses a category-aware branded fallback without broken URLs.')}
          </div>
          <section className={`${panel} space-y-4`} aria-labelledby="catalogue-indexing-readiness">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 id="catalogue-indexing-readiness" className="text-sm font-bold">Catalogue indexing readiness</h3>
                <p className="mt-1 text-xs leading-5 text-[#A9B8AD]">Automatically checks published package routes when this tab opens and whenever the inventory is refreshed. Refresh inventory after a publish or update to recalculate technical readiness. Sitemap presence or HTTP 200 is not evidence that Google indexed a URL.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={button} onClick={() => void runCatalogueTechnicalAudit()} disabled={auditingCatalogue || loading || !inventory}>
                  {auditingCatalogue ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <FileSearch className="h-4 w-4" />} Audit all packages
                </button>
                <button type="button" className={button} onClick={downloadCatalogueAuditCsv} disabled={!catalogueAudit}>
                  Download audit CSV
                </button>
              </div>
            </div>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {metric('Total published packages', inventory ? inventory.packages.length : '—', 'Current published Catalogue API inventory.')}
              {metric('Sitemap inclusion', catalogueAudit ? `${catalogueAudit.pages.filter((item) => item.sitemapIncluded).length} / ${catalogueAudit.pages.length}` : 'Not audited', 'Matched against the live canonical sitemap.')}
              {metric('Self-canonical', catalogueAudit ? `${catalogueAudit.pages.filter((item) => item.canonical === item.url).length} / ${catalogueAudit.pages.length}` : 'Not audited', 'Canonical URL must exactly match the public package URL.')}
              {metric('HTTP 200', catalogueAudit ? `${catalogueAudit.pages.filter((item) => item.status === 200).length} / ${catalogueAudit.pages.length}` : 'Not audited', 'Status from no-credentials, no-cache page requests.')}
              {metric('Indexable responses', catalogueAudit ? `${catalogueAudit.pages.filter((item) => item.indexable).length} / ${catalogueAudit.pages.length}` : 'Not audited', 'HTTP 200 without a noindex directive.')}
              {metric('Duplicate title / H1 warnings', catalogueAudit ? catalogueAudit.pages.filter((item) => item.duplicateTitle || item.duplicateH1 || item.h1Count !== 1 || !item.h1MatchesPackage).length : 'Not audited', 'Duplicate values or a missing, duplicated, or non-package-specific H1.')}
              {metric('Missing catalogue links', catalogueAudit ? catalogueAudit.pages.filter((item) => item.directoryLinks === 0).length : 'Not audited', 'Crawlable links from the catalogue directory page.')}
              {metric('Last verified technical audit', catalogueAudit ? formatDate(catalogueAudit.checkedAt) : 'Not run', 'Timestamp recorded in this Admin session.')}
            </div>
            {catalogueAuditError && showError(catalogueAuditError)}
            {catalogueAudit && (
              <div className="space-y-3">
                <p className="text-[10px] leading-4 text-[#819087]">Live sitemap HTTP {catalogueAudit.sitemapStatus} · checks cover server-rendered title, description, H1, canonical, robots, Service/Offer schema and crawlable catalogue links. No content or CMS records are changed.</p>
                <div className="max-h-[34rem] max-w-full overflow-auto rounded-xl border border-[#304135]">
                  <table className="w-full min-w-[1320px] text-left text-[10px]">
                    <thead className="sticky top-0 bg-[#101713] text-[#819087]">
                      <tr><th className="px-2 py-2">Package</th><th className="px-2 py-2">HTTP</th><th className="px-2 py-2">Sitemap</th><th className="px-2 py-2">Canonical</th><th className="px-2 py-2">Indexable</th><th className="px-2 py-2">HTML title / description</th><th className="px-2 py-2">H1</th><th className="px-2 py-2">Links</th><th className="px-2 py-2">Service / Offer</th><th className="px-2 py-2">Google status (if inspected)</th></tr>
                    </thead>
                    <tbody>
                      {catalogueAudit.pages.map((result) => {
                        const item = inventory?.packages.find((candidate) => candidate.id === result.id);
                        const inspection = catalogueInspections[result.url];
                        return (
                          <tr key={result.id} className="border-t border-[#304135] align-top">
                            <td className="max-w-72 px-2 py-2">
                              <a href={result.url} target="_blank" rel="noreferrer" className="break-words text-[#89DDAA] underline decoration-[#67D8B7]/40 underline-offset-2">{item?.title ?? result.url}</a>
                              <span className="mt-1 block break-all text-[#819087]">{result.url}</span>
                              {result.error && <span className="mt-1 block text-rose-200">{result.error}</span>}
                              {(result.duplicateTitle || result.duplicateH1 || result.h1Count !== 1 || !result.h1MatchesPackage) && <span className="mt-1 block text-amber-200">Title/H1 review needed</span>}
                            </td>
                            <td className="px-2 py-2">{result.status || 'Request failed'}</td>
                            <td className="px-2 py-2">{result.sitemapIncluded ? 'Included' : 'Missing'}</td>
                            <td className="max-w-48 break-all px-2 py-2">{result.canonical === result.url ? 'Self-canonical' : result.canonical || 'Missing'}</td>
                            <td className="px-2 py-2">{result.indexable ? 'Yes' : 'No'}</td>
                            <td className="max-w-64 break-words px-2 py-2">{result.title || 'Missing title'}<span className="mt-1 block text-[#819087]">{result.description || 'Missing description'}</span></td>
                            <td className="max-w-48 px-2 py-2">{result.h1Count === 1 ? `${result.h1}${result.h1MatchesPackage ? '' : ' · check title'}` : `${result.h1Count} H1 elements`}</td>
                            <td className="px-2 py-2">{result.directoryLinks}</td>
                            <td className="px-2 py-2">{result.serviceOfferSchema ? 'Valid' : 'Missing/mismatched'}</td>
                            <td className="max-w-56 px-2 py-2">{catalogueInspectionStatus(inspection)}{inspection?.googleCanonical && <span className="mt-1 block break-all text-[#819087]">Google canonical: {inspection.googleCanonical}</span>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3 border-t border-[#304135] pt-3">
              <button
                type="button"
                className={button}
                onClick={() => void inspectCatalogueBatch()}
                disabled={loadingCatalogueInspection || !inventory || catalogueInspectionOffset >= inventory.packages.length}
              >
                {loadingCatalogueInspection ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                {catalogueInspectionOffset >= (inventory?.packages.length ?? 0)
                  ? 'All package URL Inspection batches requested'
                  : `Check Google status · batch ${Math.floor(catalogueInspectionOffset / 25) + 1} of ${Math.ceil((inventory?.packages.length ?? 0) / 25)}`}
              </button>
              {catalogueInspectionCheckedAt && <span className="text-[10px] text-[#819087]">{Object.keys(catalogueInspections).length} URL Inspection results · checked {formatDate(catalogueInspectionCheckedAt)}</span>}
              <p className="basis-full text-[10px] leading-4 text-[#819087]">Uses the existing owner-authorized, read-only Search Console URL Inspection API, at most 25 catalogue URLs per click. No indexing requests are sent; uninspected URLs are not treated as unindexed.</p>
            </div>
            {catalogueInspectionError && showError(catalogueInspectionError)}
          </section>
          {loading && <p className="text-xs text-[#A9B8AD]" role="status">Loading Catalogue package inventory…</p>}
          {!loading && (inventory?.packages ?? []).map((item) => {
            const path = publicServicePackagePath(item);
            const sitemapIncluded = sitemapAudit?.pageResults.some((result) => result.url === `${window.location.origin}${path}`) ?? null;
            const title = cataloguePackageSeoTitle(item);
            const description = cataloguePackageSeoDescription(item);
            return (
              <article key={item.id} className={`${panel} min-w-0`}>
                <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="break-words text-sm font-bold">{item.title}</h4>
                    <a href={path} target="_blank" rel="noreferrer" className="mt-1 inline-flex max-w-full items-center gap-1 break-all text-[11px] text-[#89DDAA] hover:underline">
                      https://www.neargrowads.com{path}<ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  </div>
                  <span className="shrink-0 rounded-full border border-[#405648] px-2 py-1 text-[10px] text-[#B8C7BC]">{item.status}</span>
                </div>
                <dl className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
                  {[
                    ['SEO title', title],
                    ['Meta description', description],
                    ['Canonical URL', `https://www.neargrowads.com${path}`],
                    ['Open Graph / Twitter', 'Package title, description and package/default brand image'],
                    ['Image alt text', item.imageUrl ? `${item.title} - ${item.category}` : 'Category-aware branded fallback; no broken image URL'],
                    ['Schema', 'Service, Offer, BreadcrumbList and applicable FAQPage'],
                    ['Sitemap inclusion', sitemapIncluded === null ? 'Run the controlled sitemap audit' : sitemapIncluded ? 'Included' : 'Not found in audited sitemap'],
                    ['Indexing readiness', 'HTTP 200 and index, follow metadata; Google indexing is not claimed'],
                  ].map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#819087]">{label}</dt>
                      <dd className="mt-1 break-words text-xs leading-5 text-[#D7E3D9]">{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-4 rounded-xl border border-[#304135] bg-[#0F1711] p-3">
                  <p className="text-[10px] font-semibold text-[#819087]">Illustrative search result preview — Google may select different text</p>
                  <p className="mt-2 break-words text-sm text-[#9BC6FF]">{title}</p>
                  <p className="mt-1 break-all text-[10px] text-[#A9B8AD]">https://www.neargrowads.com{path}</p>
                  <p className="mt-1 break-words text-xs leading-5 text-[#C5CEC7]">{description}</p>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {activeTab === 'sitemap' && (
        <div className="space-y-4">
          <div className={`${panel} flex flex-wrap items-start justify-between gap-3`}>
            <div className="min-w-0">
              <h3 className="text-sm font-bold">Live sitemap validation</h3>
              <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 break-all text-xs text-[#89DDAA] hover:underline">https://www.neargrowads.com/sitemap.xml <ExternalLink className="h-3 w-3" /></a>
              <p className="mt-2 text-xs leading-5 text-[#A9B8AD]">One click fetches the sitemap, then checks at most 50 same-origin URLs in batches of four. Audits are limited to one every five minutes per tab. It sends no admin cookies and never checks whether Google indexed any URL.</p>
            </div>
            <button type="button" className={button} onClick={() => void runSitemapAudit()} disabled={validatingSitemap}>
              {validatingSitemap ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Validate sitemap
            </button>
          </div>
          {showError(sitemapError)}
          {validatingSitemap && <p role="status" aria-live="polite" className="text-xs text-[#A9B8AD]">Checking sitemap URLs in controlled batches…</p>}
          {sitemapAudit && audit && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {metric('Sitemap response', sitemapAudit.httpStatus, `Checked ${formatDate(sitemapAudit.checkedAt)}`)}
                {metric('Sitemap URLs', sitemapAudit.urlCount, `${sitemapAudit.includedTypes.join(', ') || 'No page types detected'}`)}
                {metric('HTTP 200 and indexable directives', audit.indexableCount, 'Not the same as Google indexing.')}
                {metric('Invalid / duplicate URLs', audit.invalidUrls.length + audit.duplicateUrls.length, 'Origin, URL format and duplicate checks.')}
                {metric('Non-200 responses', failedSitemapResponses ?? 0, 'Includes requests that failed or returned a non-200 status.')}
              </div>
              <p className="text-[11px] text-[#A9B8AD]">Included types: {sitemapAudit.includedTypes.join(', ') || 'None detected'} · Sitemap appearance does not confirm indexing.</p>
              {audit.invalidUrls.length + audit.duplicateUrls.length + audit.invalidCanonicals.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-xs text-amber-200">
                  {[...audit.invalidUrls, ...audit.duplicateUrls, ...audit.invalidCanonicals].map((url, index) => <li key={`${url}-${index}`} className="break-all">{url}</li>)}
                </ul>
              )}
              {sitemapAudit.pageResults.some((result) => result.status !== 200) && (
                <ul className="list-disc space-y-1 pl-5 text-xs text-rose-200" aria-label="Sitemap URLs with unsuccessful responses">
                  {sitemapAudit.pageResults.filter((result) => result.status !== 200).map((result, index) => <li key={`${result.url}-${index}`} className="break-all">{result.url || '(empty sitemap URL)'} · HTTP {result.status || 'request failed'}</li>)}
                </ul>
              )}
              <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                {sitemapAudit.pageResults.map((result, index) => (
                  <article key={`${result.url}-${index}`} className="min-w-0 rounded-xl border border-[#304135] bg-[#131D16] p-3">
                    <p className="break-all text-[11px] font-semibold text-[#D7E3D9]">{result.url}</p>
                    <p className={`mt-1 text-[10px] ${result.status === 200 ? 'text-emerald-300' : 'text-rose-200'}`}>HTTP {result.status || 'Request failed'} · {result.robots || 'robots directive not returned'}</p>
                    {result.title && <p className="mt-1 break-words text-[10px] text-[#A9B8AD]">Title: {result.title}</p>}
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'redirects' && (
        <div className="space-y-4">
          <div className={panel}>
            <h3 className="text-sm font-bold">Permanent redirects from Vercel configuration</h3>
            <p className="mt-1 text-xs leading-5 text-[#A9B8AD]">Redirect rules are code-managed in <code>vercel.json</code>. They cannot be edited here; changes require a reviewed deployment. The existing advertising-history redirect is preserved.</p>
            <button type="button" className={`${button} mt-3`} onClick={() => void verifyRedirects()} disabled={verifyingRedirects}>
              {verifyingRedirects ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Verify same-host rules
            </button>
            {showError(redirectError)}
          </div>
          {CONFIGURED_SEO_REDIRECTS.map((redirect) => (
            <article key={`${redirect.host || 'all'}-${redirect.source}`} className={`${panel} grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start`}>
              <div className="min-w-0">
                <p className="break-all text-xs font-semibold text-[#D7E3D9]">{redirect.host ? `Host ${redirect.host} · ` : ''}{redirect.source}</p>
                <p className="mt-1 break-all text-[11px] text-[#89DDAA]">→ {redirect.destination}</p>
                <p className="mt-1 text-[10px] text-[#A9B8AD]">HTTP {redirect.statusCode} permanent · Configured in Vercel source; production verification is separate</p>
                <p className="mt-1 break-words text-[10px] text-[#819087]">{redirectResults[redirect.source] || 'Verification not recorded in this session.'}</p>
              </div>
              <span className="w-fit rounded-full border border-emerald-400/20 px-2 py-1 text-[10px] text-emerald-300">Permanent</span>
            </article>
          ))}
          {redirectResults[CONFIGURED_SEO_REDIRECTS[0].source]?.startsWith('Verified') && <p className="text-[10px] text-[#819087]">Note: multiple rules may share a source pattern under different host conditions. The displayed per-source verification applies to the matching same-host request only.</p>}
        </div>
      )}

      {activeTab === 'technical' && (
        <div className="space-y-3">
          <article className={panel}>
            <h3 className="text-sm font-bold">Completed checks</h3>
            <ul className="mt-3 space-y-2 text-xs leading-5 text-[#B8C7BC]">
              <li>• {inventory ? `CMS, ${inventory.services.length} published services, ${publishedBlogs.length} published blogs, and ${inventory.caseStudies.length} published case studies loaded.` : 'Public content APIs have not completed successfully.'}</li>
              <li>• {sitemapAudit ? `Sitemap and ${sitemapAudit.pageResults.length} unique/invalid URL responses checked at ${formatDate(sitemapAudit.checkedAt)}.` : 'Sitemap URLs, metadata duplication, and canonical responses have not been audited yet.'}</li>
              <li>• {CONFIGURED_SEO_REDIRECTS.length} Vercel redirect rules are listed and tested against their safety constraints.</li>
              <li>• Private admin and partner-auth routes remain outside the public sitemap and are configured as noindex by server route metadata.</li>
            </ul>
          </article>
          <article className={panel}>
            <h3 className="text-sm font-bold">Not verified by this dashboard</h3>
            <ul className="mt-3 space-y-2 text-xs leading-5 text-[#A9B8AD]">
              <li>• Broken internal link targets (no link-crawl requests are made).</li>
              <li>• Google indexing or canonical selection in Search Console.</li>
              <li>• Field Core Web Vitals or real-user INP.</li>
              <li>• Search Console and GA4 account metrics/event delivery.</li>
            </ul>
          </article>
          {audit && (
            <article className={panel}>
              <h3 className="text-sm font-bold">Live metadata findings</h3>
              <ul className="mt-3 grid gap-2 text-xs text-[#B8C7BC] sm:grid-cols-2">
                <li>Missing titles: {audit.missingTitles.length}</li>
                <li>Missing descriptions: {audit.missingDescriptions.length}</li>
                <li>Duplicate title occurrences: {audit.duplicateTitles.length}</li>
                <li>Duplicate description occurrences: {audit.duplicateDescriptions.length}</li>
                <li>Invalid canonicals: {audit.invalidCanonicals.length}</li>
                <li>Invalid sitemap URLs: {audit.invalidUrls.length}</li>
              </ul>
            </article>
          )}
        </div>
      )}

      {activeTab === 'search' && (
        <div className="space-y-4">
          <AdminSeoSearchPerformance pageMetadata={pageRows} />
          <article className={panel}>
            <h3 className="text-sm font-bold">Secure Google account setup</h3>
            <ol className="mt-2 list-decimal space-y-2 pl-5 text-xs leading-5 text-[#A9B8AD]">
              <li>In an existing Google Cloud project, enable the Search Console API and Google Analytics Data API. Create a service account with no project roles, then create a key. The integration requests only the <code>webmasters.readonly</code> and <code>analytics.readonly</code> scopes.</li>
              <li>Copy the service-account email (not its key) into the verified Search Console property’s Users and permissions as a Full user, not an Owner, and into the verified GA4 property’s Access management as Viewer. Restricted Search Console access may omit query data.</li>
              <li>In Vercel Project → Settings → Environment Variables, add the variables below for Production only. Use <code>client_email</code> and <code>private_key</code> from the service-account JSON; the private key stays server-side. Do not send it in chat or put it in a <code>VITE_*</code> variable. Redeploy Production after saving them.</li>
            </ol>
            <p className="mt-2 text-xs leading-5 text-[#A9B8AD]">Set <code>GOOGLE_SEARCH_CONSOLE_PROPERTY</code> to the exact property identifier shown in Search Console (for example <code>sc-domain:neargrowads.com</code> or its verified URL-prefix property). The owner-provided GA4 property ID is <code>565978280</code>; a successful API report is still required to verify access.</p>
            <p className="mt-2 break-words text-xs leading-5 text-[#A9B8AD]"><code>GOOGLE_SERVICE_ACCOUNT_EMAIL</code> = service-account <code>client_email</code> · <code>GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY</code> = its <code>private_key</code> · <code>GOOGLE_SEARCH_CONSOLE_PROPERTY</code> = exact GSC property · <code>GOOGLE_GA4_PROPERTY_ID</code> = verified numeric property ID.</p>
            <p className="mt-2 text-xs leading-5 text-[#A9B8AD]">In the existing GA4 property, open Admin → Events, confirm <code>generate_lead</code> is received, then mark it as a key event. Keep CTA click events as secondary engagement events. Live delivery remains unverified until the API returns real event rows.</p>
          </article>
          <article className={panel}>
            <h3 className="text-sm font-bold">Import a report locally (no upload)</h3>
            <p className="mt-1 text-xs leading-5 text-[#A9B8AD]">Choose the inclusive date range covered by the export, then preview it in this browser session. Supported GA4 Pages and screens and GA4 Search Console-linked report exports have their headers and numeric fields validated. Files are not sent to the server or saved; imports are historical and are not live synchronization.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="min-w-0 text-[10px] text-[#A9B8AD]">Report start date<input type="date" value={csvStartDate} onChange={(event) => setCsvStartDate(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[#405648] bg-[#101713] px-2 text-xs text-[#ECF3EE]" /></label>
              <label className="min-w-0 text-[10px] text-[#A9B8AD]">Report end date<input type="date" value={csvEndDate} onChange={(event) => setCsvEndDate(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[#405648] bg-[#101713] px-2 text-xs text-[#ECF3EE]" /></label>
            </div>
            <label className="mt-3 block text-xs text-[#D7E3D9]">
              <span className="mb-2 block">CSV report · maximum 5 MB</span>
              <input type="file" accept=".csv,text/csv" onChange={(event) => void importCsvReport(event.currentTarget.files?.[0])} className="block min-h-10 max-w-full text-xs file:mr-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-[#286D3B] file:px-3 file:text-xs file:font-semibold file:text-white" />
            </label>
            {showError(csvError)}
            {csvReport && (
              <div className="mt-4 min-w-0 overflow-hidden rounded-xl border border-[#304135]">
                <div className="break-words bg-[#101713] p-3 text-xs">
                  <strong>{csvReport.fileName}</strong> · {csvReport.rowCount} data rows · {csvReport.columns.length} columns · local only
                  <p className="mt-1 text-[10px] text-[#A9B8AD]">{csvReport.sourceLabel} · {csvReport.startDate} through {csvReport.endDate} · {csvReport.validation === 'validated' ? 'headers and numeric values validated' : 'format unrecognized; data types not validated'}</p>
                </div>
                <div className="max-w-full overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-[10px]">
                    <thead className="bg-[#18231C]"><tr>{csvReport.columns.map((column, index) => <th key={`${column}-${index}`} className="max-w-48 break-words px-2 py-2">{column}</th>)}</tr></thead>
                    <tbody>{csvReport.preview.map((row, rowIndex) => <tr key={rowIndex} className="border-t border-[#304135]">{csvReport.columns.map((_, columnIndex) => <td key={columnIndex} className="max-w-48 break-words px-2 py-2">{row[columnIndex] ?? ''}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              </div>
            )}
          </article>
          <article className={panel}>
            <h3 className="text-sm font-bold">Lead attribution readiness</h3>
            <p className="mt-2 text-xs leading-5 text-[#A9B8AD]">New enquiries can store the enquiry page, first landing page, referring domain, and available first-touch UTM values in the existing Leads Database. Older records or unavailable browser attribution display Not recorded and are not backfilled. CRM lead counts and consent-gated GA4 events are separate; zero GA4 events does not mean zero enquiries.</p>
          </article>
        </div>
      )}

      {activeTab === 'indexing-recovery' && (
        <AdminSeoIndexingRecovery
          publicPages={pageRows.map(({ path, name, source }) => ({ path, name, source }))}
        />
      )}

      {activeTab === 'activity' && (
        <div className="space-y-4">
          <article className={panel}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold">Page Content Manager revision history</h3>
                <p className="mt-1 text-xs leading-5 text-[#A9B8AD]">These are saved CMS revision records, not a complete SEO-wide audit log. Blog edits and Vercel redirect deployments are not represented here.</p>
              </div>
              <button type="button" className={button} onClick={() => void loadRevisions()} disabled={loadingRevisions}>
                {loadingRevisions ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Clock3 className="h-4 w-4" />} Load revisions
              </button>
            </div>
          </article>
          {showError(revisionsError)}
          {revisions?.length === 0 && <p className={panel}>No saved page-content revisions were returned.</p>}
          {revisions?.map((revision) => (
            <article key={revision.id} className={`${panel} flex min-w-0 flex-wrap items-start justify-between gap-3`}>
              <div className="min-w-0">
                <p className="break-words text-xs font-semibold">{revision.action.replaceAll('_', ' ')}</p>
                <p className="mt-1 break-words text-[11px] text-[#A9B8AD]">By {revision.actorLabel || 'Administrator'}</p>
              </div>
              <time className="text-[10px] text-[#819087]" dateTime={revision.createdAt}>{formatDate(revision.createdAt)}</time>
            </article>
          ))}
          <button type="button" onClick={() => onNavigate('/admin/content')} className={button}>Open Page Content Manager history <ArrowUpRight className="h-3.5 w-3.5" /></button>
        </div>
      )}
    </section>
  );
}
