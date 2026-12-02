import { defaultTreeAdapter, parseFragment, type DefaultTreeAdapterTypes } from 'parse5';
import type { BlogPost } from '../data/blogData';
import type { PublicImageTheme } from '../data/themeImages';
import { renderBlogInlineImage, normalizeBlogTextColor } from './blogRichText';

type InlineImage = NonNullable<BlogPost['inlineImages']>[number];
type Node = DefaultTreeAdapterTypes.Node;
type ChildNode = DefaultTreeAdapterTypes.ChildNode;
type Element = DefaultTreeAdapterTypes.Element;

const allowedTags = new Set([
  'a', 'b', 'blockquote', 'br', 'caption', 'code', 'del', 'div', 'em', 'figure', 'figcaption', 'h2', 'h3', 'h4',
  'i', 'img', 'li', 'ol', 'p', 'pre', 's', 'span', 'strike', 'strong', 'table', 'tbody', 'td',
  'th', 'thead', 'tr', 'u', 'ul',
]);
const discardedTags = new Set(['iframe', 'object', 'script', 'style', 'svg', 'math', 'template']);

const escapeHtml = (value: string) => value
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

function isElement(node: Node): node is Element {
  return 'tagName' in node;
}

function isParentNode(node: Node): node is DefaultTreeAdapterTypes.ParentNode {
  return 'childNodes' in node;
}

function isChildNode(node: Node): node is ChildNode {
  return node.nodeName !== '#document';
}

function attribute(element: Element, name: string): string | undefined {
  return element.attrs.find((item) => item.name === name)?.value;
}

function hasSafeImageSource(value: string): boolean {
  if (/^data:image\/(?:png|jpeg|webp);base64,/i.test(value)) return true;
  try {
    return ['http:', 'https:'].includes(new URL(value, 'https://www.neargrowads.com').protocol);
  } catch {
    return false;
  }
}

function cloneWithChildren(element: Element, children: ChildNode[]): Element {
  const clone = defaultTreeAdapter.createElement(element.tagName, element.namespaceURI, element.attrs);
  children.forEach((child) => defaultTreeAdapter.appendChild(clone, child));
  return clone;
}

interface MarkerSplit {
  found: boolean;
  imageId?: string;
  before?: Node;
  after?: Node;
}

function splitAtImageMarker(node: Node, images: InlineImage[] | undefined): MarkerSplit {
  if (isElement(node)) {
    const imageId = attribute(node, 'data-blog-image-id');
    if ((node.tagName === 'span' || node.tagName === 'figure') && imageId &&
      images?.some((image) => image.id === imageId)) {
      return { found: true, imageId };
    }
  }
  if (!isParentNode(node)) return { found: false, before: node };

  const beforeChildren: ChildNode[] = [];
  const afterChildren: ChildNode[] = [];
  let markerId: string | undefined;
  let found = false;
  for (const child of node.childNodes) {
    if (!found) {
      const split = splitAtImageMarker(child, images);
      if (!split.found) {
        beforeChildren.push(child);
        continue;
      }
      found = true;
      markerId = split.imageId;
      if (split.before && isChildNode(split.before)) beforeChildren.push(split.before);
      if (split.after && isChildNode(split.after)) afterChildren.push(split.after);
      continue;
    }
    afterChildren.push(child);
  }
  if (!found) return { found: false, before: node };

  const makeClone = (children: ChildNode[]) => {
    if (!children.length) return undefined;
    if (isElement(node)) return cloneWithChildren(node, children);
    if (node.nodeName === '#document-fragment') {
      const clone = defaultTreeAdapter.createDocumentFragment();
      children.forEach((child) => defaultTreeAdapter.appendChild(clone, child));
      return clone;
    }
    return node;
  };
  return {
    found: true,
    imageId: markerId,
    before: makeClone(beforeChildren),
    after: makeClone(afterChildren),
  };
}

