import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { SERVICES } from '../src/data/servicesData';
import {
  defaultServiceCategoryId,
  SERVICE_CATEGORIES,
  serviceCategoryId,
  type WebsiteServiceCategory,
} from '../src/data/servicePortfolio';
import type { WebsiteService } from '../src/data/websiteServices';

const migrationPath = fileURLToPath(new URL(
  '../supabase/migrations/20261218153000_expand_website_service_portfolio.sql',
  import.meta.url,
));

interface ProposedServiceRow {
  slug: string;
  categoryId: string;
  title: string;
  badge: string;
  shortDescription: string;
  icon: string;
  searchKeywords: string[];
  businessTypes: string[];
  deliverables: string[];
}

const PREVIEW_CARD_PRIORITY = [
  'google-business-profile',
  'local-seo',
  'google-ads',
  'social-media-marketing',
  'seo-content-marketing',
  'meta-ads-performance-marketing',
  'brand-identity-creative-design',
  'website-development',
  'custom-software-development',
  'mobile-app-development',
  'ecommerce-development',
  'ai-chatbot-development',
  'ai-automation',
  'annual-maintenance-contracts',
] as const;

const PREVIEW_CATEGORY_SERVICE_PRIORITY: Record<string, readonly string[]> = {
  'digital-marketing-advertising': [
    'google-business-profile',
    'local-seo',
    'google-ads',
    'social-media-marketing',
    'seo-content-marketing',
    'meta-ads-performance-marketing',
    'brand-identity-creative-design',
    'marketing-consultation',
    'ecommerce-marketing',
    'email-crm-marketing',
    'online-reputation-management',
    'video-production-commercial-advertising',
  ],
  'software-engineering-development': [
    'website-development',
    'custom-software-development',
    'mobile-app-development',
    'ecommerce-development',
    'crm-business-management-systems',
    'erp-development',
    'api-development-integration',
    'ui-ux-design',
    'enterprise-application-development',
    'saas-development',
    'software-testing-quality-assurance',
    'application-modernization',
  ],
  'ai-business-automation': ['ai-chatbot-development', 'ai-automation'],
  'cybersecurity-data-protection': [
    'website-security-assessment',
    'application-security',
    'api-security',
    'vulnerability-assessment',
    'security-monitoring',
    'data-protection-solutions',
    'cybersecurity-consulting',
    'identity-access-management',
  ],
  'managed-it-services-support': [
    'annual-maintenance-contracts',
    'website-maintenance',
    'application-support',
    'technical-support-services',
    'database-support',
    'managed-technology-services',
    'it-infrastructure-monitoring',
    'dedicated-development-teams',
  ],
  'business-consulting-digital-transformation': [
    'digital-transformation-consulting',
    'it-strategy-consulting',
    'business-process-consulting',
    'startup-technology-consulting',
    'business-intelligence-analytics',
    'technology-modernization',
    'market-research-intelligence',
    'customer-experience-consulting',
    'enterprise-technology-consulting',
  ],
  'wildcard-advertising-network': [
    'wildcard-advertising',
    'hyperlocal-advertising',
    'brand-activation',
    'offline-campaign-management',
    'delivery-partner-network',
    'local-business-promotion',
    'advertising-distribution',
    'campaign-reporting',
  ],
};

const PREVIEW_ICON_OVERRIDES: Record<string, string> = {
  'cybersecurity-consulting': 'ShieldCheck',
  'digital-transformation-consulting': 'Workflow',
  'it-strategy-consulting': 'Compass',
  'startup-technology-consulting': 'Code2',
};

const previewCardRank = new Map<string, number>(PREVIEW_CARD_PRIORITY.map((slug, index) => [slug, index]));
const previewCategoryRank = new Map<string, number>(SERVICE_CATEGORIES.map((category, index) => [category.slug, index]));
const previewCategoryServiceRank = new Map<string, Map<string, number>>(
  Object.entries(PREVIEW_CATEGORY_SERVICE_PRIORITY).map(([categoryId, slugs]) => [
    categoryId,
    new Map<string, number>(slugs.map((slug, index) => [slug, index])),
  ]),
);

