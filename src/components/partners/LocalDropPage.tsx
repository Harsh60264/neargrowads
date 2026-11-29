import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  Clock3,
  FileCheck2,
  Layers3,
  ListChecks,
  MapPin,
  MessageCircle,
  MousePointerClick,
  PackageCheck,
  Play,
  RotateCcw,
  Smartphone,
  Store,
  Tag,
} from 'lucide-react';
import { getLeadTracking } from '../../data/leadTracking';
import { HeroOrbitBackground } from '../ui/HeroOrbitBackground';
import { NearGrowLogo } from '../brand/NearGrowLogo';
import { LocalDropBusinessPurchase } from './LocalDropBusinessPurchase';
import './localDrop.css';

interface LocalDropPageProps {
  onNavigate: (path: string) => void;
  onBusinessModeChange?: (active: boolean) => void;
}

type InterestKind = 'partner' | 'business';

const serviceStages = [
  { title: 'Businesses share their offer', description: 'A local business shares a clear offer for nearby customers.', icon: Store },
  { title: 'Partners distribute locally', description: 'Participating delivery partners carry cards along agreed routes.', icon: Bike },
  { title: 'Interested people take the next step', description: 'People can follow the offer and contact the business directly.', icon: Smartphone },
];

const processSteps = [
  { title: 'Discuss your campaign.', description: 'Share your offer and campaign goals with our team.', icon: MessageCircle },
  { title: 'Confirm area and materials.', description: 'Finalize the distribution area and promotional card details.', icon: MapPin },
  { title: 'Hand over promotional cards.', description: 'We receive your printed Wildcard cards and get them ready for distribution.', icon: Layers3 },
  { title: 'Distribute and submit proof.', description: 'Participating delivery partners distribute the cards in the selected area and submit photo proof with location.', icon: Bike },
  { title: 'Review campaign activity.', description: 'Review distribution proof and key activity updates in one place.', icon: ListChecks },
];

const audiences = [
  {
    kind: 'business' as const,
    title: 'For local businesses.',
    image: '/images/localdrop/local-business-reference.webp',
    imageAlt: 'Local shop owner representing a neighbourhood business',
    points: ['Reach more local customers.', 'Get on-ground promotional visibility.', 'Receive distribution proof and campaign updates.'],
    cta: 'Promote my business',
    icon: Store,
  },
  {
    kind: 'partner' as const,
    title: 'For delivery partners.',
    image: '/images/localdrop/delivery-partner-reference.webp',
    imageAlt: 'Delivery partner wearing a helmet and green jacket',
    points: ['Participate in agreed local campaigns.', 'Distribute promotional cards locally.', 'Submit photo proof and captured location.'],
    cta: 'Become a delivery partner',
    icon: Bike,
  },
];

const serviceAreas = [
  { name: 'Janakpuri', image: '/images/localdrop/janakpuri-reference.webp' },
  { name: 'Uttam Nagar', image: '/images/localdrop/uttam-nagar-reference.webp' },
  { name: 'Tilak Nagar', image: '/images/localdrop/tilak-nagar-reference.webp' },
  { name: 'Nearby areas', image: '/images/localdrop/nearby-areas-reference.webp' },
];

const faqs = [
  {
    question: 'Is Wildcard a parcel delivery service?',
    answer: 'No. Wildcard Service is a local promotional-card program. Participating delivery partners may distribute agreed promotional cards alongside their usual routes.',
  },
  {
    question: 'How do I join as a partner?',
    answer: 'Share your interest and delivery area using the form. Our team will confirm campaign details and availability before any participation.',
  },
  {
    question: 'How are delivery proofs reviewed?',
    answer: 'Submitted photo proof and captured location are reviewed by the campaign team. You can follow the review status and history in the partner workspace.',
  },
];

