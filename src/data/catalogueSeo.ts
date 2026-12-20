import type { ServicePackage } from './serviceCatalogue';
import { finalServicePrice, publicServicePackagePath } from './serviceCatalogue';

export function cataloguePackageSeoTitle(item: Pick<ServicePackage, 'title'>): string {
  return `${item.title} Package | NearGrow Ads`;
}

export function cataloguePackageSeoDescription(
  item: Pick<ServicePackage, 'summary' | 'category' | 'billingType'>,
): string {
  const summary = item.summary.trim();
  const completeSummary = summary
    ? /[.!?…]$/.test(summary) ? summary : `${summary}.`
    : '';
  const billing = item.billingType === 'monthly'
    ? 'monthly package'
    : item.billingType === 'per_session'
      ? 'per-session package'
      : 'one-time package';
  return `${completeSummary ? `${completeSummary} ` : ''}Explore the ${item.category.toLowerCase()} ${billing} scope, deliverables and starting price.`;
}

export function buildCataloguePackageStructuredData(
  origin: string,
  canonicalUrl: string,
  item: ServicePackage,
) {
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'Service',
      '@id': `${canonicalUrl}#service`,
      name: item.title,
      description: item.summary || item.description,
      url: canonicalUrl,
      category: item.category,
      provider: { '@id': `${origin}/#organization` },
      areaServed: [
        { '@type': 'Country', name: 'India' },
        { '@type': 'AdministrativeArea', name: 'International' },
      ],
      offers: {
        '@type': 'Offer',
        url: canonicalUrl,
        priceCurrency: 'INR',
        price: finalServicePrice(item),
        availability: 'https://schema.org/InStock',
        itemCondition: 'https://schema.org/NewCondition',
        seller: { '@id': `${origin}/#organization` },
      },
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: 'Catalogue', item: `${origin}/catalogue` },
        { '@type': 'ListItem', position: 3, name: item.title, item: canonicalUrl },
      ],
    },
  ];

  const validFaqs = item.faqs.filter(({ question, answer }) => question.trim() && answer.trim());
  if (validFaqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${canonicalUrl}#faq`,
      mainEntity: validFaqs.map(({ question, answer }) => ({
        '@type': 'Question',
        name: question,
        acceptedAnswer: { '@type': 'Answer', text: answer },
      })),
    });
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}

export function buildCatalogueItemListStructuredData(
  origin: string,
  packages: readonly ServicePackage[],
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'NearGrow Ads Service Catalogue',
    numberOfItems: packages.length,
    itemListElement: packages.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      url: new URL(publicServicePackagePath(item), `${origin}/`).href,
      name: item.title,
    })),
  };
}
