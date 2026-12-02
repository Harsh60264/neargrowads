import React, { Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type { MascotSettings } from '../../data/siteContent';

const useClientLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const NeoMascot = React.lazy(() => import('./NeoMascot').then((module) => ({ default: module.NeoMascot })));

export const FloatingAssistant: React.FC<{
  sizeSettings: MascotSettings;
  scrollWithPage: boolean;
  chatOpen: boolean;
  onOpenChat: () => void;
}> = ({ sizeSettings, scrollWithPage, chatOpen, onOpenChat }) => {
  const [isHidden, setIsHidden] = useState(false);
  const [mascotReady, setMascotReady] = useState(false);

  useEffect(() => {
    let startTimer: number | undefined;
    let fallbackTimer: number | undefined;
    let idleCallback: number | undefined;
    const startLoading = () => {
      startTimer = window.setTimeout(() => {
        if (typeof window.requestIdleCallback === 'function') {
          idleCallback = window.requestIdleCallback(() => {
            if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
            setMascotReady(true);
          }, { timeout: 1500 });
          fallbackTimer = window.setTimeout(() => setMascotReady(true), 1500);
        } else {
          setMascotReady(true);
        }
      }, 1000);
    };

    if (document.readyState === 'complete') startLoading();
    else window.addEventListener('load', startLoading, { once: true });

    return () => {
      window.removeEventListener('load', startLoading);
      if (startTimer !== undefined) window.clearTimeout(startTimer);
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      if (idleCallback !== undefined) window.cancelIdleCallback(idleCallback);
    };
  }, []);

  useClientLayoutEffect(() => {
    try {
      setIsHidden(window.localStorage.getItem('neargrow-neo-hidden') === 'true');
    } catch (error) {
      console.error('[NearGrow Ads] Could not load the Neo visibility preference.', error);
    }
  }, []);

  const toggleVisibility = () => {
    setIsHidden((hidden) => {
      const next = !hidden;
      try {
        window.localStorage.setItem('neargrow-neo-hidden', String(next));
      } catch (error) {
        console.error('[NearGrow Ads] Could not save the Neo visibility preference.', error);
      }
      return next;
    });
  };

  return (
    <>
      {!isHidden && mascotReady && (
        <Suspense fallback={null}>
          <NeoMascot
            sizeSettings={sizeSettings}
            scrollWithPage={scrollWithPage}
            chatOpen={chatOpen}
            onOpenChat={onOpenChat}
          />
        </Suspense>
      )}

      <button
        type="button"
        onClick={toggleVisibility}
        className="ng-mascot-visibility-toggle fixed bottom-0 left-4 z-[60] inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#101824]/95 px-3 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur transition hover:border-[#C7F36B]/50 hover:text-[#C7F36B]"
        aria-pressed={isHidden}
        aria-label={isHidden ? 'Show Neo mascot' : 'Hide Neo mascot'}
      >
        {isHidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
        {isHidden ? 'Show Neo' : 'Hide Neo'}
      </button>
    </>
  );
};
