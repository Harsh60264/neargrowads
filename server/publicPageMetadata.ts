export interface PublicPageMetadataInput {
  title: string;
  description: string;
  noindex: boolean;
  canonicalUrl: string;
  imageUrl: string;
  openGraphType: string;
  structuredData?: unknown;
}

function escapeHtmlAttribute(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] || character);
}

function replaceMetaContent(
  html: string,
  attribute: 'name' | 'property',
  name: string,
  content: string,
): string {
  const tagPattern = new RegExp(`<meta\\s+${attribute}=["']${name}["'][^>]*>`, 'i');
  return html.replace(tagPattern, (tag) => {
    const escaped = escapeHtmlAttribute(content);
    const contentPattern = /\scontent=(["'])[\s\S]*?\1/i;
    return contentPattern.test(tag)
      ? tag.replace(contentPattern, ` content="${escaped}"`)
      : tag.replace(/\s*\/?>$/, ` content="${escaped}" />`);
  });
}

function serializeStructuredData(data: unknown): string {
  const serialized = JSON.stringify(data);
  if (serialized === undefined) throw new Error('Public page structured data could not be serialized.');
  return serialized
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}

export function applyPublicPageMetadata(
  html: string,
  metadata: PublicPageMetadataInput,
): string {
  let rendered = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtmlAttribute(metadata.title)}</title>`,
  );
  rendered = replaceMetaContent(rendered, 'name', 'description', metadata.description);
  rendered = replaceMetaContent(rendered, 'name', 'robots', metadata.noindex ? 'noindex, nofollow' : 'index, follow');
  rendered = replaceMetaContent(rendered, 'property', 'og:title', metadata.title);
  rendered = replaceMetaContent(rendered, 'property', 'og:description', metadata.description);
  rendered = replaceMetaContent(rendered, 'property', 'og:type', metadata.openGraphType);
  rendered = replaceMetaContent(rendered, 'property', 'og:url', metadata.canonicalUrl);
  rendered = replaceMetaContent(rendered, 'property', 'og:image', metadata.imageUrl);
  rendered = replaceMetaContent(rendered, 'name', 'twitter:title', metadata.title);
  rendered = replaceMetaContent(rendered, 'name', 'twitter:description', metadata.description);
  rendered = replaceMetaContent(rendered, 'name', 'twitter:image', metadata.imageUrl);
  rendered = rendered.replace(
    /<link\s+rel=["']canonical["'][^>]*>/i,
    `<link rel="canonical" href="${escapeHtmlAttribute(metadata.canonicalUrl)}" />`,
  );

  if (metadata.structuredData !== undefined) {
    rendered = rendered.replace(
      '</head>',
      `<script type="application/ld+json">${serializeStructuredData(metadata.structuredData)}</script></head>`,
    );
  }
  return rendered;
}
