import { useEffect, useRef } from 'react';
import {
  getMarketingClickEvent,
  getPublicMarketingPagePath,
  trackMarketingClick,
  type MarketingAnalyticsConsent as Consent,
  updateGoogleConsent,
} from '../data/marketingAnalytics';

interface MarketingAnalyticsConsentProps {
  consent: Consent;
  consentReady: boolean;
  enabled: boolean;
  onConsentChange: (consent: Exclude<Consent, null>) => void;
  onCloseSettings: () => void;
  pathname: string;
  settingsOpen: boolean;
}

export function MarketingAnalyticsConsent({
  consent,
  consentReady,
  enabled,
  onConsentChange,
  onCloseSettings,
  pathname,
  settingsOpen,
}: MarketingAnalyticsConsentProps) {
  const lastTrackedPath = useRef<string | null>(null);
  const publicPath = getPublicMarketingPagePath(pathname);
  const trackingEnabled = enabled && consentReady && Boolean(publicPath) && consent === 'accepted';

  useEffect(() => {
    if (!enabled || !consentReady || !publicPath) return;
    updateGoogleConsent(trackingEnabled ? 'accepted' : 'rejected');
    if (!trackingEnabled || !publicPath) {
      lastTrackedPath.current = null;
      return;
    }

    window.gtag?.('set', {
      page_location: `${window.location.origin}${publicPath}`,
      page_path: publicPath,
    });
    const tagManagerScript = document.getElementById('neargrow-gtm-script');
    if (!tagManagerScript) {
      window.neargrowLoadTagManager?.();
      lastTrackedPath.current = publicPath;
      return;
    }
    if (!window.neargrowGtmLoaded) {
      lastTrackedPath.current = publicPath;
      return;
    }
    if (lastTrackedPath.current === publicPath) return;
    window.gtag?.('event', 'page_view', {
      page_location: `${window.location.origin}${publicPath}`,
      page_path: publicPath,
    });
    lastTrackedPath.current = publicPath;
  }, [consentReady, enabled, publicPath, trackingEnabled]);

  useEffect(() => {
    if (!trackingEnabled || !publicPath) return;

    const handleClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const target = event.target.closest<HTMLElement>('a, button');
      if (!target) return;
      const eventName = getMarketingClickEvent(
        target.dataset.analyticsEvent,
        target.getAttribute('href') ?? undefined,
      );
      if (eventName) trackMarketingClick(eventName, target);
    };

    document.addEventListener('click', handleClick, true);
    return () => document.removeEventListener('click', handleClick, true);
  }, [publicPath, trackingEnabled]);

  if (!enabled || !publicPath ||
    (!settingsOpen && (!consentReady || consent !== null))) return null;

  const chooseConsent = (choice: Exclude<Consent, null>) => {
    onConsentChange(choice);
    onCloseSettings();
  };

  return (
    <div
      className={settingsOpen
        ? 'fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4'
        : 'marketing-analytics-consent fixed inset-x-3 bottom-3 z-[100] mx-auto max-w-3xl sm:inset-x-6 sm:bottom-6'}
    >
      {settingsOpen && (
        <button
          type="button"
          aria-label="Close cookie settings"
          onClick={onCloseSettings}
          className="absolute inset-0 cursor-default"
        />
      )}
      <section
        role="dialog"
        aria-modal={settingsOpen ? true : undefined}
        aria-labelledby="analytics-consent-title"
        aria-describedby="analytics-consent-description"
        className={`relative w-full rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] p-4 text-[var(--brand-text)] shadow-2xl sm:p-5 ${settingsOpen ? 'z-10 max-w-md' : 'marketing-analytics-consent__card max-w-3xl'}`}
      >
        <h2 id="analytics-consent-title" className={`text-sm font-bold ${settingsOpen ? '' : 'marketing-analytics-consent__title'}`}>
          {settingsOpen ? 'Cookie Settings' : 'Your privacy choices'}
        </h2>
        <p id="analytics-consent-description" className={`mt-1 text-xs leading-relaxed text-[var(--brand-text-muted)] ${settingsOpen ? '' : 'marketing-analytics-consent__description'}`}>
          {settingsOpen
            ? <>Optional analytics help us understand visits to public pages. They stay off unless you choose to accept; no choice is treated as rejection. We do not send form contents or private account data.
              {` Current choice: ${consent === 'accepted' ? 'accepted' : consent === 'rejected' ? 'rejected' : 'not set'}.`}</>
            : <>
              <span className="marketing-analytics-consent__description--desktop">
                Optional analytics help us understand visits to public pages. We do not send form contents or private account data.
              </span>
              <span className="marketing-analytics-consent__description--mobile">
                Optional analytics measure public-page visits. Form contents and private account data are never sent.
              </span>
              {' '}You can change this choice later in Cookie Settings.
            </>}{' '}
          <a href="/privacy-policy" className="font-semibold text-[var(--brand-green)] underline">Privacy policy</a>
        </p>
        <div className={`mt-3 flex flex-wrap gap-2 ${settingsOpen ? '' : 'marketing-analytics-consent__actions'}`}>
          <button
            type="button"
            onClick={() => chooseConsent('accepted')}
            className={`rounded-lg bg-[#216F3D] px-3 py-2 text-xs font-bold text-white hover:bg-[#18552D] ${settingsOpen ? '' : 'marketing-analytics-consent__button'}`}
          >
            Accept analytics
          </button>
          <button
            type="button"
            onClick={() => chooseConsent('rejected')}
            className={`rounded-lg border border-[var(--brand-border)] px-3 py-2 text-xs font-bold text-[var(--brand-text)] hover:bg-[var(--brand-bg)] ${settingsOpen ? '' : 'marketing-analytics-consent__button'}`}
          >
            {settingsOpen && consent === 'accepted' ? 'Withdraw analytics consent' : 'Reject optional analytics'}
          </button>
          {settingsOpen && (
            <button
              type="button"
              onClick={onCloseSettings}
              className="ml-auto rounded-lg px-3 py-2 text-xs font-bold text-[var(--brand-text-muted)] hover:bg-[var(--brand-bg)]"
            >
              Close
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
