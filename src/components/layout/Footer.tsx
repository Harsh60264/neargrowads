import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  Clock,
  Facebook,
  Instagram,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
  Linkedin,
} from 'lucide-react';
import { NearGrowLogo } from '../brand/NearGrowLogo';
import { SERVICES } from '../../data/servicesData';
import { DEFAULT_SITE_CONTENT, type SiteContent } from '../../data/siteContent';
import { publicText } from '../../data/publicCopy';
import { followPublicDestination, getCtaDestination, isSafePublicDestination } from '../../data/publicLinks';

interface FooterProps {
  onNavigate: (path: string) => void;
  onOpenCookieSettings: () => void;
  siteContent?: SiteContent;
}

type FooterGroupProps = {
  id: string;
  title: string;
  expanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
};

const FooterGroup: React.FC<FooterGroupProps> = ({ id, title, expanded, onToggle, children }) => (
  <section className="ng-footer-group">
    <button
      type="button"
      className="ng-footer-group-toggle"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-controls={`footer-links-${id}`}
    >
      <span>{title}</span>
      <ChevronDown aria-hidden="true" size={16} />
    </button>
    <ul id={`footer-links-${id}`} className={`ng-footer-links${expanded ? ' is-open' : ''}`}>
      {children}
    </ul>
  </section>
);