function orderPreviewServices(services: WebsiteService[]): WebsiteService[] {
  return [...services]
    .sort((left, right) => {
      const leftCardRank = previewCardRank.get(left.slug);
      const rightCardRank = previewCardRank.get(right.slug);
      if (leftCardRank !== undefined || rightCardRank !== undefined) {
        return (leftCardRank ?? Number.MAX_SAFE_INTEGER) - (rightCardRank ?? Number.MAX_SAFE_INTEGER);
      }

      const leftCategory = serviceCategoryId(left);
      const rightCategory = serviceCategoryId(right);
      const categoryDifference = (previewCategoryRank.get(leftCategory) ?? Number.MAX_SAFE_INTEGER) -
        (previewCategoryRank.get(rightCategory) ?? Number.MAX_SAFE_INTEGER);
      if (categoryDifference !== 0) return categoryDifference;

      const leftServiceRank = previewCategoryServiceRank.get(leftCategory)?.get(left.slug);
      const rightServiceRank = previewCategoryServiceRank.get(rightCategory)?.get(right.slug);
      return (leftServiceRank ?? Number.MAX_SAFE_INTEGER) - (rightServiceRank ?? Number.MAX_SAFE_INTEGER);
    })
    .map((service, displayOrder) => ({ ...service, displayOrder }));
}

function readSqlTuple(source: string, start: number): { tuple: string; next: number } {
  let depth = 0;
  let inString = false;
  for (let index = start; index < source.length; index += 1) {
    const character = source[index];
    if (character === "'") {
      if (inString && source[index + 1] === "'") {
        index += 1;
        continue;
      }
      inString = !inString;
    } else if (!inString && character === '(') {
      depth += 1;
    } else if (!inString && character === ')') {
      depth -= 1;
      if (depth === 0) return { tuple: source.slice(start + 1, index), next: index + 1 };
    }
  }
  throw new Error('The local service preview migration contains an incomplete row.');
}

function splitSqlValues(source: string): string[] {
  const values: string[] = [];
  let start = 0;
  let inString = false;
  let bracketDepth = 0;
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (character === "'") {
      if (inString && source[index + 1] === "'") {
        index += 1;
        continue;
      }
      inString = !inString;
    } else if (!inString && character === '[') {
      bracketDepth += 1;
    } else if (!inString && character === ']') {
      bracketDepth -= 1;
    } else if (!inString && bracketDepth === 0 && character === ',') {
      values.push(source.slice(start, index).trim());
      start = index + 1;
    }
  }
  values.push(source.slice(start).trim());
  return values;
}

function parseSqlString(value: string): string {
  if (!value.startsWith("'") || !value.endsWith("'")) {
    throw new Error('The local service preview migration contains an invalid text value.');
  }
  return value.slice(1, -1).replaceAll("''", "'");
}

function parseSqlTextArray(value: string): string[] {
  const match = value.match(/^ARRAY\[(.*)\]::text\[\]$/s);
  if (!match) throw new Error('The local service preview migration contains an invalid text array.');
  return match[1] ? splitSqlValues(match[1]).map(parseSqlString) : [];
}

function parseProposedServiceRows(sql: string): ProposedServiceRow[] {
  const valuesStart = sql.indexOf('  VALUES', sql.indexOf('WITH portfolio ('));
  if (valuesStart < 0) {
    throw new Error('The proposed service rows could not be located in the local preview migration.');
  }

  const rows: ProposedServiceRow[] = [];
  let cursor = valuesStart + '  VALUES'.length;
  while (cursor < sql.length) {
    while (/\s|,/.test(sql[cursor] ?? '')) cursor += 1;
    if (sql[cursor] !== '(') break;
    const parsed = readSqlTuple(sql, cursor);
    const fields = splitSqlValues(parsed.tuple);
    if (fields.length !== 9) throw new Error('A proposed service row has an unexpected number of fields.');
    rows.push({
      slug: parseSqlString(fields[0]),
      categoryId: parseSqlString(fields[1]),
      title: parseSqlString(fields[2]),
      badge: parseSqlString(fields[3]),
      shortDescription: parseSqlString(fields[4]),
      icon: parseSqlString(fields[5]),
      searchKeywords: parseSqlTextArray(fields[6]),
      businessTypes: parseSqlTextArray(fields[7]),
      deliverables: parseSqlTextArray(fields[8]),
    });
    cursor = parsed.next;
  }
  if (rows.length !== 51) {
    throw new Error(`Expected 51 proposed services in the local preview migration, found ${rows.length}.`);
  }
  return rows;
}

