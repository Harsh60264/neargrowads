import {
  getPublicSeoMetadata,
  normalizePublicSeoPath,
  resolvePublicSeoMetadataForPath,
} from './data/publicSeoMetadata';
import React, { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { Header } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import './components/partners/partnerAuthPage.css';
import { HomePage } from './components/home/HomePage';
import { WildCardLaunchAnnouncement } from './components/home/WildCardLaunchAnnouncement';
const AdminPage = React.lazy(() => import('./components/admin/AdminPage').then((module) => ({ default: module.AdminPage })));
const AdminAuthAction = React.lazy(() => import('./components/admin/AdminAuthAction').then((module) => ({ default: module.AdminAuthAction })));
const ToolsPage = React.lazy(() => import('./components/tools/ToolsPage').then((module) => ({ default: module.ToolsPage })));
const ServicesIndexPage = React.lazy(() => import('./components/services/ServicesIndexPage').then((module) => ({ default: module.ServicesIndexPage })));
const ServiceDetailPage = React.lazy(() => import('./components/services/ServiceDetailPage').then((module) => ({ default: module.ServiceDetailPage })));
const ManagedWebsiteServiceDetailPage = React.lazy(() => import('./components/services/ServiceDetailPage').then((module) => ({ default: module.ManagedWebsiteServiceDetailPage })));
const CataloguePage = React.lazy(() => import('./components/catalogue/CataloguePage').then((module) => ({ default: module.CataloguePage })));
const AboutPage = React.lazy(() => import('./components/about/AboutPage').then((module) => ({ default: module.AboutPage })));
const WorkPage = React.lazy(() => import('./components/work/WorkPage').then((module) => ({ default: module.WorkPage })));
const BlogIndexPage = React.lazy(() => import('./components/blog/BlogIndexPage').then((module) => ({ default: module.BlogIndexPage })));
const BlogPostPage = React.lazy(() => import('./components/blog/BlogPostPage').then((module) => ({ default: module.BlogPostPage })));
const ContactPage = React.lazy(() => import('./components/contact/ContactPage').then((module) => ({ default: module.ContactPage })));
const GetStartedPage = React.lazy(() => import('./components/contact/GetStartedPage').then((module) => ({ default: module.GetStartedPage })));
const LocalDropPage = React.lazy(() => import('./components/partners/LocalDropPage').then((module) => ({ default: module.LocalDropPage })));
const HouseOfStrangersPage = React.lazy(() => import('./components/houseOfStrangers/HouseOfStrangersPage').then((module) => ({ default: module.HouseOfStrangersPage })));
const PartnerAuthPage = React.lazy(() => import('./components/partners/PartnerAuthPage').then((module) => ({ default: module.PartnerAuthPage })));
const PrivacyPolicy = React.lazy(() => import('./components/legal/PrivacyPolicy').then((module) => ({ default: module.PrivacyPolicy })));
const TermsPage = React.lazy(() => import('./components/legal/TermsPage').then((module) => ({ default: module.TermsPage })));
const ThankYouPage = React.lazy(() => import('./components/legal/ThankYouPage').then((module) => ({ default: module.ThankYouPage })));
const NearGrowMascot = React.lazy(() => import('./components/mascot/NearGrowMascot').then((module) => ({ default: module.NearGrowMascot })));
import { FloatingAssistant } from './components/mascot/FloatingAssistant';
import { ChatbotWidget } from './components/chat/ChatbotWidget';
import { normalizeMascotSettings } from './data/mascotSizing';
import { PageTransitionOverlay } from './components/brand/PageTransitionOverlay';
import { SERVICES } from './data/servicesData';
import type { WebsiteService } from './data/websiteServices';
import type { WebsiteServiceCategory } from './data/servicePortfolio';
import { BLOG_POSTS, type BlogPost } from './data/blogData';
import { fetchBlogPosts, fetchPublicBlogCategories } from './data/blogApi';
import type { BlogCategory } from './data/blogCategories';
import { DEFAULT_SITE_CONTENT, type SiteContent } from './data/siteContent';
import { publicMedia } from './data/publicMedia';
import { HOUSE_OF_STRANGERS_PAGE_SEO, TOOLS_PAGE_SEO } from './data/publicPageSeo';
import { getToolSeoBySlug } from './data/toolSeo';
import { resolveCanonicalPageOrigin } from './data/siteCanonical';
import { shouldNoindexPublicPath } from './data/publicSeoPolicy';
import { homePageNode, homeSeo } from './components/home-discovery/homeSeo';
import { captureFirstTouchCampaign } from './data/leadTracking';
import { PublicActivityTracker } from './components/PublicActivityTracker';
import { MarketingAnalyticsConsent } from './components/MarketingAnalyticsConsent';
import './components/marketingAnalyticsConsent.css';
import { ArrowLeft } from 'lucide-react';
import type { PublicInitialRenderData } from './ssr/publicRenderData';
import { readAdminAuthRoute } from './components/admin/adminAuthCallback';
import { isPartnerFlowPath } from './components/partners/partnerRoutePolicy';
import { shouldRunPageTransition } from './data/adminNavigation';
import {
  isMarketingAnalyticsEnabled,
  readMarketingAnalyticsConsent,
  saveMarketingAnalyticsConsent,
  type MarketingAnalyticsConsent as MarketingConsent,
} from './data/marketingAnalytics';
import {
  DEFAULT_ADMIN_CMS_THEME_ASSIGNMENTS,
  DEFAULT_PUBLIC_WEBSITE_THEME_ASSIGNMENTS,
  DEFAULT_PUBLIC_WEBSITE_THEMES,
  getAdminCmsThemeDefinition,
  getPublicWebsiteThemeDefinition,
  getPublicWebsiteThemePalette,
  parseAdminCmsThemeAssignments,
  parsePublicWebsiteThemeAssignments,
  publicWebsiteThemeCssVariables,
  type PublicWebsiteThemeMode,
} from './data/publicWebsiteTheme';

const FIRST_VISIT_TRANSITION_MS = 900;
const INTERNAL_TRANSITION_MS = 650;
type PublicTheme = PublicWebsiteThemeMode;

function getSessionTheme(key = 'neargrow-theme'): PublicTheme {
  try {
    const query = new URLSearchParams(window.location.search);
    if (query.get('native_shell') === '2') {
      return query.get('native_theme') === 'dark' ? 'dark' : 'light';
    }
    const storedTheme = window.sessionStorage.getItem(key);
    if (storedTheme === 'light' || storedTheme === 'dark') return storedTheme;
    return key === 'neargrow-admin-theme' && window.sessionStorage.getItem('neargrow-theme') === 'dark'
      ? 'dark'
      : 'light';
  } catch {
    return 'light';
  }
}

interface RouteErrorBoundaryProps {
  children: React.ReactNode;
}

interface RouteErrorBoundaryState {
  hasError: boolean;
}

class RouteErrorBoundary extends React.Component<RouteErrorBoundaryProps, RouteErrorBoundaryState> {
  state: RouteErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): RouteErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[NearGrow Ads] The destination page could not be rendered.', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <section className="min-h-[50vh] px-6 py-24 text-center" role="alert">
          <h1 className="text-2xl font-bold">This page could not be loaded</h1>
          <p className="mt-3 text-sm text-[#626A63]">Please try another page or return home.</p>
        </section>
      );
    }
    return this.props.children;
  }
}

