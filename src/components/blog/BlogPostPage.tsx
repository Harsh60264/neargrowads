import { useEffect, useMemo, useRef, useState } from 'react';
import { resolveBlogImage, type BlogPost } from '../../data/blogData';
import type { PublicImageTheme } from '../../data/themeImages';
import { ArrowLeft, ArrowRight, ArrowUpRight, Calendar, Check, ChevronDown, ChevronRight, Clock, Copy, ListTree, MessageCircle, Share2, Sparkles, User, Zap } from 'lucide-react';
import { blogImageMarker, renderBlogInlineImage, sanitizeBlogHtml } from '../../utils/blogRichText';
import { BLOG_FEATURED_IMAGE_CLASS_NAME } from './blogImagePresentation';
import { HeroOrbitBackground } from '../ui/HeroOrbitBackground';
import { getBlogImageAdjustmentStyle, normalizeBlogImageAdjustment } from '../../data/blogImageAdjustments';
import { SERVICES } from '../../data/servicesData';
import { getBlogViewEventId } from '../../data/blogAnalytics';
import { displayBlogSectionHeading, resolveRelatedServiceSlug, selectRelatedBlogPosts } from './blogPostPresentation';
import './blogPostPage.css';

interface BlogPostPageProps {
  post: BlogPost;
  onNavigate: (path: string) => void;
  theme: PublicImageTheme;
  relatedPosts?: readonly BlogPost[];
  previewEditing?: {
    onPosition: (sectionIndex: number, destination: 'before-heading' | 'after-heading' | 'section-end' | `paragraph-start:${number}` | `paragraph-end:${number}`) => void;
    onSelectImage: (imageId: string) => void;
  };
}

const headingId = (heading: string, index: number) =>
  `article-section-${index}-${heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

const getPageOrigin = () => typeof window === 'undefined' ? 'https://www.neargrowads.com' : window.location.origin;

function sameImageSource(left: string, right: string): boolean {
  if (left === right) return true;
  try {
    const origin = getPageOrigin();
    const leftUrl = new URL(left, origin);
    const rightUrl = new URL(right, origin);
    return leftUrl.origin === rightUrl.origin && leftUrl.pathname === rightUrl.pathname;
  } catch {
    return false;
  }
}

const inlinePattern = /(\*\*.+?\*\*|~~.+?~~|\+\+.+?\+\+|`[^`]+`|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g;

function FormattedText({ text }: { text: string }) {
  return text.split(inlinePattern).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('~~') && part.endsWith('~~')) return <del key={index}>{part.slice(2, -2)}</del>;
    if (part.startsWith('++') && part.endsWith('++')) return <u key={index}>{part.slice(2, -2)}</u>;
    if (part.startsWith('*') && part.endsWith('*')) return <em key={index}>{part.slice(1, -1)}</em>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index} className="rounded bg-black/20 px-1.5 py-0.5 font-mono text-[0.9em] text-[#A8EBD6]">{part.slice(1, -1)}</code>;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      try {
        const origin = getPageOrigin();
        const url = new URL(link[2], origin);
        if (['https:', 'http:', 'mailto:'].includes(url.protocol)) return <a key={index} href={link[2]} target={url.origin === origin ? undefined : '_blank'} rel="noreferrer" className="text-[#8FE1A0] underline underline-offset-4">{link[1]}</a>;
      } catch { /* Invalid URLs remain plain text. */ }
    }
    return <span key={index}>{part}</span>;
  });
}

