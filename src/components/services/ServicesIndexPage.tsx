import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  Bot,
  Brush,
  Building2,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Compass,
  Cpu,
  Database,
  FileText,
  HardDrive,
  Headset,
  KeyRound,
  Laptop,
  Layers,
  Mail,
  MapPin,
  MapPinned,
  Megaphone,
  MessageSquare,
  PanelsTopLeft,
  Plug,
  Search,
  Server,
  Share2,
  Sparkles,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Star,
  Store,
  TestTube2,
  TrendingUp,
  Truck,
  UsersRound,
  Video,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import { DEFAULT_SITE_CONTENT, type SiteContent } from '../../data/siteContent';
import { followPublicDestination, getCtaDestination } from '../../data/publicLinks';
import neargrowMascotImage from '../../assets/images/neargrow-mascot.png';
import { HeroOrbitBackground } from '../ui/HeroOrbitBackground';
import { ConsultationForm } from '../forms/ConsultationForm';
import type { WebsiteService } from '../../data/websiteServices';
import {
  BUSINESS_TYPES,
  countPublishedServicesByCategory,
  filterWebsiteServices,
  orderedServiceCategories,
  serviceCategoryId,
  type WebsiteServiceCategory,
} from '../../data/servicePortfolio';

interface ServicesIndexPageProps {
  onNavigate: (path: string) => void;
  siteContent?: SiteContent;
  theme: 'light' | 'dark';
  initialServices?: WebsiteService[];
  categories?: WebsiteServiceCategory[];
  directoryLoading?: boolean;
  directoryError?: string;
  previewMode?: boolean;
}

const serviceIcons: Record<string, LucideIcon> = {
  MapPin,
  MapPinned,
  Search,
  TrendingUp,
  Megaphone,
  Brush,
  Video,
  ShoppingCart,
  Mail,
  Star,
  Laptop,
  Code2,
  Smartphone,
  Database,
  Workflow,
  Building2,
  Plug,
  PanelsTopLeft,
  TestTube2,
  Cpu,
  Bot,
  ShieldCheck,
  HardDrive,
  Server,
  Headset,
  UsersRound,
  Settings,
  Compass,
  Share2,
  ChartNoAxesCombined,
  Sparkles,
  Store,
  KeyRound,
  FileText,
  Layers,
  Truck,
  MessageSquare,
  BriefcaseBusiness,
};

const categoryFilterLabels: Record<string, string> = {
  'digital-marketing-advertising': 'Digital Marketing',
  'software-engineering-development': 'Software & Development',
  'ai-business-automation': 'AI & Automation',
  'cybersecurity-data-protection': 'Cybersecurity',
  'managed-it-services-support': 'Managed IT',
  'business-consulting-digital-transformation': 'Business Consulting',
  'wildcard-advertising-network': 'Wildcard Advertising',
};

const categoryIcons: Record<string, LucideIcon> = {
  Megaphone,
  Code2,
  Bot,
  ShieldCheck,
  Server,
  BriefcaseBusiness,
  Layers,
};

