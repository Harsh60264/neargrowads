import type { SearchConsoleQueryPageRow, SearchIntent } from '../../shared/seoAnalytics';

export interface SeoContentTopic {
  id: string;
  title: string;
  primaryKeyword: string;
  intent: SearchIntent;
  targetService: string;
  internalLinks: string[];
  evidenceNote: string;
}

export const SEO_CONTENT_STRATEGY: SeoContentTopic[] = [
  { id: 'agency-selection', title: 'How to Choose a Digital Marketing Agency for a Small Business', primaryKeyword: 'digital marketing agency for small business', intent: 'commercial-investigation', targetService: 'Marketing Consultation', internalLinks: ['/services', '/services/marketing-consultation'], evidenceNote: 'Service scope and seed term; no retained direct query mapping.' },
  { id: 'marketing-proposal-scope', title: 'What Changes the Scope of a Digital Marketing Proposal?', primaryKeyword: 'digital marketing services for small business', intent: 'commercial-investigation', targetService: 'Marketing Consultation', internalLinks: ['/services', '/services/marketing-consultation'], evidenceNote: 'Service scope and seed term; no retained direct query mapping.' },
  { id: 'marketing-audit', title: 'A Practical Marketing Audit Before Setting a 90-Day Plan', primaryKeyword: 'marketing audit checklist', intent: 'informational', targetService: 'Marketing Consultation', internalLinks: ['/services/marketing-consultation'], evidenceNote: 'Service scope only; demand is unverified.' },
  { id: 'marketing-consultation-prep', title: 'Prepare for a Marketing Strategy Consultation: Goals, Channels, and Evidence', primaryKeyword: 'marketing strategy consultation', intent: 'commercial-investigation', targetService: 'Marketing Consultation', internalLinks: ['/services/marketing-consultation'], evidenceNote: 'Service scope and seed term; no retained direct query mapping.' },
  { id: 'google-ads-account-review', title: 'Google Ads Account Review: Search Terms, Tracking, and Landing Pages', primaryKeyword: 'Google Ads account audit', intent: 'commercial-investigation', targetService: 'Google Ads', internalLinks: ['/services/google-ads', '/services/website-development'], evidenceNote: 'One historical Google Ads query impression; too sparse to validate demand.' },
  { id: 'google-ads-manager', title: 'Before Hiring a Google Ads Manager: Questions About Access, Budget, and Reporting', primaryKeyword: 'Google Ads management services', intent: 'commercial-investigation', targetService: 'Google Ads', internalLinks: ['/services/google-ads'], evidenceNote: 'Sparse historical Google Ads query evidence; no difficulty data.' },
  { id: 'google-ads-search-terms', title: 'A Search-Term Review Workflow for Small Google Ads Accounts', primaryKeyword: 'Google Ads search terms report', intent: 'informational', targetService: 'Google Ads', internalLinks: ['/services/google-ads'], evidenceNote: 'Existing paid-search scope; exact query demand unavailable.' },
  { id: 'google-ads-conversion-measurement', title: 'Measure Google Ads Enquiries Without Treating Every Click as a Lead', primaryKeyword: 'Google Ads conversion tracking', intent: 'informational', targetService: 'Google Ads', internalLinks: ['/services/google-ads', '/services/marketing-consultation'], evidenceNote: 'Existing measurement process; no search volume retained.' },
  { id: 'google-ads-vs-social-ads', title: 'Google Ads vs Social Ads: Choosing a Channel for a Specific Business Goal', primaryKeyword: 'Google Ads vs social media advertising', intent: 'commercial-investigation', targetService: 'Google Ads', internalLinks: ['/services/google-ads', '/services/social-media-marketing'], evidenceNote: 'Related existing content suggests a distinct comparison; demand unverified.' },
  { id: 'gbp-vs-local-seo', title: 'Google Business Profile or Local SEO: Which Work Belongs Where?', primaryKeyword: 'Google Business Profile vs local SEO', intent: 'commercial-investigation', targetService: 'Google Business Profile', internalLinks: ['/services/google-business-profile', '/services/local-seo'], evidenceNote: 'Sparse related Search Console examples and existing guides; no topic-level demand claim.' },
  { id: 'gbp-review-management', title: 'Managing Google Business Profile Reviews with Accurate, Professional Responses', primaryKeyword: 'Google Business Profile review management', intent: 'informational', targetService: 'Google Business Profile', internalLinks: ['/services/google-business-profile'], evidenceNote: 'Published service scope; no volume or difficulty retained.' },
  { id: 'multi-location-seo', title: 'Local SEO for Multi-Location Businesses: Profiles, Pages, and Governance', primaryKeyword: 'multi-location SEO services', intent: 'commercial-investigation', targetService: 'Local SEO', internalLinks: ['/services/local-seo', '/services/google-business-profile'], evidenceNote: 'Adjacent local-search evidence only; no direct query-page mapping.' },
  { id: 'gbp-eligibility', title: 'Check Business Profile Eligibility and Accuracy Before Expanding Service Areas', primaryKeyword: 'Google Business Profile eligibility', intent: 'informational', targetService: 'Google Business Profile', internalLinks: ['/services/google-business-profile'], evidenceNote: 'Policy-led topic; search demand is unverified.' },
  { id: 'service-area-seo', title: 'Local Visibility Without Fake Offices: A Compliant Service-Area Checklist', primaryKeyword: 'local SEO service area business', intent: 'informational', targetService: 'Local SEO', internalLinks: ['/services/local-seo'], evidenceNote: 'Policy-led topic and current scope; no measured query demand.' },
  { id: 'seo-content-brief', title: 'Turn Customer Questions into an SEO Content Brief', primaryKeyword: 'SEO content brief', intent: 'informational', targetService: 'SEO and Content Marketing', internalLinks: ['/services/seo-content-marketing'], evidenceNote: 'Existing service scope only; demand is unverified.' },
  { id: 'internal-linking', title: 'Internal Linking for Service Businesses: Connect Articles to the Right Service', primaryKeyword: 'SEO internal linking', intent: 'informational', targetService: 'SEO and Content Marketing', internalLinks: ['/services/seo-content-marketing'], evidenceNote: 'Existing blog and service inventory; no retained exact query data.' },
  { id: 'refresh-existing-content', title: 'When to Refresh an Existing Article Without Changing Its URL', primaryKeyword: 'refresh existing blog content', intent: 'informational', targetService: 'SEO and Content Marketing', internalLinks: ['/services/seo-content-marketing', '/services/website-development'], evidenceNote: 'Historical URL attribution supports a maintenance topic, not demand.' },
  { id: 'international-seo', title: 'International SEO for an India-Based Remote Service Business', primaryKeyword: 'international SEO services', intent: 'commercial-investigation', targetService: 'SEO and Content Marketing', internalLinks: ['/services/local-seo', '/services/marketing-consultation'], evidenceNote: 'Historical India/US signals exist; other-market demand is unverified.' },
  { id: 'hreflang-decision', title: 'Do You Need Hreflang for One English Website? A Decision Checklist', primaryKeyword: 'hreflang for English country pages', intent: 'informational', targetService: 'SEO and Content Marketing', internalLinks: ['/services/seo-content-marketing'], evidenceNote: 'Technical topic based on site context; demand is unverified.' },
  { id: 'keyword-to-service-map', title: 'How to Map One Search Intent to One Canonical Service Page', primaryKeyword: 'keyword mapping to service pages', intent: 'informational', targetService: 'SEO and Content Marketing', internalLinks: ['/services/seo-content-marketing', '/services'], evidenceNote: 'Current service inventory and sparse query-page evidence; no difficulty data.' },
  { id: 'website-development-brief', title: 'A Business Website Development Brief: What to Decide Before Getting a Quote', primaryKeyword: 'business website development', intent: 'commercial-investigation', targetService: 'Website Development', internalLinks: ['/services/website-development', '/services/marketing-consultation'], evidenceNote: 'Verified service scope and seed term; direct commercial query mapping unavailable.' },
  { id: 'website-launch-qa', title: 'Website Launch QA: Mobile, Forms, Accessibility, and Technical SEO', primaryKeyword: 'website launch checklist', intent: 'informational', targetService: 'Website Development', internalLinks: ['/services/website-development', '/services/seo-content-marketing'], evidenceNote: 'Published development scope and migration history; no new query demand established.' },
  { id: 'website-development-approach', title: 'Choosing a Website Development Approach for Your Business', primaryKeyword: 'website development services', intent: 'commercial-investigation', targetService: 'Website Development', internalLinks: ['/services/website-development'], evidenceNote: 'Service scope only; keep distinct from the project-brief topic.' },
  { id: 'website-conversion-review', title: 'Review the Service-Enquiry Journey: Find Friction Before a Redesign', primaryKeyword: 'website conversion review', intent: 'commercial-investigation', targetService: 'Website Development', internalLinks: ['/services/website-development', '/services/google-ads'], evidenceNote: 'Existing related article and service scope; do not duplicate published content.' },
  { id: 'website-migration-checklist', title: 'Website Migration Checklist: URLs, Redirects, Canonicals, and Measurement', primaryKeyword: 'website migration SEO checklist', intent: 'informational', targetService: 'Website Development', internalLinks: ['/services/website-development', '/services/seo-content-marketing'], evidenceNote: 'Documented migration and redirect work; no market-volume claim.' },
  { id: 'social-calendar', title: 'A Social Media Content Calendar: Planning, Reviews, and Publishing', primaryKeyword: 'social media content calendar', intent: 'informational', targetService: 'Social Media Marketing', internalLinks: ['/services/social-media-marketing'], evidenceNote: 'Service scope only; no impressions or volume retained.' },
  { id: 'reels-planning', title: 'Plan Short-Form Reels from Real Customer Questions', primaryKeyword: 'Instagram Reels content planning', intent: 'informational', targetService: 'Social Media Marketing', internalLinks: ['/services/social-media-marketing'], evidenceNote: 'Service scope only; no impressions or volume retained.' },
  { id: 'choose-social-channel', title: 'Choosing Instagram, LinkedIn, or Facebook for a Business Audience', primaryKeyword: 'social media channels for business', intent: 'informational', targetService: 'Social Media Marketing', internalLinks: ['/services/social-media-marketing', '/services/marketing-consultation'], evidenceNote: 'Service scope only; demand is unverified.' },
  { id: 'organic-vs-paid-social', title: 'Organic Social or Paid Social: How to Choose the Next Test', primaryKeyword: 'social media advertising services', intent: 'commercial-investigation', targetService: 'Social Media Marketing', internalLinks: ['/services/social-media-marketing', '/services/google-ads'], evidenceNote: 'Current service scope and seed term; no query demand retained.' },
  { id: 'lead-capture-automation', title: 'Map the Journey from Enquiry Form to CRM Before Automating It', primaryKeyword: 'lead capture automation', intent: 'commercial-investigation', targetService: 'AI Automation', internalLinks: ['/services/ai-automation', '/services/website-development'], evidenceNote: 'Existing automation scope and attribution fields; no organic-demand metric.' },
];

