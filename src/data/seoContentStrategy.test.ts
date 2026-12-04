import assert from 'node:assert/strict';
import test from 'node:test';
import type { SearchConsoleQueryPageRow } from '../../shared/seoAnalytics';
import { matchSeoContentTopics, SEO_CONTENT_STRATEGY } from './seoContentStrategy';

function row(query: string, searchIntent: SearchConsoleQueryPageRow['searchIntent']): SearchConsoleQueryPageRow {
  return {
    query,
    page: 'https://www.neargrowads.com/services',
    country: 'usa',
    device: 'MOBILE',
    clicks: 1,
    impressions: 12,
    ctr: 1 / 12,
    averagePosition: 8,
    previousMetrics: null,
    clicksChangePercent: null,
    impressionsChangePercent: null,
    searchIntent,
    isBranded: false,
    relevantService: 'Marketing Consultation',
    ctrCohortCtr: null,
    ctrCohortRows: 0,
    potentialCannibalization: false,
    opportunities: [],
  };
}

test('approved content strategy retains 30 topics and reports only strong observed-query wording matches', () => {
  assert.equal(SEO_CONTENT_STRATEGY.length, 30);
  const matches = matchSeoContentTopics([
    row('how to choose a digital marketing agency', 'informational'),
    row('digital marketing agency for small business', 'commercial-investigation'),
    row('unrelated aquarium supplies', 'informational'),
    row('digital marketing agency', 'transactional'),
  ]);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].topic.id, 'agency-selection');
  assert.equal(matches[0].matchedRows.length, 2);
  assert.ok(matches.every((item) => item.topic.id !== 'website-launch-qa'));
  assert.ok(matches.every((item) => item.matchedRows.every((match) => match.searchIntent !== 'transactional')));
});
