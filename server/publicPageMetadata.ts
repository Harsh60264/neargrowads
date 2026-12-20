export interface PublicPageMetadataInput {
  title: string;
  description: string;
  noindex: boolean;
  canonicalUrl: string;
  imageUrl: string;
  imageAlt?: string;
  imageWidth?: number;
  imageHeight?: number;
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

function upsertMetaContent(
  html: string,
  attribute: 'name' | 'property',
  name: string,
  content: string,
): string {
  const selector = new RegExp(`<meta\\s+${attribute}=["']${name}["'][^>]*>`, 'i');
  if (selector.test(html)) return replaceMetaContent(html, attribute, name, content);
  const escaped = escapeHtmlAttribute(content);
  return html.replace('</head>', `  <meta ${attribute}="${name}" content="${escaped}" />\n  </head>`);
}

function mergeStructuredDataIntoGraph(html: string, data: unknown): string {
  let merged = false;
  const rendered = html.replace(
    /<script\s+type=["']application\/ld\+json["']>([\s\S]*?)<\/script>/gi,
    (script, source: string) => {
      if (merged) return script;
      const graph = JSON.parse(source) as { '@graph'?: unknown[] };
      if (!Array.isArray(graph['@graph'])) return script;
      const node = data as { '@id'?: string };
      const existingIndex = graph['@graph'].findIndex((item) =>
        typeof item === 'object' && item !== null &&
        (item as { '@id'?: string })['@id'] === node['@id'],
      );
      if (existingIndex === -1) graph['@graph'].push(data);
      else graph['@graph'][existingIndex] = data;
      merged = true;
      return `<script type="application/ld+json">${serializeStructuredData(graph)}</script>`;
    },
  );
  if (merged) return rendered;
  return rendered.replace(
    '</head>',
    `<script type="application/ld+json">${serializeStructuredData(data)}</script></head>`,
  );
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
  if (metadata.imageAlt !== undefined) {
    rendered = upsertMetaContent(rendered, 'property', 'og:image:alt', metadata.imageAlt);
    rendered = upsertMetaContent(rendered, 'name', 'twitter:image:alt', metadata.imageAlt);
  }
  if (metadata.imageWidth !== undefined) {
    rendered = upsertMetaContent(rendered, 'property', 'og:image:width', String(metadata.imageWidth));
  }
  if (metadata.imageHeight !== undefined) {
    rendered = upsertMetaContent(rendered, 'property', 'og:image:height', String(metadata.imageHeight));
  }
  rendered = rendered.replace(
    /<link\s+rel=["']canonical["'][^>]*>/i,
    `<link rel="canonical" href="${escapeHtmlAttribute(metadata.canonicalUrl)}" />`,
  );

  if (metadata.structuredData !== undefined) {
    const data = metadata.structuredData as { '@type'?: string };
    rendered = data?.['@type'] === 'WebPage'
      ? mergeStructuredDataIntoGraph(rendered, metadata.structuredData)
      : rendered.replace(
        '</head>',
        `<script type="application/ld+json">${serializeStructuredData(metadata.structuredData)}</script></head>`,
      );
  }
  return rendered;
}