export default function App({ initialData }: { initialData?: PublicInitialRenderData } = {}) {
  const isCmsPreview = typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('ng-cms-preview') === '1';
  const marketingAnalyticsEnabled = isMarketingAnalyticsEnabled(
    typeof window !== 'undefined' ? window.location.origin : undefined,
    import.meta.env.PROD,
    isCmsPreview,
  );
  const isServicePortfolioPreview = import.meta.env.DEV && typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('servicePreview') === '1';
  const [currentPath, setCurrentPath] = useState<string>(() => {
    if (initialData) return initialData.pathname;
    if (typeof window !== 'undefined') {
      return window.location.pathname || '/';
    }
    return '/';
  });
  const [serverSeoMetadata, setServerSeoMetadata] = useState<{
    pathname: string;
    title: string;
    description: string;
  } | undefined>(() => initialData?.publicSeoMetadata
    ? { pathname: initialData.pathname, ...initialData.publicSeoMetadata }
    : undefined);
  const houseOfStrangersEntranceMusicRef = useRef<HTMLAudioElement>(null);
  const houseOfStrangersEntranceRunRef = useRef(0);
  const [houseOfStrangersEntranceRunId, setHouseOfStrangersEntranceRunId] = useState(0);
  const [houseOfStrangersGestureRunId, setHouseOfStrangersGestureRunId] = useState(0);
  const [houseOfStrangersSoundFailureRunId, setHouseOfStrangersSoundFailureRunId] = useState(0);
  const [transitionId, setTransitionId] = useState(1);
  const [readyTransitionId, setReadyTransitionId] = useState(0);
  const [transitionActive, setTransitionActive] = useState(false);
  const focusAfterTransitionRef = useRef(false);
  const pendingNavigationHashRef = useRef('');
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>(initialData?.blogPosts ?? BLOG_POSTS);
  const [blogCategories, setBlogCategories] = useState<BlogCategory[]>([]);
  const [websiteServices, setWebsiteServices] = useState<WebsiteService[] | undefined>(initialData?.websiteServices);
  const [serviceCategories, setServiceCategories] = useState<WebsiteServiceCategory[] | undefined>(initialData?.serviceCategories);
  const [serviceDirectoryLoading, setServiceDirectoryLoading] = useState(
    initialData?.websiteServices === undefined || initialData.serviceCategories === undefined,
  );
  const [serviceDirectoryError, setServiceDirectoryError] = useState('');
  const [siteContent, setSiteContent] = useState<SiteContent>(initialData?.siteContent ?? DEFAULT_SITE_CONTENT);
  const [siteContentLoaded, setSiteContentLoaded] = useState(Boolean(initialData));
  const [theme, setTheme] = useState<PublicTheme>(initialData ? 'light' : getSessionTheme);
  const [adminTheme, setAdminTheme] = useState<PublicTheme>(() => getSessionTheme('neargrow-admin-theme'));
  const [chatOpen, setChatOpen] = useState(false);
  const [wildcardLaunchOpen, setWildcardLaunchOpen] = useState(false);
  const [localDropBusinessMode, setLocalDropBusinessMode] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState<MarketingConsent>(null);
  const [marketingConsentReady, setMarketingConsentReady] = useState(false);
  const [cookieSettingsOpen, setCookieSettingsOpen] = useState(false);

  useEffect(() => {
    setMarketingConsent(readMarketingAnalyticsConsent());
    setMarketingConsentReady(true);
  }, []);

  useEffect(() => {
    if (isCmsPreview || currentPath.startsWith('/admin') ||
      (websiteServices !== undefined && serviceCategories !== undefined)) return;
    const controller = new AbortController();
    setServiceDirectoryLoading(true);
    setServiceDirectoryError('');
    const servicesUrl = isServicePortfolioPreview
      ? '/api/services?preview=portfolio'
      : '/api/services';
    void fetch(servicesUrl, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Published services unavailable (${response.status}).`);
        return response.json() as Promise<{
          services?: WebsiteService[];
          categories?: WebsiteServiceCategory[];
        }>;
      })
      .then((result) => {
        if (!Array.isArray(result.services) || !Array.isArray(result.categories)) {
          throw new Error('The public services API returned an invalid response.');
        }
        setWebsiteServices(result.services);
        setServiceCategories(result.categories);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        console.error('[NearGrow Ads] Published website services could not be loaded.', reason);
        setServiceDirectoryError(reason instanceof Error ? reason.message : 'Published services are temporarily unavailable.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setServiceDirectoryLoading(false);
      });
    return () => controller.abort();
  }, [currentPath, isCmsPreview, isServicePortfolioPreview, serviceCategories, websiteServices]);

  useEffect(() => {
    if (isCmsPreview) return;
    const normalizedPath = currentPath === '/' ? '/' : currentPath.replace(/\/+$/, '');
    if (!getPublicSeoMetadata(normalizedPath)) return;
    const controller = new AbortController();
    void fetch(`/api/public-seo-metadata?pathname=${encodeURIComponent(normalizedPath)}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Public page metadata unavailable (${response.status}).`);
        return await response.json() as { pathname?: string; title?: string; description?: string };
      })
      .then((result) => {
        if (result.pathname !== normalizedPath || !result.title || !result.description) {
          throw new Error('The public page metadata API returned an invalid response.');
        }
        setServerSeoMetadata({
          pathname: normalizedPath,
          title: result.title,
          description: result.description,
        });
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        console.error('[NearGrow Ads] Current public page metadata could not be refreshed.', reason);
      });
    return () => controller.abort();
  }, [currentPath, isCmsPreview]);

  useLayoutEffect(() => {
    if (initialData) setTheme(getSessionTheme());
  }, [initialData]);

  useLayoutEffect(() => {
    setReadyTransitionId(transitionId);
  }, [currentPath, transitionId]);

  useEffect(() => {
    if (currentPath.startsWith('/admin') || isCmsPreview) setChatOpen(false);
    if (currentPath !== '/') setWildcardLaunchOpen(false);
    if (currentPath !== '/partners/localdrop') setLocalDropBusinessMode(false);
    setCookieSettingsOpen(false);
  }, [currentPath, isCmsPreview]);

  useLayoutEffect(() => {
    if (transitionActive || !focusAfterTransitionRef.current) return;
    focusAfterTransitionRef.current = false;
    document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true });
  }, [transitionActive]);

  useLayoutEffect(() => {
    const target = pendingNavigationHashRef.current;
    if (!target) return;
    pendingNavigationHashRef.current = '';
    window.requestAnimationFrame(() => {
      const element = document.getElementById(target);
      element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (element instanceof HTMLElement) element.focus({ preventScroll: true });
    });
  }, [currentPath]);

  useEffect(() => {
    captureFirstTouchCampaign(window.location.search, window.location.pathname, document.referrer);
  }, []);

  useLayoutEffect(() => {
    if (!transitionActive) return;
    const root = document.documentElement;
    const body = document.body;
    const previousRootOverflow = root.style.overflow;
    const previousBodyOverflow = body.style.overflow;
    const previousScrollbarGutter = root.style.scrollbarGutter;
    root.style.overflow = 'hidden';
    root.style.scrollbarGutter = 'stable';
    body.style.overflow = 'hidden';
    return () => {
      root.style.overflow = previousRootOverflow;
      root.style.scrollbarGutter = previousScrollbarGutter;
      body.style.overflow = previousBodyOverflow;
    };
  }, [transitionActive]);

  const completeTransition = useCallback(() => {
    focusAfterTransitionRef.current = true;
  }, []);

  useEffect(() => {
    let active = true;
    void fetchBlogPosts().then((posts) => {
      if (active) setBlogPosts(posts);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (currentPath !== '/blog') return;
    let active = true;
    void fetchBlogPosts().then((posts) => {
      if (active) setBlogPosts(posts);
    });
    void fetchPublicBlogCategories()
      .then((categories) => {
        if (active) setBlogCategories(categories);
      })
      .catch((error: unknown) => {
        console.error('[NearGrow Ads] Public blog categories could not be loaded.', error);
      });
    return () => { active = false; };
  }, [currentPath]);

  useEffect(() => {
    if (!isCmsPreview) return;
    if (window.parent === window) {
      setSiteContentLoaded(true);
      return;
    }
    const receivePreviewContent = (event: MessageEvent<unknown>) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      if (!event.data || typeof event.data !== 'object') return;
      const message = event.data as { type?: unknown; content?: unknown; theme?: unknown };
      if (message.type !== 'ng-cms-preview-content' || !message.content ||
        typeof message.content !== 'object') return;
      setSiteContent(message.content as SiteContent);
      if (message.theme === 'light' || message.theme === 'dark') setTheme(message.theme);
      setSiteContentLoaded(true);
    };
    window.addEventListener('message', receivePreviewContent);
    window.parent.postMessage({ type: 'ng-cms-preview-ready' }, window.location.origin);
    return () => window.removeEventListener('message', receivePreviewContent);
  }, [isCmsPreview]);

  useEffect(() => {
    if (isCmsPreview) return;
    let active = true;
    fetch('/api/site-content')
      .then(async (response) => {
        if (!response.ok) throw new Error(`Could not load page content (${response.status}).`);
        return await response.json() as { content?: SiteContent };
      })
      .then((data) => {
        if (!active) return;
        if (data.content) setSiteContent(data.content);
        setSiteContentLoaded(true);
      })
      .catch((error: unknown) => {
        if (!active) return;
        console.error('[NearGrow Ads] Public page content could not be loaded; using built-in defaults.', error);
        setSiteContentLoaded(true);
      });
    return () => { active = false; };
  }, [isCmsPreview]);

  useLayoutEffect(() => {
    const pageByPath = {
      '/': 'home',
      '/services': 'services',
      '/catalogue': 'catalogue',
      '/work': 'work',
      '/about': 'about',
      '/blog': 'blog',
      '/contact': 'contact',
    } as const;
    const normalizedPath = currentPath === '/' ? '/' : currentPath.replace(/\/+$/, '');
    const toolPage = normalizedPath.startsWith('/tools/')
      ? getToolSeoBySlug(normalizedPath.slice('/tools/'.length))
      : undefined;
    const page = pageByPath[normalizedPath as keyof typeof pageByPath];
    const staticService = normalizedPath.startsWith('/services/')
      ? SERVICES.find((service) => service.slug === normalizedPath.slice('/services/'.length))
      : undefined;
    const managedService = normalizedPath.startsWith('/services/')
      ? websiteServices?.find((service) => service.slug === normalizedPath.slice('/services/'.length))
      : undefined;
    const article = normalizedPath.startsWith('/blog/')
      ? blogPosts.find((post) => post.slug === normalizedPath.slice('/blog/'.length))
      : undefined;
    const defaultSeo = page ? siteContent.seo[page] : undefined;
    const isAdminRoute = normalizedPath.startsWith('/admin');
    const staticRouteSeo: Record<string, { title: string; description: string; image?: string }> = {
      '/tools': TOOLS_PAGE_SEO,
      '/get-started': {
        title: 'Get Started | NearGrow Ads',
        description: 'Start a conversation with NearGrow Ads about your business goals.',
      },
      '/partners/localdrop': {
        title: 'NearGrow WildCard | Delivery Partner Opportunities | NearGrow Ads',
        description: 'Explore NearGrow WildCard and share your interest in local promotional card campaigns as a delivery partner or business.',
      },
      '/houseofstrangers': {
        ...HOUSE_OF_STRANGERS_PAGE_SEO,
      },
      '/partners/portal-preview': {
        title: 'Partner Login | NearGrow WildCard',
        description: 'Sign in or create a NearGrow WildCard delivery partner account.',
      },
      '/partners/dashboard': {
        title: 'Partner Dashboard | NearGrow WildCard',
        description: 'Your NearGrow WildCard delivery partner workspace.',
      },
      '/partners/recovery': {
        title: 'Partner Password Recovery | NearGrow WildCard',
        description: 'Recover access to your NearGrow WildCard partner account.',
      },
      '/partners/register': {
        title: 'Partner Registration | NearGrow WildCard',
        description: 'Register for a NearGrow WildCard delivery partner account.',
      },
      '/partners/login': {
        title: 'Partner Login | NearGrow WildCard',
        description: 'Sign in to your NearGrow WildCard partner account.',
      },
      '/privacy-policy': {
        title: 'Privacy Policy | NearGrow Ads',
        description: 'NearGrow Ads website information.',
      },
      '/terms-and-conditions': {
        title: 'Terms and Conditions | NearGrow Ads',
        description: 'NearGrow Ads website information.',
      },
      '/thank-you': {
        title: 'Thank You | NearGrow Ads',
        description: 'Thank you for contacting NearGrow Ads.',
      },
    };
    const specialRouteSeo = isAdminRoute
      ? { title: 'Admin | NearGrow Ads', description: 'Administrative workspace.' }
      : staticRouteSeo[normalizedPath] ?? toolPage ?? (normalizedPath === '/gmb-audit'
        ? { title: siteContent.seo.catalogue.title, description: siteContent.seo.catalogue.description }
        : undefined);
    const seo = normalizedPath === '/'
      ? { title: homeSeo.title, description: homeSeo.description, ogImage: homeSeo.image }
      : defaultSeo ?? {
      title: article
        ? article.metaTitle || article.title
        : specialRouteSeo?.title || staticService?.seoTitle || managedService?.seoTitle ||
          `${staticService?.title || (normalizedPath.startsWith('/services/') ? 'Services' : 'Page Not Found')} | NearGrow Ads`,
      description: article?.metaDescription || article?.excerpt || specialRouteSeo?.description ||
        staticService?.seoDescription || managedService?.seoDescription ||
        staticService?.shortDescription || managedService?.shortDescription || (normalizedPath.startsWith('/services/')
          ? 'Explore NearGrow Ads services.'
          : 'The requested page is not available.'),
      ogImage: specialRouteSeo?.image ?? '',
    };
    const catalogueItem = initialData?.catalogue?.packages.find((item) =>
      item.slug === normalizedPath.slice('/catalogue/'.length),
    );
    const isKnownPublicRoute = !isAdminRoute && (
      Boolean(page || specialRouteSeo || staticService || managedService) ||
      Boolean(article && article.status === 'published') ||
      Boolean(normalizedPath === '/gmb-audit' || catalogueItem) ||
      normalizedPath === '/catalogue' ||
      normalizedPath === '/privacy-policy' ||
      normalizedPath === '/terms-and-conditions'
    );
    const routeSeo = !isCmsPreview && isKnownPublicRoute
      ? resolvePublicSeoMetadataForPath(normalizedPath, serverSeoMetadata)
      : undefined;
    const resolvedSeo = routeSeo
      ? { ...seo, title: routeSeo.title, description: routeSeo.description }
      : seo;
    document.title = resolvedSeo.title;
    const siteOrigin = resolveCanonicalPageOrigin(
      normalizedPath,
      import.meta.env.VITE_SITE_URL || window.location.origin,
    );
    const canonicalUrl = new URL(normalizedPath, `${siteOrigin.replace(/\/+$/, '')}/`).href;
    const socialImage = normalizedPath === '/'
      ? new URL(homeSeo.image, `${siteOrigin.replace(/\/+$/, '')}/`).href
      : catalogueItem?.imageUrl
        ? new URL(catalogueItem.imageUrl, `${siteOrigin.replace(/\/+$/, '')}/`).href
      : defaultSeo
      ? publicMedia(siteContent.media, `seo.${page}.ogImage`, defaultSeo.ogImage, theme).url
      : specialRouteSeo?.image
        ? new URL(specialRouteSeo.image, `${siteOrigin.replace(/\/+$/, '')}/`).href
        : `${siteOrigin.replace(/\/+$/, '')}/neargrow-mark.jpg`;
    const metaEntries: Array<readonly ['name' | 'property', string, string]> = [
      ['name', 'description', resolvedSeo.description],
      ['property', 'og:title', resolvedSeo.title],
      ['property', 'og:description', resolvedSeo.description],
      ['property', 'og:image', new URL(socialImage, `${siteOrigin.replace(/\/+$/, '')}/`).href],
      ['property', 'og:url', canonicalUrl],
      ['property', 'og:type', article ? 'article' : 'website'],
      ['property', 'og:site_name', 'NearGrow Ads'],
      ['name', 'twitter:card', 'summary_large_image'],
      ['name', 'twitter:title', resolvedSeo.title],
      ['name', 'twitter:description', resolvedSeo.description],
      ['name', 'twitter:image', new URL(socialImage, `${siteOrigin.replace(/\/+$/, '')}/`).href],
      ['name', 'robots', shouldNoindexPublicPath(
        normalizedPath,
        isCmsPreview,
        import.meta.env.VITE_VERCEL_ENV === 'preview',
      ) || (normalizedPath.startsWith('/tools/') && !toolPage) ? 'noindex, nofollow' : 'index, follow'],
    ];
    if (normalizedPath === '/') {
      metaEntries.push(
        ['property', 'og:image:alt', homeSeo.imageAlt],
        ['property', 'og:image:width', String(homeSeo.imageWidth)],
        ['property', 'og:image:height', String(homeSeo.imageHeight)],
        ['name', 'twitter:image:alt', homeSeo.imageAlt],
      );
    } else {
      document.head.querySelectorAll(
        'meta[property="og:image:alt"], meta[property="og:image:width"], meta[property="og:image:height"], meta[name="twitter:image:alt"]',
      ).forEach((element) => element.remove());
    }
    metaEntries.forEach(([attribute, name, content]) => {
      const selector = `meta[${attribute}="${name}"]`;
      const element = document.head.querySelector<HTMLMetaElement>(selector) ??
        document.head.appendChild(document.createElement('meta'));
      element.setAttribute(attribute, name);
      element.setAttribute('content', content);
    });
    const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const canonicalElement = canonical ?? document.head.appendChild(document.createElement('link'));
    canonicalElement.rel = 'canonical';
    canonicalElement.href = canonicalUrl;

    const structuredDataElement = document.head.querySelector<HTMLScriptElement>(
      'script[type="application/ld+json"]',
    );
    if (structuredDataElement) {
      const schema = JSON.parse(structuredDataElement.textContent || '{}') as {
        '@graph'?: Array<{ '@id'?: string }>;
      };
      if (Array.isArray(schema['@graph'])) {
        schema['@graph'] = schema['@graph'].filter((item) => item['@id'] !== homePageNode['@id']);
        if (normalizedPath === '/') schema['@graph'].push(homePageNode);
        structuredDataElement.textContent = JSON.stringify(schema);
      }
    }

  }, [blogPosts, currentPath, isCmsPreview, serverSeoMetadata, siteContent.media, siteContent.seo, theme, websiteServices]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (currentPath.startsWith('/admin')) {
      const assignments = parseAdminCmsThemeAssignments(siteContent.cmsThemeAssignments) ??
        DEFAULT_ADMIN_CMS_THEME_ASSIGNMENTS;
      const definition = getAdminCmsThemeDefinition(assignments[adminTheme]);
      root.dataset.theme = definition?.mode ?? adminTheme;
      Object.keys(publicWebsiteThemeCssVariables(DEFAULT_PUBLIC_WEBSITE_THEMES.light))
        .forEach((name) => root.style.removeProperty(name));
      try {
        window.sessionStorage.setItem('neargrow-admin-theme', adminTheme);
      } catch {
        // The selected theme remains active for this session if storage is unavailable.
      }
      return;
    }

    const assignments = parsePublicWebsiteThemeAssignments(siteContent.websiteThemeAssignments) ??
      DEFAULT_PUBLIC_WEBSITE_THEME_ASSIGNMENTS;
    const definition = getPublicWebsiteThemeDefinition(assignments[theme]);
    root.dataset.theme = definition?.mode ?? theme;
    const palette = getPublicWebsiteThemePalette(assignments[theme], theme);
    Object.entries(publicWebsiteThemeCssVariables(palette)).forEach(([name, value]) => {
      root.style.setProperty(name, value);
    });
    try {
      window.sessionStorage.setItem('neargrow-theme', theme);
    } catch {
      // The selected theme remains active for this session if storage is unavailable.
    }
  }, [
    adminTheme,
    currentPath,
    siteContent.cmsThemeAssignments,
    siteContent.websiteThemeAssignments,
    theme,
  ]);

  useEffect(() => {
    document.documentElement.dataset.home = currentPath === '/' ? 'true' : 'false';
  }, [currentPath]);

  const syncPublicSeoForPath = useCallback((pathname: string) => {
    if (isCmsPreview) return;
    const normalizedPath = normalizePublicSeoPath(pathname);
    const metadata = resolvePublicSeoMetadataForPath(normalizedPath, serverSeoMetadata);
    if (!metadata) return;

    if (window.location.pathname !== normalizedPath) return;
    document.title = metadata.title;
    const setMetaContent = (name: 'description' | 'robots', content: string) => {
      const element = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`) ??
        document.head.appendChild(document.createElement('meta'));
      element.name = name;
      element.content = content;
    };
    setMetaContent('description', metadata.description);
    setMetaContent(
      'robots',
      shouldNoindexPublicPath(
        normalizedPath,
        false,
        import.meta.env.VITE_VERCEL_ENV === 'preview',
      ) ? 'noindex, nofollow' : 'index, follow',
    );

    const siteOrigin = resolveCanonicalPageOrigin(
      normalizedPath,
      import.meta.env.VITE_SITE_URL || window.location.origin,
    );
    const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]') ??
      document.head.appendChild(document.createElement('link'));
    canonical.rel = 'canonical';
    canonical.href = new URL(normalizedPath, `${siteOrigin.replace(/\/+$/, '')}/`).href;
  }, [isCmsPreview, serverSeoMetadata]);

  useLayoutEffect(() => {
    syncPublicSeoForPath(currentPath);
  }, [currentPath, syncPublicSeoForPath]);

  // Handle browser back and forward buttons
  useLayoutEffect(() => {
    const handlePopState = () => {
      const nextPath = window.location.pathname || '/';
      syncPublicSeoForPath(nextPath);
      if (nextPath === currentPath) return;
      setServerSeoMetadata(undefined);
      if (!shouldRunPageTransition(currentPath, nextPath)) {
        setTransitionActive(false);
        setCurrentPath(nextPath);
        return;
      }
      setTransitionId((current) => current + 1);
      setCurrentPath(nextPath);
    };
    window.addEventListener('popstate', handlePopState, true);
    return () => window.removeEventListener('popstate', handlePopState, true);
  }, [currentPath, syncPublicSeoForPath]);

  useEffect(() => {
    const main = document.querySelector('main');
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!main || prefersReducedMotion || !('IntersectionObserver' in window)) return;

    const revealTargets = Array.from(
      main.querySelectorAll<HTMLElement>('section, section .grid > .rounded-2xl, section .grid > article, section .grid > button'),
    );
    const root = document.documentElement;
    revealTargets.forEach((target, index) => {
      target.classList.add('ng-reveal');
      target.style.setProperty('--ng-reveal-delay', `${(index % 5) * 55}ms`);
    });

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('ng-revealed');
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -32px 0px' },
    );

    revealTargets.forEach((target) => observer.observe(target));
    root.classList.add('ng-motion-ready');
    const revealFallback = window.setTimeout(() => {
      revealTargets.forEach((target) => target.classList.add('ng-revealed'));
      observer.disconnect();
    }, 2500);

    return () => {
      window.clearTimeout(revealFallback);
      observer.disconnect();
      root.classList.remove('ng-motion-ready');
      revealTargets.forEach((target) => {
        target.classList.remove('ng-reveal', 'ng-revealed');
        target.style.removeProperty('--ng-reveal-delay');
      });
    };
  }, [currentPath]);

  const navigate = useCallback((path: string) => {
    const destination = new URL(path, window.location.href);
    if (destination.origin !== window.location.origin) {
      window.location.assign(destination.href);
      return;
    }
    if (isCmsPreview) destination.searchParams.set('ng-cms-preview', '1');
    if (isServicePortfolioPreview) destination.searchParams.set('servicePreview', '1');
    const nextPath = destination.pathname || '/';
    const historyPath = `${nextPath}${destination.search}${destination.hash}`;
    const pathChanged = nextPath !== (window.location.pathname || '/');
    if (!pathChanged && !destination.hash) {
      window.history.pushState({}, '', historyPath);
      syncPublicSeoForPath(nextPath);
      return;
    }
    window.history.pushState({}, '', historyPath);
    if (pathChanged) setServerSeoMetadata(undefined);
    syncPublicSeoForPath(nextPath);
    pendingNavigationHashRef.current = destination.hash.slice(1);
    if (pathChanged && !destination.hash) window.scrollTo({ top: 0, behavior: 'smooth' });
    if (!shouldRunPageTransition(currentPath, nextPath)) {
      setTransitionActive(false);
      setCurrentPath(nextPath);
      return;
    }
    setTransitionId((current) => current + 1);
    setCurrentPath(nextPath);
  }, [currentPath, isCmsPreview, isServicePortfolioPreview, syncPublicSeoForPath]);

  const startHouseOfStrangersFromNavigation = useCallback(() => {
    const runId = houseOfStrangersEntranceRunRef.current + 1;
    houseOfStrangersEntranceRunRef.current = runId;
    setHouseOfStrangersEntranceRunId(runId);
    setHouseOfStrangersSoundFailureRunId(0);

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const music = houseOfStrangersEntranceMusicRef.current;
    if (!music) return;
    setHouseOfStrangersGestureRunId(runId);
    music.pause();
    music.currentTime = 0;
    music.muted = false;
    void music.play().catch(() => setHouseOfStrangersSoundFailureRunId(runId));
  }, []);

  const consumeHouseOfStrangersGesture = useCallback((runId: number) => {
    setHouseOfStrangersGestureRunId((current) => current === runId ? 0 : current);
  }, []);

  const updateMarketingConsent = useCallback((consent: Exclude<MarketingConsent, null>) => {
    saveMarketingAnalyticsConsent(consent);
    setMarketingConsent(consent);
    setMarketingConsentReady(true);
  }, []);

  useEffect(() => {
    const handleInternalLink = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!(event.target instanceof Element)) return;

      const anchor = event.target.closest<HTMLAnchorElement>('a[href]');
      if (!anchor || anchor.hasAttribute('download') || (anchor.target && anchor.target !== '_self')) return;

      const destination = new URL(anchor.href, window.location.href);
      if (destination.origin !== window.location.origin) return;
      if (destination.pathname === window.location.pathname) return;

      event.preventDefault();
      navigate(`${destination.pathname}${destination.search}${destination.hash}`);
    };

    document.addEventListener('click', handleInternalLink);
    return () => document.removeEventListener('click', handleInternalLink);
  }, [navigate]);

  const adminThemeControls = {
    theme: adminTheme,
    onToggleTheme: () => setAdminTheme((current) => current === 'dark' ? 'light' : 'dark'),
  };

  // Route matching logic
  const renderCurrentView = () => {
    if (currentPath === '/admin/accept-invite') {
      const callbackRoute = readAdminAuthRoute(window.location.search);
      return <AdminAuthAction
        mode={callbackRoute.mode}
        temporaryCredential={callbackRoute.temporaryCredential}
        invitationSetup
      />;
    }
    if (currentPath === '/admin/password-reset') {
      return <AdminAuthAction mode="recovery" />;
    }
    if (currentPath === '/admin' || currentPath === '/admin/login') {
      return <AdminPage {...adminThemeControls} />;
    }
    if (currentPath === '/admin/blog' || currentPath === '/admin/blog/') {
      return <AdminPage {...adminThemeControls} section="blog" blogMode="list" onNavigate={navigate} />;
    }
    if (currentPath === '/admin/team' || currentPath === '/admin/team/') {
      return <AdminPage {...adminThemeControls} section="team" onNavigate={navigate} />;
    }
    if (currentPath === '/admin/leads' || currentPath === '/admin/leads/') {
      return <AdminPage {...adminThemeControls} section="leads" onNavigate={navigate} />;
    }
    if (currentPath === '/admin/categories' || currentPath === '/admin/categories/') {
      return <AdminPage {...adminThemeControls} section="categories" onNavigate={navigate} />;
    }
    if (currentPath === '/admin/delivery-team' || currentPath === '/admin/delivery-team/') {
      return <AdminPage {...adminThemeControls} section="deliveryTeam" onNavigate={navigate} />;
    }
    if (currentPath === '/admin/content' || currentPath === '/admin/content/') {
      return <AdminPage {...adminThemeControls} section="content" onNavigate={navigate} onSiteContentSaved={setSiteContent} />;
    }
    if (currentPath === '/admin/mascot' || currentPath === '/admin/mascot/') {
      return <AdminPage {...adminThemeControls} section="mascot" onNavigate={navigate} />;
    }
    if (currentPath === '/admin/case-studies' || currentPath === '/admin/case-studies/') {
      return <AdminPage {...adminThemeControls} section="caseStudies" onNavigate={navigate} />;
    }
    if (currentPath === '/admin/client-workspace' || currentPath === '/admin/client-workspace/') {
      return <AdminPage {...adminThemeControls} section="clientWorkspace" onNavigate={navigate} />;
    }
    if (currentPath === '/admin/explore-nearby' || currentPath === '/admin/explore-nearby/') {
      return <AdminPage {...adminThemeControls} section="nearbyListings" onNavigate={navigate} />;
    }
    if (currentPath === '/admin/services' || currentPath === '/admin/services/') {
      return <AdminPage {...adminThemeControls} section="servicesManagement" onNavigate={navigate} />;
    }
    if (currentPath === '/admin/settings' || currentPath === '/admin/settings/') {
      return <AdminPage {...adminThemeControls} section="settings" onNavigate={navigate} />;
    }
    if (currentPath === '/admin/security-monitoring' || currentPath === '/admin/security-monitoring/') {
      return <AdminPage {...adminThemeControls} section="securityMonitoring" onNavigate={navigate} />;
    }
    if (currentPath === '/admin/seo-management' || currentPath === '/admin/seo-management/') {
      return <AdminPage {...adminThemeControls} section="seo" onNavigate={navigate} />;
    }
    if (currentPath === '/admin/service-store' || currentPath === '/admin/service-store/') {
      return <AdminPage {...adminThemeControls} section="serviceStore" onNavigate={navigate} />;
    }
    if (currentPath === '/admin/blog/new' || currentPath.startsWith('/admin/blog/')) {
      return <AdminPage {...adminThemeControls} section="blog" blogMode="editor" isNewBlog={currentPath === '/admin/blog/new'} onNavigate={navigate} />;
    }

    // Exact routes
    if (currentPath === '/' || currentPath === '') {
      return <HomePage onNavigate={navigate} blogPosts={blogPosts} siteContent={siteContent} siteContentLoaded={siteContentLoaded} theme={theme} initialCaseStudies={initialData?.caseStudies} initialServices={websiteServices} initialServiceCategories={serviceCategories} />;
    }
    if (currentPath === '/services') {
      return <ServicesIndexPage key={`${currentPath}-${transitionId}`} onNavigate={navigate} siteContent={siteContent} theme={theme} initialServices={websiteServices} categories={serviceCategories} directoryLoading={serviceDirectoryLoading} directoryError={serviceDirectoryError} previewMode={isServicePortfolioPreview} />;
    }
    if (currentPath === '/gmb-audit') {
      return <CataloguePage slug="gmb-audit" canonicalPath="/gmb-audit" onNavigate={navigate} siteContent={siteContent} initialCatalogue={initialData?.catalogue} />;
    }
    if (currentPath === '/catalogue' || currentPath.startsWith('/catalogue/')) {
      const slug = currentPath.startsWith('/catalogue/') ? currentPath.slice('/catalogue/'.length) : undefined;
      return <CataloguePage slug={slug} onNavigate={navigate} siteContent={siteContent} initialCatalogue={initialData?.catalogue} />;
    }
    if (currentPath === '/about') {
      return <AboutPage onNavigate={navigate} siteContent={siteContent} />;
    }
    if (currentPath === '/work') {
      return <WorkPage onNavigate={navigate} siteContent={siteContent} theme={theme} initialCaseStudies={initialData?.caseStudies} />;
    }
    if (currentPath === '/blog') {
      return <BlogIndexPage onNavigate={navigate} posts={blogPosts} categories={blogCategories} siteContent={siteContent} theme={theme} />;
    }
    if (currentPath === '/tools') return <ToolsPage />;
    if (currentPath.startsWith('/tools/')) {
      const toolSlug = currentPath.slice('/tools/'.length);
      if (getToolSeoBySlug(toolSlug)) return <ToolsPage toolSlug={toolSlug} />;
    }
    if (currentPath === '/contact') {
      return <ContactPage onNavigate={navigate} siteContent={siteContent} />;
    }
    if (currentPath === '/get-started') {
      return <GetStartedPage onNavigate={navigate} siteContent={siteContent} />;
    }
    if (currentPath === '/houseofstrangers') {
    return <HouseOfStrangersPage
      entranceMusicRef={houseOfStrangersEntranceMusicRef}
      entranceRunId={houseOfStrangersEntranceRunId}
      gestureRunId={houseOfStrangersGestureRunId}
      onEntranceGestureConsumed={consumeHouseOfStrangersGesture}
      soundFailureRunId={houseOfStrangersSoundFailureRunId}
    />;
    }
    if (currentPath === '/partners/localdrop') {
      return <LocalDropPage onNavigate={navigate} onBusinessModeChange={setLocalDropBusinessMode} />;
    }
    if (['/partners/portal-preview', '/partners/dashboard', '/partners/recovery', '/partners/register', '/partners/login'].includes(currentPath)) {
      return <PartnerAuthPage onNavigate={navigate} />;
    }
    if (currentPath === '/privacy-policy') {
      return <PrivacyPolicy onNavigate={navigate} siteContent={siteContent} />;
    }
    if (currentPath === '/terms-and-conditions') {
      return <TermsPage onNavigate={navigate} siteContent={siteContent} />;
    }
    if (currentPath === '/thank-you') {
      return <ThankYouPage onNavigate={navigate} siteContent={siteContent} />;
    }

    // Dynamic service detail route: /services/[slug]
    if (currentPath.startsWith('/services/')) {
      const slug = currentPath.replace('/services/', '');
      const service = SERVICES.find((s) => s.slug === slug);
      if (service) {
        return <ServiceDetailPage service={service} onNavigate={navigate} siteContent={siteContent} theme={theme} initialPublishedServices={websiteServices} initialCaseStudies={initialData?.caseStudies} relatedBlogPosts={blogPosts} />;
      }
      return <ManagedWebsiteServiceDetailPage slug={slug} onNavigate={navigate} theme={theme} siteContent={siteContent} initialService={websiteServices?.find((item) => item.slug === slug)} initialServices={websiteServices} previewDrafts={isServicePortfolioPreview} />;
    }

    // Dynamic blog detail route: /blog/[slug]
    if (currentPath.startsWith('/blog/')) {
      const slug = currentPath.replace('/blog/', '');
      const post = blogPosts.find((p) => p.slug === slug);
      if (post) {
        return <BlogPostPage
          post={post}
          onNavigate={navigate}
          theme={theme}
          onToggleTheme={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
          onOpenCookieSettings={() => setCookieSettingsOpen(true)}
          relatedPosts={blogPosts}
        />;
      }
    }

    // 404 Not Found Page
    return (
      <div className="py-24 md:py-32 bg-[#F7F9F6] text-center px-4">
        <div className="max-w-md mx-auto p-8 bg-white border border-[#E5E9E4] rounded-3xl space-y-4 shadow-sm">
          <NearGrowMascot size="lg" mood="focused" interactive={true} />
          <h1 className="text-3xl font-extrabold text-[#171A17]">Page Not Found</h1>
          <p className="text-xs text-[#626A63] leading-relaxed">
            The page you are looking for does not exist or may have been moved.
          </p>
          <div className="pt-2">
            <button
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#3EA259] hover:bg-[#216F3D] text-white text-xs font-semibold rounded-xl transition-all shadow-sm"
            >
              <ArrowLeft className="w-4 h-4" /> Return to Homepage
            </button>
          </div>
        </div>
      </div>
    );
  };

  const isAdminRoute = currentPath.startsWith('/admin');
  const publicAssignments = parsePublicWebsiteThemeAssignments(siteContent.websiteThemeAssignments) ??
    DEFAULT_PUBLIC_WEBSITE_THEME_ASSIGNMENTS;
  const publicThemeMode = getPublicWebsiteThemeDefinition(publicAssignments[theme])?.mode ?? theme;
  const normalizedCurrentPath = currentPath.replace(/\/+$/, '') || '/';
  const blogArticleSlug = normalizedCurrentPath.startsWith('/blog/')
    ? normalizedCurrentPath.slice('/blog/'.length)
    : '';
  const isBlogArticleRoute = Boolean(blogArticleSlug && blogPosts.some((post) =>
    post.slug === blogArticleSlug && post.status !== 'draft'));
  const hideLocalDropAssistants = normalizedCurrentPath === '/partners/localdrop' && localDropBusinessMode;
  const isPartnerAuthRoute = isPartnerFlowPath(normalizedCurrentPath);
  const isPublicPage = !isCmsPreview && !isPartnerAuthRoute;
  const hidePartnerAuthAssistants = isPartnerAuthRoute;
  const currentView = (
    <RouteErrorBoundary key={currentPath}>{renderCurrentView()}</RouteErrorBoundary>
  );

  return (
    <>
      <a
        href="#main-content"
        className="sr-only fixed left-3 top-3 z-[100] rounded-lg bg-white px-4 py-2 text-sm font-bold text-[#171A17] shadow-lg focus:not-sr-only focus:outline-none focus:ring-2 focus:ring-[#4CE08A]"
      >
        Skip to main content
      </a>
      <audio
        ref={houseOfStrangersEntranceMusicRef}
        src="/houseofstrangers/assets/entrance.mp3"
        preload="none"
        aria-hidden="true"
        tabIndex={-1}
      />
      <PublicActivityTracker
        pathname={currentPath}
        enabled={!isCmsPreview && marketingConsent === 'accepted'}
      />
      <div
        className={`min-h-screen flex flex-col ${isAdminRoute ? 'bg-white text-[#171A17]' : 'public-website bg-[var(--brand-bg)] text-[var(--brand-text)]'}`}
        data-public-theme={isAdminRoute ? undefined : publicThemeMode}
        inert={transitionActive}
        aria-hidden={transitionActive}
      >
        {isAdminRoute ? (
          <div className="flex-1" tabIndex={-1}>
            <React.Suspense fallback={<div className="admin-portal admin-route-loading min-h-screen p-5 sm:p-8" data-admin-theme={adminTheme} role="status" aria-busy="true">
              <div className="mx-auto max-w-7xl space-y-5">
                <div className="admin-loading-placeholder h-10 w-56 rounded-xl" />
                <div className="admin-loading-placeholder h-24 rounded-2xl" />
                <div className="admin-loading-placeholder h-52 rounded-2xl" />
              </div>
            </div>}>
              <RouteErrorBoundary key="admin">{renderCurrentView()}</RouteErrorBoundary>
            </React.Suspense>
          </div>
        ) : (
          <>
            {currentPath === '/' && !isCmsPreview && (
              <WildCardLaunchAnnouncement
                onNavigate={navigate}
                onModalOpenChange={setWildcardLaunchOpen}
              />
            )}
            {!isPartnerAuthRoute && !isBlogArticleRoute && currentPath !== '/houseofstrangers' && (
              <Header
                currentPath={currentPath}
                onNavigate={navigate}
                onHouseOfStrangersNavigate={startHouseOfStrangersFromNavigation}
                siteContent={siteContent}
                theme={theme}
                onToggleTheme={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
                services={websiteServices}
                serviceCategories={serviceCategories}
                serviceDirectoryLoading={serviceDirectoryLoading}
                serviceDirectoryError={serviceDirectoryError}
                previewDrafts={isServicePortfolioPreview}
              />
            )}
            <MarketingAnalyticsConsent
              consent={marketingConsent}
              consentReady={marketingConsentReady}
              enabled={marketingAnalyticsEnabled}
              onConsentChange={updateMarketingConsent}
              onCloseSettings={() => setCookieSettingsOpen(false)}
              pathname={currentPath}
              settingsOpen={cookieSettingsOpen}
            />
            <main
              id="main-content"
              className={`flex-1${isPublicPage && !isBlogArticleRoute ? ' public-page-layout' : ''}`}
              data-mascot-avoid-content={isPublicPage && !isBlogArticleRoute ? '' : undefined}
              tabIndex={-1}
            >
              {currentPath === '/' || currentPath === ''
                ? currentView
                : (
                  <React.Suspense fallback={<div className="min-h-[50vh]" aria-busy="true" />}>
                    {currentView}
                  </React.Suspense>
                )}
            </main>
            {!isPartnerAuthRoute && !isBlogArticleRoute && (
              <Footer
                onNavigate={navigate}
                onOpenCookieSettings={() => setCookieSettingsOpen(true)}
                siteContent={siteContent}
              />
            )}
            {!isBlogArticleRoute && !hidePartnerAuthAssistants && !wildcardLaunchOpen && (
              <FloatingAssistant
                sizeSettings={normalizeMascotSettings(siteContent.mascotSettings)}
                scrollWithPage={false}
                chatOpen={chatOpen}
                onOpenChat={() => setChatOpen(true)}
              />
            )}
            {!isBlogArticleRoute && !isCmsPreview && !hidePartnerAuthAssistants && !hideLocalDropAssistants && !wildcardLaunchOpen && (
              <ChatbotWidget
                siteContent={siteContent}
                siteContentLoaded={siteContentLoaded}
                blogPosts={blogPosts}
                onNavigate={navigate}
                isOpen={chatOpen}
                onOpen={() => setChatOpen(true)}
                onClose={() => setChatOpen(false)}
              />
            )}
          </>
        )}
      </div>
      {!isAdminRoute && !isCmsPreview && (
        <PageTransitionOverlay
          transitionId={transitionId}
          transitionDuration={transitionId === 1 ? FIRST_VISIT_TRANSITION_MS : INTERNAL_TRANSITION_MS}
          contentReady={readyTransitionId === transitionId}
          onActiveChange={setTransitionActive}
          onComplete={completeTransition}
        />
      )}
    </>
  );
}
