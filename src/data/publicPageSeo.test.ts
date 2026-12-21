import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildHouseOfStrangersEventStructuredData,
  buildToolsCollectionStructuredData,
  HOUSE_OF_STRANGERS_PAGE_SEO,
  TOOLS_PAGE_SEO,
} from './publicPageSeo';

const canonicalUrl = 'https://www.neargrowads.com/tools';
const origin = 'https://www.neargrowads.com';

test('House of Strangers SEO uses the published event details and only emits current event data', () => {
  const event = buildHouseOfStrangersEventStructuredData(
    'https://www.neargrowads.com/houseofstrangers',
    new Date('2026-12-20T12:00:00+05:30'),
  );

  assert.equal(HOUSE_OF_STRANGERS_PAGE_SEO.title, 'House of Strangers: The Last House Party | NYE 2027');
  assert.match(HOUSE_OF_STRANGERS_PAGE_SEO.description, /31 December 2026/);
  assert.match(HOUSE_OF_STRANGERS_PAGE_SEO.description, /Janakpuri, New Delhi/);
  assert.match(HOUSE_OF_STRANGERS_PAGE_SEO.description, /18–35/);
  assert.ok(event);
  assert.equal(event['@type'], 'Event');
  assert.equal(event.startDate, '2026-12-31');
  assert.equal(event.location.name, 'Janakpuri, New Delhi, India');
  assert.equal(event.location.address.addressCountry, 'IN');
  assert.equal(event.performer['@type'], 'Person');
  assert.equal(event.performer.name, 'Sandeep Singh');
  assert.equal(event.performer.sameAs, 'https://www.instagram.com/sandy_singh011/?hl=en');
  assert.equal(event.organizer['@type'], 'Organization');
  assert.equal(event.organizer.name, 'House of Strangers');
  assert.deepEqual(event.organizer.sameAs, ['https://www.instagram.com/houseofstrangers.delhi/']);
  assert.equal('offers' in event, false);
  assert.equal('endDate' in event, false);
  assert.equal(
    buildHouseOfStrangersEventStructuredData(
      'https://www.neargrowads.com/houseofstrangers',
      new Date('2027-01-01T00:00:00+05:30'),
    ),
    undefined,
  );
});

test('Tools SEO describes the live tool collection with a canonical breadcrumb', () => {
  const structuredData = buildToolsCollectionStructuredData(origin, canonicalUrl);
  const [collectionPage, breadcrumbs] = structuredData['@graph'];

  assert.match(TOOLS_PAGE_SEO.title, /20 Free/);
  assert.match(TOOLS_PAGE_SEO.description, /edit photos and videos/i);
  assert.match(TOOLS_PAGE_SEO.description, /QR codes/i);
  assert.equal(collectionPage['@type'], 'CollectionPage');
  assert.equal(collectionPage.url, canonicalUrl);
  assert.equal(breadcrumbs['@type'], 'BreadcrumbList');
  assert.deepEqual(breadcrumbs.itemListElement, [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
    { '@type': 'ListItem', position: 2, name: 'Tools', item: canonicalUrl },
  ]);
});

test('the two target pages have distinct titles and descriptions', () => {
  assert.notEqual(HOUSE_OF_STRANGERS_PAGE_SEO.title, TOOLS_PAGE_SEO.title);
  assert.notEqual(HOUSE_OF_STRANGERS_PAGE_SEO.description, TOOLS_PAGE_SEO.description);
});