function InterestForm({ kind, onNavigate }: { kind: InterestKind; onNavigate: (path: string) => void }) {
  const submissionId = useRef(crypto.randomUUID());
  const [status, setStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const fields = new FormData(form);
    if (fields.get('website')) {
      setStatus('success');
      return;
    }
    const name = String(fields.get('name') || '').trim();
    const email = String(fields.get('email') || '').trim().toLowerCase();
    const phone = String(fields.get('phone') || '').trim();
    const businessName = kind === 'business'
      ? String(fields.get('businessName') || '').trim()
      : 'Delivery Partner Interest';
    const area = String(fields.get('area') || '').trim();
    const details = String(fields.get('details') || '').trim();
    const message = `${kind === 'partner' ? 'Delivery partner' : 'Local business'} interest. Area: ${area}. Details: ${details || 'Please contact me to discuss NearGrow WildCard.'}`;
    const tracking = getLeadTracking(window.location.pathname, window.location.search);
    setErrorMessage('');
    setStatus('sending');
    try {
      const response = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submissionId: submissionId.current,
          name,
          email,
          phone,
          businessName,
          serviceInterest: kind === 'partner' ? 'localdrop-partner-interest' : 'localdrop-business-interest',
          message,
          preferredContactMethod: 'phone',
          consent: true,
          ...tracking,
        }),
      });
      const result = await response.json() as { success?: boolean; leadId?: string; message?: string };
      if (!response.ok) throw new Error(result.message || `Submission failed (${response.status}).`);
      if (result.success !== true || result.leadId !== submissionId.current) {
        throw new Error('The server did not confirm that your enquiry was saved. Please retry.');
      }
      setStatus('success');
    } catch (submissionError: unknown) {
      setErrorMessage(submissionError instanceof Error
        ? `${submissionError.message} Your details are still here; please retry.`
        : 'Submission failed. Your details are still here; please retry.');
      setStatus('error');
    }
  };

  if (status === 'success') {
    return <div className="localdrop-form-success" role="status"><CheckCircle2 aria-hidden="true" /> Thank you. Your interest has been received. Our team will contact you.</div>;
  }

  return (
    <form className="localdrop-form" onSubmit={submit}>
      <div className={`localdrop-form-grid${kind === 'business' ? ' localdrop-form-grid--business' : ''}`}>
        <label>Name<input name="name" autoComplete="name" required maxLength={100} /></label>
        {kind === 'business' && <label>Business name<input name="businessName" autoComplete="organization" required maxLength={100} /></label>}
        <label>Email<input name="email" type="email" autoComplete="email" required maxLength={120} /></label>
        <label>Phone<input name="phone" type="tel" autoComplete="tel" required minLength={7} maxLength={30} /></label>
        <label>Area
          <select name="area" required defaultValue="">
            <option value="" disabled>Select your area</option>
            {serviceAreas.map(({ name }) => <option value={name} key={name}>{name}</option>)}
          </select>
        </label>
      </div>
      <label>Message (optional)<textarea name="details" rows={3} maxLength={1700} placeholder="Tell us about your business or interest" /></label>
      <input name="website" tabIndex={-1} autoComplete="off" className="localdrop-trap" aria-hidden="true" />
      <label className="localdrop-consent"><input type="checkbox" required /> I agree to be contacted about the Wildcard Service by NearGrow Ads.</label>
      {status === 'error' && <p className="localdrop-form-error" role="alert">{errorMessage}</p>}
      <div className="localdrop-form-actions">
        <button className="localdrop-button localdrop-button-primary" type="submit" disabled={status === 'sending'}>
          {status === 'sending' ? 'Sending…' : 'Send interest'} <ArrowRight aria-hidden="true" size={18} />
        </button>
        <button type="button" className="localdrop-login-button" onClick={() => onNavigate('/partners/login')}>Partner Login <ArrowRight aria-hidden="true" size={16} /></button>
      </div>
    </form>
  );
}