function existingServicePreview(displayOrder: number): WebsiteService {
  const source = SERVICES[displayOrder];
  return {
    id: `local-preview-${source.slug}`,
    slug: source.slug,
    title: source.title,
    categoryId: defaultServiceCategoryId(source.slug),
    featured: false,
    megaMenuVisible: true,
    badge: source.badge,
    shortDescription: source.shortDescription,
    icon: source.icon,
    deliverables: source.deliverables.map((item) => item.title),
    searchKeywords: [],
    businessTypes: [],
    seoTitle: source.seoTitle ?? `${source.title} | NearGrow Ads`,
    seoDescription: source.seoDescription ?? source.shortDescription,
    introduction: source.heroSubheadline,
    problemStatement: source.problemStatement,
    scope: source.deliverables.map((item) => item.title),
    approach: source.ourApproach,
    engagementOptions: [],
    faqs: source.faqs,
    relatedServices: source.relatedServices,
    primaryCtaLabel: source.primaryCtaLabel ?? 'Request a custom quotation',
    primaryCtaLink: source.primaryCtaLink ?? '/get-started',
    secondaryCtaLabel: source.secondaryCtaLabel ?? '',
    secondaryCtaLink: source.secondaryCtaLink ?? '',
    backgroundImageUrl: '',
    backgroundEnabled: false,
    backgroundFit: 'cover',
    backgroundOpacity: 100,
    backgroundPositionX: 50,
    backgroundPositionY: 50,
    displayOrder,
    status: 'published',
  };
}

function proposedServicePreview(row: ProposedServiceRow, displayOrder: number): WebsiteService {
  return {
    id: `local-preview-${row.slug}`,
    slug: row.slug,
    title: row.title,
    categoryId: row.categoryId,
    featured: false,
    megaMenuVisible: true,
    badge: row.badge,
    shortDescription: row.shortDescription,
    icon: PREVIEW_ICON_OVERRIDES[row.slug] ?? row.icon,
    deliverables: row.deliverables,
    searchKeywords: row.searchKeywords,
    businessTypes: row.businessTypes,
    seoTitle: `${row.title} | NearGrow Ads`,
    seoDescription: row.shortDescription,
    introduction: `${row.shortDescription} The engagement is scoped to your goals, current systems, and confirmed delivery requirements before work begins.`,
    problemStatement: row.shortDescription,
    scope: row.deliverables,
    approach: [
      'Confirm business goals, current context, and delivery requirements.',
      'Agree the scope, responsibilities, deliverables, and review points before implementation.',
      'Validate completed work against the agreed criteria and provide a practical handover.',
    ],
    engagementOptions: [
      'Project-based scope agreed after discovery',
      'Ongoing support or iteration by separate agreement',
    ],
    faqs: [{
      question: `What is included in ${row.title}?`,
      answer: `${row.shortDescription} Final scope, deliverables, and responsibilities are confirmed with you before any work begins.`,
    }],
    relatedServices: [],
    primaryCtaLabel: 'Request a custom quotation',
    primaryCtaLink: '/get-started',
    secondaryCtaLabel: 'Book a consultation',
    secondaryCtaLink: '/get-started',
    backgroundImageUrl: '',
    backgroundEnabled: false,
    backgroundFit: 'cover',
    backgroundOpacity: 100,
    backgroundPositionX: 50,
    backgroundPositionY: 50,
    displayOrder,
    status: 'draft',
  };
}

let portfolioPromise: Promise<{ services: WebsiteService[]; categories: WebsiteServiceCategory[] }> | undefined;

export function readLocalServicesPortfolioPreview() {
  portfolioPromise ??= (async () => {
    const sql = await readFile(migrationPath, 'utf8');
    const proposedRows = parseProposedServiceRows(sql);
    return {
      services: orderPreviewServices([
        ...SERVICES.map((_service, index) => existingServicePreview(index)),
        ...proposedRows.map((row, index) => proposedServicePreview(row, index + SERVICES.length)),
      ]),
      categories: SERVICE_CATEGORIES.map((category) => ({ ...category, active: true })),
    };
  })();
  return portfolioPromise;
}