function FormattedParagraph({ text }: { text: string }) {
  const alignment = text.match(/^:::align-(left|center|right)\n([\s\S]*?)\n:::$/);
  const content = alignment ? alignment[2] : text;
  const align = (alignment?.[1] || 'left') as 'left' | 'center' | 'right';
  const lines = content.split('\n');
  const heading = lines.length === 1 ? lines[0].match(/^(#{2,4})\s+(.+)$/) : null;
  if (heading) {
    const className = 'font-bold leading-tight tracking-tight text-white';
    if (heading[1].length === 2) return <h2 className={`${className} text-2xl sm:text-3xl`}><FormattedText text={heading[2]} /></h2>;
    if (heading[1].length === 3) return <h3 className={`${className} text-xl sm:text-2xl`}><FormattedText text={heading[2]} /></h3>;
    return <h4 className={`${className} text-lg sm:text-xl`}><FormattedText text={heading[2]} /></h4>;
  }
  const tableSeparator = lines[1]?.replaceAll('|', '').trim();
  if (lines.length >= 2 && lines[0].includes('|') && tableSeparator && /^:?-{3,}:?$/.test(tableSeparator)) {
    const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
    return (
      <div className="blog-rich-table overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="bg-white/[0.06]"><tr>{cells(lines[0]).map((cell, index) => <th key={index} className="border-b border-white/10 px-3 py-2 font-semibold text-white"><FormattedText text={cell} /></th>)}</tr></thead>
          <tbody>{lines.slice(2).filter((line) => line.includes('|')).map((line, rowIndex) => <tr key={rowIndex}>{cells(line).map((cell, cellIndex) => <td key={cellIndex} className="border-b border-white/[0.06] px-3 py-2 text-white/65"><FormattedText text={cell} /></td>)}</tr>)}</tbody>
        </table>
      </div>
    );
  }
  if (lines.every((line) => /^>\s?/.test(line))) return <blockquote className="border-l-2 border-[#67D8B7] pl-4 text-[#C4E9DB]">{lines.map((line, index) => <span key={index}>{index > 0 && <br />}{line.replace(/^>\s?/, '')}</span>)}</blockquote>;
  const listMarker = lines[0]?.match(/^(\s*)([-*]|\d+\.)\s+/)?.[2];
  if (listMarker && lines.every((line) => /^(\s*)([-*]|\d+\.)\s+/.test(line))) {
    const items = lines.map((line) => line.replace(/^(\s*)([-*]|\d+\.)\s+/, ''));
    const ItemList = /^\d/.test(listMarker) ? 'ol' : 'ul';
    return <ItemList className={`space-y-2 pl-6 text-[15px] leading-8 text-white/65 ${ItemList === 'ol' ? 'list-decimal' : 'list-disc'}`} style={{ textAlign: align }}>{items.map((item, index) => <li key={index}><FormattedText text={item} /></li>)}</ItemList>;
  }
  return <p className="text-[15px] leading-8 text-white/65 sm:text-base sm:leading-8" style={{ textAlign: align }}>{lines.map((line, index) => <span key={index}>{index > 0 && <br />}<FormattedText text={line} /></span>)}</p>;
}

function ContentParagraph({ text, images, theme }: { text: string; images: NonNullable<BlogPost['inlineImages']>; theme: PublicImageTheme }) {
  const codeBlock = text.match(/^```([a-zA-Z0-9+#.-]*)\s*\n([\s\S]*?)\n```$/);
  if (codeBlock) {
    return (
      <div className="blog-code-block overflow-hidden rounded-2xl border border-white/10 bg-[#060B12]">
        {codeBlock[1] && <div className="blog-code-language border-b border-white/[0.07] px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8FE1A0]">{codeBlock[1]}</div>}
        <pre className="overflow-x-auto p-4 text-xs leading-6 text-[#D2E4DE] sm:p-5 sm:text-sm"><code>{codeBlock[2]}</code></pre>
      </div>
    );
  }
  if (/<(?:a|b|blockquote|br|code|div|em|figure|figcaption|h[2-4]|i|img|li|ol|p|pre|s|span|strike|strong|table|u|ul)\b/i.test(text)) {
    return <div className="blog-rich-content space-y-3 text-[15px] leading-8 text-white/65 sm:text-base sm:leading-8 [&_a]:text-[#8FE1A0] [&_blockquote]:border-l-2 [&_blockquote]:border-[#67D8B7] [&_blockquote]:pl-4 [&_figcaption]:px-2 [&_figcaption]:pt-2 [&_figcaption]:text-center [&_figcaption]:text-xs [&_figcaption]:leading-5 [&_figcaption]:text-white/55 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-white [&_h3]:text-xl [&_h3]:font-bold [&_h3]:text-white [&_h4]:text-lg [&_h4]:font-bold [&_h4]:text-white [&_li]:ml-6 [&_ol]:list-decimal [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-white/10 [&_td]:p-2 [&_th]:border [&_th]:border-white/10 [&_th]:p-2 [&_th]:font-bold [&_th]:text-white [&_ul]:list-disc" dangerouslySetInnerHTML={{ __html: sanitizeBlogHtml(text, images, theme) }} />;
  }
  return <FormattedParagraph text={text} />;
}

export const BlogPostPage = ({ post, onNavigate, theme, relatedPosts = [], previewEditing }: BlogPostPageProps) => {
  const [copied, setCopied] = useState(false);
  const [featuredImageFailed, setFeaturedImageFailed] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState('');
  const [tableOfContentsOpen, setTableOfContentsOpen] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const progressRef = useRef<HTMLDivElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);
  const featuredImage = resolveBlogImage(post.featuredImage, post.featuredImageAltText ?? '', post.featuredImageVariants, theme).image;
  const featuredImageAdjustment = normalizeBlogImageAdjustment(featuredImage, 'cover');
  const hasFeaturedImage = Boolean(featuredImage.url && !featuredImageFailed);
  const sections = useMemo(
    () => post.contentSections.map((section, index) => ({ ...section, id: headingId(section.heading, index), contentId: section.id })),
    [post.contentSections],
  );
  const inlineImages = (post.inlineImages || []).filter((image) => {
    if (previewEditing || !hasFeaturedImage) return true;
    const resolvedImage = resolveBlogImage(image.url, image.altText, image.imageVariants, theme).image;
    return !sameImageSource(resolvedImage.url, featuredImage.url);
  });
  const featuredImageStyle = getBlogImageAdjustmentStyle(featuredImageAdjustment);
  const publicFeaturedImageStyle = previewEditing
    ? featuredImageStyle
    : { ...featuredImageStyle, objectFit: 'contain' as const, transform: 'none' };
  const recommendedPosts = useMemo(() => selectRelatedBlogPosts(post, relatedPosts), [post, relatedPosts]);
  const faqItems = post.faqs?.filter((faq) => faq.question.trim() && faq.answer.trim()) || [];
  const placedImage = (sectionId: string | undefined, placement: 'before-heading' | 'after-heading' | 'section-end') =>
    inlineImages.filter((image) => image.sectionId === sectionId && image.placement === placement);
  const renderPlacedImages = (images: typeof inlineImages) => images.map((image, index) => image.id
    ? <div key={image.id} style={{ margin: 0 }} dangerouslySetInnerHTML={{ __html: sanitizeBlogHtml(blogImageMarker(image.id), inlineImages, theme) }} />
    : <div key={`${image.url}-${index}`} style={{ margin: 0 }} dangerouslySetInnerHTML={{ __html: renderBlogInlineImage(image, theme, inlineImages.indexOf(image)) }} />);

  useEffect(() => {
    setFeaturedImageFailed(false);
  }, [featuredImage.url]);

  useEffect(() => {
    let frame = 0;
    const updateProgress = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const scrollable = document.documentElement.scrollHeight - window.innerHeight;
        const progress = scrollable > 0 ? Math.min(100, Math.max(0, (window.scrollY / scrollable) * 100)) : 0;
        progressRef.current?.setAttribute('aria-valuenow', String(Math.round(progress)));
        progressFillRef.current?.style.setProperty('transform', `scaleX(${progress / 100})`);
      });
    };
    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', updateProgress);
      window.removeEventListener('resize', updateProgress);
    };
  }, [post.slug]);

  useEffect(() => {
    if (previewEditing) return;
    const root = document.documentElement;
    const previousScrollBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    return () => {
      root.style.scrollBehavior = previousScrollBehavior;
    };
  }, [previewEditing]);

  useEffect(() => {
    const articleId = post.id;
    if (!articleId || post.status !== 'published' || previewEditing ||
      window.location.pathname.startsWith('/admin') ||
      new URLSearchParams(window.location.search).get('ng-cms-preview') === '1') return;

    let active = true;
    const recordView = () => {
      if (!active || document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', recordView);
      try {
        const eventId = getBlogViewEventId(articleId, window.sessionStorage);
        void fetch('/api/blog-views', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ articleId, eventId }),
          keepalive: true,
        }).then((response) => {
          if (!response.ok && response.status !== 429) {
            throw new Error(`Blog view tracking returned ${response.status}.`);
          }
        }).catch((error: unknown) => {
          console.warn('[NearGrow Ads] Blog view tracking could not be recorded.', error);
        });
      } catch (error) {
        console.warn('[NearGrow Ads] Blog view tracking could not be initialized.', error);
      }
    };
    document.addEventListener('visibilitychange', recordView);
    recordView();
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', recordView);
    };
  }, [post.id, post.status, previewEditing]);

  useEffect(() => {
    if (previewEditing) return;
    const originalTitle = document.title;
    document.title = post.metaTitle || post.title;
    const canonicalOrigin = import.meta.env.VITE_SITE_URL || window.location.origin;
    const canonicalUrl = new URL(window.location.pathname, `${canonicalOrigin.replace(/\/+$/, '')}/`).href;
    const metaValues = [
      ['name', 'description', post.metaDescription || post.excerpt],
      ['property', 'og:type', 'article'],
      ['property', 'og:url', canonicalUrl],
      ['property', 'og:title', post.socialTitle || post.metaTitle || post.title],
      ['property', 'og:description', post.metaDescription || post.excerpt],
      ['property', 'og:image', resolveBlogImage(post.socialImage, '', post.socialImageVariants, theme).image.url || resolveBlogImage(post.featuredImage, post.featuredImageAltText ?? '', post.featuredImageVariants, theme).image.url],
      ['name', 'twitter:card', 'summary_large_image'],
      ['name', 'twitter:title', post.socialTitle || post.metaTitle || post.title],
      ['name', 'twitter:description', post.metaDescription || post.excerpt],
      ['name', 'twitter:image', resolveBlogImage(post.socialImage, '', post.socialImageVariants, theme).image.url || resolveBlogImage(post.featuredImage, post.featuredImageAltText ?? '', post.featuredImageVariants, theme).image.url],
    ] as const;
    const previousMeta = metaValues.map(([attribute, name, content]) => {
      const selector = `meta[${attribute}="${name}"]`;
      let element = document.head.querySelector<HTMLMetaElement>(selector);
      const created = !element;
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attribute, name);
        document.head.append(element);
      }
      const previousContent = element.getAttribute('content');
      element.setAttribute('content', content);
      return { element, created, previousContent };
    });
    const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const previousCanonical = canonical?.href;
    canonical?.setAttribute('href', canonicalUrl);

    return () => {
      document.title = originalTitle;
      previousMeta.forEach(({ element, created, previousContent }) => {
        if (created) element.remove();
        else if (previousContent === null) element.removeAttribute('content');
        else element.setAttribute('content', previousContent);
      });
      if (canonical && previousCanonical) canonical.href = previousCanonical;
    };
  }, [post.excerpt, post.featuredImage, post.featuredImageAltText, post.featuredImageVariants, post.metaDescription, post.metaTitle, post.socialImage, post.socialImageVariants, post.socialTitle, post.title, theme, previewEditing]);

  useEffect(() => {
    setActiveSectionId(sections[0]?.id || '');
    if (!sections.length || !('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver((entries) => {
      const visibleEntries = entries
        .filter((entry) => entry.isIntersecting)
        .sort((left, right) => left.boundingClientRect.top - right.boundingClientRect.top);
      if (visibleEntries[0]) setActiveSectionId(visibleEntries[0].target.id);
    }, { rootMargin: '-96px 0px -65% 0px', threshold: [0, 1] });

    sections.forEach((section) => {
      const element = document.getElementById(section.id);
      if (element) observer.observe(element);
    });
    return () => observer.disconnect();
  }, [sections]);

  const shareArticle = async () => {
    const canonicalOrigin = import.meta.env.VITE_SITE_URL || window.location.origin;
    const url = new URL(window.location.pathname, `${canonicalOrigin.replace(/\/+$/, '')}/`).href;
    try {
      if (navigator.share) {
        await navigator.share({ title: post.title, text: post.excerpt, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setCopied(false);
    }
  };

  const initials = post.author.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'NG';
  const serviceValue = resolveRelatedServiceSlug(post);
  let relatedServiceUrl = `/services/${encodeURIComponent(serviceValue)}`;
  let relatedServiceExternal = false;
  try {
    const origin = getPageOrigin();
    const parsed = new URL(serviceValue, origin);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      if (parsed.origin === origin && serviceValue.startsWith('/')) relatedServiceUrl = `${parsed.pathname}${parsed.search}${parsed.hash}`;
      else if (/^https?:\/\//i.test(serviceValue)) {
        relatedServiceUrl = parsed.href;
        relatedServiceExternal = true;
      }
    }
  } catch {
    relatedServiceUrl = `/services/${encodeURIComponent(serviceValue)}`;
  }
  if (serviceValue.startsWith('/') && !relatedServiceExternal) {
    try {
      const origin = getPageOrigin();
      const parsed = new URL(serviceValue, origin);
      relatedServiceUrl = parsed.origin === origin ? `${parsed.pathname}${parsed.search}${parsed.hash}` : '/services';
    } catch {
      relatedServiceUrl = '/services';
    }
  }
  const serviceRouteSlug = relatedServiceUrl.match(/^\/services\/([a-z0-9-]+)\/?$/i)?.[1] || serviceValue;
  const relatedService = SERVICES.find((service) => service.slug === serviceRouteSlug);
  const hasRelatedService = relatedServiceExternal || Boolean(relatedService);
  const ctaUrl = hasRelatedService ? relatedServiceUrl : '/get-started';
  const ctaLabel = hasRelatedService ? 'Explore service' : 'Request a consultation';
  const visibleRelatedPosts = recommendedPosts.slice(0, relatedService ? 2 : 3);

  return (
    <div className="blog-post-page min-h-screen overflow-x-clip bg-[#080E16] text-white" data-public-theme={theme}>
      <div ref={progressRef} role="progressbar" aria-label="Article reading progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} className="fixed inset-x-0 top-0 z-[60] h-1 bg-white/5">
        <div ref={progressFillRef} className="h-full origin-left bg-gradient-to-r from-[#008A55] to-[#8FE1A0]" style={{ transform: 'scaleX(0)' }} />
      </div>

      <div className="border-b border-white/[0.06] bg-[#0A121D]">
        <nav aria-label="Breadcrumb" className="mx-auto flex max-w-7xl items-center gap-2 overflow-hidden px-4 py-3 text-xs text-white/45 sm:px-6 lg:px-8">
          <a href="/" onClick={(event) => { event.preventDefault(); onNavigate('/'); }} className="shrink-0 transition-colors hover:text-white">Home</a>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-white/25" />
          <a href="/blog" onClick={(event) => { event.preventDefault(); onNavigate('/blog'); }} className="shrink-0 transition-colors hover:text-white">Insights</a>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-white/25" />
          <span className="truncate text-white/75">{post.title}</span>
        </nav>
      </div>

      <header className="blog-article-hero relative isolate overflow-hidden border-b border-white/[0.06]">
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_78%_5%,rgba(0,138,85,0.16),transparent_42%),linear-gradient(180deg,#0B1420,#080E16)]" />
        <HeroOrbitBackground ambient />
        <div className={`blog-article-hero__grid relative z-10${hasFeaturedImage ? ' has-featured-image' : ''}`}>
          <div className="min-w-0">
            <div className="blog-article-meta flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-white/55">
              <span className="blog-article-category rounded-full border border-[#67D8B7]/20 bg-[#67D8B7]/[0.07] px-3 py-1.5 font-bold uppercase tracking-[0.12em] text-[#A8EBD6]">{post.category}</span>
              <span className="inline-flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5 text-[#8FE1A0]" />{post.publishedDate}</span>
              <span aria-hidden="true" className="text-white/25">·</span>
              <span className="inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 text-[#8FE1A0]" />{post.readTime}</span>
            </div>
            <h1 className="blog-article-title mt-5 text-3xl font-extrabold leading-[1.12] tracking-tight text-white [text-wrap:balance] sm:text-4xl lg:text-[clamp(2.4rem,3.8vw,3.55rem)]">{post.title}</h1>
            <p className="blog-article-excerpt mt-4 max-w-3xl text-base leading-7 text-white/65 sm:text-lg sm:leading-8">{post.excerpt}</p>
            <div className="blog-article-author-row mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
              <div className="flex min-w-0 items-center gap-3">
                {resolveBlogImage(post.author.imageUrl, post.author.name, post.author.imageVariants, theme).image.url
                  ? <img src={resolveBlogImage(post.author.imageUrl, post.author.name, post.author.imageVariants, theme).image.url} alt="" className="h-11 w-11 shrink-0 rounded-full border border-white/10 object-cover" />
                  : <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#67D8B7]/20 bg-[#67D8B7]/10 text-xs font-bold text-[#A8EBD6]"><User className="h-5 w-5" /></span>}
                <div className="min-w-0">
                  <p className="blog-author-name truncate text-sm font-semibold text-white">{post.author.name || initials}</p>
                  <p className="blog-author-role mt-0.5 truncate text-xs text-white/45">{post.author.role || 'NearGrow Ads'} · NearGrow Ads</p>
                </div>
              </div>
              <button type="button" onClick={() => void shareArticle()} className="blog-share-button inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 text-xs font-semibold text-white/75 transition-colors hover:border-[#67D8B7]/35 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#67D8B7]">
                {copied ? <Check className="h-4 w-4 text-[#8FE1A0]" /> : <Share2 className="h-4 w-4" />}
                {copied ? 'Link copied' : 'Share article'}
                {!navigator.share && <Copy className="h-3.5 w-3.5 text-white/35" />}
              </button>
            </div>
          </div>
          {hasFeaturedImage && (
            <figure className="blog-featured-frame">
              <img
                src={featuredImage.url}
                alt={featuredImage.altText ?? ''}
                fetchPriority="high"
                className={previewEditing ? BLOG_FEATURED_IMAGE_CLASS_NAME : 'blog-featured-image'}
                style={publicFeaturedImageStyle}
                onError={() => setFeaturedImageFailed(true)}
              />
            </figure>
          )}
        </div>
      </header>

      <div className="blog-article-layout mx-auto grid max-w-screen-2xl gap-8 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-[minmax(220px,270px)_minmax(0,1fr)] lg:gap-10 lg:px-8 lg:py-14">
        <aside className="blog-toc-column lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:self-start">
          {sections.length > 0 && (
            <nav aria-label="Table of contents" className="blog-toc rounded-2xl border border-white/[0.08] bg-[#0D1724] p-4 sm:p-5">
              <div className="blog-toc-heading flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-bold text-white/90">
                  <ListTree className="h-4 w-4 shrink-0 text-[#45A849]" />
                  <h2>Table of Contents</h2>
                </div>
                <button
                  type="button"
                  className="blog-toc-toggle rounded-lg p-2 text-white/70 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#45A849] lg:hidden"
                  aria-expanded={tableOfContentsOpen}
                  aria-label={`${tableOfContentsOpen ? 'Collapse' : 'Expand'} table of contents`}
                  onClick={() => setTableOfContentsOpen((open) => !open)}
                >
                  <ChevronDown className={`h-4 w-4 transition-transform${tableOfContentsOpen ? ' rotate-180' : ''}`} />
                </button>
              </div>
              <ol className={`blog-toc-list mt-4 space-y-1${tableOfContentsOpen ? ' is-open' : ''}`}>
                {sections.map((section, index) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      aria-current={activeSectionId === section.id ? 'location' : undefined}
                      onClick={() => setTableOfContentsOpen(false)}
                      className={`blog-toc-link flex items-start gap-2 rounded-lg px-2.5 py-2.5 text-sm leading-snug text-white/60 transition-colors hover:bg-white/[0.05] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#45A849]${activeSectionId === section.id ? ' is-active' : ''}`}
                    >
                      <span className="blog-toc-number shrink-0">{String(index + 1).padStart(2, '0')}</span>
                      <span className="min-w-0">{displayBlogSectionHeading(section.heading)}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          )}
        </aside>

        <article
          className="blog-article-main min-w-0"
          onClick={(event) => {
            if (!previewEditing || !(event.target instanceof HTMLElement)) return;
            const image = event.target.closest<HTMLElement>('[data-blog-image-id], [data-blog-image-index]');
            const legacyIndex = image?.dataset.blogImageIndex;
            const selectedId = image?.dataset.blogImageId || (legacyIndex !== undefined ? `legacy:${legacyIndex}` : '');
            if (selectedId) {
              event.preventDefault();
              previewEditing.onSelectImage(selectedId);
            }
          }}
        >
          <div className="blog-article-content space-y-12">
            {sections.map((section, sectionIndex) => (
              <section key={section.id} id={section.id} className={`blog-content-section scroll-mt-24 space-y-5 ${inlineImages.some((image) => image.sectionId === section.contentId && (image.layout === 'wrap-left' || image.layout === 'wrap-right')) ? 'flow-root' : ''}`}>
                {renderPlacedImages(placedImage(section.contentId, 'before-heading'))}
                {previewEditing && <button type="button" onClick={() => previewEditing.onPosition(sectionIndex, 'before-heading')} className="w-full rounded-lg border border-dashed border-[#67D8B7]/50 bg-[#67D8B7]/5 px-3 py-2 text-left text-[11px] font-semibold text-[#67D8B7]">＋ Insert before heading · {section.heading}</button>}
                <h2 className="blog-content-heading border-b border-white/[0.08] pb-4 text-2xl font-bold leading-tight tracking-tight text-white [text-wrap:balance] sm:text-3xl">{section.heading}</h2>
                {renderPlacedImages(placedImage(section.contentId, 'after-heading'))}
                {previewEditing && <button type="button" onClick={() => previewEditing.onPosition(sectionIndex, 'after-heading')} className="w-full rounded-lg border border-dashed border-[#67D8B7]/50 bg-[#67D8B7]/5 px-3 py-2 text-left text-[11px] font-semibold text-[#67D8B7]">＋ Insert after heading · {section.heading}</button>}
                <div className="blog-section-paragraphs space-y-5">
                  {section.paragraphs.map((paragraph, paragraphIndex) => (
                    <div key={paragraphIndex}>
                      {previewEditing && <button type="button" onClick={() => previewEditing.onPosition(sectionIndex, `paragraph-start:${paragraphIndex}`)} className="mb-2 w-full rounded-lg border border-dashed border-[#67D8B7]/40 px-3 py-1.5 text-left text-[10px] font-semibold text-[#67D8B7]">＋ Insert before: {paragraph.replace(/<[^>]*>/g, '').slice(0, 90) || 'Empty content block'}</button>}
                      <ContentParagraph text={paragraph} images={inlineImages} theme={theme} />
                      {previewEditing && <button type="button" onClick={() => previewEditing.onPosition(sectionIndex, `paragraph-end:${paragraphIndex}`)} className="mt-2 w-full rounded-lg border border-dashed border-[#67D8B7]/40 px-3 py-1.5 text-left text-[10px] font-semibold text-[#67D8B7]">＋ Insert after content block</button>}
                    </div>
                  ))}
                </div>
                {section.callout && (
                  <aside className="blog-takeaway" aria-label="Key takeaway">
                    <span className="blog-takeaway-icon" aria-hidden="true"><Zap className="h-5 w-5" /></span>
                    <div>
                      <h3>Key Takeaway</h3>
                      <p>{section.callout}</p>
                    </div>
                  </aside>
                )}
                {renderPlacedImages([
                  ...placedImage(section.contentId, 'section-end'),
                  ...inlineImages.filter((image) => image.placement === undefined && image.afterSection === sectionIndex),
                ])}
                {previewEditing && <button type="button" onClick={() => previewEditing.onPosition(sectionIndex, 'section-end')} className="w-full rounded-lg border border-dashed border-[#67D8B7]/50 bg-[#67D8B7]/5 px-3 py-2 text-left text-[11px] font-semibold text-[#67D8B7]">＋ Insert at end of section · {section.heading}</button>}
              </section>
            ))}
          </div>

          {faqItems.length > 0 && (
            <section className="blog-faq-section mt-16" aria-labelledby="article-faq-heading">
              <div className="blog-faq-heading mb-6">
                <span className="blog-section-eyebrow">FAQ</span>
                <h2 id="article-faq-heading" className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">Frequently Asked Questions</h2>
              </div>
              <div className="blog-faq-list divide-y divide-white/[0.08] rounded-2xl border border-white/[0.08] bg-[#0D1724] p-2 sm:p-3">
                {faqItems.map((faq, index) => {
                  const expanded = openFaqIndex === index;
                  const questionId = `article-faq-${post.slug}-${index}`;
                  const answerId = `${questionId}-answer`;
                  return (
                    <div key={`${faq.question}-${index}`} className={`blog-faq-item${expanded ? ' is-open' : ''}`}>
                      <h3>
                        <button
                          id={questionId}
                          type="button"
                          className="blog-faq-question"
                          aria-expanded={expanded}
                          aria-controls={answerId}
                          onClick={() => setOpenFaqIndex((current) => current === index ? null : index)}
                        >
                          <span className="blog-faq-icon" aria-hidden="true"><MessageCircle className="h-4 w-4" /></span>
                          <span className="min-w-0 flex-1 text-left">{faq.question}</span>
                          <ChevronDown className="blog-faq-chevron h-4 w-4 shrink-0" aria-hidden="true" />
                        </button>
                      </h3>
                      <div
                        id={answerId}
                        role="region"
                        aria-labelledby={questionId}
                        aria-hidden={!expanded}
                        inert={!expanded}
                        className={`blog-faq-answer${expanded ? ' is-open' : ''}`}
                      >
                        <div><p>{faq.answer}</p></div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section className="blog-article-cta mt-16" aria-labelledby="blog-article-cta-heading">
            <div className="blog-article-cta__content">
              <p className="blog-section-eyebrow">Put the insight into action</p>
              <h2 id="blog-article-cta-heading" className="mt-2 text-2xl font-bold text-white sm:text-3xl">Need help applying this strategy?</h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/75 sm:text-base">Turn these insights into practical next steps with support from the NearGrow Ads team.</p>
              <div className="mt-5">
                {relatedServiceExternal ? (
                  <a href={relatedServiceUrl} target="_blank" rel="noopener noreferrer" className="blog-article-cta__button inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#DDFBE3] px-5 py-2.5 text-sm font-bold text-[#07543B] transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                    {ctaLabel} <ArrowRight className="h-4 w-4" />
                  </a>
                ) : (
                  <a href={ctaUrl} onClick={(event) => { event.preventDefault(); onNavigate(ctaUrl); }} className="blog-article-cta__button inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#DDFBE3] px-5 py-2.5 text-sm font-bold text-[#07543B] transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                    {ctaLabel} <ArrowRight className="h-4 w-4" />
                  </a>
                )}
              </div>
            </div>
            <svg className="blog-article-cta__decoration" viewBox="0 0 260 170" fill="none" aria-hidden="true">
              <path d="M12 142C62 128 91 136 127 104C161 74 188 85 245 22" stroke="currentColor" strokeWidth="2" />
              <path d="M12 157C76 145 100 149 143 122C183 97 202 103 252 60" stroke="currentColor" strokeWidth="1.5" />
              <circle cx="127" cy="104" r="5" fill="currentColor" />
              <circle cx="195" cy="78" r="4" fill="currentColor" />
              <path d="m233 24 13-2-2 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </section>

          {(visibleRelatedPosts.length > 0 || relatedService) && (
            <section className="blog-related-section mt-16" aria-labelledby="blog-related-heading">
              <div className="mb-5">
                <p className="blog-section-eyebrow inline-flex items-center gap-2"><Sparkles className="h-3.5 w-3.5" /> Explore more</p>
                <h2 id="blog-related-heading" className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">Related Insights &amp; Services</h2>
              </div>
              <div className="blog-related-grid">
                {visibleRelatedPosts.map((relatedPost) => {
                  const image = resolveBlogImage(relatedPost.featuredImage, relatedPost.featuredImageAltText || relatedPost.title, relatedPost.featuredImageVariants, theme).image;
                  return (
                    <a
                      key={relatedPost.slug}
                      href={`/blog/${encodeURIComponent(relatedPost.slug)}`}
                      onClick={(event) => { if (previewEditing) event.preventDefault(); }}
                      className="blog-related-card"
                    >
                      {image.url
                        ? <img src={image.url} alt={image.altText || relatedPost.title} loading="lazy" />
                        : <span className="blog-related-card__placeholder" aria-hidden="true"><MessageCircle className="h-6 w-6" /></span>}
                      <span className="blog-related-card__body">
                        <span className="blog-related-card__category">{relatedPost.category}</span>
                        <span className="blog-related-card__title">{relatedPost.title}</span>
                        <span className="blog-related-card__meta"><Clock className="h-3.5 w-3.5" /> {relatedPost.readTime} <ArrowRight className="ml-auto h-4 w-4" /></span>
                      </span>
                    </a>
                  );
                })}
                {relatedService && (
                  <a
                    href={relatedServiceUrl}
                    target={relatedServiceExternal ? '_blank' : undefined}
                    rel={relatedServiceExternal ? 'noopener noreferrer' : undefined}
                    onClick={(event) => { if (previewEditing) event.preventDefault(); }}
                    className="blog-related-card blog-related-service-card"
                  >
                    <span className="blog-related-card__placeholder" aria-hidden="true"><ArrowUpRight className="h-6 w-6" /></span>
                    <span className="blog-related-card__body">
                      <span className="blog-related-card__category">Related service</span>
                      <span className="blog-related-card__title">{relatedService.title}</span>
                      <span className="blog-related-card__description">{relatedService.shortDescription}</span>
                      <span className="blog-related-card__meta">Explore service <ArrowRight className="ml-auto h-4 w-4" /></span>
                    </span>
                  </a>
                )}
              </div>
            </section>
          )}

          <div className="blog-article-ending mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] pt-6">
            <button type="button" onClick={() => onNavigate('/blog')} className="inline-flex items-center gap-2 text-xs font-semibold text-white/55 transition-colors hover:text-white">
              <ArrowLeft className="h-4 w-4" /> Back to insights
            </button>
            <button type="button" onClick={() => onNavigate('/get-started')} data-analytics-event="consultation_click" className="inline-flex items-center gap-2 text-xs font-semibold text-[#8FE1A0] transition-colors hover:text-white">
              Request a consultation <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </article>
      </div>
    </div>
  );
};