export const LocalDropPage: React.FC<LocalDropPageProps> = ({ onNavigate, onBusinessModeChange }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [prefersReducedMotion] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [videoPlaying, setVideoPlaying] = useState(!prefersReducedMotion);
  const [interestKind, setInterestKind] = useState<InterestKind>(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('tab') === 'partner'
      ? 'partner'
      : 'business',
  );
  const [businessPurchaseOpen, setBusinessPurchaseOpen] = useState(false);

  useLayoutEffect(() => {
    onBusinessModeChange?.(interestKind === 'business');
  }, [interestKind, onBusinessModeChange]);

  useEffect(() => {
    if (window.location.hash !== '#partner-interest') return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById('partner-interest')?.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [prefersReducedMotion]);

  const replay = () => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = 0;
    void videoRef.current.play().then(() => setVideoPlaying(true)).catch(() => setVideoPlaying(false));
  };

  return (
    <div className="localdrop-page">
      <nav className="localdrop-breadcrumb" aria-label="Breadcrumb">
        <button type="button" onClick={() => onNavigate('/')} aria-label="Home">NearGrow Ads</button>
        <ChevronRight aria-hidden="true" size={14} />
        <span>Partners</span>
        <ChevronRight aria-hidden="true" size={14} />
        <span aria-current="page">Wildcard Service</span>
      </nav>

      <section className="localdrop-hero" aria-labelledby="localdrop-heading">
        <HeroOrbitBackground ambient />
        <div className="localdrop-hero-copy" data-mascot-obstacle>
          <span className="localdrop-eyebrow">WILDCARD SERVICE BY NEARGROW ADS</span>
          <h1 id="localdrop-heading">Everyday routes.<br /><span>New local connections.</span></h1>
          <p>Promotional cards help nearby businesses reach people through participating delivery partners.</p>
          <div className="localdrop-actions">
            <a className="localdrop-button localdrop-button-primary" href="#partner-interest" onClick={() => {
              setInterestKind('business');
              setBusinessPurchaseOpen(false);
            }}>Promote my business <ArrowRight aria-hidden="true" size={18} /></a>
            <a className="localdrop-button localdrop-button-outline" href="#partner-interest" onClick={() => {
              setInterestKind('partner');
              setBusinessPurchaseOpen(false);
            }}>Become a delivery partner</a>
          </div>
        </div>
        <div className="localdrop-video-wrap" data-mascot-obstacle>
          <video
            ref={videoRef}
            src="/media/localdrop/scooter-and-card.mp4"
            poster="/media/localdrop/scooter-poster.jpg"
            autoPlay={!prefersReducedMotion}
            muted
            playsInline
            controls
            preload="metadata"
            onPlay={() => setVideoPlaying(true)}
            onPause={() => setVideoPlaying(false)}
            onEnded={() => setVideoPlaying(false)}
            aria-label="Delivery partner arrives on a scooter and shows the NearGrow Ads promotional card"
          />
          <button type="button" className="localdrop-replay" onClick={replay} aria-label="Replay NearGrow WildCard video">
            {videoPlaying ? <RotateCcw aria-hidden="true" size={17} /> : <Play aria-hidden="true" size={17} />} Replay
          </button>
        </div>
      </section>

      <section className="localdrop-section localdrop-explainer" aria-labelledby="localdrop-explainer-heading">
        <div className="localdrop-container localdrop-explainer-grid">
          <div className="localdrop-section-intro">
            <h2 id="localdrop-explainer-heading">What is Wildcard Service?</h2>
            <p>A local promotional-card distribution service connecting businesses and delivery partners.</p>
          </div>
          <div className="localdrop-stage-flow">
            {serviceStages.map(({ title, description, icon: Icon }, index) => (
              <article className="localdrop-stage-card" key={title}>
                <span className="localdrop-stage-icon"><Icon aria-hidden="true" size={38} /></span>
                <div><h3>{title}</h3><p>{description}</p></div>
                {index < serviceStages.length - 1 && <ArrowRight className="localdrop-stage-arrow" aria-hidden="true" size={24} />}
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="localdrop-section localdrop-process" aria-labelledby="localdrop-process-heading">
        <div className="localdrop-container">
          <div className="localdrop-process-heading">
            <NearGrowLogo size="md" variant="light" />
            <span>WILDCARD SERVICE</span>
            <h2 id="localdrop-process-heading">How it works, step by step.</h2>
            <p>A simple process for local businesses and delivery partners.</p>
          </div>
          <div className="localdrop-process-grid">
            {processSteps.map(({ title, description, icon: Icon }, index) => (
              <article className="localdrop-process-card" key={title}>
                <span className="localdrop-process-icon"><Icon aria-hidden="true" size={34} /></span>
                <span className="localdrop-process-number">{index + 1}</span>
                <div><h3>{title}</h3><p>{description}</p></div>
              </article>
            ))}
          </div>
          <div className="localdrop-audience-grid">
            {audiences.map(({ kind, title, image, imageAlt, points, cta, icon: Icon }) => (
              <article className="localdrop-audience-card" key={kind}>
                <img src={image} alt={imageAlt} loading="lazy" />
                <div className="localdrop-audience-copy">
                  <Icon aria-hidden="true" className="localdrop-audience-icon" size={28} />
                  <h3>{title}</h3>
                  <ul>{points.map((point) => <li key={point}><Check aria-hidden="true" size={18} />{point}</li>)}</ul>
                </div>
                <a className="localdrop-button localdrop-button-primary localdrop-audience-cta" href="#partner-interest" onClick={() => {
                  setInterestKind(kind);
                  setBusinessPurchaseOpen(false);
                }}>{cta}<ArrowRight aria-hidden="true" size={18} /></a>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="localdrop-section localdrop-promo" aria-labelledby="localdrop-promo-heading">
        <div className="localdrop-container localdrop-promo-grid">
          <div className="localdrop-section-intro">
            <h2 id="localdrop-promo-heading">A small card.<br />A clear next step.</h2>
            <p>Get a simple promotional card that introduces your local offer and guides nearby customers to your business.</p>
          </div>
          <div className="localdrop-product-stage">
            <img src="/images/wildcard/partner-card.webp" alt="Approved NearGrow WildCard promotional card artwork" loading="lazy" />
            <span>Your local offer</span>
          </div>
          <div className="localdrop-card-points">
            <article><span><Tag aria-hidden="true" size={22} /></span><div><h3>Offer</h3><p>Share a clear reason to visit or get in touch.</p></div></article>
            <article><span><Building2 aria-hidden="true" size={22} /></span><div><h3>Business details</h3><p>Show nearby people who you are and where to find you.</p></div></article>
            <article><span><MousePointerClick aria-hidden="true" size={22} /></span><div><h3>Call to action</h3><p>Give interested customers a simple next step.</p></div></article>
          </div>
        </div>
      </section>

      <section className="localdrop-section localdrop-dashboard-preview" aria-labelledby="localdrop-dashboard-heading">
        <div className="localdrop-container localdrop-dashboard-layout">
          <div className="localdrop-section-intro">
            <h2 id="localdrop-dashboard-heading">Follow each stage in one place.</h2>
            <p>Track Wildcard Service progress from card submission to final review.</p>
          </div>
          <div className="localdrop-dashboard">
            <div className="localdrop-dashboard-top">
              <div><NearGrowLogo size="sm" variant="light" /><span></span><strong>Wildcard Service Dashboard</strong></div>
              <span className="localdrop-illustrative-label">Illustrative Preview</span>
            </div>
            <div className="localdrop-dashboard-statuses">
              <article><PackageCheck aria-hidden="true" /><span>Cards received</span></article>
              <article><ArrowRight aria-hidden="true" /><span>Submitted</span></article>
              <article><Clock3 aria-hidden="true" /><span>Under review</span></article>
              <article><CheckCircle2 aria-hidden="true" /><span>Approved</span></article>
            </div>
            <div className="localdrop-dashboard-details">
              <article className="localdrop-preview-photo">
                <img src="/images/wildcard/handover-clear-example.webp" alt="Illustrative storefront photo proof" loading="lazy" />
                <div><ClipboardCheck aria-hidden="true" /><span><strong>Photo proof</strong><small>Upload delivery proof for each drop.</small></span></div>
              </article>
              <article><MapPin aria-hidden="true" /><span><strong>Captured location</strong><small>See where promotional cards were distributed.</small></span></article>
              <article><FileCheck2 aria-hidden="true" /><span><strong>Review history</strong><small>See submission and review status for each campaign.</small></span></article>
            </div>
          </div>
        </div>
      </section>

      <section className="localdrop-section localdrop-neighbourhood" aria-labelledby="localdrop-neighbourhood-heading">
        <div className="localdrop-container localdrop-neighbourhood-layout">
          <div className="localdrop-section-intro">
            <h2 id="localdrop-neighbourhood-heading">Start with your neighbourhood.</h2>
            <p>Campaign availability is confirmed before participation. Areas shown are illustrative, not a guarantee of current coverage.</p>
          </div>
          <div className="localdrop-area-grid">
            {serviceAreas.map(({ name, image }) => (
              <article className="localdrop-area-card" key={name}>
                <img src={image} alt={`${name} neighbourhood, illustrative`} loading="lazy" />
                <span><MapPin aria-hidden="true" size={16} />{name}</span>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="partner-interest" className="localdrop-section localdrop-contact" aria-labelledby="localdrop-contact-heading">
        <div className="localdrop-container localdrop-contact-grid">
          <div className="localdrop-faq">
            <span className="localdrop-eyebrow">WILDCARD SERVICE · BY NEARGROW ADS</span>
            <h2 id="localdrop-contact-heading">Frequently asked questions</h2>
            <p>Quick answers about the Wildcard Service.</p>
            <div className="localdrop-faq-list">
              {faqs.map(({ question, answer }) => (
                <details key={question}>
                  <summary><CircleHelp aria-hidden="true" size={20} /><span>{question}</span><ChevronRight aria-hidden="true" size={18} /></summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
          <div className="localdrop-interest-panel" data-mascot-obstacle>
            <h2>Let's build your next local connection.</h2>
            <p>Share your interest and our team will get in touch with the next steps.</p>
            <div className="localdrop-form-tabs" role="group" aria-label="Choose your interest type">
              <button type="button" aria-pressed={interestKind === 'business'} onClick={() => {
                setInterestKind('business');
                setBusinessPurchaseOpen(false);
              }}><Store aria-hidden="true" size={18} />Local business</button>
              <button type="button" aria-pressed={interestKind === 'partner'} onClick={() => {
                setInterestKind('partner');
                setBusinessPurchaseOpen(false);
              }}><Bike aria-hidden="true" size={19} />Delivery partner</button>
            </div>
            <h3>{interestKind === 'business' ? 'Promote your business locally.' : 'Become a delivery partner.'}</h3>
            {businessPurchaseOpen && interestKind === 'business' ? (
              <div className="localdrop-purchase-flow">
                <button type="button" className="localdrop-purchase-back" onClick={() => setBusinessPurchaseOpen(false)}><ArrowLeft aria-hidden="true" size={16} />Back to interest form</button>
                <LocalDropBusinessPurchase />
              </div>
            ) : (
              <InterestForm key={interestKind} kind={interestKind} onNavigate={onNavigate} />
            )}
            {interestKind === 'business' && !businessPurchaseOpen && (
              <button type="button" className="localdrop-purchase-link" onClick={() => setBusinessPurchaseOpen(true)}>Ready to order cards? View card options</button>
            )}
            {businessPurchaseOpen && (
              <button type="button" className="localdrop-login-button localdrop-login-button--purchase" onClick={() => onNavigate('/partners/login')}>Partner Login <ArrowRight aria-hidden="true" size={16} /></button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
