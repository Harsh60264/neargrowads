import { TOOL_SEO_PAGES } from './toolSeo';

export const HOUSE_OF_STRANGERS_PAGE_SEO = {
  title: 'House of Strangers: The Last House Party | NYE 2027',
  description:
    'House of Strangers: The Last House Party is on 31 December 2026 in Janakpuri, New Delhi. Ages 18–35; passes include food, soft drinks, live music and games.',
  image: '/houseofstrangers/assets/poster.webp',
} as const;

const toolCount = TOOL_SEO_PAGES.length;

export const TOOLS_PAGE_SEO = {
  title: `${toolCount} Free Business & Media Tools | NearGrow Ads`,
  description:
    `Explore ${toolCount} free tools for business, design and marketing: edit photos and videos, make cards, posters and QR codes, create invoices, and calculate GST, margins and ad metrics.`,
  image: '/neargrow-mark.jpg',
} as const;

const HOUSE_OF_STRANGERS_EVENT_END = Date.parse('2027-01-01T00:00:00+05:30');

export function buildHouseOfStrangersEventStructuredData(
  canonicalUrl: string,
  now = new Date(),
) {
  if (now.getTime() >= HOUSE_OF_STRANGERS_EVENT_END) return undefined;

  const origin = new URL(canonicalUrl).origin;
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    '@id': `${canonicalUrl}#event`,
    name: 'House of Strangers: The Last House Party',
    description: HOUSE_OF_STRANGERS_PAGE_SEO.description,
    startDate: '2026-12-31',
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: {
      '@type': 'Place',
      name: 'Janakpuri, New Delhi, India',
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Janakpuri',
        addressRegion: 'Delhi',
        addressCountry: 'IN',
      },
    },
    performer: {
      '@type': 'Person',
      name: 'Sandeep Singh',
      sameAs: 'https://www.instagram.com/sandy_singh011/?hl=en',
    },
    organizer: {
      '@type': 'Organization',
      '@id': `${canonicalUrl}#organizer`,
      name: 'House of Strangers',
      url: canonicalUrl,
      sameAs: ['https://www.instagram.com/houseofstrangers.delhi/'],
    },
    image: [new URL(HOUSE_OF_STRANGERS_PAGE_SEO.image, `${origin}/`).href],
    url: canonicalUrl,
    mainEntityOfPage: canonicalUrl,
  };
}

export function buildToolsCollectionStructuredData(origin: string, canonicalUrl: string) {
  const breadcrumbId = `${canonicalUrl}#breadcrumb`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: TOOLS_PAGE_SEO.title,
        description: TOOLS_PAGE_SEO.description,
        breadcrumb: { '@id': breadcrumbId },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': breadcrumbId,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
          { '@type': 'ListItem', position: 2, name: 'Tools', item: canonicalUrl },
        ],
      },
    ],
  };
}