export const ServicesIndexPage: React.FC<ServicesIndexPageProps> = ({
  onNavigate,
  siteContent = DEFAULT_SITE_CONTENT,
  theme,
  initialServices,
  categories,
  directoryLoading = initialServices === undefined,
  directoryError = '',
  previewMode = false,
}) => {
  const services = initialServices ?? [];
  const orderedCategories = useMemo(() => orderedServiceCategories(categories), [categories]);
  const [categoryFilter, setCategoryFilter] = useState(() => {
    const requestedCategory = typeof window === 'undefined'
      ? ''
      : new URLSearchParams(window.location.search).get('category') ?? '';
    return orderedCategories.some((category) => category.slug === requestedCategory) ? requestedCategory : 'all';
  });
  const [queryDraft, setQueryDraft] = useState('');
  const [query, setQuery] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [quoteServiceSlug, setQuoteServiceSlug] = useState('');
  const quoteDialogRef = useRef<HTMLDialogElement>(null);

  const publishedServices = useMemo(
    () => services.filter((service) =>
      service.status === 'published' || (previewMode && service.status === 'draft'),
    ),
    [previewMode, services],
  );
  const publishedServiceCount = useMemo(
    () => services.filter((service) => service.status === 'published').length,
    [services],
  );
  const filteredServices = useMemo(
    () => filterWebsiteServices(publishedServices, { query, categoryId: categoryFilter, businessType }),
    [publishedServices, query, categoryFilter, businessType],
  );
  const categoryCounts = useMemo(
    () => countPublishedServicesByCategory(publishedServices, previewMode),
    [previewMode, publishedServices],
  );
  const availableBusinessTypes = useMemo(
    () => BUSINESS_TYPES.filter((type) =>
      publishedServices.some((service) => service.businessTypes?.includes(type.id)),
    ),
    [publishedServices],
  );
  const quoteService = publishedServices.find((service) => service.slug === quoteServiceSlug);

  useEffect(() => {
    const dialog = quoteDialogRef.current;
    if (!dialog) return;
    if (quoteService && !dialog.open) dialog.showModal();
    else if (!quoteService && dialog.open) dialog.close();
  }, [quoteService]);

  useEffect(() => {
    if (!query) return;
    const matchingCategories = new Set(
      orderedCategories
        .filter((category) => filteredServices.some((service) => serviceCategoryId(service) === category.slug))
        .map((category) => category.slug),
    );
    setExpandedCategories(matchingCategories);
  }, [filteredServices, orderedCategories, query]);

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    setQuery(queryDraft.trim());
  };
  const clearFilters = () => {
    setQueryDraft('');
    setQuery('');
    setCategoryFilter('all');
    setBusinessType('');
    setExpandedCategories(new Set());
  };
  const toggleCategory = (slug: string) => {
    setExpandedCategories((current) => {
      const next = new Set(current);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  };
  const openQuotation = (service: WebsiteService) => setQuoteServiceSlug(service.slug);
  const closeQuotation = () => {
    quoteDialogRef.current?.close();
    setQuoteServiceSlug('');
  };

  return (
    <div className="services-index-page relative isolate w-full overflow-hidden bg-[#070B13] text-[#F5F6FA]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[720px] bg-[radial-gradient(ellipse_at_50%_0%,rgba(58,153,104,0.2),transparent_62%)]"
      />

      {previewMode && (
        <div className="border-b border-amber-400/30 bg-amber-950/60 px-4 py-2 text-center text-xs font-semibold tracking-wide text-amber-100" role="status">
          LOCAL OWNER REVIEW · 51 PROPOSED SERVICES ARE DRAFTS · NOTHING IS PUBLISHED OR SAVED
        </div>
      )}
      <section className="relative isolate overflow-hidden border-b border-white/[0.07] px-4 pb-16 pt-20 sm:px-6 sm:pb-20 sm:pt-28 lg:px-8 lg:pb-24">
        <HeroOrbitBackground ambient />
        <div className="relative z-10 mx-auto max-w-7xl">
          <div className="max-w-4xl">
            <div className="mb-6 inline-flex items-center rounded-full border border-[#70BE55]/25 bg-[#70BE55]/[0.08] px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#8BD477]">
              {siteContent.servicesPage.eyebrow}
            </div>
            <h1 className="max-w-4xl text-4xl font-extrabold leading-[1.08] tracking-[-0.045em] text-white [text-wrap:balance] sm:text-5xl md:text-6xl">
              {siteContent.servicesPage.headlineBefore}{' '}
              <span className="bg-gradient-to-r from-[#A1E48D] via-[#70BE55] to-[#44B98A] bg-clip-text text-transparent">
                {siteContent.servicesPage.headlineHighlight}
              </span>
            </h1>
            <p className="mt-6 max-w-2xl text-sm leading-7 text-[#A6AEC0] sm:text-base sm:leading-8">
              {siteContent.servicesPage.description}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => followPublicDestination(getCtaDestination(siteContent, 'services.primary', '/get-started'), onNavigate)}
                className="services-hero-cta inline-flex items-center gap-2 rounded-xl bg-[#70BE55] px-5 py-3.5 text-sm font-bold text-[#07110A] shadow-[0_8px_30px_rgba(112,190,85,0.2)] transition hover:bg-[#8BD477] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A1E48D] focus-visible:ring-offset-2 focus-visible:ring-offset-[#070B13]"
              >
                {siteContent.servicesPage.primaryCta}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="text-xs text-[#818A9C] sm:text-sm">
                {siteContent.servicesPage.supportingText}
              </span>
            </div>
          </div>

          <div className="mt-14 grid max-w-3xl grid-cols-3 gap-4 border-t border-white/[0.09] pt-6 sm:mt-16 sm:gap-8">
            {[
              [
                directoryLoading || directoryError
                  ? '—'
                  : String(previewMode ? publishedServices.length : publishedServiceCount),
                previewMode
                  ? `preview services · ${publishedServiceCount} currently published`
                  : 'published services',
              ],
              ['1', 'growth-focused team'],
              ['Global', 'market perspective'],
            ].map(([metric, label]) => (
              <div key={label}>
                <div className="text-lg font-extrabold tracking-tight text-white sm:text-xl">{metric}</div>
                <div className="mt-1 text-[10px] leading-4 text-[#818A9C] sm:text-xs">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="services-search" className="services-content-section px-4 pb-8 pt-8 sm:px-6 sm:pb-10 sm:pt-10 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <form
            onSubmit={submitSearch}
            role="search"
            className={`services-filter-form grid gap-2.5 ${
              availableBusinessTypes.length > 0
                ? 'lg:grid-cols-[minmax(320px,1fr)_240px_220px_112px]'
                : 'lg:grid-cols-[minmax(320px,1fr)_240px_112px]'
            }`}
          >
              <label className="services-search-field relative block min-w-0">
                <span className="sr-only">Search services</span>
                <Search className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${theme === 'dark' ? 'text-[#C8D4CB]' : 'text-[#526056]'}`} aria-hidden="true" />
                <input
                  type="search"
                  value={queryDraft}
                  onChange={(event) => setQueryDraft(event.target.value)}
                  placeholder="Search services (e.g. software, SEO, advertising...)"
                  className={`min-h-12 w-full min-w-0 rounded-xl border py-3 pl-10 pr-3 text-sm outline-none transition focus:border-[#3EA259] focus:ring-2 focus:ring-[#3EA259]/20 ${
                    theme === 'dark'
                      ? 'border-white/10 bg-[#0A1019] text-[#F5F6FA] placeholder:text-[#8993A6]'
                      : 'border-[#DCE3DA] bg-white text-[#171A17] placeholder:text-[#718077]'
                  }`}
                />
              </label>
              <label className="services-filter-select hidden min-w-0 lg:block">
                <span className="sr-only">Filter by category</span>
                <select
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  className={`min-h-12 w-full min-w-0 rounded-xl border px-3 text-sm outline-none focus:border-[#3EA259] focus:ring-2 focus:ring-[#3EA259]/20 ${
                    theme === 'dark' ? 'border-white/10 bg-[#0A1019] text-[#F5F6FA]' : 'border-[#DCE3DA] bg-white text-[#171A17]'
                  }`}
                >
                  <option value="all">All Categories</option>
                  {orderedCategories.map((category) => (
                    <option key={category.slug} value={category.slug}>
                      {category.title} ({categoryCounts.get(category.slug) ?? 0})
                    </option>
                  ))}
                </select>
              </label>
              {availableBusinessTypes.length > 0 && (
                <label className="services-filter-select hidden min-w-0 lg:block">
                  <span className="sr-only">Filter by business type</span>
                  <select
                    value={businessType}
                    onChange={(event) => setBusinessType(event.target.value)}
                    className={`min-h-12 w-full min-w-0 rounded-xl border px-3 text-sm outline-none focus:border-[#3EA259] focus:ring-2 focus:ring-[#3EA259]/20 ${
                      theme === 'dark' ? 'border-white/10 bg-[#0A1019] text-[#F5F6FA]' : 'border-[#DCE3DA] bg-white text-[#171A17]'
                    }`}
                  >
                    <option value="">All Business Types</option>
                    {availableBusinessTypes.map((type) => (
                      <option key={type.id} value={type.id}>{type.label}</option>
                    ))}
                  </select>
                </label>
              )}
              <button
                type="submit"
                className="services-search-submit hidden min-h-12 items-center justify-center gap-2 rounded-xl bg-[#286D3B] px-5 text-sm font-semibold text-white transition hover:bg-[#205C31] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#70BE55] focus-visible:ring-offset-2 lg:inline-flex"
              >
                <Search className="h-4 w-4" aria-hidden="true" /> Search
              </button>
          </form>

          <div className="services-category-filters mt-3 hidden flex-wrap items-center gap-2 lg:flex" aria-label="Filter services by category">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              aria-pressed={categoryFilter === 'all'}
              className={`min-h-9 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${categoryFilter === 'all' ? 'border-[#286D3B] bg-[#286D3B] text-white' : theme === 'dark' ? 'border-white/10 bg-white/[0.04] text-[#C8D4CB] hover:border-[#70BE55]' : 'border-[#DCE3DA] bg-[#F0F7F1] text-[#526056] hover:border-[#70BE55]'}`}
            >
              All Services ({publishedServices.length})
            </button>
            {orderedCategories.map((category) => (
              <button
                key={category.slug}
                id={`service-category-${category.slug}`}
                type="button"
                onClick={() => setCategoryFilter(category.slug)}
                aria-pressed={categoryFilter === category.slug}
                className={`min-h-9 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${categoryFilter === category.slug ? 'border-[#286D3B] bg-[#286D3B] text-white' : theme === 'dark' ? 'border-white/10 bg-white/[0.04] text-[#C8D4CB] hover:border-[#70BE55]' : 'border-[#DCE3DA] bg-[#F0F7F1] text-[#526056] hover:border-[#70BE55]'}`}
              >
                {categoryFilterLabels[category.slug] ?? category.title} ({categoryCounts.get(category.slug) ?? 0})
              </button>
            ))}
            <div className="ml-auto flex items-center gap-3 pl-2 text-xs">
              <span aria-live="polite" className={theme === 'dark' ? 'text-[#A6AEC0]' : 'text-[#626A63]'}>
                {directoryLoading ? 'Loading services…' : `${filteredServices.length} ${filteredServices.length === 1 ? 'service' : 'services'}`}
              </span>
              <button type="button" onClick={clearFilters} className={`font-semibold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3EA259] ${theme === 'dark' ? 'text-[#8BD477]' : 'text-[#167241]'}`}>
                Clear
              </button>
            </div>
          </div>

          {directoryError ? (
            <div role="alert" className="mt-6 rounded-xl border border-rose-300/30 bg-rose-950/20 px-4 py-5 text-sm text-rose-100">
              Published services could not be loaded: {directoryError}
            </div>
          ) : directoryLoading ? (
            <p role="status" className="mt-6 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-5 text-sm text-[#A6AEC0]">Loading published services…</p>
          ) : filteredServices.length === 0 ? (
            <div className={`mt-6 rounded-2xl border px-5 py-10 text-center ${theme === 'dark' ? 'border-white/10 bg-white/[0.035]' : 'border-[#DCE3DA] bg-white'}`}>
              <Search className="mx-auto h-7 w-7 text-[#3EA259]" aria-hidden="true" />
              <h3 className={`mt-3 text-lg font-bold ${theme === 'dark' ? 'text-white' : 'text-[#171A17]'}`}>No services match these filters</h3>
              <p className={`mt-2 text-sm ${theme === 'dark' ? 'text-[#A6AEC0]' : 'text-[#626A63]'}`}>Try a broader search or clear one or more filters.</p>
              <button type="button" onClick={clearFilters} className="mt-4 min-h-10 rounded-xl bg-[#286D3B] px-4 text-sm font-semibold text-white hover:bg-[#205C31]">Clear filters</button>
            </div>
          ) : (
            <>
              <div className="services-card-grid mt-4 hidden grid-cols-2 gap-4 lg:grid lg:grid-cols-3 xl:gap-5">
                {filteredServices.map((service) => {
                  const Icon = serviceIcons[service.icon] ?? BriefcaseBusiness;
                  return (
                    <article
                      key={service.slug}
                      className={`service-index-card group relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border p-[18px] transition-shadow duration-200 ${
                        theme === 'dark' ? 'border-white/10 bg-[#0D1320]' : 'border-[#DCE3DA] bg-white'
                      }`}
                    >
                      <div className="relative z-10 flex h-full min-w-0 flex-col">
                        <div className="flex min-w-0 items-start gap-3">
                          <span className={`service-index-card-icon-chip grid h-12 w-12 shrink-0 place-items-center rounded-xl ${theme === 'dark' ? 'bg-[#70BE55]/10 text-[#8BD477]' : 'bg-[#E8F6EB] text-[#168044]'}`}>
                            <Icon className="h-6 w-6" aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <h3 className={`text-[17px] font-extrabold leading-[1.25] tracking-[-0.025em] ${theme === 'dark' ? 'text-white' : 'text-[#17221B]'}`}>
                              <a
                                href={`/services/${encodeURIComponent(service.slug)}`}
                                onClick={(event) => {
                                  event.preventDefault();
                                  onNavigate(`/services/${encodeURIComponent(service.slug)}`);
                                }}
                                className="rounded-sm text-inherit no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3EA259]"
                              >
                                {service.title}
                              </a>
                              {previewMode && service.status === 'draft' && (
                                <span className={`ml-1 inline-flex rounded-full px-1.5 py-0.5 align-middle text-[9px] font-bold uppercase tracking-wide ${theme === 'dark' ? 'bg-amber-300/10 text-amber-200' : 'bg-amber-100 text-amber-800'}`}>
                                  Draft
                                </span>
                              )}
                            </h3>
                            <p className={`mt-1.5 text-[13px] leading-[1.45] ${theme === 'dark' ? 'text-[#A6AEC0]' : 'text-[#526056]'}`}>
                              {service.shortDescription}
                            </p>
                          </div>
                        </div>
                        <div className="mt-3">
                          <h4 className={`mb-1.5 text-[13px] font-semibold ${theme === 'dark' ? 'text-[#8BD477]' : 'text-[#218548]'}`}>Key Deliverables</h4>
                          <ul className="space-y-0.5">
                            {service.deliverables.slice(0, 3).map((deliverable, index) => (
                              <li key={`${index}-${deliverable}`} className="flex min-w-0 items-start gap-2.5">
                                <Check className={`mt-0.5 h-3 w-3 shrink-0 ${theme === 'dark' ? 'text-[#8BD477]' : 'text-[#218548]'}`} strokeWidth={2.7} aria-hidden="true" />
                                <span className={`text-[12px] leading-[1.4] ${theme === 'dark' ? 'text-[#B9C1D0]' : 'text-[#35463A]'}`}>{deliverable}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="mt-auto grid grid-cols-2 gap-2 pt-3">
                          <button
                            type="button"
                            onClick={() => openQuotation(service)}
                            className={`service-index-card-quote inline-flex min-h-10 items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3EA259] ${
                              theme === 'dark' ? 'border-[#70BE55]/40 bg-[#70BE55]/10 text-[#A1E48D] hover:bg-[#70BE55]/20' : 'border-[#3EA259]/50 bg-white text-[#216F3D] hover:bg-[#EBF7EE]'
                            }`}
                          >
                            Custom quotation
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigate(`/services/${encodeURIComponent(service.slug)}`)}
                            className="service-index-card-explore inline-flex min-h-10 items-center justify-center gap-1 rounded-xl bg-[#08723B] px-2 py-2 text-xs font-bold text-white transition hover:bg-[#065F32] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#70BE55]"
                          >
                            Explore service <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              <div className="services-mobile-categories mt-4 space-y-2.5 lg:hidden">
                  {orderedCategories
                    .filter((category) => categoryFilter === 'all' || category.slug === categoryFilter)
                    .map((category) => {
                      const categoryServices = filteredServices.filter((service) => serviceCategoryId(service) === category.slug);
                      if (categoryServices.length === 0) return null;
                      const Icon = categoryIcons[category.icon] ?? Layers;
                      const expanded = expandedCategories.has(category.slug);
                      const panelId = `mobile-service-panel-${category.slug}`;
                      return (
                        <section key={category.slug} className={`services-mobile-category overflow-hidden rounded-2xl border shadow-[0_3px_10px_rgba(20,54,33,0.06)] ${theme === 'dark' ? 'border-white/10 bg-[#0D1320]' : 'border-[#DCE3DA] bg-white'}`}>
                          <button
                            type="button"
                            onClick={() => toggleCategory(category.slug)}
                            aria-expanded={expanded}
                            aria-controls={panelId}
                            className={`services-mobile-category-trigger flex min-h-[62px] w-full items-center gap-3 px-3.5 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3EA259] ${
                              theme === 'dark'
                                ? expanded ? 'bg-[#70BE55]/[0.08]' : 'bg-[#0D1320]'
                                : expanded ? 'bg-[#E8F6EB]' : 'bg-white'
                            }`}
                          >
                            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#138342] text-white">
                              <Icon className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <span className={`min-w-0 flex-1 text-[14px] font-bold leading-[1.25] ${theme === 'dark' ? 'text-white' : 'text-[#171A17]'}`}>
                              {category.title}
                            </span>
                            <ChevronDown className={`h-4 w-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${theme === 'dark' ? (expanded ? 'rotate-180 text-[#8BD477]' : 'text-[#8BD477]') : (expanded ? 'rotate-180 text-[#168044]' : 'text-[#526056]')}`} aria-hidden="true" />
                          </button>
                          <div
                            id={panelId}
                            aria-hidden={!expanded}
                            inert={!expanded}
                            className="grid transition-[grid-template-rows] duration-300 motion-reduce:transition-none"
                            style={{ gridTemplateRows: expanded ? '1fr' : '0fr' }}
                          >
                            <div className="min-h-0 overflow-hidden">
                              <ul className={`divide-y ${theme === 'dark' ? 'divide-white/[0.08]' : 'divide-[#E5E9E4]'}`}>
                                {categoryServices.map((service) => {
                                  const ServiceIcon = serviceIcons[service.icon] ?? BriefcaseBusiness;
                                  return (
                                    <li key={service.slug} className="flex min-w-0 items-center gap-1.5 px-3 py-1.5 sm:px-4">
                                      <ServiceIcon className="h-4 w-4 shrink-0 text-[#3EA259]" aria-hidden="true" />
                                      <a
                                        href={`/services/${encodeURIComponent(service.slug)}`}
                                        onClick={(event) => {
                                          event.preventDefault();
                                          onNavigate(`/services/${encodeURIComponent(service.slug)}`);
                                        }}
                                        className={`flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 py-2 text-[13px] font-medium leading-[1.35] ${theme === 'dark' ? 'text-[#E4EBE5]' : 'text-[#27362C]'} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3EA259]`}
                                      >
                                        {service.title}
                                        {previewMode && service.status === 'draft' && (
                                          <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${theme === 'dark' ? 'bg-amber-300/10 text-amber-200' : 'bg-amber-100 text-amber-800'}`}>
                                            Draft
                                          </span>
                                        )}
                                        <ChevronRight className={`h-4 w-4 shrink-0 ${theme === 'dark' ? 'text-[#8BD477]' : 'text-[#168044]'}`} aria-hidden="true" />
                                      </a>
                                      <button
                                        type="button"
                                        onClick={() => openQuotation(service)}
                                        aria-label={`Request a custom quotation for ${service.title}`}
                                        className={`min-h-11 shrink-0 rounded-lg px-2 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3EA259] ${theme === 'dark' ? 'text-[#8BD477] hover:bg-[#70BE55]/10' : 'text-[#167241] hover:bg-[#3EA259]/10'}`}
                                      >
                                        Quote
                                      </button>
                                    </li>
                                  );
                                })}
                              </ul>
                            </div>
                          </div>
                        </section>
                      );
                    })}
                </div>
            </>
          )}
        </div>
      </section>

      <section id="service-consultation" className="services-consultation-section px-4 pb-10 pt-2 sm:px-6 sm:pb-12 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className={`service-consultation-banner relative flex flex-col items-center gap-3 overflow-hidden rounded-2xl border px-5 py-5 text-center sm:px-7 md:flex-row md:gap-5 md:text-left ${theme === 'dark' ? 'border-[#276440] bg-[#0C1813]' : 'border-[#1C6A40] bg-[#0B3526]'}`}>
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 right-0 h-48 w-72 rounded-full bg-[#50B95D]/10 blur-3xl" />
            <img
              src={neargrowMascotImage}
              alt="Neo, NearGrow Ads' friendly growth mascot"
              width={96}
              height={96}
              className="service-consultation-mascot relative z-10 h-28 w-28 shrink-0 object-contain"
            />
            <div className="service-consultation-copy relative z-10 min-w-0 flex-1">
                <h2 className="text-xl font-extrabold leading-tight tracking-[-0.03em] text-white sm:text-2xl">
                  Not sure which service is right for you?
                </h2>
                <p className="mt-1.5 max-w-2xl text-[13px] leading-5 text-[#E1EDE5]">
                  Talk to our team for a personalized recommendation and a practical plan based on your business goals.
                </p>
            </div>
              <button
                type="button"
                onClick={() => followPublicDestination(getCtaDestination(siteContent, 'services.closing.cta', '/get-started'), onNavigate)}
                data-analytics-event="consultation_click"
                className="service-consultation-cta relative z-10 inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[13px] font-bold text-[#0B5B34] shadow-sm transition hover:bg-[#E9F7EC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#70BE55] focus-visible:ring-offset-2"
              >
                Book a Free Consultation
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
          </div>
        </div>
      </section>

      <dialog
        ref={quoteDialogRef}
        onCancel={() => setQuoteServiceSlug('')}
        onClose={() => setQuoteServiceSlug('')}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeQuotation();
        }}
        aria-labelledby="service-quotation-title"
        className="m-auto max-h-[92dvh] w-[calc(100%-1rem)] max-w-3xl overflow-y-auto rounded-3xl border-0 bg-transparent p-0 backdrop:bg-[#07110A]/70 sm:w-[calc(100%-2rem)]"
      >
        {quoteService && (
          <div className={`rounded-3xl border p-3 sm:p-5 ${theme === 'dark' ? 'border-[#304135] bg-[#101915]' : 'border-[#DCE3DA] bg-[#F7F9F6]'}`}>
            <div className="mb-3 flex items-start justify-between gap-3 px-2 pt-2">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#3EA259]">{quoteService.badge}</p>
                <h2 id="service-quotation-title" className={`mt-1 text-xl font-bold ${theme === 'dark' ? 'text-white' : 'text-[#171A17]'}`}>Custom quotation: {quoteService.title}</h2>
              </div>
              <button type="button" onClick={closeQuotation} className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3EA259] ${theme === 'dark' ? 'text-[#C8D4CB] hover:bg-white/10' : 'text-[#526056] hover:bg-white'}`} aria-label="Close quotation form">
                <ChevronDown className="h-5 w-5 rotate-180" aria-hidden="true" />
              </button>
            </div>
            <ConsultationForm
              defaultServiceSlug={quoteService.slug}
              serviceOptions={publishedServices.map((service) => ({
                slug: service.slug,
                title: service.title,
                category: orderedCategories.find((category) => category.slug === serviceCategoryId(service))?.title,
              }))}
              quotationMode
              submitLabel="Request custom quotation"
              siteContent={siteContent}
            />
          </div>
        )}
      </dialog>
    </div>
  );
};