export const Footer: React.FC<FooterProps> = ({
  onNavigate,
  onOpenCookieSettings,
  siteContent = DEFAULT_SITE_CONTENT,
}) => {
  const text = (key: string) => publicText(siteContent.copy, key);
  const settings = siteContent.footerSettings;
  const navigateTo = (path: string) => followPublicDestination(path, onNavigate);
  const publicHref = (destination: string) => isSafePublicDestination(destination) ? destination : '#';
  const handleNavigationAnchor = (event: React.MouseEvent<HTMLAnchorElement>, destination: string) => {
    if (!isSafePublicDestination(destination)) {
      event.preventDefault();
      return;
    }
    if (destination.startsWith('/')) {
      event.preventDefault();
      navigateTo(destination);
    }
  };
  const navigationDestination = (id: SiteContent['navigation'][number]['id'], fallback: string) => {
    const destination = siteContent.navigation.find((item) => item.id === id)?.destination;
    return destination && isSafePublicDestination(destination) ? destination : fallback;
  };
  const [mobileViewport, setMobileViewport] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches,
  );
  const [openGroups, setOpenGroups] = useState<string[]>([]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 767px)');
    const updateViewport = (event: MediaQueryListEvent) => setMobileViewport(event.matches);
    setMobileViewport(mediaQuery.matches);
    mediaQuery.addEventListener('change', updateViewport);
    return () => mediaQuery.removeEventListener('change', updateViewport);
  }, []);

  const isGroupOpen = (id: string) => !mobileViewport || openGroups.includes(id);
  const toggleGroup = (id: string) => {
    setOpenGroups((current) => current.includes(id)
      ? current.filter((group) => group !== id)
      : [...current, id]);
  };
  const socialIcon = {
    instagram: Instagram,
    facebook: Facebook,
    linkedin: Linkedin,
  };
  const whatsappDestination = isSafePublicDestination(settings.whatsappDestination)
    ? settings.whatsappDestination
    : undefined;
  const phoneDestination = isSafePublicDestination(settings.phoneDestination)
    ? settings.phoneDestination
    : undefined;
  const emailDestination = isSafePublicDestination(settings.emailDestination)
    ? settings.emailDestination
    : undefined;
  const mapDestination = isSafePublicDestination(settings.mapDestination)
    ? settings.mapDestination
    : undefined;
  const consultationDestination = getCtaDestination(siteContent, 'header.consultation', '/get-started');

  return (
    <footer className="ng-site-footer">
      <div className="ng-footer-container">
        <div className="ng-footer-brand-banner">
          <div className="ng-footer-heading">
            <p>{text('footer.tagline')}</p>
            <h2>{text('footer.heading')}</h2>
            <span className="ng-footer-underline" aria-hidden="true" />
          </div>
          <div className="ng-footer-contact-actions">
            {phoneDestination && (
              <a href={phoneDestination} className="ng-footer-contact-button">
                <Phone aria-hidden="true" size={17} />{settings.phone}
              </a>
            )}
            {whatsappDestination && (
              <a href={whatsappDestination} target="_blank" rel="noopener noreferrer" className="ng-footer-contact-button ng-footer-contact-button--whatsapp">
                <MessageSquare aria-hidden="true" size={17} />{text('footer.whatsapp')}
              </a>
            )}
          </div>
        </div>

        <div className="ng-footer-main">
          <div className="ng-footer-company">
            <NearGrowLogo size="xl" variant="dark" />
            <p className="ng-footer-description">{text('footer.description')}</p>
            <div className="ng-footer-contact-list">
              {phoneDestination && <a href={phoneDestination}><Phone aria-hidden="true" size={17} /><span>{settings.phone}</span></a>}
              {emailDestination && <a href={emailDestination}><Mail aria-hidden="true" size={17} /><span>{settings.email}</span></a>}
              <span><Clock aria-hidden="true" size={17} /><span>{settings.hours}</span></span>
              {mapDestination
                ? <a href={mapDestination} target="_blank" rel="noopener noreferrer"><MapPin aria-hidden="true" size={17} /><span>{settings.location}</span></a>
                : <span><MapPin aria-hidden="true" size={17} /><span>{settings.location}</span></span>}
            </div>
            <div className="ng-footer-socials" aria-label="Social media">
              {settings.socialLinks.map((link) => {
                const Icon = socialIcon[link.id];
                if (!isSafePublicDestination(link.destination)) return null;
                return (
                  <a key={link.id} href={link.destination} target="_blank" rel="noopener noreferrer" aria-label={link.label} title={link.label}>
                    <Icon aria-hidden="true" size={18} />
                  </a>
                );
              })}
            </div>
          </div>

          <FooterGroup id="core-services" title={text('footer.coreServices')} expanded={isGroupOpen('core-services')} onToggle={() => toggleGroup('core-services')}>
            {SERVICES.slice(0, 4).map((service) => (
              <li key={service.slug}><a href={`/services/${service.slug}`} onClick={(event) => handleNavigationAnchor(event, `/services/${service.slug}`)}>{service.title}</a></li>
            ))}
          </FooterGroup>

          <FooterGroup id="tech-strategy" title={text('footer.techStrategy')} expanded={isGroupOpen('tech-strategy')} onToggle={() => toggleGroup('tech-strategy')}>
            {SERVICES.slice(4).map((service) => (
              <li key={service.slug}><a href={`/services/${service.slug}`} onClick={(event) => handleNavigationAnchor(event, `/services/${service.slug}`)}>{service.title}</a></li>
            ))}
            <li><a href={publicHref(navigationDestination('services', '/services'))} className="ng-footer-view-all" onClick={(event) => handleNavigationAnchor(event, navigationDestination('services', '/services'))}>{text('footer.viewAll')}<ArrowUpRight aria-hidden="true" size={14} /></a></li>
          </FooterGroup>

          <FooterGroup id="agency" title={text('footer.agency')} expanded={isGroupOpen('agency')} onToggle={() => toggleGroup('agency')}>
            <li><a href={publicHref(navigationDestination('about', '/about'))} onClick={(event) => handleNavigationAnchor(event, navigationDestination('about', '/about'))}>{text('footer.about')}</a></li>
            <li><a href={publicHref(navigationDestination('work', '/work'))} onClick={(event) => handleNavigationAnchor(event, navigationDestination('work', '/work'))}>{text('footer.work')}</a></li>
            <li><a href={publicHref(navigationDestination('blog', '/blog'))} onClick={(event) => handleNavigationAnchor(event, navigationDestination('blog', '/blog'))}>{text('footer.blog')}</a></li>
            <li><a href={publicHref(navigationDestination('contact', '/contact'))} onClick={(event) => handleNavigationAnchor(event, navigationDestination('contact', '/contact'))}>{text('footer.contact')}</a></li>
            <li><a href="/partners/localdrop" onClick={(event) => handleNavigationAnchor(event, '/partners/localdrop')}>Wildcard Service</a></li>
            <li><a href={publicHref(consultationDestination)} onClick={(event) => handleNavigationAnchor(event, consultationDestination)}>{text('footer.consultation')}</a></li>
          </FooterGroup>
        </div>

        <div className="ng-footer-legal">
          <div className="ng-footer-legal-meta">
            <span className="ng-footer-copyright">© {new Date().getFullYear()} {text('footer.copyright')}</span>
            <div className="ng-footer-disclaimer"><ShieldCheck aria-hidden="true" size={17} /><span>{text('footer.disclaimer')}</span></div>
          </div>
          <div className="ng-footer-legal-links">
            <a href="/privacy-policy" onClick={(event) => handleNavigationAnchor(event, '/privacy-policy')}>{text('footer.privacy')}</a>
            <button type="button" onClick={onOpenCookieSettings}>Cookie Settings</button>
            <a href="/terms-and-conditions" onClick={(event) => handleNavigationAnchor(event, '/terms-and-conditions')}>{text('footer.terms')}</a>
          </div>
        </div>
      </div>
    </footer>
  );
};