function safeHref(value: string): boolean {
  try {
    return ['http:', 'https:', 'mailto:'].includes(new URL(value, 'https://www.neargrowads.com').protocol);
  } catch {
    return false;
  }
}

function serializeElement(element: Element, renderChildren: (node: Node) => string): string {
  const tag = element.tagName.toLowerCase();
  if (discardedTags.has(tag)) return '';
  const markerId = attribute(element, 'data-blog-image-id') || '';
  if ((tag === 'figure' || tag === 'span') && markerId) {
    return /^[a-zA-Z0-9-]{1,80}$/.test(markerId)
      ? `<span data-blog-image-id="${escapeHtml(markerId)}"></span>`
      : '';
  }
  const children = element.childNodes.map(renderChildren).join('');
  if (tag === 'font') {
    const color = normalizeBlogTextColor(attribute(element, 'color') || '');
    return color ? `<span style="color:${color}">${children}</span>` : children;
  }
  if (!allowedTags.has(tag)) return children;

  const attributes: string[] = [];
  if (tag === 'a') {
    const href = attribute(element, 'href') || '';
    if (safeHref(href)) attributes.push(`href="${escapeHtml(href)}"`);
    const title = attribute(element, 'title');
    if (title) attributes.push(`title="${escapeHtml(title.slice(0, 200))}"`);
  }
  if (tag === 'img') {
    const src = attribute(element, 'src') || '';
    if (!hasSafeImageSource(src)) return '';
    attributes.push(`src="${escapeHtml(src)}"`);
    attributes.push(`alt="${escapeHtml((attribute(element, 'alt') || '').slice(0, 300))}"`);
    attributes.push('loading="lazy"');
    attributes.push('style="width:auto;max-width:100%;height:auto"');
  }
  const styles: string[] = [];
  const rawStyle = attribute(element, 'style') || '';
  const alignment = rawStyle.match(/(?:^|;)\s*text-align\s*:\s*(left|center|right)\s*(?:;|$)/i)?.[1]?.toLowerCase();
  if (alignment) styles.push(`text-align:${alignment}`);
  const colorDeclaration = tag === 'span'
    ? rawStyle.split(';').map((part) => part.trim()).find((part) => /^color\s*:/i.test(part))
    : undefined;
  const color = colorDeclaration
    ? normalizeBlogTextColor(colorDeclaration.slice(colorDeclaration.indexOf(':') + 1))
    : null;
  if (color) styles.push(`color:${color}`);
  if (styles.length) attributes.push(`style="${styles.join(';')}"`);
  if (tag === 'ol') {
    const start = Number(attribute(element, 'start'));
    if (Number.isInteger(start) && start > 1 && start < 10000) attributes.push(`start="${start}"`);
  }
  const serializedAttributes = attributes.length ? ` ${attributes.join(' ')}` : '';
  if (tag === 'br' || tag === 'img') return `<${tag}${serializedAttributes}>`;
  return `<${tag}${serializedAttributes}>${children}</${tag}>`;
}

export function sanitizeBlogHtmlSsr(
  value: string,
  inlineImages?: InlineImage[],
  theme: PublicImageTheme = 'dark',
): string {
  const fragment = parseFragment(value);
  const renderedImageIds = new Set<string>();

  const renderNode = (node: Node): string => {
    const split = splitAtImageMarker(node, inlineImages);
    if (split.found && split.imageId) {
      const before = split.before ? renderNode(split.before) : '';
      const after = split.after ? renderNode(split.after) : '';
      if (renderedImageIds.has(split.imageId)) return `${before}${after}`;
      renderedImageIds.add(split.imageId);
      const image = inlineImages?.find((candidate) => candidate.id === split.imageId);
      return `${before}${image ? renderBlogInlineImage(image, theme) : ''}${after}`;
    }
    if (node.nodeName === '#text' && 'value' in node) return escapeHtml(node.value);
    if (!isElement(node)) return '';
    return serializeElement(node, renderNode);
  };

  return fragment.childNodes.map(renderNode).join('');
}
