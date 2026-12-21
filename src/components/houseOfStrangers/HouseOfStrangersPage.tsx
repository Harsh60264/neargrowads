import { useCallback, useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import {
  cashfreeCustomerPaymentStatus,
  createCashfreeIdempotencyKey,
  fetchCashfreeOrderStatus,
} from '../catalogue/cashfreeCheckout';
import { loadCashfreeCheckout } from '../../data/cashfreeSdk';
import {
  formatHouseOfStrangersPrice,
  HOUSE_OF_STRANGERS_EVENT_CONDITIONS,
  HOUSE_OF_STRANGERS_PASSES,
  type HouseOfStrangersPassId,
} from '../../data/houseOfStrangers';
import './houseOfStrangers.css';
import './houseOfStrangers.mobile.css';

interface PassAvailability {
  passId: HouseOfStrangersPassId;
  unlimitedInventory: boolean;
  remainingPasses: number | null;
  available: boolean;
}

interface Availability {
  available: boolean;
  mode: 'sandbox' | 'production' | null;
  realPaymentsEnabled: boolean;
  passes: PassAvailability[];
  message: string;
}

interface CheckoutOrder {
  orderReference: string;
  trackingToken: string;
  paymentSessionId: string;
  mode: 'sandbox' | 'production';
}

interface StoredCheckoutAttempt {
  orderReference?: string;
  trackingToken: string;
  mode?: 'sandbox' | 'production';
}

const EVENT_DATE = '31 December 2026';
const LOCATION = 'Janakpuri, New Delhi';
const CHECKOUT_STORAGE_KEY = 'house-of-strangers-cashfree-attempt';

interface HouseOfStrangersPageProps {
  entranceMusicRef: RefObject<HTMLAudioElement | null>;
  entranceRunId: number;
  gestureRunId: number;
  onEntranceGestureConsumed: (runId: number) => void;
  soundFailureRunId: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseAvailability(value: unknown): Availability {
  if (!isRecord(value) || typeof value.available !== 'boolean' ||
    (value.mode !== null && value.mode !== 'sandbox' && value.mode !== 'production') ||
    typeof value.realPaymentsEnabled !== 'boolean' ||
    value.realPaymentsEnabled !== (value.mode === 'production') ||
    typeof value.message !== 'string') {
    throw new Error('Booking availability returned an invalid response.');
  }
  const passEntries = value.passes;
  if (!Array.isArray(passEntries)) throw new Error('Booking availability returned an invalid pass list.');
  const passes = HOUSE_OF_STRANGERS_PASSES.map((cataloguePass) => {
    const item = passEntries.find((entry: unknown) =>
      isRecord(entry) && entry.passId === cataloguePass.id);
    if (!isRecord(item) || typeof item.pricePaise !== 'number' || !Number.isSafeInteger(item.pricePaise) ||
      item.pricePaise !== cataloguePass.pricePaise ||
      typeof item.unlimitedInventory !== 'boolean' ||
      (item.remainingPasses !== null &&
        (typeof item.remainingPasses !== 'number' ||
          !Number.isSafeInteger(item.remainingPasses) || item.remainingPasses < 0)) ||
      (item.unlimitedInventory && item.remainingPasses !== null) ||
      typeof item.available !== 'boolean') {
      throw new Error('Booking availability returned invalid pass inventory.');
    }
    const remainingPasses = item.remainingPasses;
    return {
      passId: cataloguePass.id,
      unlimitedInventory: item.unlimitedInventory,
      remainingPasses: typeof remainingPasses === 'number' ? remainingPasses : null,
      available: item.available,
    };
  });
  return {
    available: value.available,
    mode: value.mode,
    realPaymentsEnabled: value.realPaymentsEnabled,
    passes,
    message: value.message,
  };
}

function readStoredAttempt(): StoredCheckoutAttempt | undefined {
  const raw = window.sessionStorage.getItem(CHECKOUT_STORAGE_KEY);
  if (!raw) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    window.sessionStorage.removeItem(CHECKOUT_STORAGE_KEY);
    return undefined;
  }
  if (!isRecord(value) ||
    typeof value.trackingToken !== 'string' ||
    !/^[A-Za-z0-9_-]{32,100}$/.test(value.trackingToken) ||
    (value.mode !== undefined && value.mode !== 'sandbox' && value.mode !== 'production') ||
    (value.orderReference !== undefined &&
      (typeof value.orderReference !== 'string' || !/^NGO-[A-F0-9]{24}$/.test(value.orderReference)))) {
    window.sessionStorage.removeItem(CHECKOUT_STORAGE_KEY);
    return undefined;
  }
  return {
    trackingToken: value.trackingToken,
    ...(typeof value.orderReference === 'string' ? { orderReference: value.orderReference } : {}),
    ...(value.mode === 'sandbox' || value.mode === 'production' ? { mode: value.mode } : {}),
  };
}

function guestCount(passId: HouseOfStrangersPassId, quantity: number): number {
  const pass = HOUSE_OF_STRANGERS_PASSES.find((item) => item.id === passId);
  return (pass?.guestsPerPass ?? 1) * quantity;
}

function duoParty(quantity: number): string {
  return `${quantity} ${quantity === 1 ? 'woman' : 'women'} + ${quantity} ${quantity === 1 ? 'man' : 'men'}`;
}

export function HouseOfStrangersPage({
  entranceMusicRef,
  entranceRunId,
  gestureRunId,
  onEntranceGestureConsumed,
  soundFailureRunId,
}: HouseOfStrangersPageProps) {
  const pageRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const musicRef = entranceMusicRef;
  const bookingDialogRef = useRef<HTMLDialogElement>(null);
  const artworkDialogRef = useRef<HTMLDialogElement>(null);
  const animationRef = useRef<number | null>(null);
  const animationRunRef = useRef(0);
  const startedEntranceRunIdRef = useRef<number | null>(null);
  const focusReturnRef = useRef<HTMLElement | null>(null);
  const [stageVisible, setStageVisible] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [silent, setSilent] = useState(false);
  const [soundError, setSoundError] = useState('');
  const [selectedPass, setSelectedPass] = useState<HouseOfStrangersPassId>('regular');
  const [quantity, setQuantity] = useState(1);
  const [availability, setAvailability] = useState<Availability>();
  const [availabilityError, setAvailabilityError] = useState('');
  const [bookingOpen, setBookingOpen] = useState(false);
  const [artworkOpen, setArtworkOpen] = useState(false);
  const [artwork, setArtwork] = useState<{ src: string; alt: string; cut: boolean }>();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [duoConfirmed, setDuoConfirmed] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [checkoutNotice, setCheckoutNotice] = useState('');
  const [checkoutOrder, setCheckoutOrder] = useState<CheckoutOrder | null>(null);
  const [paymentStatus, setPaymentStatus] = useState('');
  const [bookingPassId, setBookingPassId] = useState('');
  const [stickyCtaVisible, setStickyCtaVisible] = useState(false);

  const selectedPassInfo = HOUSE_OF_STRANGERS_PASSES.find((pass) => pass.id === selectedPass)
    ?? HOUSE_OF_STRANGERS_PASSES[0];
  const selectedAvailability = availability?.passes.find((pass) => pass.passId === selectedPass);
  const totalPaise = selectedPassInfo.pricePaise * quantity;
  const guests = guestCount(selectedPass, quantity);
  const duoSummary = selectedPass === 'duo' ? duoParty(quantity) : '';

  const renderMotionFrame = useCallback((elapsed: number) => {
    const page = pageRef.current;
    const stage = stageRef.current;
    if (!page || !stage) return;
    const find = (selector: string) => page.querySelector<HTMLElement>(selector);
    const clamp = (value: number) => Math.max(0, Math.min(1, value));
    const smooth = (value: number) => clamp(value) ** 2 * (3 - 2 * clamp(value));
    const open = smooth((elapsed - 870) / 1300);
    const fly = clamp((elapsed - 1360) / 1560);
    const through = smooth((elapsed - 2140) / 690);
    const scale = (window.innerWidth < 600 ? 1.22 : 1) +
      0.06 * elapsed / 2900 +
      fly ** 3 * (window.innerWidth < 600 ? 2.65 : 3.65);
    const zoom = find('.hos-zoom');
    const scene = find('.hos-scene');
    const inside = find('.hos-inside');
    const signature = find('.hos-signature');
    const left = find('.hos-wing-left');
    const right = find('.hos-wing-right');
    const brand = find('.hos-brand');
    const party = find('.hos-party');
    if (zoom) zoom.style.transform = `scale(${scale})`;
    if (left) left.style.transform = `rotateY(${-94 * open}deg)`;
    if (right) right.style.transform = `rotateY(${94 * open}deg)`;
    if (brand) brand.style.opacity = String(1 - smooth((elapsed - 550) / 400));
    if (party) {
      party.style.transform = `scale(${1.04 + 0.1 * open})`;
      party.style.opacity = String(0.4 + 0.6 * open);
    }
    stage.style.opacity = String(1 - through);
    if (scene) scene.style.transform = `scale(${1.08 - 0.08 * smooth((elapsed - 1950) / 1600)})`;
    if (inside) {
      inside.style.opacity = String(smooth((elapsed - 2280) / 860));
      inside.style.transform = `translateY(${(1 - smooth((elapsed - 2280) / 860)) * 28}px)`;
    }
    if (signature) signature.style.opacity = String(smooth((elapsed - 2720) / 640));
  }, []);

  const finishEntrance = useCallback(() => {
    animationRunRef.current += 1;
    if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
    animationRef.current = null;
    setIsPlaying(false);
    const music = musicRef.current;
    if (music) {
      music.pause();
      music.currentTime = 0;
    }
    renderMotionFrame(3600);
    setStageVisible(false);
    const focusTarget = focusReturnRef.current;
    if (focusTarget?.isConnected) focusTarget.focus({ preventScroll: true });
    focusReturnRef.current = null;
  }, [renderMotionFrame]);

  const startEntrance = useCallback((startSilent: boolean, preserveMusic = false) => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      setStageVisible(false);
      return;
    }
    if (stageRef.current?.hidden) focusReturnRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    animationRunRef.current += 1;
    const currentRun = animationRunRef.current;
    if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
    setSilent(startSilent);
    setSoundError('');
    setIsPlaying(true);
    setStageVisible(true);
    window.scrollTo({ top: 0, behavior: 'instant' });
    const music = musicRef.current;
    if (music) {
      if (!preserveMusic) {
        music.pause();
        music.currentTime = 0;
        music.muted = startSilent;
      }
      if (!startSilent && !preserveMusic) {
        void music.play().catch(() => {
          if (animationRunRef.current === currentRun) {
            setSilent(true);
            setSoundError('Sound could not start. You can continue silently or try sound again.');
          }
        });
      }
    }
    const start = performance.now();
    const tick = (now: number) => {
      if (animationRunRef.current !== currentRun) return;
      const elapsed = Math.max(0, now - start);
      if (elapsed >= 3600) {
        finishEntrance();
        return;
      }
      renderMotionFrame(elapsed);
      animationRef.current = requestAnimationFrame(tick);
    };
    animationRef.current = requestAnimationFrame(tick);
  }, [finishEntrance, renderMotionFrame]);

  const startEntranceRef = useRef(startEntrance);
  startEntranceRef.current = startEntrance;

  useEffect(() => {
    if (window.location.hash) return;
    if (startedEntranceRunIdRef.current === entranceRunId) return;
    startedEntranceRunIdRef.current = entranceRunId;
    const navigationStartedMusic = gestureRunId !== 0 && gestureRunId === entranceRunId;
    startEntranceRef.current(false, navigationStartedMusic);
    if (navigationStartedMusic) onEntranceGestureConsumed(entranceRunId);
  }, [entranceRunId, gestureRunId, onEntranceGestureConsumed]);

  useEffect(() => {
    if (entranceRunId === 0 || soundFailureRunId !== entranceRunId) return;
    setSilent(true);
    setSoundError('Sound could not start. Tap Play sound to retry.');
  }, [entranceRunId, soundFailureRunId]);

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/houseofstrangers/availability', {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    }).then(async (response) => {
      const body: unknown = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = isRecord(body) && typeof body.message === 'string'
          ? body.message
          : `Booking availability could not be loaded (${response.status}).`;
        throw new Error(message);
      }
      setAvailability(parseAvailability(body));
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      setAvailabilityError(error instanceof Error ? error.message : 'Booking availability could not be loaded.');
    });

    const returnReference = new URLSearchParams(window.location.search).get('cashfree_order_id');
    if (returnReference && /^NGO-[A-F0-9]{24}$/.test(returnReference)) {
      try {
        const stored = readStoredAttempt();
        if (stored?.orderReference === returnReference) {
          void fetchCashfreeOrderStatus(returnReference, stored.trackingToken, fetch, stored.mode)
            .then((order) => {
              const status = cashfreeCustomerPaymentStatus(order);
              const entryPassId = typeof order.house_of_strangers_booking_id === 'string'
                ? order.house_of_strangers_booking_id
                : '';
              setPaymentStatus(`Server-verified Cashfree status: ${status}.`);
              setBookingPassId(status === 'paid' ? entryPassId : '');
              if (status === 'paid' && entryPassId) {
                setCheckoutNotice(`Payment verified. Your digital entry pass is booking ID ${entryPassId}. Keep it for check-in.`);
              }
              if (status === 'paid') window.sessionStorage.removeItem(CHECKOUT_STORAGE_KEY);
            })
            .catch((error: unknown) => {
              setCheckoutError(error instanceof Error ? error.message : 'Payment status could not be verified.');
            });
        } else {
          setCheckoutError('This return could not be matched to a saved booking attempt. Contact the event organizer before retrying.');
        }
      } catch (error) {
        setCheckoutError(error instanceof Error ? error.message : 'Saved booking status could not be read.');
      }
    }
    return () => {
      controller.abort();
      animationRunRef.current += 1;
      if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
      const music = musicRef.current;
      if (music) {
        music.pause();
        music.currentTime = 0;
      }
    };
  }, []);

  useEffect(() => {
    const dialog = bookingDialogRef.current;
    if (!dialog) return;
    if (bookingOpen && !dialog.open) dialog.showModal();
    else if (!bookingOpen && dialog.open) dialog.close();
  }, [bookingOpen]);

  useEffect(() => {
    const dialog = artworkDialogRef.current;
    if (!dialog) return;
    if (artworkOpen && !dialog.open) dialog.showModal();
    else if (!artworkOpen && dialog.open) dialog.close();
  }, [artworkOpen]);

  useEffect(() => {
    if (!bookingOpen && !artworkOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [bookingOpen, artworkOpen]);

  useEffect(() => {
    if (!stageVisible) return;
    const chrome = [...document.querySelectorAll<HTMLElement>('header, footer')]
      .filter((element) => !pageRef.current?.contains(element))
      .map((element) => ({ element, wasInert: element.inert }));
    chrome.forEach(({ element }) => { element.inert = true; });
    return () => {
      chrome.forEach(({ element, wasInert }) => { element.inert = wasInert; });
    };
  }, [stageVisible]);

  useEffect(() => {
    if (!stageVisible) return;
    const selector = isPlaying ? '.hos-sound:not([hidden])' : '.hos-enter';
    pageRef.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
  }, [stageVisible, isPlaying]);

  useEffect(() => {
    if (!stageVisible) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const stopWhenUnavailable = () => {
      if (document.hidden || reducedMotion.matches) finishEntrance();
    };
    document.addEventListener('visibilitychange', stopWhenUnavailable);
    reducedMotion.addEventListener('change', stopWhenUnavailable);
    return () => {
      document.removeEventListener('visibilitychange', stopWhenUnavailable);
      reducedMotion.removeEventListener('change', stopWhenUnavailable);
    };
  }, [finishEntrance, stageVisible]);

  useEffect(() => {
    const passSection = pageRef.current?.querySelector<HTMLElement>('#passes');
    if (!passSection) return;
    const updateSticky = () => {
      const passBounds = passSection.getBoundingClientRect();
      const footer = document.querySelector('footer');
      const footerTop = footer?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY;
      setStickyCtaVisible(passBounds.bottom < 60 && footerTop >= window.innerHeight);
    };
    updateSticky();
    window.addEventListener('scroll', updateSticky, { passive: true });
    window.addEventListener('resize', updateSticky);
    return () => {
      window.removeEventListener('scroll', updateSticky);
      window.removeEventListener('resize', updateSticky);
    };
  }, []);

  const openBooking = () => {
    if (selectedPass === 'early' || selectedPassInfo.soldOut) {
      setCheckoutError('Early Bird Entry is sold out and cannot be purchased.');
      return;
    }
    setCheckoutError('');
    setCheckoutNotice('');
    setAgeConfirmed(false);
    setDuoConfirmed(false);
    setPrivacyAccepted(false);
    setBookingOpen(true);
  };

  const checkPaymentStatus = async (order: CheckoutOrder) => {
    const tracked = await fetchCashfreeOrderStatus(order.orderReference, order.trackingToken, fetch, order.mode);
    const status = cashfreeCustomerPaymentStatus(tracked);
    const entryPassId = typeof tracked.house_of_strangers_booking_id === 'string'
      ? tracked.house_of_strangers_booking_id
      : '';
    setPaymentStatus(`Server-verified Cashfree status: ${status}.`);
    setBookingPassId(status === 'paid' ? entryPassId : '');
    setCheckoutNotice(status === 'paid'
      ? entryPassId
        ? `Payment verified. Your digital entry pass is booking ID ${entryPassId}. Keep it for check-in.`
        : 'Payment was verified by the NearGrow Ads server.'
      : status === 'pending'
        ? 'Cashfree has not confirmed payment yet. Check the server status before attempting another payment.'
        : `The server reports payment as ${status}.`);
    if (status === 'paid') window.sessionStorage.removeItem(CHECKOUT_STORAGE_KEY);
  };

  const openCashfreeCheckout = async (order: CheckoutOrder) => {
    bookingDialogRef.current?.close();
    setBookingOpen(false);
    try {
      await loadCashfreeCheckout();
      if (!window.Cashfree) throw new Error('Cashfree checkout is unavailable. The booking can be checked again before retrying.');
      const checkout = window.Cashfree({ mode: order.mode });
      const result = await checkout.checkout({
        paymentSessionId: order.paymentSessionId,
        redirectTarget: '_modal',
      });
      setCheckoutNotice(result?.error?.message
        ? 'Cashfree reported a checkout issue. Checking the server-verified payment status.'
        : 'Cashfree checkout returned. Checking the server-verified payment status.');
      await checkPaymentStatus(order);
    } finally {
      setBookingOpen(true);
    }
  };

  const submitBooking = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (selectedPass === 'early' || selectedPassInfo.soldOut) {
      setCheckoutError('Early Bird Entry is sold out and cannot be purchased.');
      return;
    }
    if (!ageConfirmed || !privacyAccepted || (selectedPass === 'duo' && !duoConfirmed)) {
      setCheckoutError('Confirm the age, Duo Pass condition and privacy consent before continuing.');
      return;
    }
    if (availability?.mode === 'production' &&
      !window.confirm('Continue to Cashfree Production checkout? A successful payment will transfer real funds.')) return;
    const checkoutEvent = new CustomEvent('hos:checkout', {
      detail: {
        passId: selectedPass,
        quantity,
        ageConfirmed,
        ...(selectedPass === 'duo' ? { duoConfirmed, duoWomenCount: quantity, duoMenCount: quantity } : {}),
      },
      cancelable: true,
    });
    if (!window.dispatchEvent(checkoutEvent)) return;

    setCheckoutBusy(true);
    setCheckoutError('');
    setCheckoutNotice('');
    setPaymentStatus('');
    try {
      const trackingToken = createCashfreeIdempotencyKey();
      window.sessionStorage.setItem(CHECKOUT_STORAGE_KEY, JSON.stringify({ trackingToken }));
      const response = await fetch('/api/houseofstrangers/orders', {
        method: 'POST',
        cache: 'no-store',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Idempotency-Key': trackingToken,
        },
        body: JSON.stringify({
          customerName: name,
          customerEmail: email,
          customerPhone: phone,
          passId: selectedPass,
          quantity,
          ageConfirmed,
          duoConfirmed: selectedPass === 'duo' && duoConfirmed,
          duoWomenCount: selectedPass === 'duo' ? quantity : 0,
          duoMenCount: selectedPass === 'duo' ? quantity : 0,
          privacyAccepted,
        }),
      });
      const body: unknown = await response.json().catch(() => ({}));
      if (response.status === 202 && isRecord(body) && body.pending === true) {
        throw new Error(typeof body.message === 'string'
          ? body.message
          : 'This booking is being reconciled. Check its status before trying again.');
      }
      if (!response.ok) {
        throw new Error(isRecord(body) && typeof body.message === 'string'
          ? body.message
          : `Could not start the booking (${response.status}).`);
      }
      if (!isRecord(body) ||
        typeof body.orderReference !== 'string' || !/^NGO-[A-F0-9]{24}$/.test(body.orderReference) ||
        body.trackingToken !== trackingToken ||
        typeof body.paymentSessionId !== 'string' || !body.paymentSessionId.trim() || body.paymentSessionId.length > 4096 ||
        body.currency !== 'INR' ||
        (body.mode !== 'sandbox' && body.mode !== 'production') ||
        body.realPaymentsEnabled !== (body.mode === 'production') ||
        body.amountPaise !== totalPaise) {
        throw new Error('The server did not return valid booking details. Do not retry until you check the order status.');
      }
      const order: CheckoutOrder = {
        orderReference: body.orderReference,
        trackingToken,
        paymentSessionId: body.paymentSessionId,
        mode: body.mode,
      };
      setCheckoutOrder(order);
      window.sessionStorage.setItem(CHECKOUT_STORAGE_KEY, JSON.stringify({
        trackingToken,
        orderReference: order.orderReference,
        mode: order.mode,
      }));
      await openCashfreeCheckout(order);
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : 'The sandbox booking could not be started.');
    } finally {
      setCheckoutBusy(false);
    }
  };

  const replayEntrance = () => {
    focusReturnRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    startEntrance(silent);
  };

  const selectArtwork = (src: string, alt: string, cut: boolean) => {
    setArtwork({ src, alt, cut });
    setArtworkOpen(true);
  };

  return <div ref={pageRef} className={`hos-page${isPlaying ? ' hos-playing' : ''}`}>
    <div className="hos-content" inert={stageVisible}>
      <div className="hos-main">
        <section className="hos-hero" id="house">
          <div className="hos-scene" aria-hidden="true" />
          <div className="hos-inside">
            <div className="hos-kicker"><svg className="hos-arch" viewBox="0 0 34 46" aria-hidden="true"><path d="M2 43V17a15 15 0 0 1 30 0v26M2 43h30M6 39h22M10 35h14V11l-4 3v20" /></svg>House of Strangers <span /> NYE 2027</div>
            <h1><span>The Last</span>House Party</h1>
            <p className="hos-motto">Come as strangers. Leave as friends.</p>
            <div className="hos-when">
              <span><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10H21M7 3V7M17 3V7" /></svg>{EVENT_DATE}</span>
              <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22C9 19 4 14 4 9a8 8 0 1 1 16 0c0 5-5 10-8 13Z" /><circle cx="12" cy="9" r="2.5" /></svg>{LOCATION}</span>
            </div>
            <div className="hos-action"><a className="hos-cta" href="#passes"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4ZM15 5v3m0 3v2m0 3v3" /></svg>Choose your pass</a><span>From {formatHouseOfStrangersPrice(HOUSE_OF_STRANGERS_PASSES.find((pass) => pass.id === 'regular')?.pricePaise ?? 99_900)}</span></div>
          </div>
          <div className="hos-signature"><span>Sponsored by <b>NearGrow Ads</b></span><button type="button" className="hos-replay" onClick={replayEntrance}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10a8 8 0 1 1 1 7M4 4v6h6" /></svg>Replay entrance</button></div>
        </section>

        <div className="hos-strip"><span>Delhi food</span><i>✧</i><span>Soft drinks</span><i>✧</i><span>Live music</span><i>✧</i><span>Party games</span></div>

        <section id="passes" className="hos-section hos-passes">
          <div className="hos-purchase">
            <div>
              <div className="hos-over">The guest list</div>
              <h2>Choose your <em>pass.</em></h2>
              <p className="hos-note">Ages 18–35 only. Every pass includes food, soft drinks, live music and games.</p>
              <ul className="hos-event-conditions" aria-label="Event conditions">
                {HOUSE_OF_STRANGERS_EVENT_CONDITIONS.map((condition) => <li key={condition}>{condition}</li>)}
              </ul>
              {availabilityError && <p className="hos-availability hos-availability-error" role="alert">{availabilityError}</p>}
              {availability && <p className="hos-availability" role="status">{availability.message} {availability.realPaymentsEnabled
                ? 'Cashfree Production is enabled; successful payments transfer real funds.'
                : availability.mode === 'sandbox'
                  ? 'Cashfree Sandbox only; no live funds are transferred.'
                  : 'Cashfree checkout is not ready.'}</p>}
              <div className="hos-tickets" role="group" aria-label="Select pass">
                {HOUSE_OF_STRANGERS_PASSES.map((pass) => {
                  const passInventory = availability?.passes.find((item) => item.passId === pass.id);
                  const selected = pass.id === selectedPass;
                  const passDescription = pass.id === 'duo'
                    ? '1 woman + 1 man per pass'
                    : pass.id === 'squad'
                      ? '4 guests'
                      : '1 guest';
                  const inventoryDescription = passInventory?.unlimitedInventory
                    ? ' · Limited entry · ages 18–35 only'
                    : passInventory?.remainingPasses !== null &&
                    passInventory?.remainingPasses !== undefined
                      ? ` · ${passInventory.remainingPasses} remaining`
                      : '';
                  return <button
                    key={pass.id}
                    type="button"
                    data-ticket={pass.id}
                    aria-pressed={selected}
                    disabled={pass.soldOut}
                    aria-label={pass.soldOut ? `${pass.name}, sold out` : `${pass.name}, ${formatHouseOfStrangersPrice(pass.pricePaise)} for ${pass.guestsPerPass} guest${pass.guestsPerPass === 1 ? '' : 's'}`}
                    onClick={() => {
                      if (!pass.soldOut) setSelectedPass(pass.id);
                    }}
                  >
                    <i aria-hidden="true" />
                    <span>{pass.name}<small>{passDescription}{pass.id === 'duo' && selected && quantity > 1 ? ` · ${duoParty(quantity)} total` : ''}{inventoryDescription}</small></span>
                    <b>{pass.soldOut ? 'SOLD OUT' : formatHouseOfStrangersPrice(pass.pricePaise)}</b>
                  </button>;
                })}
              </div>
            </div>
            <aside className="hos-stub" aria-label="Booking summary">
              <div className="hos-stubhead"><div className="hos-over">House of Strangers</div><span>NYE ’27</span></div>
              <div className="hos-stubtitle">The Last House Party</div>
              <p>31 Dec 2026 &nbsp; / &nbsp; Janakpuri, Delhi</p>
              <div className="hos-tear" />
              <div className="hos-qty">
                <div><strong>{selectedPassInfo.name}</strong><small>{guests} {guests === 1 ? 'guest' : 'guests'}</small></div>
                <div className="hos-step">
                  <button type="button" aria-label="Remove one pass" disabled={quantity <= 1} onClick={() => setQuantity((current) => Math.max(1, current - 1))}>−</button>
                  <b aria-live="polite">{quantity}</b>
                  <button type="button" aria-label="Add one pass" disabled={quantity >= 99} onClick={() => setQuantity((current) => Math.min(99, current + 1))}>+</button>
                </div>
              </div>
              {duoSummary && <p className="hos-pair-count" aria-live="polite">{duoSummary} · one woman and one man per Duo Pass</p>}
              <div className="hos-total">Total<span>{formatHouseOfStrangersPrice(totalPaise)}</span></div>
              <button type="button" className="hos-cta" onClick={openBooking}>Review booking</button>
              <div className="hos-fine">{availability?.realPaymentsEnabled
                ? 'Cashfree Production · real payment'
                : availability?.mode === 'sandbox'
                  ? 'Cashfree Sandbox · no live payment'
                  : 'Bookings are not open yet'}</div>
              {selectedAvailability?.available === false && <p className="hos-fine">This pass is not available for checkout yet.</p>}
            </aside>
          </div>
        </section>

        <section className="hos-section hos-info">
          <div><div className="hos-over">Before you come</div><h2>Good to <em>know.</em></h2></div>
          <div className="hos-faq">
            <details open><summary>Where’s the house?</summary><p>Janakpuri, New Delhi. The exact address will be shared privately with confirmed guests on 25 December 2026.</p></details>
            <details><summary>Who can come?</summary><p>Guests aged 18–35 only. You’re welcome to come alone or with friends.</p></details>
            <details><summary>Who can use a Duo Pass?</summary><p>Each Duo Pass admits one woman and one man, both aged 18–35. Two Duo Passes cover two women and two men.</p></details>
            <details><summary>What’s included in my pass?</summary><p>Delhi food, soft drinks, a live singer, games and the midnight countdown are included in every pass. Alcohol, if available, is charged separately and is not included in the pass price.</p></details>
          </div>
        </section>

        <section className="hos-section hos-social" id="posts">
          <div className="hos-socialtxt"><div className="hos-over">On Instagram</div><h2>Inside the <em>House.</em></h2><a href="https://www.instagram.com/houseofstrangers.delhi/" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="6" /><circle cx="12" cy="12" r="5" /><circle cx="18" cy="6" r=".8" /></svg>@houseofstrangers.delhi</a></div>
          <div className="hos-gallery">
            <button type="button" aria-label="View House of Strangers logo" onClick={() => selectArtwork('/houseofstrangers/assets/logo.webp', 'House of Strangers', true)}><img src="/houseofstrangers/assets/logo.webp" alt="House of Strangers" /></button>
            <button type="button" aria-label="View full event poster" onClick={() => selectArtwork('/houseofstrangers/assets/poster.webp', 'The Last House Party', false)}><img src="/houseofstrangers/assets/poster.webp" alt="The Last House Party" /></button>
            <button
              type="button"
              aria-label="View House of Strangers entry artwork"
              onClick={() => {
                const mobileArtwork = window.matchMedia('(max-width: 767px)').matches;
                selectArtwork(
                  mobileArtwork
                    ? '/houseofstrangers/assets/entry.png'
                    : '/houseofstrangers/assets/prices.webp',
                  mobileArtwork
                    ? 'House of Strangers entry artwork'
                    : 'Price list and event details',
                  false,
                );
              }}
            >
              <picture>
                <source media="(max-width: 767px)" srcSet="/houseofstrangers/assets/entry.png" />
                <img src="/houseofstrangers/assets/prices.webp" alt="House of Strangers artwork" />
              </picture>
            </button>
          </div>
        </section>
      </div>
    </div>

    <a className={`hos-float${stickyCtaVisible ? ' hos-visible' : ''}`} href="#passes">View passes · {formatHouseOfStrangersPrice(HOUSE_OF_STRANGERS_PASSES.find((pass) => pass.id === 'regular')?.pricePaise ?? 99_900)} onwards</a>

    <dialog ref={bookingDialogRef} className="hos-dialog hos-order" aria-label="Booking review" onClose={() => setBookingOpen(false)} onClick={(event) => {
      if (event.target === event.currentTarget) setBookingOpen(false);
    }}>
      <button type="button" className="hos-close" aria-label="Close booking" onClick={() => setBookingOpen(false)}>×</button>
      <div className="hos-over">Booking review</div>
      <h2>Your <em>entry.</em></h2>
      <p>The Last House Party<br />{EVENT_DATE} · {LOCATION}</p>
      <div className="hos-bill"><span>{quantity} × {selectedPassInfo.name}{duoSummary ? ` · ${duoSummary}` : ''}</span><strong>{formatHouseOfStrangersPrice(totalPaise)}</strong></div>
      <p className="hos-guests">Entry for {guests} {guests === 1 ? 'guest' : 'guests'}{duoSummary ? ` · ${duoSummary} (one woman and one man per Duo Pass)` : ''}</p>
      <ul className="hos-event-conditions" aria-label="Event conditions">
        {HOUSE_OF_STRANGERS_EVENT_CONDITIONS.map((condition) => <li key={condition}>{condition}</li>)}
      </ul>
      <form className="hos-booking-form" onSubmit={(event) => void submitBooking(event)}>
        <label>Full name<input required minLength={2} maxLength={120} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label>Email<input required type="email" maxLength={255} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label>Phone<input required type="tel" minLength={7} maxLength={25} autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
        <label className="hos-check"><input type="checkbox" checked={ageConfirmed} onChange={(event) => setAgeConfirmed(event.target.checked)} required /><span>I confirm every guest is aged 18–35.</span></label>
        {selectedPass === 'duo' && <label className="hos-check hos-duo-rule"><input type="checkbox" checked={duoConfirmed} onChange={(event) => setDuoConfirmed(event.target.checked)} required /><span>I confirm each Duo Pass is for one woman and one man, both aged 18–35. For {quantity} Duo Pass{quantity === 1 ? '' : 'es'}: {duoSummary}.</span></label>}
        <label className="hos-check"><input type="checkbox" checked={privacyAccepted} onChange={(event) => setPrivacyAccepted(event.target.checked)} required /><span>I agree to the <a href="/privacy-policy" target="_blank" rel="noopener noreferrer">Privacy Policy</a> and allow my details to be used to process this booking.</span></label>
        {availabilityError && <p className="hos-form-message" role="alert">{availabilityError}</p>}
        {availability && !availability.available && <p className="hos-form-message" role="status">{availability.message}</p>}
        {checkoutError && <p className="hos-form-message" role="alert">{checkoutError}</p>}
        {checkoutNotice && <p className="hos-form-message" role="status" aria-live="polite">{checkoutNotice}</p>}
        {paymentStatus && <p className="hos-form-message" role="status">{paymentStatus}</p>}
        {bookingPassId && <>
          <p className="hos-order-reference" role="status">Digital entry pass — booking ID: <strong>{bookingPassId}</strong></p>
          <ul className="hos-event-conditions" aria-label="Entry pass conditions">
            {HOUSE_OF_STRANGERS_EVENT_CONDITIONS.map((condition) => <li key={condition}>{condition}</li>)}
          </ul>
        </>}
        {checkoutOrder && <p className="hos-order-reference">Order reference: <strong>{checkoutOrder.orderReference}</strong><br />{checkoutOrder.mode === 'production' ? 'Cashfree Production order · real payment' : 'Cashfree Sandbox order · no live payment'}</p>}
        <button type="submit" className="hos-cta" disabled={checkoutBusy || Boolean(checkoutOrder) || selectedPass === 'early' || selectedPassInfo.soldOut || !selectedAvailability?.available}>
          {checkoutBusy ? 'Connecting to Cashfree…' : checkoutOrder ? 'Cashfree order created' : availability?.mode === 'production' ? 'Continue to Cashfree Production' : 'Continue to Cashfree Sandbox'}
        </button>
      </form>
      <p className="hos-secure-note">{availability?.mode === 'production'
        ? 'Cashfree Production checkout. The server calculates the price and verifies payment. After verification, the server requests an email with your booking ID and payment details to this address. Keep the booking ID for entry.'
        : 'Cashfree Sandbox only. The server calculates the price and verifies payment. Sandbox payments do not send booking emails; Production confirmations include a booking ID for entry.'}</p>
      {checkoutOrder && <button
        type="button"
        className="hos-edit"
        disabled={checkoutBusy}
        onClick={() => {
          setCheckoutBusy(true);
          setCheckoutError('');
          void checkPaymentStatus(checkoutOrder)
            .catch((error: unknown) => setCheckoutError(error instanceof Error ? error.message : 'Payment status could not be verified.'))
            .finally(() => setCheckoutBusy(false));
        }}
      >
        Check server-verified payment status
      </button>}
      <button type="button" className="hos-edit" onClick={() => setBookingOpen(false)}>Edit passes</button>
    </dialog>

    <dialog ref={artworkDialogRef} className="hos-dialog hos-light" aria-label="Event artwork" onClose={() => setArtworkOpen(false)} onClick={(event) => {
      if (event.target === event.currentTarget) setArtworkOpen(false);
    }}>
      <button type="button" className="hos-close" aria-label="Close artwork" onClick={() => setArtworkOpen(false)}>×</button>
      {artwork && <div><img className={artwork.cut ? 'hos-cut' : ''} src={artwork.src} alt={artwork.alt} /></div>}
    </dialog>

    <div ref={stageRef} className="hos-stage" hidden={!stageVisible} role="dialog" aria-modal="true" aria-label="House of Strangers entrance" onKeyDown={(event) => {
      if (event.key === 'Escape') finishEntrance();
      if (event.key === 'Tab') {
        const first = stageRef.current?.querySelector<HTMLElement>('.hos-sound:not([hidden])');
        const last = stageRef.current?.querySelector<HTMLElement>('.hos-skip');
        if (event.shiftKey && document.activeElement === first && last) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last && first) {
          event.preventDefault();
          first.focus();
        }
      }
    }}>
      <div className="hos-zoom">
        <div className="hos-wall" />
        <div className="hos-portal"><div className="hos-party" /><div className="hos-wing hos-wing-left" /><div className="hos-wing hos-wing-right" /></div>
        <div className="hos-brand"><img src="/houseofstrangers/assets/logo.webp" alt="House of Strangers" /></div>
      </div>
      <button type="button" className="hos-sound" hidden={!isPlaying} onClick={() => {
        const music = musicRef.current;
        if (!music) return;
        if (silent) {
          music.muted = false;
          void music.play().then(() => setSilent(false)).catch(() => {
            setSoundError('Sound could not start. You can continue silently.');
          });
        } else {
          music.muted = true;
          setSilent(true);
        }
      }}>{silent ? 'Play sound' : 'Mute'}</button>
      <button type="button" className="hos-skip" onClick={finishEntrance}>Skip intro</button>
      {soundError && <p className="hos-sound-error" role="status">{soundError}</p>}
    </div>
  </div>;
}
