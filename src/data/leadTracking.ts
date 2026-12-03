import { getPublicMarketingPagePath } from './marketingAnalytics';

export interface LeadTracking {
  sourcePage: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  firstLandingPage?: string;
  referrerDomain?: string;
}

export type LeadAttributionCategory = 'direct' | 'organic' | 'referral' | 'paid' | 'social' | 'unknown';

const campaignKeys = ['utm_source', 'utm_medium', 'utm_campaign'] as const;
const storagePrefix = 'neargrow-first-touch-';
const landingPageStorageKey = `${storagePrefix}landing-page`;
const referrerDomainStorageKey = `${storagePrefix}referrer-domain`;

const paidMediums = new Set(['cpc', 'ppc', 'paid', 'paid_search', 'paid_social', 'display', 'sponsored']);
const socialMediums = new Set(['social', 'social_media', 'organic_social']);
const socialDomains = ['facebook.com', 'instagram.com', 'linkedin.com', 'tiktok.com', 'pinterest.com', 'x.com', 'twitter.com'];
const sensitiveCampaignValue = /(?:^|[-_.])(?:access|refresh|id|auth|session)?[-_]?token(?:$|[-_.])|(?:^|[-_.])(?:password|passwd|secret|api[-_]?key|credential)(?:$|[-_.])/i;
const jwtCampaignValue = /^[a-z0-9_-]{8,}\.[a-z0-9_-]{8,}\.[a-z0-9_-]{8,}$/i;
const uuidCampaignValue = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const opaqueCampaignValue = /^(?:[0-9a-f]{32,}|[a-z0-9_-]{40,})$/i;

export function normalizeCampaignValue(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim().replace(/\s+/g, '-');
  if (!normalized || normalized.length > 80 ||
    !/^[a-z0-9][a-z0-9._-]*$/i.test(normalized) ||
    sensitiveCampaignValue.test(normalized) ||
    jwtCampaignValue.test(normalized) ||
    uuidCampaignValue.test(normalized) ||
    opaqueCampaignValue.test(normalized)) return undefined;
  return normalized;
}

export function normalizeLeadSourcePage(value: unknown): string {
  if (value === 'NEO Chatbot') return value;
  return typeof value === 'string' ? getPublicMarketingPagePath(value) ?? '/' : '/';
}
const searchDomains = ['bing.com', 'yahoo.com', 'duckduckgo.com', 'baidu.com', 'yandex.com'];

export function normalizeFirstLandingPage(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 512) return undefined;
  const normalized = value.trim();
  return normalized ? getPublicMarketingPagePath(normalized) : undefined;
}

export function normalizeReferrerDomain(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim().toLowerCase().replace(/\.$/, '');
  if (!normalized || normalized.length > 253) return undefined;
  const labels = normalized.split('.');
  if (labels.some((label) => label.length > 63 ||
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label))) return undefined;
  if (isDomainOrSubdomain(normalized, 'neargrowads.com') ||
    isDomainOrSubdomain(normalized, 'neargrowads.in')) return undefined;
  return normalized;
}

function isDomainOrSubdomain(domain: string, root: string): boolean {
  return domain === root || domain.endsWith(`.${root}`);
}

function getExternalReferrerDomain(referrer: string, currentHost?: string): string | undefined {
  try {
    const url = new URL(referrer);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    const domain = normalizeReferrerDomain(url.hostname);
    if (!domain) return undefined;
    const currentDomain = currentHost ? normalizeReferrerDomain(currentHost) : undefined;
    if ((currentDomain && isDomainOrSubdomain(domain, currentDomain)) ||
      isDomainOrSubdomain(domain, 'neargrowads.com') ||
      isDomainOrSubdomain(domain, 'neargrowads.in')) return undefined;
    return domain;
  } catch {
    return undefined;
  }
}

function readStoredValue(key: string): string | undefined {
  try {
    return window.sessionStorage.getItem(key) || undefined;
  } catch {
    return undefined;
  }
}

export function captureFirstTouchCampaign(search: string, pathname?: string, referrer?: string): void {
  const params = new URLSearchParams(search);
  for (const key of campaignKeys) {
    const value = normalizeCampaignValue(params.get(key));
    if (!value) continue;
    try {
      const storageKey = `${storagePrefix}${key}`;
      if (!window.sessionStorage.getItem(storageKey)) {
        window.sessionStorage.setItem(storageKey, value.slice(0, 100));
      }
    } catch {
      // Attribution is best-effort and contains no contact details.
    }
  }

  if (typeof window === 'undefined') return;
  const landingPage = normalizeFirstLandingPage(pathname ?? window.location.pathname);
  if (landingPage) {
    try {
      if (!window.sessionStorage.getItem(landingPageStorageKey)) {
        window.sessionStorage.setItem(landingPageStorageKey, landingPage);
      }
    } catch {
      // Attribution is best-effort and contains no contact details.
    }
  }

  const referringDomain = getExternalReferrerDomain(
    referrer ?? (typeof document === 'undefined' ? '' : document.referrer),
    window.location.hostname,
  );
  if (referringDomain) {
    try {
      if (!window.sessionStorage.getItem(referrerDomainStorageKey)) {
        window.sessionStorage.setItem(referrerDomainStorageKey, referringDomain);
      }
    } catch {
      // Attribution is best-effort and contains no contact details.
    }
  }
}

export function getLeadTracking(sourcePage: string, search: string): LeadTracking {
  if (typeof window !== 'undefined') {
    captureFirstTouchCampaign(
      search,
      window.location.pathname,
      typeof document === 'undefined' ? '' : document.referrer,
    );
  }
  const params = new URLSearchParams(search);
  const values = campaignKeys.map((key) => {
    return normalizeCampaignValue(readStoredValue(`${storagePrefix}${key}`)) ??
      normalizeCampaignValue(params.get(key));
  });
  const firstLandingPage = normalizeFirstLandingPage(readStoredValue(landingPageStorageKey));
  const referrerDomain = normalizeReferrerDomain(readStoredValue(referrerDomainStorageKey));
  return {
    sourcePage: normalizeLeadSourcePage(sourcePage),
    ...(values[0] ? { utmSource: values[0] } : {}),
    ...(values[1] ? { utmMedium: values[1] } : {}),
    ...(values[2] ? { utmCampaign: values[2] } : {}),
    ...(firstLandingPage ? { firstLandingPage } : {}),
    ...(referrerDomain ? { referrerDomain } : {}),
  };
}

export function classifyLeadAttribution(input: {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  referrerDomain?: string;
}): LeadAttributionCategory {
  const medium = input.utmMedium?.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (medium && paidMediums.has(medium)) return 'paid';
  if (medium && socialMediums.has(medium)) return 'social';
  if (medium === 'organic') return 'organic';
  if (medium === 'referral') return 'referral';
  if (medium === 'direct') return 'direct';

  const domain = normalizeReferrerDomain(input.referrerDomain);
  if (domain && socialDomains.some((root) => isDomainOrSubdomain(domain, root))) return 'social';
  if (domain && (domain.startsWith('google.') ||
    searchDomains.some((root) => isDomainOrSubdomain(domain, root)))) return 'unknown';
  if (domain) return 'referral';
  return 'unknown';
}