const STOP_WORDS = new Set(['a', 'an', 'and', 'for', 'in', 'of', 'on', 'the', 'to', 'with', 'your', 'business']);

function meaningfulTokens(value: string): string[] {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token));
}

function jaccardScore(left: string[], right: string[]): number {
  const rightTokens = new Set(right);
  const shared = left.filter((token) => rightTokens.has(token)).length;
  const unionSize = new Set([...left, ...right]).size;
  return unionSize ? shared / unionSize : 0;
}

export interface SeoContentOpportunity {
  topic: SeoContentTopic;
  matchedRows: SearchConsoleQueryPageRow[];
  observedImpressions: number;
}

export function matchSeoContentTopics(rows: SearchConsoleQueryPageRow[]): SeoContentOpportunity[] {
  const rowsByTopic = new Map<string, SearchConsoleQueryPageRow[]>();
  for (const row of rows) {
    if (!['informational', 'commercial-investigation'].includes(row.searchIntent)) continue;
    const queryTokens = meaningfulTokens(row.query);
    if (queryTokens.length < 2) continue;
    const normalizedQuery = row.query.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const scoredTopics = SEO_CONTENT_STRATEGY.map((topic) => {
      const keywordTokens = meaningfulTokens(topic.primaryKeyword);
      const normalizedKeyword = topic.primaryKeyword.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
      const score = normalizedQuery.includes(normalizedKeyword)
        ? 2
        : Math.max(jaccardScore(queryTokens, keywordTokens), jaccardScore(queryTokens, meaningfulTokens(topic.title)));
      return { topic, score };
    }).sort((a, b) => b.score - a.score);
    const bestMatch = scoredTopics[0];
    if (!bestMatch || bestMatch.score < 0.65) continue;
    const matches = rowsByTopic.get(bestMatch.topic.id) ?? [];
    matches.push(row);
    rowsByTopic.set(bestMatch.topic.id, matches);
  }
  return SEO_CONTENT_STRATEGY.flatMap((topic) => {
    const matchedRows = rowsByTopic.get(topic.id);
    if (!matchedRows?.length) return [];
    return [{
      topic,
      matchedRows,
      observedImpressions: matchedRows.reduce((total, row) => total + row.impressions, 0),
    }];
  }).sort((a, b) => b.observedImpressions - a.observedImpressions);
}
