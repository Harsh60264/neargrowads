import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  CircleCheck,
  Globe2,
  MapPin,
  Pause,
  Play,
  Maximize,
  Star,
  Search,
  Code2,
  Megaphone,
  ShieldCheck,
  Workflow,
  MonitorCog,
  ChartNoAxesCombined,
  MapPinned,
  Video,
  Image,
  IdCard,
  PanelsTopLeft,
  ReceiptText,
  Calculator,
  QrCode,
  Gift,
  Scan,
  Film,
  PiggyBank,
  Percent,
  Wallet,
  ChartColumn,
  AlarmClock,
  Scale,
  Coins,
  NotepadText,
  BadgeIndianRupee,
  Store,
} from "lucide-react";
import { catalog } from "./catalog";
import { getToolPathById } from "../../data/toolSeo";
import "./discovery.css";

type ServiceEntry = { slug: string; title: string; categoryId?: string };
type ServiceCategory = { slug: string; title: string };
type ToolEntry = readonly string[];
type Data = {
  services?: readonly ServiceEntry[];
  categories?: readonly ServiceCategory[];
  tools?: readonly ToolEntry[];
  reel?: string;
};
type IntroProps = Data & {
  before?: string;
  description?: string;
  primary?: string;
  primaryLabel?: string;
  secondaryLabel?: string;
  exploreHref?: string;
  proof?: ReactNode;
  brand?: ReactNode;
  eyebrow?: ReactNode;
  onConsult?: () => void;
  onExplore?: () => void;
  videoPoster?: string;
  videoPosterAlt?: string;
  videoStyle?: CSSProperties;
  onVideoError?: (video: HTMLVideoElement) => void;
};
const toolsIcons = [
  Image,
  Video,
  IdCard,
  PanelsTopLeft,
  ReceiptText,
  Calculator,
  QrCode,
  Gift,
  Scan,
  Film,
  PiggyBank,
  Percent,
  Wallet,
  ChartColumn,
  AlarmClock,
  Scale,
  Coins,
  NotepadText,
  BadgeIndianRupee,
  Store,
];
const icons = [
  Megaphone,
  Code2,
  Workflow,
  ShieldCheck,
  MonitorCog,
  ChartNoAxesCombined,
  MapPinned,
];
function Reel({
  src,
  poster,
  posterAlt,
  style,
  onError,
}: {
  src: string;
  poster: string;
  posterAlt: string;
  style?: CSSProperties;
  onError?: (video: HTMLVideoElement) => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(true);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v || !src) return;
    setFailed(false);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let manuallyPaused = false;
    let systemPaused = false;
    let autoplayReady = false;
    let idleCallbackId: number | undefined;
    let autoplayDelayTimeoutId: number | undefined;
    function visibility() {
      if (!v) return;
      systemPaused = document.hidden || motion.matches;
      if (systemPaused || manuallyPaused || !autoplayReady) v.pause();
      else void v.play().catch(() => setPaused(true));
    }
    const startAutoplayWhenIdle = () => {
      const startAutoplay = () => {
        autoplayReady = true;
        visibility();
      };
      autoplayDelayTimeoutId = window.setTimeout(() => {
        if ("requestIdleCallback" in window) {
          idleCallbackId = window.requestIdleCallback(startAutoplay, { timeout: 1500 });
        } else {
          startAutoplay();
        }
      }, 8000);
    };
    const remember = () => {
      if (!systemPaused && !document.hidden) manuallyPaused = true;
    };
    const reset = () => {
      manuallyPaused = false;
    };
    v.muted = true;
    v.addEventListener("pause", remember);
    v.addEventListener("play", reset);
    document.addEventListener("visibilitychange", visibility);
    motion.addEventListener("change", visibility);
    visibility();
    if (document.readyState === "complete") startAutoplayWhenIdle();
    else window.addEventListener("load", startAutoplayWhenIdle, { once: true });
    return () => {
      window.removeEventListener("load", startAutoplayWhenIdle);
      if (idleCallbackId !== undefined) window.cancelIdleCallback(idleCallbackId);
      if (autoplayDelayTimeoutId !== undefined) window.clearTimeout(autoplayDelayTimeoutId);
      document.removeEventListener("visibilitychange", visibility);
      motion.removeEventListener("change", visibility);
      v.removeEventListener("pause", remember);
      v.removeEventListener("play", reset);
    };
  }, [src]);
  return (
    <div className="nda-cinema">
      <div className="nda-orbit" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <div className="nda-film">
        {!failed && src ? (
          <video
            aria-label="NearGrow Ads brand film. Be seen, be found, be chosen."
            muted
            playsInline
            loop
            poster={poster}
            style={style}
            preload="none"
            ref={ref}
            src={src}
            onPlay={() => setPaused(false)}
            onPause={() => setPaused(true)}
            onError={(event) => {
              setFailed(true);
              onError?.(event.currentTarget);
            }}
          />
        ) : (
          <img
            alt={posterAlt}
            src={poster}
            style={style}
          />
        )}
        {!failed && src && (
          <div className="nda-controls">
            <button
              type="button"
              aria-label={paused ? "Play video" : "Pause video"}
              onClick={() => {
                let v = ref.current;
                if (v)
                  v.paused
                    ? void v.play().catch(() => setFailed(true))
                    : v.pause();
              }}
            >
              {paused ? (
                <Play size={14} fill="currentColor" />
              ) : (
                <Pause size={14} fill="currentColor" />
              )}
            </button>
            <button
              type="button"
              aria-label="View full screen"
              onClick={() => {
                const v = ref.current as
                  | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
                  | null;
                if (!v) return;
                if (v.requestFullscreen)
                  void v
                    .requestFullscreen()
                    .catch(() => v.webkitEnterFullscreen?.());
                else v.webkitEnterFullscreen?.();
              }}
            >
              <Maximize size={15} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
const action = <ArrowRight size={17} aria-hidden="true" />;
function Tabs({ services = catalog.services, tools = catalog.tools }: Data) {
  return (
    <div className="nda-links">
      {[
        ["All Services", services.length + " services", "#home-directory"],
        ["Business Tools", tools.length + " free tools", "#home-tools"],
        ["Wildcard Service", "Local advertising", "#home-wildcard"],
      ].map(([title, sub, href], i) => (
        <a key={title} className={"nda-tile nda-t" + i} href={href}>
          <div className="nda-art" aria-hidden="true">
            {i === 0 ? (
              <svg viewBox="0 0 110 90">
                <defs>
                  <linearGradient id="nda-g" x2="1" y2="1">
                    <stop stopColor="#87d66e" />
                    <stop offset="1" stopColor="#117750" />
                  </linearGradient>
                </defs>
                {[0, 1, 2].map((n) => (
                  <g
                    key={n}
                    transform={
                      "translate(" + (16 + n * 25) + " " + (47 - n * 14) + ")"
                    }
                  >
                    <path
                      d={"M0 0l13 -6 17 5v" + (25 + n * 10) + "l-13 6-17-5z"}
                      fill="#0e6845"
                    />
                    <path
                      d={"M0 0l17 5v" + (25 + n * 10) + "l-17 -5z"}
                      fill="url(#nda-g)"
                    />
                    <path d="M0 0l13 -6 17 5-13 6Z" fill="#b6e698" />
                  </g>
                ))}
                <path
                  d="M7 37Q37 32 62 6M50 6H63L62 19"
                  fill="none"
                  stroke="#ee9a20"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : i === 1 ? (
              <div className="nda-tool-icons">
                <i>
                  <Image />
                </i>
                <i>
                  <Video />
                </i>
                <i>
                  <QrCode />
                </i>
              </div>
            ) : (
              <img
                width="140"
                height="126"
                src="/home-discovery/wildcard-partner-stage.webp"
                alt=""
              />
            )}
          </div>
          <div>
            <strong>{title}</strong>
            <small>{sub}</small>
          </div>
          <ArrowUpRight size={19} />
        </a>
      ))}
    </div>
  );
}
export function HomeIntro({
  reel = catalog.reel,
  services,
  tools,
  before = "Grow Your Business With",
  brand,
  description = "From New Delhi, India, NearGrow Ads helps businesses worldwide with SEO, paid ads, websites, apps, AI automation and cybersecurity.",
  primary = "/get-started",
  primaryLabel = "Get a Free Consultation",
  secondaryLabel = "Explore Services",
  exploreHref = "#home-directory",
  onConsult,
  onExplore,
  videoPoster = "/home-discovery/poster.webp",
  videoPosterAlt = "Be seen. Be found. Be chosen.",
  videoStyle,
  onVideoError,
  eyebrow,
  proof,
}: IntroProps) {
  return (
    <section className="nda nda-top">
      <div className="nda-inner">
        <div className="nda-focus">
          <div className="nda-copy" data-mascot-obstacle=""><span className="nda-clearance" data-mascot-obstacle="" />
            <div className="nda-tag">
              <Globe2 size={16} />
              {eyebrow ?? (
                <>
                  India-based <span>·</span> Built for global growth
                </>
              )}
            </div>
            <h1>
              {before}{" "}
              <span className="nda-brand">
                {brand ?? (
                  <>
                    Near<span>Grow</span> <b>Ads</b>
                  </>
                )}
                <svg aria-hidden="true" viewBox="0 0 48 48">
                  <path
                    d="M6 23L14 3M19 30L38 14M24 44L45 40"
                    stroke="#f2a023"
                    strokeWidth="5.5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>
            <div className="nda-offer">
              Digital Marketing <i /> Software Development <i /> AI &amp; IT
            </div>
            <p>{description}</p>
            <div className="nda-actions">
              <a
                href={primary}
                data-analytics-event="consultation_click"
                onClick={(e) => {
                  if (
                    onConsult &&
                    !e.ctrlKey &&
                    !e.metaKey &&
                    !e.shiftKey &&
                    !e.altKey
                  ) {
                    e.preventDefault();
                    onConsult();
                  }
                }}
              >
                {primaryLabel} {action}
              </a>
                <a
                  href={exploreHref}
                  onClick={(event) => {
                    if (onExplore && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
                      event.preventDefault();
                      onExplore();
                    }
                  }}
                >
                  {secondaryLabel} <ChevronDown size={16} />
              </a>
            </div>
            <div className="nda-proof">
              {proof ?? (
                <>
                  <span>
                    <MapPin size={15} />
                    Trusted by 50+ businesses
                  </span>
                  <span>
                    <Star size={15} fill="#f5a623" stroke="#e59100" />
                    4.9/5 Average Client Rating
                  </span>
                </>
              )}
            </div>
          </div>
          <Reel
            src={reel}
            poster={videoPoster}
            posterAlt={videoPosterAlt}
            style={videoStyle}
            onError={onVideoError}
          />
        </div>
        <Tabs services={services} tools={tools} />
        <div className="nda-facts">
          {[
            "No artificial guarantees",
            "Direct ad spend transparency",
            "Remote-ready across time zones",
          ].map((s) => (
            <span key={s}>
              <CircleCheck size={15} />
              {s}
            </span>
          ))}
          <a href="#home-case-studies">Explore case studies {action}</a>
        </div>
      </div>
    </section>
  );
}
export function HomeDirectory({
  services = catalog.services,
  categories = catalog.categories,
  tools = catalog.tools,
}: Data) {
  const [expanded, expand] = useState(false);
  const [value, search] = useState("");
  const term = value.trim().toLowerCase();
  const [selected, set] = useState<string | null>(categories[0]?.slug ?? null);
  const groupedServices = categories
    .map((c, i) => ({
      ...c,
      Icon: icons[i] ?? Globe2,
      rows: services.filter(
        (s) =>
          s.categoryId === c.slug &&
          (s.title + " " + s.slug + " " + c.title).toLowerCase().includes(term),
      ),
    }));
  const uncategorizedServices = services.filter(
    (service) => !categories.some((category) => category.slug === service.categoryId),
  );
  if (uncategorizedServices.length) {
    groupedServices.push({
      slug: "other-published-services",
      title: "Other services",
      Icon: Globe2,
      rows: uncategorizedServices.filter(
        (service) => (service.title + " " + service.slug).toLowerCase().includes(term),
      ),
    });
  }
  const results = groupedServices
    .filter((group) => !term || group.rows.length > 0 || group.title.toLowerCase().includes(term));
  return (
    <div className="nda nda-middle">
      <section id="home-directory">
        <div className="nda-inner">
          <div className="nda-head">
            <div>
              <small>Our capabilities</small>
              <h2>
                Explore all <span>{services.length} services</span>
              </h2>
              <p>
                From local visibility to international campaigns and custom
                software.
              </p>
            </div>
            <label>
              <Search size={18} />
              <input
                type="search"
                placeholder="Search services"
                aria-label="Search services"
                value={value}
                onChange={(e) => search(e.target.value)}
              />
            </label>
          </div>
          <div className="nda-panels">
            {results.map(({ title, slug, Icon, rows }) => {
              let open = !!term || selected === slug;
              return (
                <section className="nda-panel" key={slug}>
                  <h3>
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-controls={"nda-" + slug}
                      onClick={() => {
                        if (term) {
                          search("");
                          set(null);
                        } else set(open ? null : slug);
                      }}
                    >
                      <i>
                        <Icon size={21} />
                      </i>
                      {title}
                      <small>{rows.length}</small>
                      <ChevronDown size={18} />
                    </button>
                  </h3>
                  <div id={"nda-" + slug} className="nda-grid" hidden={!open}>
                    {rows.length ? rows.map((row) => (
                      <a key={row.slug} href={"/services/" + row.slug}>
                        {row.title}
                        <ArrowUpRight size={15} />
                      </a>
                    )) : <p className="nda-empty">No published services in this category yet.</p>}
                  </div>
                </section>
              );
            })}
            {!results.length && (
              <p role="status">
                No services found.{" "}
                <button type="button" onClick={() => search("")}>
                  Show all services
                </button>
              </p>
            )}
          </div>
          <a className="nda-more" href="/services">
            View service details {action}
          </a>
        </div>
      </section>
      <section id="home-tools">
        <div className="nda-inner">
          <div className="nda-head">
            <div>
              <small>NearGrow Ads Tools</small>
              <h2>
                {tools.length} free tools <span>for your business</span>
              </h2>
              <p>
                Design a poster, edit a reel, prepare a quote or plan your ad
                budget.
              </p>
            </div>
            <a href="/tools" className="nda-more">
              Open Tools {action}
            </a>
          </div>
          <div
            className="nda-toolbox"
            data-expanded={expanded}
            id="nda-tools-list"
          >
            {tools.map(([slug, title], i) => {
              if (!slug || !title) throw new Error("An installed tool is missing its public label or identifier.");
              const Icon = toolsIcons[i] ?? Calculator;
              const href = getToolPathById(slug);
              if (!href) throw new Error(`Missing public route for installed tool "${slug}".`);
              return (
                <a key={slug} href={href}>
                  <i>
                    <Icon size={20} />
                  </i>
                  {title}
                  <ArrowUpRight size={14} />
                </a>
              );
            })}
          </div>
          {tools.length > 6 && (
            <button
              className="nda-show"
              type="button"
              aria-expanded={expanded}
              aria-controls="nda-tools-list"
              onClick={() => expand(!expanded)}
            >
              {expanded
                ? "Show fewer tools"
                : "Show all " + tools.length + " tools"}{" "}
              <ChevronDown size={16} />
            </button>
          )}
        </div>
      </section>
      <section id="home-wildcard">
        <div className="nda-inner">
          <div className="nda-wild">
            <div>
              <small>Wildcard Service</small>
              <h2>
                Reach people in your <span>neighbourhood.</span>
              </h2>
              <p>
                Put your offer in the hands of nearby customers. With Wildcard,
                local delivery partners share your printed advertising cards
                along their routes in supported areas.
              </p>
              <div className="nda-actions">
                <a href="/partners/localdrop">Explore Wildcard {action}</a>
                <a href="/partners/login">
                  Partner Login <ArrowUpRight size={16} />
                </a>
              </div>
            </div>
            <img
              src="/home-discovery/wildcard-tabletop-reference.webp"
              alt="NearGrow Ads Wildcard Service advertising card"
              loading="lazy"
              width="700"
              height="500"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
