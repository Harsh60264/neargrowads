import type { LookupAddress } from 'node:dns';
import { lookup, reverse } from 'node:dns/promises';
import { isIP } from 'node:net';
import { normalizeSecuritySourceIp } from './securityMonitoring';

const SEARCH_CRAWLER_SUFFIXES = ['.googlebot.com', '.google.com', '.search.msn.com'];
const DNS_TIMEOUT_MS = 1500;

export interface SearchCrawlerDnsResolver {
  reverse(address: string): Promise<string[]>;
  lookup(hostname: string, options: { all: true; verbatim: true }): Promise<LookupAddress[]>;
}

const defaultResolver: SearchCrawlerDnsResolver = { reverse, lookup };

async function withDnsTimeout<T>(operation: Promise<T>): Promise<T | undefined> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<undefined>((resolve) => {
        timeoutId = setTimeout(() => resolve(undefined), DNS_TIMEOUT_MS);
      }),
    ]);
  } catch {
    return undefined;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export async function isVerifiedSearchCrawlerAddress(
  address: string,
  resolver: SearchCrawlerDnsResolver = defaultResolver,
): Promise<boolean> {
  const normalizedAddress = normalizeSecuritySourceIp(address);
  if (!normalizedAddress || !isIP(normalizedAddress)) return false;
  const hostnames = await withDnsTimeout(resolver.reverse(normalizedAddress));
  if (!hostnames?.length) return false;

  for (const rawHostname of hostnames) {
    const hostname = rawHostname.toLowerCase().replace(/\.$/, '');
    if (!SEARCH_CRAWLER_SUFFIXES.some((suffix) => hostname.endsWith(suffix))) continue;
    const addresses = await withDnsTimeout(resolver.lookup(hostname, { all: true, verbatim: true }));
    if (addresses?.some((entry) => normalizeSecuritySourceIp(entry.address) === normalizedAddress)) {
      return true;
    }
  }
  return false;
}
