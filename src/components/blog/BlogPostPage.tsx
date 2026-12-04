import { useEffect, useMemo, useRef, useState } from 'react';
import { resolveBlogImage, type BlogPost } from '../../data/blogData';
import type { PublicImageTheme } from '../../data/themeImages';
import { ArrowLeft, ArrowRight, Calendar, ChevronDown, Clock, Copy, ListTree, Linkedin, MessageCircle, Moon, Share2, Sun, User, Zap } from 'lucide-react';
import { blogImageMarker, renderBlogInlineImage, sanitizeBlogHtml } from '../../utils/blogRichText';
import { BLOG_FEATURED_IMAGE_CLASS_NAME } from './blogImagePresentation';
import { NearGrowLogo } from '../brand/NearGrowLogo';
import { getBlogImageAdjustmentStyle, normalizeBlogImageAdjustment } from '../../data/blogImageAdjustments';
import { SERVICES } from '../../data/servicesData';
import { getBlogViewEventId } from '../../data/blogAnalytics';
import { buildBlogArticleHeadings, displayBlogSectionHeading, excludeFaqsAlreadyInArticle, resolveRelatedServiceSlug, selectRelatedBlogPosts } from './blogPostPresentation';
import './blogPostPage.css';

interface BlogPostPageProps {
  post: BlogPost;
  onNavigate: (path: string) => void;
  theme: PublicImageTheme;
  onToggleTheme?: () => void;
  onOpenCookieSettings?: () => void;
  relatedPosts?: readonly BlogPost[];
  previewEditing?: {
    onPosition: (sectionIndex: number, destination: 'before-heading' | 'after-heading' | 'section-end' | `paragraph-start:${number}` | `paragraph-end:${number}`) => void;
    onSelectImage: (imageId: string) => void;
  };
}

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

