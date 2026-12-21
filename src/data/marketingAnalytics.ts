export type MarketingAnalyticsConsent = 'accepted' | 'rejected' | null;
export type MarketingAnalyticsEvent =
  | 'whatsapp_click'
  | 'phone_click'
  | 'email_click'
  | 'consultation_click'
  | 'quote_request'
  | 'generate_lead'
  | 'service_enquiry';

export const MARKETING_CTA_CLICK_EVENTS = [
  'whatsapp_click',
  'phone_click',
  'email_click',
  'consultation_click',
  'quote_request',
] as const;

export const MARKETING_ANALYTICS_CONSENT_KEY = 'neargrow-analytics-consent-v1';
export const MARKETING_ANALYTICS_CONSENT_COOKIE = 'neargrow_analytics_consent';
export const GTM_NOSCRIPT_URL = 'https://www.googletagmanager.com/ns.html?id=GTM-P6G98T5X';
const PRODUCTION_ANALYTICS_ORIGIN = 'https://www.neargrowads.com';

const CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 180;
const CLICK_DEBOUNCE_MS = 750;
const LEAD_EVENT_STORAGE_PREFIX = 'neargrow-analytics-lead-';
let trackedLeadSubmissionIds = new Set<string>();
let lastTrackedClicks = new WeakMap<object, { eventName: MarketingAnalyticsEvent; timestamp: number }>();
type MarketingClickEvent =
  | 'whatsapp_click'
  | 'phone_click'
  | 'email_click'
  | 'consultation_click'
  | 'quote_request';
const PUBLIC_STATIC_PATHS = new Set([
  '/',
  '/services',
  '/catalogue',
  '/work',
  '/about',
  '/blog',
  '/contact',
  '/get-started',
  '/gmb-audit',
  '/partners/localdrop',
  '/houseofstrangers',
  '/tools',
  '/privacy-policy',
  '/terms-and-conditions',
  '/thank-you',
]);

export function getPublicMarketingPagePath(pathname: string): string | undefined {
  if (!pathname.startsWith('/') || pathname.includes('?') || pathname.includes('#')) return undefined;
  const normalizedPath = pathname.replace(/\/+$/, '') || '/';
  if (PUBLIC_STATIC_PATHS.has(normalizedPath)) return normalizedPath;
  if (/^\/(?:services|blog|catalogue|tools)\/[a-z0-9-]+$/.test(normalizedPath)) return normalizedPath;
  return undefined;
}

export function isMarketingAnalyticsEnabled(
  origin: string | undefined,
  isProductionBuild: boolean,
  isCmsPreview: boolean,
): boolean {
  return isProductionBuild && origin === PRODUCTION_ANALYTICS_ORIGIN && !isCmsPreview;
}

export function getMarketingClickEvent(
  explicitEvent: string | undefined,
  href: string | undefined,
): MarketingClickEvent | undefined {
  switch (explicitEvent) {
    case 'whatsapp_click':
    case 'phone_click':
    case 'email_click':
    case 'consultation_click':
    case 'quote_request':
      return explicitEvent;
  }
  if (!href) return undefined;

  let destination: URL;
  try {
    destination = new URL(href, 'https://www.neargrowads.com');
  } catch {
    return undefined;
  }
  if (destination.protocol === 'tel:') return 'phone_click';
  if (destination.protocol === 'mailto:') return 'email_click';
  if (destination.protocol !== 'https:' && destination.protocol !== 'http:') return undefined;
  if (destination.hostname === 'wa.me' ||
    destination.hostname === 'whatsapp.com' ||
    destination.hostname.endsWith('.whatsapp.com')) return 'whatsapp_click';
  if (destination.origin === 'https://www.neargrowads.com' &&
    destination.pathname.replace(/\/+$/, '') === '/get-started') return 'consultation_click';
  return undefined;
}

function getTrackablePublicPath(): string | undefined {
  if (typeof window === 'undefined' ||
    window.location.origin !== PRODUCTION_ANALYTICS_ORIGIN ||
    readMarketingAnalyticsConsent() !== 'accepted') return undefined;
  return getPublicMarketingPagePath(window.location.pathname);
}

export function trackMarketingEvent(eventName: MarketingAnalyticsEvent): boolean {
  const pagePath = getTrackablePublicPath();
  if (!pagePath) return false;

  window.dataLayer ??= [];
  window.dataLayer.push({ event: eventName, page_path: pagePath });
  return true;
}

