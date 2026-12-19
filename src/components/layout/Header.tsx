import React, { useState, useRef, useEffect, useMemo } from 'react';
import { NearGrowLogo } from '../brand/NearGrowLogo';
import {
  ArrowUpRight,
  Bot,
  BriefcaseBusiness,
  ChevronDown,
  Code2,
  Layers3,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  Server,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import type { WebsiteService } from '../../data/websiteServices';
import { orderedServiceCategories, serviceCategoryId, type WebsiteServiceCategory } from '../../data/servicePortfolio';
import { DEFAULT_SITE_CONTENT, type SiteContent } from '../../data/siteContent';
import { publicText } from '../../data/publicCopy';
import { getCtaDestination, isSafePublicDestination } from '../../data/publicLinks';

interface HeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onHouseOfStrangersNavigate: () => void;
  siteContent?: SiteContent;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  services?: WebsiteService[];
  serviceCategories?: WebsiteServiceCategory[];
  serviceDirectoryLoading?: boolean;
  serviceDirectoryError?: string;
  previewDrafts?: boolean;
}

const categoryIcons = {
  Megaphone,
  Code2,
  Bot,
  ShieldCheck,
  Server,
  BriefcaseBusiness,
  Layers3,
} as const;

export const Header: React.FC<HeaderProps> = ({
  currentPath,
  onNavigate,
  onHouseOfStrangersNavigate,
  siteContent = DEFAULT_SITE_CONTENT,
  theme,
  onToggleTheme,
  services = [],
  serviceCategories,
  serviceDirectoryLoading = false,
  serviceDirectoryError = '',
  previewDrafts = false,
}) => {
  const text = (key: string) => publicText(siteContent.copy, key);
  const navItem = (id: SiteContent['navigation'][number]['id']) =>
    siteContent.navigation.find((item) => item.id === id) ?? DEFAULT_SITE_CONTENT.navigation.find((item) => item.id === id)!;
  const navOrder = (id: SiteContent['navigation'][number]['id']) => siteContent.navigation.findIndex((item) => item.id === id);
  const partnersMenuItemClass = `block w-full rounded-xl px-4 py-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset ${
    theme === 'dark'
      ? 'text-[#F5F6FA] hover:bg-[#19291F] focus-visible:bg-[#19291F] active:bg-[#19291F] focus-visible:ring-[#70BE55]'
      : 'text-[#171A17] hover:bg-[#EBF7EE] focus-visible:bg-[#EBF7EE] active:bg-[#EBF7EE] focus-visible:ring-[#23734B]'
  }`;
  const navIsActive = (id: SiteContent['navigation'][number]['id']) => {
    const destination = navItem(id).destination;
    if (!destination.startsWith('/')) return false;
    const destinationPath = destination.replace(/\/+$/, '') || '/';
    const routePath = currentPath.replace(/\/+$/, '') || '/';
    return routePath === destinationPath ||
      (destinationPath !== '/' && routePath.startsWith(`${destinationPath}/`));
  };
  const [servicesOpen, setServicesOpen] = useState(false);
  const [partnersOpen, setPartnersOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedMobileServiceCategories, setExpandedMobileServiceCategories] = useState<Set<string>>(new Set());
  const dropdownRef = useRef<HTMLDivElement>(null);
  const partnersDropdownRef = useRef<HTMLDivElement>(null);
  const mobilePartnersDropdownRef = useRef<HTMLDivElement>(null);
  const servicesTriggerRef = useRef<HTMLButtonElement>(null);
  const servicesCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visibleCategories = useMemo(
    () => orderedServiceCategories(serviceCategories).filter((category) => category.showInMegaMenu),
    [serviceCategories],
  );
  const clearServicesCloseTimer = () => {
    if (servicesCloseTimerRef.current) clearTimeout(servicesCloseTimerRef.current);
    servicesCloseTimerRef.current = null;
  };
  const openServicesMenu = () => {
    clearServicesCloseTimer();
    setServicesOpen(true);
  };
  const scheduleServicesMenuClose = () => {
    clearServicesCloseTimer();
    servicesCloseTimerRef.current = setTimeout(() => setServicesOpen(false), 180);
  };

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: PointerEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setServicesOpen(false);
      }
      if (
        !partnersDropdownRef.current?.contains(e.target as Node) &&
        !mobilePartnersDropdownRef.current?.contains(e.target as Node)
      ) {
        setPartnersOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleClickOutside);
    return () => document.removeEventListener('pointerdown', handleClickOutside);
  }, []);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
        const servicesWasOpen = servicesOpen;
        setServicesOpen(false);
        setPartnersOpen(false);
        if (servicesWasOpen) servicesTriggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [servicesOpen]);

  useEffect(() => () => clearServicesCloseTimer(), []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setServicesOpen(false);
    setPartnersOpen(false);
  }, [currentPath]);

  const handleLinkClick = (path: string) => {
    clearServicesCloseTimer();
    setServicesOpen(false);
    setPartnersOpen(false);
    setMobileMenuOpen(false);
    if (path.startsWith(`${currentPath}#`)) {
      document.getElementById(path.split('#')[1])?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (path === '/houseofstrangers') onHouseOfStrangersNavigate();
    onNavigate(path);
  };
  const handlePublicDestination = (destination: string) => {
    if (!isSafePublicDestination(destination)) return;
    if (destination.startsWith('/')) handleLinkClick(destination);
    else window.location.assign(destination);
  };
  const publicHref = (destination: string) => isSafePublicDestination(destination) ? destination : '#';
  const handleNavigationAnchor = (event: React.MouseEvent<HTMLAnchorElement>, destination: string) => {
    if (!isSafePublicDestination(destination)) {
      event.preventDefault();
      return;
    }
    if (destination.startsWith('/')) {
      event.preventDefault();
      handleLinkClick(destination);
    }
  };

  return (
    <header className="sticky top-0 z-50 shrink-0 bg-white/95 backdrop-blur-md border-b border-[#E5E9E4] transition-colors">
      <div className="mx-auto flex h-[72px] min-h-[72px] max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 lg:gap-8 lg:px-8">
        {/* Zone 1: Brand Wordmark (Single text element / logo mark, no tags) */}
        <div className="flex items-center shrink-0">
          <a
            href="/"
            onClick={(event) => handleNavigationAnchor(event, '/')}
            className="flex min-h-11 items-center text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3EA259] rounded-lg"
            aria-label="NearGrow Ads Home"
          >
            <NearGrowLogo size="md" variant={theme === 'dark' ? 'dark' : 'light'} />
          </a>
        </div>

        {/* Zone 2: Navigation Links (Clean single-line text links with hover underline) */}
        <nav className="hidden xl:flex items-center gap-5 text-sm font-medium text-[#626A63]">
          <a
            href={publicHref(navItem('home').destination)}
            style={{ order: navOrder('home') }}
            onClick={(event) => handleNavigationAnchor(event, navItem('home').destination)}
            aria-current={navIsActive('home') ? 'page' : undefined}
            className={`whitespace-nowrap transition-colors hover:text-[#70bf56] ${
              navIsActive('home') ? 'text-[#171A17]' : ''
            }`}
          >
            {navItem('home').label}
          </a>

          {/* Services with accessible dropdown */}
          <div
            className="relative"
            ref={dropdownRef}
            style={{ order: navOrder('services') }}
            onMouseEnter={openServicesMenu}
            onMouseLeave={scheduleServicesMenuClose}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) scheduleServicesMenuClose();
            }}
          >
            <div className="flex items-center gap-1">
              <a
                href={publicHref(navItem('services').destination)}
                onClick={(event) => handleNavigationAnchor(event, navItem('services').destination)}
                aria-current={navIsActive('services') ? 'page' : undefined}
                className={`whitespace-nowrap transition-colors hover:text-[#70bf56] ${
                  navIsActive('services') ? 'text-[#171A17]' : ''
                }`}
              >
                {navItem('services').label}
              </a>
              <button
                ref={servicesTriggerRef}
                type="button"
                aria-label="Toggle Services menu"
                aria-controls="services-mega-menu"
                aria-expanded={servicesOpen}
                aria-haspopup="true"
                onFocus={openServicesMenu}
                onClick={() => servicesOpen ? setServicesOpen(false) : openServicesMenu()}
                className="grid h-8 w-7 place-items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3EA259]"
              >
                <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${servicesOpen ? 'rotate-180 text-[#3EA259]' : ''}`} aria-hidden="true" />
              </button>
            </div>
            {servicesOpen && (
              <div
                id="services-mega-menu"
                role="region"
                aria-label="Services menu"
                className={`services-mega-menu fixed left-1/2 top-[72px] z-[60] w-[calc(100vw_-_2rem)] max-w-[1600px] -translate-x-1/2 rounded-b-2xl border px-3 py-4 shadow-xl animate-in fade-in slide-in-from-top-1 duration-150 sm:px-5 lg:px-6 ${
                  theme === 'dark'
                    ? 'border-[#253B2D] bg-[#101915] text-[#ECF3EE]'
                    : 'border-[#E5E9E4] bg-white text-[#171A17]'
                }`}
              >
                {serviceDirectoryError ? (
                  <p className="rounded-xl border border-rose-300/30 bg-rose-50/70 p-4 text-sm text-rose-700" role="alert">{serviceDirectoryError}</p>
                ) : serviceDirectoryLoading ? (
                  <p className="p-5 text-sm text-[#626A63]" role="status">Loading published services…</p>
                ) : visibleCategories.length === 0 ? (
                  <p className="p-5 text-sm text-[#626A63]">No service categories are currently available.</p>
                ) : (
                  <div className="grid max-h-[min(70vh,620px)] grid-cols-1 gap-3 overflow-y-auto sm:grid-cols-2 lg:grid-cols-4 xl:max-h-none xl:grid-cols-7 xl:gap-0 xl:overflow-visible">
                    {visibleCategories.map((category, index) => {
                      const Icon = categoryIcons[category.icon as keyof typeof categoryIcons];
                      const categoryServices = services
                        .filter((service) => (service.status === 'published' || (previewDrafts && service.status === 'draft')) && service.megaMenuVisible !== false && serviceCategoryId(service) === category.slug)
                        .sort((left, right) => Number(right.featured === true) - Number(left.featured === true) || left.displayOrder - right.displayOrder || left.title.localeCompare(right.title))
                        .slice(0, 8);
                      return (
                        <section
                          key={category.slug}
                          className={`flex min-w-0 flex-col px-3 py-1.5 xl:px-4 ${index > 0 ? `xl:border-l ${theme === 'dark' ? 'xl:border-[#253B2D]' : 'xl:border-[#E5E9E4]'}` : ''}`}
                        >
                          <div className="mb-2 flex min-w-0 flex-col items-start gap-2">
                            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${theme === 'dark' ? 'bg-[#19291F] text-[#8BD477]' : 'bg-[#E8F6EB] text-[#168044]'}`}>
                              {Icon && <Icon className="h-5 w-5" aria-hidden="true" />}
                            </span>
                            <h3 className={`text-[13px] font-bold leading-[1.25] ${theme === 'dark' ? 'text-[#A1E48D]' : 'text-[#216F3D]'}`}>{category.title}</h3>
                          </div>
                          <ul className="mb-2 space-y-0.5">
                            {categoryServices.map((service) => (
                              <li key={service.slug}>
                                <a
                                  href={`/services/${encodeURIComponent(service.slug)}`}
                                  onClick={(event) => handleNavigationAnchor(event, `/services/${encodeURIComponent(service.slug)}`)}
                                  className={`block min-h-7 rounded-sm px-0.5 py-1 text-[12px] leading-[1.35] transition-colors ${
                                    theme === 'dark'
                                      ? 'text-[#B8C7BC] hover:bg-[#19291F] hover:text-[#A1E48D]'
                                      : 'text-[#526056] hover:bg-[#F1F7F1] hover:text-[#216F3D]'
                                  }`}
                                >
                                  {service.title}{previewDrafts && service.status === 'draft' && <span className={`ml-1 text-[9px] font-semibold uppercase ${theme === 'dark' ? 'text-amber-300' : 'text-amber-700'}`}>Draft</span>}
                                </a>
                              </li>
                            ))}
                            {categoryServices.length === 0 && <li className="px-1.5 py-1 text-xs text-[#819087]">No published services yet</li>}
                          </ul>
                          <button
                            type="button"
                            onClick={() => handlePublicDestination(
                              `${navItem('services').destination}?category=${encodeURIComponent(category.slug)}#services-search`,
                            )}
                            className={`service-mega-explore mt-auto inline-flex min-h-8 items-center gap-1 px-0.5 text-[12px] font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3EA259] ${theme === 'dark' ? 'text-[#8BD477]' : 'text-[#168044]'}`}
                          >
                            Explore Services <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </section>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <a
            href={publicHref(navItem('catalogue').destination)}
            style={{ order: navOrder('catalogue') }}
            onClick={(event) => handleNavigationAnchor(event, navItem('catalogue').destination)}
            aria-current={navIsActive('catalogue') ? 'page' : undefined}
            className={`whitespace-nowrap transition-colors hover:text-[#70bf56] ${
              navIsActive('catalogue') ? 'text-[#171A17]' : ''
            }`}
          >
            {navItem('catalogue').label}
          </a>

          <a
            href={publicHref(navItem('work').destination)}
            style={{ order: navOrder('work') }}
            onClick={(event) => handleNavigationAnchor(event, navItem('work').destination)}
            aria-current={navIsActive('work') ? 'page' : undefined}
            className={`whitespace-nowrap transition-colors hover:text-[#70bf56] ${
              navIsActive('work') ? 'text-[#171A17]' : ''
            }`}
          >
            {navItem('work').label}
          </a>

          <a
            href={publicHref(navItem('about').destination)}
            style={{ order: navOrder('about') }}
            onClick={(event) => handleNavigationAnchor(event, navItem('about').destination)}
            aria-current={navIsActive('about') ? 'page' : undefined}
            className={`whitespace-nowrap transition-colors hover:text-[#70bf56] ${
              navIsActive('about') ? 'text-[#171A17]' : ''
            }`}
          >
            {navItem('about').label}
          </a>

          <a
            href={publicHref(navItem('blog').destination)}
            style={{ order: navOrder('blog') }}
            onClick={(event) => handleNavigationAnchor(event, navItem('blog').destination)}
            aria-current={navIsActive('blog') ? 'page' : undefined}
            className={`whitespace-nowrap transition-colors hover:text-[#70bf56] ${
              navIsActive('blog') ? 'text-[#171A17]' : ''
            }`}
          >
            {navItem('blog').label}
          </a>

          <a
            href={publicHref(navItem('contact').destination)}
            style={{ order: navOrder('contact') }}
            onClick={(event) => handleNavigationAnchor(event, navItem('contact').destination)}
            aria-current={navIsActive('contact') ? 'page' : undefined}
            className={`whitespace-nowrap transition-colors hover:text-[#70bf56] ${
              navIsActive('contact') ? 'text-[#171A17]' : ''
            }`}
          >
            {navItem('contact').label}
          </a>
          <div className="relative" ref={partnersDropdownRef} style={{ order: siteContent.navigation.length }}>
            <button
              type="button"
              onClick={() => setPartnersOpen((open) => !open)}
              aria-expanded={partnersOpen}
              aria-controls="partners-navigation-menu"
              aria-current={currentPath.startsWith('/partners/') ? 'page' : undefined}
              className={`flex items-center gap-1.5 whitespace-nowrap transition-colors hover:text-[#70bf56] ${currentPath.startsWith('/partners/') ? 'text-[#171A17]' : ''}`}
            >
              Partners <ChevronDown className={`h-3.5 w-3.5 transition-transform ${partnersOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {partnersOpen && (
              <div id="partners-navigation-menu" className={`absolute right-0 top-full z-50 mt-3 w-64 rounded-2xl border p-2 shadow-xl ${theme === 'dark' ? 'border-[#253B2D] bg-[#101915]' : 'border-[#E5E9E4] bg-white'}`}>
                <a href="/partners/localdrop" onClick={(event) => handleNavigationAnchor(event, '/partners/localdrop')} className={partnersMenuItemClass}>Wildcard Service</a>
                <a href="/partners/login" onClick={(event) => handleNavigationAnchor(event, '/partners/login')} className={partnersMenuItemClass}>Partner Login</a>
              </div>
            )}
          </div>
          <a
            href="/houseofstrangers"
            style={{ order: siteContent.navigation.length + 1 }}
            onClick={(event) => handleNavigationAnchor(event, '/houseofstrangers')}
            aria-current={currentPath === '/houseofstrangers' ? 'page' : undefined}
            className={`whitespace-nowrap transition-colors hover:text-[#70bf56] ${
              currentPath === '/houseofstrangers' ? 'text-[#171A17]' : ''
            }`}
          >
            House of Strangers
          </a>
          <a
            href="/tools"
            style={{ order: siteContent.navigation.length + 2 }}
            onClick={(event) => handleNavigationAnchor(event, '/tools')}
            aria-current={currentPath === '/tools' ? 'page' : undefined}
            className={`whitespace-nowrap transition-colors hover:text-[#70bf56] ${
              currentPath === '/tools' ? 'text-[#171A17]' : ''
            }`}
          >
            Tools
          </a>
        </nav>

        {/* Zone 3: 1 Primary Action (Single CTA button) */}
        <div className="hidden xl:flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            className="grid h-9 w-9 place-items-center rounded-lg text-[#626A63] transition-colors hover:bg-[#F7F9F6] hover:text-[#23734B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#23734B]"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            aria-pressed={theme === 'light'}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          </button>
          <a
            href={getCtaDestination(siteContent, 'header.whatsapp', DEFAULT_SITE_CONTENT.ctaDestinations['header.whatsapp'])}
            target="_blank"
            rel="noopener noreferrer"
            className="p-2 text-[#626A63] hover:text-[#3EA259] transition-colors rounded-lg hover:bg-[#F7F9F6]"
            aria-label={text('header.chat')}
            title="Chat on WhatsApp (+91 92898 10149)"
          >
            <MessageSquare className="w-4 h-4" />
          </a>
          <a
            href={publicHref(getCtaDestination(siteContent, 'header.consultation', '/get-started'))}
            onClick={(event) => handleNavigationAnchor(event, getCtaDestination(siteContent, 'header.consultation', '/get-started'))}
            data-analytics-event="consultation_click"
            className={`px-4 py-2.5 text-xs font-semibold ${theme === 'dark' ? 'text-[#07110A]' : 'text-white'} bg-[#3EA259] hover:bg-[#216F3D] active:scale-[0.98] rounded-xl transition-all shadow-sm whitespace-nowrap shrink-0`}
          >
            {text('header.consultation')}
          </a>
        </div>

        {/* Mobile menu trigger */}
        <div className="flex items-center gap-1.5 xl:hidden">
          <button
            type="button"
            onClick={onToggleTheme}
            className="grid h-10 w-10 place-items-center rounded-lg text-[#626A63] transition-colors hover:bg-[#F7F9F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#23734B]"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            aria-pressed={theme === 'light'}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="grid h-11 w-11 place-items-center rounded-lg text-[#171A17] transition-colors hover:bg-[#F7F9F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#23734B]"
            aria-label={text('header.mobileMenu')}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation-drawer"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <nav id="mobile-navigation-drawer" aria-label="Mobile navigation" className="xl:hidden max-h-[calc(100dvh-4.5rem)] overscroll-contain overflow-y-auto bg-white border-b border-[#E5E9E4] px-4 pt-3 pb-6 space-y-3 animate-in fade-in duration-200">
          <div className="flex flex-wrap gap-2 pb-3 border-b border-[#E5E9E4]">
            <a
              href={publicHref(navItem('home').destination)}
              style={{ order: navOrder('home'), width: 'calc(50% - 0.25rem)' }}
              onClick={(event) => handleNavigationAnchor(event, navItem('home').destination)}
              aria-current={navIsActive('home') ? 'page' : undefined}
              className={`min-h-11 p-2.5 rounded-lg text-left text-sm font-medium ${
                navIsActive('home') ? 'bg-[#EBF7EE] text-[#216F3D] font-semibold' : 'text-[#626A63] bg-[#F7F9F6]'
              }`}
            >
              {navItem('home').label}
            </a>
            <a
              href={publicHref(navItem('services').destination)}
              style={{ order: navOrder('services'), width: 'calc(50% - 0.25rem)' }}
              onClick={(event) => handleNavigationAnchor(event, navItem('services').destination)}
              aria-current={navIsActive('services') ? 'page' : undefined}
              className={`min-h-11 p-2.5 rounded-lg text-left text-sm font-medium ${
                navIsActive('services') ? 'bg-[#EBF7EE] text-[#216F3D] font-semibold' : 'text-[#626A63] bg-[#F7F9F6]'
              }`}
            >
              {navItem('services').label}
            </a>
            <a
              href={publicHref(navItem('catalogue').destination)}
              style={{ order: navOrder('catalogue'), width: 'calc(50% - 0.25rem)' }}
              onClick={(event) => handleNavigationAnchor(event, navItem('catalogue').destination)}
              aria-current={navIsActive('catalogue') ? 'page' : undefined}
              className={`min-h-11 p-2.5 rounded-lg text-left text-sm font-medium ${
                navIsActive('catalogue') ? 'bg-[#EBF7EE] text-[#216F3D] font-semibold' : 'text-[#626A63] bg-[#F7F9F6]'
              }`}
            >
              {navItem('catalogue').label}
            </a>
            <a
              href={publicHref(navItem('work').destination)}
              style={{ order: navOrder('work'), width: 'calc(50% - 0.25rem)' }}
              onClick={(event) => handleNavigationAnchor(event, navItem('work').destination)}
              aria-current={navIsActive('work') ? 'page' : undefined}
              className={`min-h-11 p-2.5 rounded-lg text-left text-sm font-medium ${
                navIsActive('work') ? 'bg-[#EBF7EE] text-[#216F3D] font-semibold' : 'text-[#626A63] bg-[#F7F9F6]'
              }`}
            >
              {navItem('work').label}
            </a>
            <a
              href={publicHref(navItem('about').destination)}
              style={{ order: navOrder('about'), width: 'calc(50% - 0.25rem)' }}
              onClick={(event) => handleNavigationAnchor(event, navItem('about').destination)}
              aria-current={navIsActive('about') ? 'page' : undefined}
              className={`min-h-11 p-2.5 rounded-lg text-left text-sm font-medium ${
                navIsActive('about') ? 'bg-[#EBF7EE] text-[#216F3D] font-semibold' : 'text-[#626A63] bg-[#F7F9F6]'
              }`}
            >
              {navItem('about').label}
            </a>
            <a
              href={publicHref(navItem('blog').destination)}
              style={{ order: navOrder('blog'), width: 'calc(50% - 0.25rem)' }}
              onClick={(event) => handleNavigationAnchor(event, navItem('blog').destination)}
              aria-current={navIsActive('blog') ? 'page' : undefined}
              className={`min-h-11 p-2.5 rounded-lg text-left text-sm font-medium ${
                navIsActive('blog') ? 'bg-[#EBF7EE] text-[#216F3D] font-semibold' : 'text-[#626A63] bg-[#F7F9F6]'
              }`}
            >
              {navItem('blog').label}
            </a>
            <a
              href={publicHref(navItem('contact').destination)}
              style={{ order: navOrder('contact'), width: 'calc(50% - 0.25rem)' }}
              onClick={(event) => handleNavigationAnchor(event, navItem('contact').destination)}
              aria-current={navIsActive('contact') ? 'page' : undefined}
              className={`min-h-11 p-2.5 rounded-lg text-left text-sm font-medium ${
                navIsActive('contact') ? 'bg-[#EBF7EE] text-[#216F3D] font-semibold' : 'text-[#626A63] bg-[#F7F9F6]'
              }`}
            >
              {navItem('contact').label}
            </a>
            <div ref={mobilePartnersDropdownRef} className="flex w-full flex-wrap gap-2" style={{ order: siteContent.navigation.length }}>
              <button
                type="button"
                onClick={() => setPartnersOpen((open) => !open)}
                aria-expanded={partnersOpen}
                aria-controls="mobile-partners-navigation-menu"
                aria-current={currentPath.startsWith('/partners/') ? 'page' : undefined}
                className={`flex min-h-11 items-center justify-between rounded-lg p-2.5 text-left text-sm font-medium ${
                  currentPath.startsWith('/partners/') ? 'bg-[#EBF7EE] text-[#216F3D] font-semibold' : 'bg-[#F7F9F6] text-[#626A63]'
                }`}
                style={{ width: 'calc(50% - 0.25rem)' }}
              >
                Partners <ChevronDown className={`h-4 w-4 transition-transform ${partnersOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
              <a
                href="/houseofstrangers"
                onClick={(event) => handleNavigationAnchor(event, '/houseofstrangers')}
                aria-current={currentPath === '/houseofstrangers' ? 'page' : undefined}
                className={`min-h-11 rounded-lg p-2.5 text-left text-sm font-medium ${
                  currentPath === '/houseofstrangers' ? 'bg-[#EBF7EE] text-[#216F3D] font-semibold' : 'bg-[#F7F9F6] text-[#626A63]'
                }`}
                style={{ width: 'calc(50% - 0.25rem)' }}
              >
                House of Strangers
              </a>
          <a
                href="/tools"
                onClick={(event) => handleNavigationAnchor(event, '/tools')}
                aria-current={currentPath === '/tools' ? 'page' : undefined}
                className={`min-h-11 rounded-lg p-2.5 text-left text-sm font-medium ${
                  currentPath === '/tools' ? 'bg-[#EBF7EE] text-[#216F3D] font-semibold' : 'bg-[#F7F9F6] text-[#626A63]'
                }`}
                style={{ width: 'calc(50% - 0.25rem)' }}
              >
                Tools
              </a>
              {partnersOpen && (
                <div
                  id="mobile-partners-navigation-menu"
                  className={`w-full rounded-xl border p-2 ${
                    theme === 'dark' ? 'border-[#253B2D] bg-[#101915]' : 'border-[#E5E9E4] bg-white'
                  }`}
                >
                  <a href="/partners/localdrop" onClick={(event) => handleNavigationAnchor(event, '/partners/localdrop')} className={partnersMenuItemClass}>Wildcard Service</a>
                  <a href="/partners/login" onClick={(event) => handleNavigationAnchor(event, '/partners/login')} className={partnersMenuItemClass}>Partner Login</a>
                </div>
              )}
            </div>
          </div>

          <div className={`border-t pt-3 ${theme === 'dark' ? 'border-[#253B2D]' : 'border-[#E5E9E4]'}`}>
            <div className={`mb-2 text-xs font-semibold uppercase tracking-wider ${theme === 'dark' ? 'text-[#ECF3EE]' : 'text-[#171A17]'}`}>
              {text('header.servicesDropdown')}
            </div>
            <div className="space-y-2">
              {visibleCategories.map((category) => {
                const Icon = categoryIcons[category.icon as keyof typeof categoryIcons];
                const categoryServices = services
                  .filter((service) =>
                    (service.status === 'published' || (previewDrafts && service.status === 'draft')) &&
                    serviceCategoryId(service) === category.slug,
                  )
                  .sort((left, right) =>
                    Number(right.featured === true) - Number(left.featured === true) ||
                    left.displayOrder - right.displayOrder ||
                    left.title.localeCompare(right.title),
                  );
                const expanded = expandedMobileServiceCategories.has(category.slug);
                const panelId = `mobile-navigation-services-${category.slug}`;
                return (
                  <section
                    key={category.slug}
                    className={`overflow-hidden rounded-xl border ${theme === 'dark' ? 'border-[#253B2D] bg-[#101915]' : 'border-[#DCE3DA] bg-white'}`}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedMobileServiceCategories((current) => {
                        const next = new Set(current);
                        if (next.has(category.slug)) next.delete(category.slug);
                        else next.add(category.slug);
                        return next;
                      })}
                      aria-expanded={expanded}
                      aria-controls={panelId}
                      className={`flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left ${theme === 'dark' ? (expanded ? 'bg-[#70BE55]/[0.08]' : 'bg-[#101915]') : (expanded ? 'bg-[#E8F6EB]' : 'bg-white')}`}
                    >
                      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${theme === 'dark' ? 'bg-[#19291F] text-[#8BD477]' : 'bg-[#E1F2E5] text-[#168044]'}`}>
                        {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
                      </span>
                      <span className={`min-w-0 flex-1 text-[13px] font-semibold leading-4 ${theme === 'dark' ? 'text-[#ECF3EE]' : 'text-[#17221B]'}`}>
                        {category.title}
                      </span>
                      <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${theme === 'dark' ? (expanded ? 'rotate-180 text-[#8BD477]' : 'text-[#8BD477]') : (expanded ? 'rotate-180 text-[#168044]' : 'text-[#526056]')}`} aria-hidden="true" />
                    </button>
                    <div
                      id={panelId}
                      aria-hidden={!expanded}
                      inert={!expanded}
                      className="grid transition-[grid-template-rows] duration-200 motion-reduce:transition-none"
                      style={{ gridTemplateRows: expanded ? '1fr' : '0fr' }}
                    >
                      <ul className={`min-h-0 overflow-hidden divide-y ${theme === 'dark' ? 'divide-white/[0.08]' : 'divide-[#E5E9E4]'}`}>
                        {categoryServices.map((service) => (
                          <li key={service.slug}>
                            <a
                              href={`/services/${encodeURIComponent(service.slug)}`}
                              onClick={(event) => handleNavigationAnchor(event, `/services/${encodeURIComponent(service.slug)}`)}
                              className={`flex min-h-11 items-center gap-2 px-3 py-2 text-[12px] leading-4 ${theme === 'dark' ? 'text-[#DCE8DD] hover:bg-[#19291F]' : 'text-[#526056] hover:bg-[#F7F9F6]'}`}
                            >
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#3EA259]" aria-hidden="true" />
                              <span className="min-w-0 flex-1">
                                {service.title}
                                {previewDrafts && service.status === 'draft' && (
                                  <span className={`ml-1 text-[9px] font-semibold uppercase ${theme === 'dark' ? 'text-amber-300' : 'text-amber-700'}`}>Draft</span>
                                )}
                              </span>
                              <ArrowUpRight className="h-3 w-3 shrink-0 text-[#3EA259]" aria-hidden="true" />
                            </a>
                          </li>
                        ))}
                        {categoryServices.length === 0 && (
                          <li className={`px-3 py-3 text-xs ${theme === 'dark' ? 'text-[#A9B8AD]' : 'text-[#626A63]'}`}>
                            No published services yet
                          </li>
                        )}
                      </ul>
                    </div>
                  </section>
                );
              })}
            </div>
          </div>

          <div className="pt-2 flex flex-col gap-2">
            <a
              href={publicHref(getCtaDestination(siteContent, 'header.consultation', '/get-started'))}
              onClick={(event) => handleNavigationAnchor(event, getCtaDestination(siteContent, 'header.consultation', '/get-started'))}
              data-analytics-event="consultation_click"
              className="block w-full py-3 text-center text-xs font-semibold text-white bg-[#3EA259] rounded-xl"
            >
              {text('header.consultation')}
            </a>
            <a
              href={getCtaDestination(siteContent, 'header.whatsapp', DEFAULT_SITE_CONTENT.ctaDestinations['header.whatsapp'])}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 text-center text-xs font-semibold text-[#216F3D] bg-[#EBF7EE] rounded-xl flex items-center justify-center gap-2"
            >
              <MessageSquare className="w-4 h-4" /> {text('header.chat')}
            </a>
          </div>
        </nav>
      )}
    </header>
  );
};