function FormattedParagraph({ text, headingId }: { text: string; headingId?: string }) {
  const alignment = text.match(/^:::align-(left|center|right)\n([\s\S]*?)\n:::$/);
  const content = alignment ? alignment[2] : text;
  const align = (alignment?.[1] || 'left') as 'left' | 'center' | 'right';
  const lines = content.split('\n');
  const heading = lines.length === 1 ? lines[0].match(/^(#{2,4})\s+(.+)$/) : null;
  if (heading) {
    const className = 'font-bold leading-tight tracking-tight text-white';
    if (heading[1].length === 2) return <h2 id={headingId} className={`${className} text-2xl sm:text-3xl`}><FormattedText text={heading[2]} /></h2>;
    if (heading[1].length === 3) return <h3 id={headingId} className={`${className} text-xl sm:text-2xl`}><FormattedText text={heading[2]} /></h3>;
    return <h4 id={headingId} className={`${className} text-lg sm:text-xl`}><FormattedText text={heading[2]} /></h4>;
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

function ContentParagraph({ text, images, theme, headingIds = [] }: {
  text: string;
  images: NonNullable<BlogPost['inlineImages']>;
  theme: PublicImageTheme;
  headingIds?: string[];
}) {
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
    const sanitizedHtml = sanitizeBlogHtml(text, images, theme);
    let headingIndex = 0;
    const htmlWithHeadingIds = sanitizedHtml.replace(/<(h[2-4])\b([^>]*)>/gi, (opening, tag: string, attributes: string) => {
      const id = headingIds[headingIndex++];
      return id ? `<${tag}${attributes} id="${id}">` : opening;
    });
    return <div className="blog-rich-content space-y-3 text-[15px] leading-8 text-white/65 sm:text-base sm:leading-8 [&_a]:text-[#8FE1A0] [&_blockquote]:border-l-2 [&_blockquote]:border-[#67D8B7] [&_blockquote]:pl-4 [&_figcaption]:px-2 [&_figcaption]:pt-2 [&_figcaption]:text-center [&_figcaption]:text-xs [&_figcaption]:leading-5 [&_figcaption]:text-white/55 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-white [&_h3]:text-xl [&_h3]:font-bold [&_h3]:text-white [&_h4]:text-lg [&_h4]:font-bold [&_h4]:text-white [&_li]:ml-6 [&_ol]:list-decimal [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-white/10 [&_td]:p-2 [&_th]:border [&_th]:border-white/10 [&_th]:p-2 [&_th]:font-bold [&_th]:text-white [&_ul]:list-disc" dangerouslySetInnerHTML={{ __html: htmlWithHeadingIds }} />;
  }
  return <FormattedParagraph text={text} headingId={headingIds[0]} />;
}

export const BlogPostPage = ({
  post,
  onNavigate,
  theme,
  onToggleTheme,
  onOpenCookieSettings,
  relatedPosts = [],
  previewEditing,
}: BlogPostPageProps) => {
  const [shareStatus, setShareStatus] = useState('');
  const [featuredImageFailed, setFeaturedImageFailed] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState('');
  const [tableOfContentsOpen, setTableOfContentsOpen] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const progressRef = useRef<HTMLDivElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);
  const readingContentRef = useRef<HTMLDivElement>(null);
  const featuredImage = resolveBlogImage(post.featuredImage, post.featuredImageAltText ?? '', post.featuredImageVariants, theme).image;
  const featuredImageAdjustment = normalizeBlogImageAdjustment(featuredImage, 'cover');
  const hasFeaturedImage = Boolean(featuredImage.url && !featuredImageFailed);
  const articleHeadings = useMemo(() => buildBlogArticleHeadings(post.contentSections), [post.contentSections]);
  const sections = useMemo(
    () => post.contentSections.map((section, index) => ({
      ...section,
      id: articleHeadings.find((heading) => heading.sectionIndex === index && heading.paragraphIndex === undefined)?.id ?? '',
      contentId: section.id,
    })),
    [articleHeadings, post.contentSections],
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
  const faqItems = useMemo(
    () => excludeFaqsAlreadyInArticle(
      post.faqs?.filter((faq) => faq.question.trim() && faq.answer.trim()) || [],
      post.contentSections,
    ),
    [post.contentSections, post.faqs],
  );
  const canonicalOrigin = typeof window === 'undefined'
    ? import.meta.env.VITE_SITE_URL || 'https://www.neargrowads.com'
    : import.meta.env.VITE_SITE_URL || window.location.origin;
  const canonicalArticleUrl = new URL(
    `/blog/${encodeURIComponent(post.slug)}`,
    `${canonicalOrigin.replace(/\/+$/, '')}/`,
  ).href;
  const updatedAtDate = post.updatedAt && Number.isFinite(Date.parse(post.updatedAt))
    ? new Date(post.updatedAt)
    : undefined;
  const updatedDate = updatedAtDate
    ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(updatedAtDate)
    : '';
  const paragraphHeadingIds = (sectionIndex: number, paragraphIndex: number) => {
    const headings = articleHeadings.filter((heading) =>
      heading.sectionIndex === sectionIndex && heading.paragraphIndex === paragraphIndex);
    const lastHeadingIndex = Math.max(-1, ...headings.map((heading) => heading.paragraphHeadingIndex ?? 0));
    return Array.from({ length: lastHeadingIndex + 1 }, (_, index) =>
      headings.find((heading) => heading.paragraphHeadingIndex === index)?.id ?? '');
  };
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
    const readingContent = readingContentRef.current;
    const updateProgress = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!readingContent) return;
        const contentTop = window.scrollY + readingContent.getBoundingClientRect().top;
        const contentBottom = contentTop + readingContent.offsetHeight;
        const contentScrollDistance = contentBottom - contentTop - window.innerHeight;
        const progress = contentScrollDistance > 0
          ? Math.min(100, Math.max(0, ((window.scrollY - contentTop) / contentScrollDistance) * 100))
          : window.scrollY >= contentTop ? 100 : 0;
        progressRef.current?.setAttribute('aria-valuenow', String(Math.round(progress)));
        progressFillRef.current?.style.setProperty('transform', `scaleX(${progress / 100})`);
      });
    };
    const resizeObserver = readingContent && 'ResizeObserver' in window
      ? new ResizeObserver(updateProgress)
      : undefined;
    if (readingContent) resizeObserver?.observe(readingContent);
    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress);
    return () => {
      cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      window.removeEventListener('scroll', updateProgress);
      window.removeEventListener('resize', updateProgress);
    };
  }, [post.slug, sections.length]);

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
    const metadataPath = window.location.pathname;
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
      if (window.location.pathname !== metadataPath) return;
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
    setActiveSectionId(articleHeadings[0]?.id || '');
    if (!articleHeadings.length || !('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver((entries) => {
      const visibleEntries = entries
        .filter((entry) => entry.isIntersecting)
        .sort((left, right) => left.boundingClientRect.top - right.boundingClientRect.top);
      if (visibleEntries[0]) setActiveSectionId(visibleEntries[0].target.id);
    }, { rootMargin: '-96px 0px -65% 0px', threshold: [0, 1] });

    articleHeadings.forEach((heading) => {
      const element = document.getElementById(heading.id);
      if (element) observer.observe(element);
    });
    return () => observer.disconnect();
  }, [articleHeadings]);

  const copyArticleLink = async () => {
    try {
      await navigator.clipboard.writeText(canonicalArticleUrl);
      setShareStatus('Article link copied.');
    } catch (error) {
      console.error('[NearGrow Ads] Article link could not be copied.', error);
      setShareStatus('Copy failed. You can copy the article address from your browser.');
    }
  };

  const shareArticle = async () => {
    if (typeof navigator.share !== 'function') {
      await copyArticleLink();
      return;
    }
    try {
      await navigator.share({ title: post.title, text: post.excerpt, url: canonicalArticleUrl });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      console.error('[NearGrow Ads] Article could not be shared.', error);
      setShareStatus('Sharing is unavailable. Use one of the other share options.');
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
  const visibleRelatedPosts = recommendedPosts.slice(0, 3);

  return (
    <div className="blog-post-page min-h-screen overflow-x-clip" data-public-theme={theme}>
      <div ref={progressRef} role="progressbar" aria-label="Article reading progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} className="fixed inset-x-0 top-0 z-[60] h-1 bg-white/5">
        <div ref={progressFillRef} className="blog-reading-progress-fill h-full origin-left" style={{ transform: 'scaleX(0)' }} />
      </div>

      <div className="blog-reading-header">
        <nav aria-label="Reading navigation" className="blog-reading-header__inner">
          <a href="/" aria-label="NearGrow Ads home" onClick={(event) => { event.preventDefault(); onNavigate('/'); }}>
            <NearGrowLogo variant={theme === 'dark' ? 'dark' : 'light'} size="sm" />
          </a>
          <div className="blog-reading-header__actions">
            <a href="/blog" onClick={(event) => { event.preventDefault(); onNavigate('/blog'); }} className="blog-reading-back-link">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Blogs</span>
            </a>
            <button
              type="button"
              onClick={onToggleTheme}
              disabled={!onToggleTheme}
              className="blog-reading-theme-toggle"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              aria-pressed={theme === 'light'}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </nav>
      </div>

      <header className="blog-article-hero">
        <div className={`blog-article-hero__grid${hasFeaturedImage ? '' : ' blog-article-hero__grid--text-only'}`}>
          <div className="blog-article-hero__copy min-w-0">
            <div className="blog-article-meta">
              <span className="blog-article-category">{post.category}</span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <time dateTime={Number.isFinite(Date.parse(post.publishedDate)) ? new Date(post.publishedDate).toISOString() : undefined}>
                  Published {post.publishedDate}
                </time>
              </span>
              {updatedDate && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <time dateTime={updatedAtDate?.toISOString()}>Updated {updatedDate}</time>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" aria-hidden="true" />{post.readTime}</span>
            </div>
            <h1 className="blog-article-title">{post.title}</h1>
            <p className="blog-article-excerpt">{post.excerpt}</p>
            <div className="blog-article-author-row">
              <div className="flex min-w-0 items-center gap-3">
                {resolveBlogImage(post.author.imageUrl, post.author.name, post.author.imageVariants, theme).image.url
                  ? <img src={resolveBlogImage(post.author.imageUrl, post.author.name, post.author.imageVariants, theme).image.url} alt="" className="blog-author-image" />
                  : <span className="blog-author-placeholder"><User className="h-5 w-5" aria-hidden="true" /></span>}
                <div className="min-w-0">
                  <p className="blog-author-name">{post.author.name || initials}</p>
                  <p className="blog-author-role">{post.author.role || 'NearGrow Ads'} · NearGrow Ads</p>
                </div>
              </div>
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

      <div className="blog-share-toolbar" aria-label="Article sharing options">
        <button type="button" onClick={() => void copyArticleLink()} className="blog-share-button">
          <Copy className="h-4 w-4" aria-hidden="true" />
          Copy link
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`${post.title} ${canonicalArticleUrl}`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="blog-share-button"
          aria-label="Share article on WhatsApp"
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          WhatsApp
        </a>
        <a
          href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(canonicalArticleUrl)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="blog-share-button"
          aria-label="Share article on LinkedIn"
        >
          <Linkedin className="h-4 w-4" aria-hidden="true" />
          LinkedIn
        </a>
        <button type="button" onClick={() => void shareArticle()} className="blog-share-button">
          <Share2 className="h-4 w-4" aria-hidden="true" />
          Share
        </button>
        <span className="blog-share-status" role="status" aria-live="polite">{shareStatus}</span>
      </div>

      <div className="blog-article-layout mx-auto grid max-w-screen-2xl gap-8 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-[minmax(220px,270px)_minmax(0,1fr)] lg:gap-10 lg:px-8 lg:py-14">
        <aside className="blog-toc-column lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:self-start">
          {articleHeadings.length >= 2 && (
            <nav aria-label="Table of contents" className="blog-toc">
              <div className="blog-toc-heading flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-bold text-white/90">
                  <ListTree className="h-4 w-4 shrink-0 text-[#45A849]" />
                  <h2>On this page</h2>
                </div>
                <button
                  type="button"
                  className="blog-toc-toggle"
                  aria-expanded={tableOfContentsOpen}
                  aria-label={`${tableOfContentsOpen ? 'Collapse' : 'Expand'} table of contents`}
                  onClick={() => setTableOfContentsOpen((open) => !open)}
                >
                  <ChevronDown className={`h-4 w-4 transition-transform${tableOfContentsOpen ? ' rotate-180' : ''}`} />
                </button>
              </div>
              <ol className={`blog-toc-list${tableOfContentsOpen ? ' is-open' : ''}`}>
                {articleHeadings.map((heading, index) => (
                  <li key={heading.id}>
                    <a
                      href={`#${heading.id}`}
                      aria-current={activeSectionId === heading.id ? 'location' : undefined}
                      data-level={heading.level}
                      onClick={() => setTableOfContentsOpen(false)}
                      className={`blog-toc-link${activeSectionId === heading.id ? ' is-active' : ''}`}
                    >
                      <span className="blog-toc-number">{String(index + 1).padStart(2, '0')}</span>
                      <span>{displayBlogSectionHeading(heading.title)}</span>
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
          <div ref={readingContentRef} className="blog-article-content">
            {sections.map((section, sectionIndex) => (
              <section key={section.contentId || section.id || sectionIndex} className={`blog-content-section ${inlineImages.some((image) => image.sectionId === section.contentId && (image.layout === 'wrap-left' || image.layout === 'wrap-right')) ? 'flow-root' : ''}`}>
                {renderPlacedImages(placedImage(section.contentId, 'before-heading'))}
                {previewEditing && <button type="button" onClick={() => previewEditing.onPosition(sectionIndex, 'before-heading')} className="w-full rounded-lg border border-dashed border-[#67D8B7]/50 bg-[#67D8B7]/5 px-3 py-2 text-left text-[11px] font-semibold text-[#67D8B7]">＋ Insert before heading · {section.heading}</button>}
                <h2 id={section.id || undefined} className="blog-content-heading">{section.heading}</h2>
                {renderPlacedImages(placedImage(section.contentId, 'after-heading'))}
                {previewEditing && <button type="button" onClick={() => previewEditing.onPosition(sectionIndex, 'after-heading')} className="w-full rounded-lg border border-dashed border-[#67D8B7]/50 bg-[#67D8B7]/5 px-3 py-2 text-left text-[11px] font-semibold text-[#67D8B7]">＋ Insert after heading · {section.heading}</button>}
                <div className="blog-section-paragraphs space-y-5">
                  {section.paragraphs.map((paragraph, paragraphIndex) => (
                    <div key={paragraphIndex}>
                      {previewEditing && <button type="button" onClick={() => previewEditing.onPosition(sectionIndex, `paragraph-start:${paragraphIndex}`)} className="mb-2 w-full rounded-lg border border-dashed border-[#67D8B7]/40 px-3 py-1.5 text-left text-[10px] font-semibold text-[#67D8B7]">＋ Insert before: {paragraph.replace(/<[^>]*>/g, '').slice(0, 90) || 'Empty content block'}</button>}
                      <ContentParagraph text={paragraph} images={inlineImages} theme={theme} headingIds={paragraphHeadingIds(sectionIndex, paragraphIndex)} />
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

          {visibleRelatedPosts.length > 0 && (
            <section className="blog-related-section mt-16" aria-labelledby="blog-related-heading">
              <div className="mb-5">
                <p className="blog-section-eyebrow">Continue reading</p>
                <h2 id="blog-related-heading" className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">Related articles</h2>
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
              </div>
            </section>
          )}

          <footer className="blog-article-ending">
            <span>NearGrow Ads <span aria-hidden="true">·</span> Insights</span>
            {onOpenCookieSettings && (
              <button type="button" onClick={onOpenCookieSettings}>Cookie Settings</button>
            )}
            <a href="/blog" onClick={(event) => { event.preventDefault(); onNavigate('/blog'); }}>Back to all articles</a>
          </footer>
        </article>
      </div>
    </div>
  );
};