export function trackMarketingClick(
  eventName: MarketingClickEvent,
  target: object,
): boolean {
  const timestamp = Date.now();
  const previous = lastTrackedClicks.get(target);
  if (previous?.eventName === eventName && timestamp - previous.timestamp < CLICK_DEBOUNCE_MS) {
    return false;
  }

  const tracked = trackMarketingEvent(eventName);
  if (tracked) lastTrackedClicks.set(target, { eventName, timestamp });
  return tracked;
}

export function trackSuccessfulLeadSubmission(
  submissionId: string,
  hasServiceInterest = false,
): boolean {
  const normalizedSubmissionId = submissionId.trim().toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(normalizedSubmissionId)) {
    return false;
  }

  const pagePath = getTrackablePublicPath();
  if (!pagePath || trackedLeadSubmissionIds.has(normalizedSubmissionId)) return false;

  const storageKey = `${LEAD_EVENT_STORAGE_PREFIX}${normalizedSubmissionId}`;
  try {
    if (window.sessionStorage.getItem(storageKey) === 'sent') {
      trackedLeadSubmissionIds.add(normalizedSubmissionId);
      return false;
    }
    window.sessionStorage.setItem(storageKey, 'sent');
  } catch {
    // Keep an in-memory dedupe guard when session storage is unavailable.
  }

  trackedLeadSubmissionIds.add(normalizedSubmissionId);
  window.dataLayer ??= [];
  window.dataLayer.push({
    event: 'generate_lead',
    page_path: pagePath,
    form_submission_status: 'successful',
  });
  if (hasServiceInterest) {
    window.dataLayer.push({ event: 'service_enquiry', page_path: pagePath });
  }
  return true;
}

export function getGtmNoscriptRedirectLocation(
  cookieHeader: string | undefined,
  referrer: string | undefined,
  requestOrigin: string,
): string | undefined {
  if (requestOrigin !== PRODUCTION_ANALYTICS_ORIGIN) return undefined;
  const consentCookie = `${MARKETING_ANALYTICS_CONSENT_COOKIE}=accepted`;
  if (!referrer || !cookieHeader?.split(';').some((part) => part.trim() === consentCookie)) return undefined;

  let referrerUrl: URL;
  try {
    referrerUrl = new URL(referrer);
  } catch {
    return undefined;
  }
  if (referrerUrl.origin !== requestOrigin || referrerUrl.search ||
    !getPublicMarketingPagePath(referrerUrl.pathname)) return undefined;
  return GTM_NOSCRIPT_URL;
}

function readCookie(name: string): string | undefined {
  const prefix = `${name}=`;
  return document.cookie.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(prefix))?.slice(prefix.length);
}

export function readMarketingAnalyticsConsent(): MarketingAnalyticsConsent {
  try {
    const saved = window.localStorage.getItem(MARKETING_ANALYTICS_CONSENT_KEY);
    if (saved === 'accepted' || saved === 'rejected') return saved;
  } catch {
    // The consent cookie is also available when browser storage is disabled.
  }
  const cookie = readCookie(MARKETING_ANALYTICS_CONSENT_COOKIE);
  return cookie === 'accepted' || cookie === 'rejected' ? cookie : null;
}

export function saveMarketingAnalyticsConsent(consent: Exclude<MarketingAnalyticsConsent, null>): void {
  try {
    window.localStorage.setItem(MARKETING_ANALYTICS_CONSENT_KEY, consent);
  } catch {
    // Keep the first-party cookie as the persistence fallback.
  }
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${MARKETING_ANALYTICS_CONSENT_COOKIE}=${consent}; Max-Age=${CONSENT_MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`;
  if (consent === 'rejected') {
    trackedLeadSubmissionIds = new Set();
    lastTrackedClicks = new WeakMap();
    try {
      for (let index = window.sessionStorage.length - 1; index >= 0; index -= 1) {
        const key = window.sessionStorage.key(index);
        if (key?.startsWith(LEAD_EVENT_STORAGE_PREFIX)) window.sessionStorage.removeItem(key);
      }
    } catch {
      // Analytics dedupe data is transient and will clear when this tab closes.
    }
  }
}

export function updateGoogleConsent(consent: MarketingAnalyticsConsent): void {
  if (typeof window.gtag !== 'function') return;
  const granted = consent === 'accepted';
  window.gtag('consent', 'update', {
    analytics_storage: granted ? 'granted' : 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    neargrowGtmLoaded?: boolean;
    neargrowLoadTagManager?: () => void;
  }
}
