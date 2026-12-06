import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isVerifiedSearchCrawlerAddress,
  type SearchCrawlerDnsResolver,
} from './verifiedSearchCrawler';

function resolver(
  hostnames: string[],
  addresses: string[],
): SearchCrawlerDnsResolver {
  return {
    reverse: async () => hostnames,
    lookup: async () => addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 })),
  };
}

test('verifies a search crawler only when reverse and forward DNS agree', async () => {
  assert.equal(await isVerifiedSearchCrawlerAddress(
    '203.0.113.8',
    resolver(['crawl-1.googlebot.com.'], ['203.0.113.8']),
  ), true);
  assert.equal(await isVerifiedSearchCrawlerAddress(
    '2001:db8::8',
    resolver(['crawl-2.search.msn.com'], ['2001:0db8:0:0:0:0:0:8']),
  ), true);
});

test('rejects spoofed crawler suffixes, mismatched DNS, and invalid addresses', async () => {
  assert.equal(await isVerifiedSearchCrawlerAddress(
    '203.0.113.8',
    resolver(['not-googlebot.com'], ['203.0.113.8']),
  ), false);
  assert.equal(await isVerifiedSearchCrawlerAddress(
    '203.0.113.8',
    resolver(['crawl.googlebot.com'], ['203.0.113.9']),
  ), false);
  assert.equal(await isVerifiedSearchCrawlerAddress(
    'not-an-ip',
    resolver(['crawl.googlebot.com'], ['not-an-ip']),
  ), false);
});

test('fails closed when crawler DNS verification fails', async () => {
  const failingResolver: SearchCrawlerDnsResolver = {
    reverse: async () => { throw new Error('DNS unavailable'); },
    lookup: async () => [],
  };
  assert.equal(await isVerifiedSearchCrawlerAddress('203.0.113.8', failingResolver), false);
});
