import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, BarChart3, ExternalLink, LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import type {
  AnalyticsEntity,
  AnalyticsReport,
  IntegrationStatus,
  SearchConsoleIndexingSnapshot,
  SearchConsoleReport,
  SearchEntity,
  SearchMetric,
  SeoAnalyticsPreset,
  SeoAnalyticsSnapshot,
  SeoLeadCountsSnapshot,
} from '../../../shared/seoAnalytics';
import { AdminSeoGrowthIntelligence } from './AdminSeoGrowthIntelligence';

interface PageMetadata {
  path: string;
  title: string;
  description: string;
  canonical: string;
}

interface IntegrationStatuses {
  searchConsole: IntegrationStatus;
  analytics: IntegrationStatus;
  configuration?: {
    serviceAccountEmail: 'configured' | 'missing';
    serviceAccountPrivateKey: 'configured' | 'missing';
    searchConsoleProperty: 'configured' | 'missing' | 'invalid';
    ga4PropertyId: 'configured' | 'missing' | 'invalid';
  };
}

interface ApiError {
  message?: string;
}

const RANGE_OPTIONS: Array<{ value: SeoAnalyticsPreset; label: string }> = [
  { value: '7d', label: 'Last 7 days' },
  { value: '28d', label: 'Last 28 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: '6m', label: 'Last 6 months' },
  { value: '12m', label: 'Last 12 months' },
  { value: 'custom', label: 'Custom range' },
];

function getDefaultDates(): { startDate: string; endDate: string } {
  const endDate = new Date();
  endDate.setUTCDate(endDate.getUTCDate() - 3);
  const startDate = new Date(endDate);
  startDate.setUTCDate(startDate.getUTCDate() - 27);
  return {
    startDate: startDate.toISOString().slice(0, 10),
    endDate: endDate.toISOString().slice(0, 10),
  };
}

async function responseJson<T>(response: Response): Promise<T> {
  let payload: T & ApiError;
  try {
    payload = await response.json() as T & ApiError;
  } catch {
    throw new Error(`The analytics endpoint returned a non-JSON response (${response.status}).`);
  }
  if (!response.ok) throw new Error(payload.message || `The analytics request failed (${response.status}).`);
  return payload;
}

function formatNumber(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Unavailable';
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
}

function formatPercent(value: number | null | undefined): string {
  return value === null || value === undefined || !Number.isFinite(value)
    ? 'Not comparable'
    : `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;
}

function statusLabel(status: IntegrationStatus | undefined): string {
  if (!status) return 'Checking configuration';
  switch (status.state) {
    case 'connected': return 'Connected';
    case 'configured': return 'Configured · verify access';
    case 'error': return 'Unavailable';
    case 'not-configured': return 'Not connected';
  }
}

function statusClass(status: IntegrationStatus | undefined): string {
  if (status?.state === 'connected') return 'border-emerald-400/40 bg-emerald-950/30 text-emerald-200';
  if (status?.state === 'error') return 'border-rose-400/40 bg-rose-950/30 text-rose-200';
  if (status?.state === 'configured') return 'border-amber-400/40 bg-amber-950/30 text-amber-200';
  return 'border-[#405648] bg-[#101713] text-[#A9B8AD]';
}

function dateTime(value: string | null | undefined): string {
  if (!value) return 'Not synchronized';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? 'Not synchronized'
    : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(parsed);
}

function delta(current: number | null | undefined, previous: number | null | undefined): string {
  if (current === null || current === undefined || previous === null || previous === undefined || previous <= 0) {
    return 'Previous period: not comparable';
  }
  const change = ((current - previous) / previous) * 100;
  return `Previous period: ${change >= 0 ? '+' : ''}${change.toFixed(1)}%`;
}

function metricCard(label: string, value: string, note: string) {
  return (
    <article key={label} className="min-w-0 rounded-xl border border-[#304135] bg-[#101713] p-3">
      <p className="text-[10px] font-medium text-[#A9B8AD]">{label}</p>
      <p className="mt-1 break-words text-lg font-bold text-[#ECF3EE]">{value}</p>
      <p className="mt-1 break-words text-[10px] leading-4 text-[#819087]">{note}</p>
    </article>
  );
}

function TrendChart({
  title,
  data,
  valueKey,
  color,
  formatter = formatNumber,
}: {
  title: string;
  data: Array<Record<string, string | number>>;
  valueKey: string;
  color: string;
  formatter?: (value: number | null | undefined) => string;
}) {
  const values = data.map((item) => Number(item[valueKey])).filter(Number.isFinite);
  const maximum = Math.max(0, ...values);
  const points = values.map((value, index) => {
    const x = values.length < 2 ? 180 : 6 + (index * 348) / (values.length - 1);
    const y = maximum === 0 ? 72 : 72 - (value / maximum) * 58;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const first = data[0]?.date;
  const last = data[data.length - 1]?.date;
  const latest = values.length ? values[values.length - 1] : undefined;
  return (
    <article className="min-w-0 rounded-xl border border-[#304135] bg-[#101713] p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-xs font-semibold text-[#D7E3D9]">{title}</h4>
        <span className="text-[10px] text-[#A9B8AD]">{latest === undefined ? 'No data returned' : formatter(latest)}</span>
      </div>
      <div className="mt-2 overflow-hidden">
        <svg viewBox="0 0 360 84" role="img" aria-label={`${title} date trend`} className="h-24 w-full">
          <line x1="6" y1="72" x2="354" y2="72" stroke="#304135" strokeWidth="1" />
          {points && <polyline points={points} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
        </svg>
      </div>
      <div className="flex justify-between gap-2 text-[9px] text-[#819087]">
        <span>{first || 'No dates'}</span><span>{last || ''}</span>
      </div>
      <p className="mt-1 text-[9px] leading-4 text-[#819087]">Only dates returned by the source API are plotted; omitted dates are not inferred as zero.</p>
    </article>
  );
}

function ownedPageUrl(value: string): string | undefined {
  try {
    const url = new URL(value);
    if (!['www.neargrowads.com', 'neargrowads.com'].includes(url.hostname)) return undefined;
    return `https://www.neargrowads.com${url.pathname}`;
  } catch {
    return undefined;
  }
}

function inspectionStatusLabel(inspection?: SearchConsoleIndexingSnapshot['inspections'][number]): string {
  if (!inspection) return 'Awaiting inspection (not unindexed)';
  if (inspection.error) return 'Unknown or unavailable';
  const coverage = inspection.coverageState?.toLowerCase() || '';
  if (coverage.includes('redirect')) return 'Redirected';
  if (inspection.googleCanonical && inspection.userCanonical &&
    inspection.googleCanonical !== inspection.userCanonical) return 'Canonical mismatch';
  if (coverage.includes('discovered') && coverage.includes('not indexed')) return 'Discovered, not indexed';
  if (coverage.includes('crawled') && coverage.includes('not indexed')) return 'Crawled, not indexed';
  if (coverage.includes('indexed')) return 'Indexed status reported';
  return inspection.indexingState || inspection.coverageState || 'Unknown or unavailable';
}

function SearchMetricTable({ title, rows, labelName }: { title: string; rows: SearchEntity[]; labelName?: string }) {
  return (
    <article className="min-w-0 rounded-xl border border-[#304135] bg-[#101713] p-3">
      <h4 className="text-xs font-semibold text-[#D7E3D9]">{title}</h4>
      {rows.length === 0 ? <p className="mt-2 text-[10px] text-[#819087]">No rows returned for this period.</p> : (
        <div className="mt-2 max-h-80 max-w-full overflow-auto">
          <table className="w-full min-w-[610px] text-left text-[10px]">
            <thead className="text-[#819087]">
              <tr><th className="px-2 py-2">{labelName || 'Query / landing page'}</th><th className="px-2 py-2">Clicks</th><th className="px-2 py-2">Impressions</th><th className="px-2 py-2">CTR</th><th className="px-2 py-2">Avg. position</th><th className="px-2 py-2">Clicks vs prior</th></tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const url = title.includes('landing pages') ? ownedPageUrl(row.label) : undefined;
                return (
                  <tr key={row.label} className="border-t border-[#304135]">
                    <td className="max-w-72 break-all px-2 py-2 text-[#D7E3D9]">
                      {url ? <a href={url} target="_blank" rel="noreferrer" className="underline decoration-[#67D8B7]/50 underline-offset-2">{row.label}<ExternalLink className="ml-1 inline h-3 w-3" /></a> : row.label}
                    </td>
                    <td className="px-2 py-2">{formatNumber(row.clicks)}</td>
                    <td className="px-2 py-2">{formatNumber(row.impressions)}</td>
                    <td className="px-2 py-2">{formatNumber(row.ctr * 100, 2)}%</td>
                    <td className="px-2 py-2">{formatNumber(row.averagePosition, 1)}</td>
                    <td className="px-2 py-2">{formatPercent(row.clicksChangePercent)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}

function AnalyticsTable({ title, rows }: { title: string; rows: AnalyticsEntity[] }) {
  return (
    <article className="min-w-0 rounded-xl border border-[#304135] bg-[#101713] p-3">
      <h4 className="text-xs font-semibold text-[#D7E3D9]">{title}</h4>
      {rows.length === 0 ? <p className="mt-2 text-[10px] text-[#819087]">No rows returned for this period.</p> : (
        <div className="mt-2 max-w-full overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-[10px]">
            <thead className="text-[#819087]"><tr><th className="px-2 py-2">Dimension</th><th className="px-2 py-2">Sessions</th><th className="px-2 py-2">Active users</th><th className="px-2 py-2">Sessions vs prior</th></tr></thead>
            <tbody>{rows.slice(0, 20).map((row) => (
              <tr key={row.label} className="border-t border-[#304135]">
                <td className="max-w-72 break-all px-2 py-2 text-[#D7E3D9]">{row.label || '(not set)'}</td>
                <td className="px-2 py-2">{formatNumber(row.sessions)}</td>
                <td className="px-2 py-2">{formatNumber(row.activeUsers)}</td>
                <td className="px-2 py-2">{formatPercent(row.sessionsChangePercent)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </article>
  );
}

function AnalyticsEventTable({ events }: { events: NonNullable<AnalyticsReport['ctaEvents']> | null }) {
  const labels: Record<string, string> = {
    whatsapp_click: 'WhatsApp clicks',
    phone_click: 'Phone clicks',
    email_click: 'Email clicks',
    consultation_click: 'Consultation clicks',
    quote_request: 'Quote requests (CTA clicks)',
    service_enquiry: 'Service-enquiry events',
  };
  return (
    <article className="min-w-0 rounded-xl border border-[#304135] bg-[#101713] p-3">
      <h4 className="text-xs font-semibold text-[#D7E3D9]">GA4 interaction events · clicks are not submitted enquiries</h4>
      {events === null ? (
        <p className="mt-2 text-[10px] text-[#819087]">The event report is unavailable for this request.</p>
      ) : (
        <div className="mt-2 max-w-full overflow-x-auto">
          <table className="w-full min-w-[400px] text-left text-[10px]">
            <thead className="text-[#819087]"><tr><th className="px-2 py-2">Event</th><th className="px-2 py-2">Current</th><th className="px-2 py-2">Previous</th></tr></thead>
            <tbody>{events.map((event) => (
              <tr key={event.eventName} className="border-t border-[#304135]">
                <td className="px-2 py-2 text-[#D7E3D9]">{labels[event.eventName] || event.eventName}</td>
                <td className="px-2 py-2">{formatNumber(event.count)}</td>
                <td className="px-2 py-2">{formatNumber(event.previousCount)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[9px] leading-4 text-[#819087]">The service-enquiry event may accompany a successful submission and is not added to CTA totals. Only `generate_lead` is the current post-success event; CRM counts remain separate.</p>
    </article>
  );
}

function SearchConsolePanel({ report }: { report: SearchConsoleReport }) {
  const [urlChecks, setUrlChecks] = useState<Record<string, string>>({});
  const [checkingUrls, setCheckingUrls] = useState(false);
  const [urlCheckError, setUrlCheckError] = useState('');
  const [checkedAt, setCheckedAt] = useState('');
  const [indexing, setIndexing] = useState<SearchConsoleIndexingSnapshot>();
  const [loadingIndexing, setLoadingIndexing] = useState(false);
  const [indexingError, setIndexingError] = useState('');

  const loadIndexing = async () => {
    if (loadingIndexing) return;
    setLoadingIndexing(true);
    setIndexingError('');
    try {
      const response = await fetch('/api/admin/seo-analytics/indexing', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      setIndexing(await responseJson<SearchConsoleIndexingSnapshot>(response));
    } catch (reason) {
      setIndexingError(reason instanceof Error ? reason.message : 'Search Console indexing information could not be loaded.');
    } finally {
      setLoadingIndexing(false);
    }
  };

  const checkHistoricalPages = async () => {
    if (checkingUrls) return;
    const pages = report.historicalPages.slice(0, 25).flatMap((page) => {
      const url = ownedPageUrl(page.label);
      return url ? [{ label: page.label, path: new URL(url).pathname }] : [];
    });
    if (!pages.length) {
      setUrlCheckError('No verified NearGrow Ads landing-page URLs are available to check.');
      return;
    }
    setCheckingUrls(true);
    setUrlCheckError('');
    setUrlChecks({});
    try {
      const response = await fetch('/api/admin/seo-analytics/check-urls', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paths: pages.map((page) => page.path) }),
      });
      const data = await responseJson<{ checkedAt: string; results: Array<{ path: string; status: number; destination?: string }> }>(response);
      const results = new Map(data.results.map((result) => [result.path, result]));
      setUrlChecks(Object.fromEntries(pages.map(({ label, path }) => {
        const result = results.get(path);
        if (!result) return [label, 'No response recorded'];
        const status = result.status ? `HTTP ${result.status}` : 'Request failed';
        return [label, result.destination ? `${status} · redirects to ${result.destination}` : status];
      })));
      setCheckedAt(data.checkedAt);
    } catch (reason) {
      setUrlCheckError(reason instanceof Error ? reason.message : 'Production URLs could not be checked.');
    } finally {
      setCheckingUrls(false);
    }
  };

  return (
    <section className="space-y-4" aria-labelledby="gsc-report-heading">
      <article className="rounded-2xl border border-[#304135] bg-[#131D16] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 id="gsc-report-heading" className="text-sm font-bold">Google Search Console</h3>
              <span className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${statusClass(report.status)}`}>{statusLabel(report.status)}</span>
            </div>
            <p className="mt-1 break-all text-[10px] text-[#819087]">Property: {report.status.property || 'not configured'} · last successful sync: {dateTime(report.status.lastSyncedAt)}</p>
            <p className="mt-2 text-xs leading-5 text-[#A9B8AD]">{report.status.message}</p>
          </div>
        </div>
        {report.status.state === 'connected' && report.dataAvailable ? (
          <>
            <p className="mt-3 text-[10px] leading-4 text-[#819087]">Source: Search Console API · {report.startDate} through {report.endDate} · compared with {report.previousStartDate} through {report.previousEndDate}. Query rows may be omitted or truncated by Google.</p>
            <div className="mt-3 grid min-w-0 grid-cols-2 gap-2 xl:grid-cols-3">
              {metricCard('Organic clicks', formatNumber(report.totals?.clicks), delta(report.totals?.clicks, report.previousTotals?.clicks))}
              {metricCard('Impressions', formatNumber(report.totals?.impressions), delta(report.totals?.impressions, report.previousTotals?.impressions))}
              {metricCard('Average CTR', report.totals ? `${formatNumber(report.totals.ctr * 100, 2)}%` : 'Unavailable', 'Search Console aggregate CTR')}
              {metricCard('Average position', formatNumber(report.totals?.averagePosition, 1), 'Average across this property and selected period; not a fixed rank')}
            </div>
            <div className="mt-3 grid min-w-0 gap-3 lg:grid-cols-2">
              <TrendChart title="Search Console clicks by date" data={report.daily} valueKey="clicks" color="#67D8B7" />
              <TrendChart title="Search Console impressions by date" data={report.daily} valueKey="impressions" color="#A4F2CE" />
            </div>
            <div className="mt-3 grid min-w-0 gap-3">
              <SearchMetricTable title="Top search queries" rows={report.topQueries} labelName="Query" />
              <SearchMetricTable title="Top landing pages" rows={report.topPages} labelName="Landing page (query string removed)" />
              <SearchMetricTable title="Declining landing pages vs previous period" rows={report.decliningPages} labelName="Landing page (clicks declined)" />
            </div>
            <div className="mt-3 grid min-w-0 gap-3 lg:grid-cols-2">
              <SearchMetricTable title="Country performance" rows={report.countries} labelName="Country code" />
              <SearchMetricTable title="Device performance" rows={report.devices} labelName="Device" />
            </div>
            <article className="mt-3 rounded-xl border border-[#304135] bg-[#101713] p-3">
              <h4 className="text-xs font-semibold text-[#D7E3D9]">Evidence-based SEO opportunities</h4>
              <p className="mt-1 text-[10px] leading-4 text-[#819087]">Rules are shown with each suggestion: high impressions means at or above the 75th percentile of returned query-page rows, with CTR below the site average; positions are Search Console averages; intent and brand labels use transparent wording heuristics. These are review suggestions, not ranking predictions.</p>
              {report.opportunities.length ? (
                <div className="mt-2 space-y-2">
                  {report.opportunities.slice(0, 30).map((item, index) => (
                    <article key={`${item.query}-${item.page}-${index}`} className="rounded-lg border border-[#304135] p-3">
                      <p className="break-words text-xs font-semibold text-[#D7E3D9]">{item.query}</p>
                      <p className="mt-1 break-all text-[10px] text-[#89DDAA]">{item.page}</p>
                      <p className="mt-1 text-[10px] text-[#A9B8AD]">{formatNumber(item.impressions)} impressions · {formatNumber(item.clicks)} clicks · {formatNumber(item.ctr * 100, 2)}% CTR · average position {formatNumber(item.averagePosition, 1)}</p>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-[10px] leading-4 text-[#B8C7BC]">{item.opportunities.map((suggestion) => <li key={suggestion}>{suggestion}</li>)}</ul>
                    </article>
                  ))}
                </div>
              ) : <p className="mt-2 text-[10px] text-[#819087]">No rows met the displayed review rules in this report. This is not a finding that no SEO opportunities exist.</p>}
            </article>
            <article className="mt-3 rounded-xl border border-[#304135] bg-[#101713] p-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="text-xs font-semibold text-[#D7E3D9]">Historical URL recovery evidence</h4>
                  <p className="mt-1 text-[10px] leading-4 text-[#819087]">Search Console landing pages with clicks in the previous equivalent period. Choose the 6-month range for broader history. Only the top 25 returned, first-party URLs are checked; a 404 is a redirect/content-recovery candidate, not an instruction to redirect it.</p>
                  {checkedAt && <p className="mt-1 text-[10px] text-[#819087]">Production response check: {dateTime(checkedAt)}</p>}
                </div>
                <button type="button" className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#405648] px-3 text-[10px] font-semibold text-[#D7E3D9] disabled:opacity-50" onClick={() => void checkHistoricalPages()} disabled={checkingUrls || !report.historicalPages.length}>
                  {checkingUrls ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Check top 25 URLs
                </button>
              </div>
              {urlCheckError && <p role="alert" className="mt-2 text-[10px] text-rose-200">{urlCheckError}</p>}
              <div className="mt-2 max-h-80 space-y-2 overflow-y-auto">
                {report.historicalPages.slice(0, 25).map((page) => (
                  <div key={page.label} className="grid min-w-0 gap-1 border-t border-[#304135] pt-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <p className="break-all text-[10px] text-[#D7E3D9]">{page.label}</p>
                    <p className="text-[10px] text-[#A9B8AD]">{urlChecks[page.label] || `${formatNumber(page.clicks)} clicks in previous period · not checked`}</p>
                  </div>
                ))}
              </div>
            </article>
            <article className="mt-3 rounded-xl border border-[#304135] bg-[#101713] p-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="text-xs font-semibold text-[#D7E3D9]">Search Console sitemap and index status</h4>
                  <p className="mt-1 text-[10px] leading-4 text-[#819087]">Read-only Search Console sitemap submission details plus the live canonical sitemap. Sitemap aggregate “indexed” counts can lag or conflict with individual URL Inspection evidence and are not treated as an authoritative per-URL index status. URL Inspection is capped at 25 URLs; uninspected URLs are not presumed unindexed. Results are cached for up to one hour; this does not submit a sitemap or request indexing.</p>
                  {indexing && <p className="mt-1 text-[10px] text-[#819087]">Property: {indexing.property} · checked {dateTime(indexing.checkedAt)}</p>}
                </div>
                <button type="button" onClick={() => void loadIndexing()} disabled={loadingIndexing || report.status.state !== 'connected'} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#405648] px-3 text-[10px] font-semibold text-[#D7E3D9] disabled:opacity-50">
                  {loadingIndexing ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Check sitemap &amp; indexing
                </button>
              </div>
              {indexingError && <p role="alert" className="mt-2 text-[10px] text-rose-200">{indexingError}</p>}
              {indexing && (
                <div className="mt-3 space-y-3">
                  <section>
                    <h5 className="text-[10px] font-semibold text-[#D7E3D9]">Submitted sitemaps · {indexing.sitemapState}</h5>
                    {indexing.sitemapError
                      ? <p className="mt-1 text-[10px] text-amber-200">{indexing.sitemapError}</p>
                      : indexing.sitemaps.length
                        ? <div className="mt-1 space-y-2">{indexing.sitemaps.map((sitemap) => (
                          <article key={sitemap.path} className="rounded-lg border border-[#304135] p-2 text-[10px]">
                            <p className="break-all text-[#D7E3D9]">{sitemap.path}</p>
                            <p className="mt-1 text-[#A9B8AD]">Submitted {dateTime(sitemap.lastSubmitted)} · downloaded {dateTime(sitemap.lastDownloaded)} · pending {sitemap.isPending === null ? 'unavailable' : String(sitemap.isPending)} · sitemap index {sitemap.isSitemapsIndex === null ? 'unavailable' : String(sitemap.isSitemapsIndex)} · errors {formatNumber(sitemap.errors)} · warnings {formatNumber(sitemap.warnings)}</p>
                            {sitemap.contents.map((content) => <p key={content.type} className="mt-1 text-[#819087]">{content.type}: {formatNumber(content.indexed)} indexed / {formatNumber(content.submitted)} submitted</p>)}
                          </article>
                        ))}</div>
                        : <p className="mt-1 text-[10px] text-amber-200">Search Console returned no submitted sitemap for this property. The public sitemap endpoint can still be available.</p>}
                  </section>
                  <section>
                    <h5 className="text-[10px] font-semibold text-[#D7E3D9]">Canonical sitemap URLs · {indexing.publicSitemapUrls.length} listed · {indexing.inspections.length} inspected · {indexing.urlsAwaitingInspection.length} awaiting</h5>
                    {indexing.publicSitemapError && <p className="mt-1 text-[10px] text-amber-200">Public sitemap unavailable: {indexing.publicSitemapError}</p>}
                    {!indexing.publicSitemapError && indexing.publicSitemapUrls.length === 0 && <p className="mt-1 text-[10px] text-amber-200">The public sitemap was available but contained no valid canonical URLs.</p>}
                    <div className="mt-1 max-h-96 space-y-2 overflow-y-auto">
                      {indexing.publicSitemapUrls.map((url) => {
                        const inspection = indexing.inspections.find((item) => item.url === url);
                        const canonicalMismatch = inspection?.googleCanonical && inspection.userCanonical &&
                          inspection.googleCanonical !== inspection.userCanonical;
                        return (
                          <article key={url} className="rounded-lg border border-[#304135] p-2 text-[10px]">
                            <p className="break-all text-[#D7E3D9]">{url}</p>
                            <p className="mt-1 text-[#A9B8AD]">{inspectionStatusLabel(inspection)}</p>
                            {!inspection
                              ? null
                              : inspection.error
                                ? <p className="mt-1 text-amber-200">{inspection.error}</p>
                              : <>
                                <p className="mt-1 text-[#A9B8AD]">{inspection.indexingState || 'Index state unavailable'} · {inspection.coverageState || 'Coverage unavailable'}</p>
                                <p className="mt-1 text-[#819087]">Robots {inspection.robotsTxtState || 'unavailable'} · fetch {inspection.pageFetchState || 'unavailable'} · last crawl {dateTime(inspection.lastCrawlTime)}</p>
                                <p className={canonicalMismatch ? 'mt-1 break-all text-amber-200' : 'mt-1 break-all text-[#819087]'}>Google canonical: {inspection.googleCanonical || 'Unavailable'} · user canonical: {inspection.userCanonical || 'Unavailable'}</p>
                                {inspection.sitemaps.length > 0 && <p className="mt-1 break-all text-[#819087]">Sitemaps: {inspection.sitemaps.join(', ')}</p>}
                              </>}
                          </article>
                        );
                      })}
                    </div>
                  </section>
                </div>
              )}
            </article>
          </>
        ) : report.status.state === 'connected' ? (
          <p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-950/20 p-3 text-xs text-amber-100">The API accepted this property, but returned no rows for the selected dates. No zero-valued performance is inferred.</p>
        ) : null}
        <ul className="mt-3 list-disc space-y-1 pl-4 text-[10px] leading-4 text-[#819087]">{report.limitations.map((item) => <li key={item}>{item}</li>)}</ul>
      </article>
    </section>
  );
}

function Ga4Panel({ report }: { report: AnalyticsReport }) {
  return (
    <section className="space-y-4" aria-labelledby="ga4-report-heading">
      <article className="rounded-2xl border border-[#304135] bg-[#131D16] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 id="ga4-report-heading" className="text-sm font-bold">Google Analytics 4</h3>
              <span className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${statusClass(report.status)}`}>{statusLabel(report.status)}</span>
            </div>
            <p className="mt-1 break-all text-[10px] text-[#819087]">Property: {report.status.property || 'not configured'} · last successful sync: {dateTime(report.status.lastSyncedAt)}</p>
            <p className="mt-2 text-xs leading-5 text-[#A9B8AD]">{report.status.message}</p>
          </div>
        </div>
        {report.status.state === 'connected' && report.dataAvailable ? (
          <>
            <p className="mt-3 text-[10px] leading-4 text-[#819087]">Source: GA4 Data API · {report.startDate} through {report.endDate} · compared with {report.previousStartDate} through {report.previousEndDate}. GA4 uses the property reporting timezone.</p>
            <p className="mt-2 text-[10px] leading-4 text-[#819087]">Values show data returned for the selected property window. A recent-only daily/metric row set does not prove that an older period had zero activity; if the API has no older rows, confirm property creation and available-history coverage in GA4 Admin.</p>
            <div className="mt-3 grid min-w-0 grid-cols-2 gap-2 xl:grid-cols-6">
              {metricCard('Active users', formatNumber(report.totals?.activeUsers), delta(report.totals?.activeUsers, report.previousTotals?.activeUsers))}
              {metricCard('Sessions', formatNumber(report.totals?.sessions), delta(report.totals?.sessions, report.previousTotals?.sessions))}
              {metricCard('Organic Search sessions', formatNumber(report.organicSessions), delta(report.organicSessions, report.previousOrganicSessions))}
              {metricCard('Engaged sessions', formatNumber(report.totals?.engagedSessions), delta(report.totals?.engagedSessions, report.previousTotals?.engagedSessions))}
              {metricCard('CTA click events', formatNumber(report.ctaClickEvents), delta(report.ctaClickEvents, report.previousCtaClickEvents))}
              {metricCard('generate_lead events', formatNumber(report.generateLeadEvents), `Key events: ${formatNumber(report.generateLeadKeyEvents)} · organic events: ${formatNumber(report.organicGenerateLeadEvents)}`)}
            </div>
            <div className="mt-3">
              <AnalyticsEventTable events={report.ctaEvents} />
            </div>
            <div className="mt-3 grid min-w-0 gap-3 lg:grid-cols-2">
              <TrendChart title="GA4 sessions by date" data={report.daily} valueKey="sessions" color="#67D8B7" />
              <TrendChart title="GA4 Organic Search sessions by date" data={report.daily} valueKey="organicSessions" color="#A4F2CE" />
              <TrendChart title="GA4 generate_lead events by date" data={report.daily} valueKey="generateLeadEvents" color="#F6C66A" />
            </div>
            <div className="mt-3 grid min-w-0 gap-3">
              <AnalyticsTable title="Traffic acquisition channels · GA4 session default channel group" rows={report.channels} />
              <AnalyticsTable title="Landing pages · GA4" rows={report.landingPages} />
              <AnalyticsTable title="Organic Search landing pages · GA4 filter" rows={report.organicLandingPages} />
            </div>
            <div className="mt-3 grid min-w-0 gap-3 lg:grid-cols-2">
              <AnalyticsTable title="Device categories · GA4" rows={report.devices} />
              <AnalyticsTable title="Countries · GA4" rows={report.countries} />
            </div>
            <p className="mt-3 rounded-lg border border-[#304135] bg-[#101713] p-3 text-[10px] leading-4 text-[#A9B8AD]">CTA clicks are engagement events, not enquiries. A generate_lead event is sent only after the API confirms a saved enquiry and the visitor has analytics consent. GA4 counts are not merged with CRM lead records or Search Console clicks.</p>
          </>
        ) : report.status.state === 'connected' ? (
          <p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-950/20 p-3 text-xs text-amber-100">The API accepted this property, but returned no rows for the selected dates. No zero-valued usage is inferred.</p>
        ) : null}
        <ul className="mt-3 list-disc space-y-1 pl-4 text-[10px] leading-4 text-[#819087]">{report.limitations.map((item) => <li key={item}>{item}</li>)}</ul>
      </article>
    </section>
  );
}

function LeadDatabaseComparison({
  report,
  leadCounts,
  loading,
  error,
}: {
  report: AnalyticsReport;
  leadCounts?: SeoLeadCountsSnapshot;
  loading: boolean;
  error: string;
}) {
  const analyticsAvailable = report.status.state === 'connected' && report.dataAvailable;
  return (
    <article className="rounded-2xl border border-[#304135] bg-[#131D16] p-4 sm:p-5">
      <h3 className="text-sm font-bold">Lead acquisition evidence · CRM and GA4 remain separate</h3>
      <p className="mt-1 text-[10px] leading-4 text-[#819087]">
        Calendar window: {leadCounts?.startDate || report.startDate} through {leadCounts?.endDate || report.endDate}. Database records use {leadCounts?.timeZone || 'Asia/Kolkata'}; GA4 uses its property timezone. These aggregate counts are not user-matched and do not establish channel attribution.
      </p>
      {error && <p role="alert" className="mt-2 text-[10px] text-rose-200">{error}</p>}
      <div className="mt-3 grid min-w-0 grid-cols-2 gap-2 xl:grid-cols-4">
        {metricCard(
          'Confirmed lead records · database',
          loading ? 'Loading' : leadCounts ? formatNumber(leadCounts.count) : 'Unavailable',
          leadCounts?.storage === 'memory'
            ? 'Process-local memory only; not a complete production database.'
            : leadCounts?.storage === 'supabase' ? 'Aggregate count only; no personal records returned.' : 'No aggregate database count is available.',
        )}
        {metricCard('generate_lead events · GA4', analyticsAvailable ? formatNumber(report.generateLeadEvents) : 'Unavailable', 'Reported by the GA4 Data API; zero is distinct from an unavailable report.')}
        {metricCard('Organic generate_lead events · GA4', analyticsAvailable ? formatNumber(report.organicGenerateLeadEvents) : 'Unavailable', 'GA4 session channel attribution only; not joined to CRM records.')}
        {metricCard('generate_lead key events · GA4', analyticsAvailable ? formatNumber(report.generateLeadKeyEvents) : 'Unavailable', 'Configure as a key event in GA4 Admin if not already marked.')}
        {metricCard('Qualified CRM leads', 'Unavailable', 'The existing aggregate CRM report does not expose a verified qualification status; this is not zero.')}
        {metricCard('Confirmed client conversions', 'Unavailable', 'No verified client-conversion status is present in the current reporting model.')}
      </div>
      {leadCounts?.storage === 'memory' && <p className="mt-2 rounded-lg border border-amber-400/30 bg-amber-950/20 p-3 text-[10px] leading-4 text-amber-100">This server is using process-local lead storage. The count is incomplete and must not be interpreted as the Leads Database total.</p>}
    </article>
  );
}

export function AdminSeoSearchPerformance({ pageMetadata }: { pageMetadata: PageMetadata[] }) {
  const defaultDates = useMemo(getDefaultDates, []);
  const [range, setRange] = useState<SeoAnalyticsPreset>('28d');
  const [customStartDate, setCustomStartDate] = useState(defaultDates.startDate);
  const [customEndDate, setCustomEndDate] = useState(defaultDates.endDate);
  const [statuses, setStatuses] = useState<IntegrationStatuses>();
  const [snapshot, setSnapshot] = useState<SeoAnalyticsSnapshot>();
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [loadingReport, setLoadingReport] = useState(false);
  const [error, setError] = useState('');
  const [leadCounts, setLeadCounts] = useState<SeoLeadCountsSnapshot>();
  const [leadCountLoading, setLeadCountLoading] = useState(false);
  const [leadCountError, setLeadCountError] = useState('');

  const loadStatus = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch('/api/admin/seo-analytics/status', {
      credentials: 'same-origin',
      cache: 'no-store',
      ...(signal ? { signal } : {}),
    });
    const data = await responseJson<IntegrationStatuses>(response);
    setStatuses(data);
    return data;
  }, []);

  const loadReport = useCallback(async (selectedRange: SeoAnalyticsPreset = range) => {
    if (selectedRange === 'custom' && customStartDate > customEndDate) {
      setError('The custom start date must be on or before its end date.');
      return;
    }
    setLoadingReport(true);
    setError('');
    const query = new URLSearchParams({ range: selectedRange });
    if (selectedRange === 'custom') {
      query.set('startDate', customStartDate);
      query.set('endDate', customEndDate);
    }
    try {
      const response = await fetch(`/api/admin/seo-analytics/report?${query}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const data = await responseJson<SeoAnalyticsSnapshot>(response);
      setSnapshot(data);
      setStatuses((current) => ({
        searchConsole: data.searchConsole.status,
        analytics: data.analytics.status,
        ...(current?.configuration ? { configuration: current.configuration } : {}),
      }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The Google reports could not be loaded.');
    } finally {
      setLoadingReport(false);
    }
  }, [customEndDate, customStartDate, range]);

  useEffect(() => {
    if (!snapshot) return;
    const controller = new AbortController();
    const query = new URLSearchParams({
      startDate: snapshot.ranges.startDate,
      endDate: snapshot.ranges.endDate,
    });
    setLeadCountLoading(true);
    setLeadCountError('');
    void fetch(`/api/admin/seo-analytics/lead-counts?${query}`, {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((response) => responseJson<SeoLeadCountsSnapshot>(response))
      .then(setLeadCounts)
      .catch((reason: unknown) => {
        if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
          setLeadCounts(undefined);
          setLeadCountError(reason instanceof Error ? reason.message : 'Aggregate lead counts are temporarily unavailable.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLeadCountLoading(false);
      });
    return () => controller.abort();
  }, [snapshot?.generatedAt]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingStatus(true);
    void loadStatus(controller.signal)
      .catch((reason: unknown) => {
        if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
          setError(reason instanceof Error ? reason.message : 'Google integration status could not be loaded.');
        }
      })
      .finally(() => setLoadingStatus(false));
    return () => controller.abort();
  }, [loadStatus]);

  const canSync = Boolean(statuses &&
    (statuses.searchConsole.state === 'configured' || statuses.searchConsole.state === 'connected' ||
      statuses.analytics.state === 'configured' || statuses.analytics.state === 'connected' ||
      (statuses.configuration?.serviceAccountEmail === 'configured' &&
        statuses.configuration.serviceAccountPrivateKey === 'configured' &&
        (statuses.configuration.searchConsoleProperty === 'configured' ||
          statuses.configuration.ga4PropertyId === 'configured'))));

  return (
    <div className="space-y-4">
      <article className="rounded-2xl border border-[#304135] bg-[#131D16] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#67D8B7]" />
              <h3 className="text-sm font-bold">Live organic performance</h3>
            </div>
            <p className="mt-1 text-xs leading-5 text-[#A9B8AD]">Search Console clicks/impressions/position and GA4 users/sessions/events are separate sources and are never added together. Reports are read-only and fetched only for the authorized primary owner.</p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#405648] px-2 py-1 text-[10px] text-[#A9B8AD]"><ShieldCheck className="h-3 w-3" /> Owner access</span>
        </div>
        <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-[minmax(160px,1fr)_minmax(130px,1fr)_minmax(130px,1fr)_auto] sm:items-end">
          <label className="min-w-0 text-[10px] text-[#A9B8AD]">
            Reporting period
            <select value={range} onChange={(event) => setRange(event.target.value as SeoAnalyticsPreset)} className="mt-1 min-h-10 w-full rounded-lg border border-[#405648] bg-[#101713] px-2 text-xs text-[#ECF3EE]">
              {RANGE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          {range === 'custom' ? (
            <>
              <label className="min-w-0 text-[10px] text-[#A9B8AD]">Start date<input type="date" value={customStartDate} onChange={(event) => setCustomStartDate(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[#405648] bg-[#101713] px-2 text-xs text-[#ECF3EE]" /></label>
              <label className="min-w-0 text-[10px] text-[#A9B8AD]">End date<input type="date" value={customEndDate} onChange={(event) => setCustomEndDate(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[#405648] bg-[#101713] px-2 text-xs text-[#ECF3EE]" /></label>
            </>
          ) : <p className="text-[10px] leading-4 text-[#819087]">Preset ranges end three days ago to reduce partial Search Console data.</p>}
          <button type="button" onClick={() => void loadReport()} disabled={!canSync || loadingReport || loadingStatus} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#405648] px-3 py-2 text-xs font-semibold text-[#D7E3D9] hover:border-[#67D8B7] disabled:cursor-not-allowed disabled:opacity-50">
            {loadingReport || loadingStatus ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            {snapshot ? 'Refresh report' : 'Load real data'}
          </button>
        </div>
        <p className="mt-2 text-[10px] leading-4 text-[#819087]">Comparisons use the immediately previous equivalent number of days. Search Console data is normally delayed by 2–3 days; custom ranges can include incomplete recent data. Repeated report requests are cached server-side for 10 minutes.</p>
        {snapshot && <p className="mt-1 text-[10px] text-[#819087]">Report generated: {dateTime(snapshot.generatedAt)} · Google reports are aggregated in memory only and are not persisted.</p>}
        {error && <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-950/25 p-3 text-xs leading-5 text-rose-200"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
        {loadingStatus && <p role="status" className="mt-3 text-xs text-[#A9B8AD]">Checking server-side integration configuration…</p>}
        {!loadingStatus && statuses && (
          <>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {(['searchConsole', 'analytics'] as const).map((key) => (
                <div key={key} className="min-w-0 rounded-xl border border-[#304135] bg-[#101713] p-3">
                  <p className="text-[10px] font-semibold text-[#D7E3D9]">{key === 'searchConsole' ? 'Search Console' : 'GA4'} · {statusLabel(statuses[key])}</p>
                  <p className="mt-1 break-all text-[10px] text-[#819087]">{statuses[key].property || 'Property not configured'} · last successful sync: {dateTime(statuses[key].lastSyncedAt)}</p>
                  <p className="mt-1 text-[10px] leading-4 text-[#A9B8AD]">{statuses[key].message}</p>
                </div>
              ))}
            </div>
            {statuses.configuration && (
              <div className="mt-2 rounded-xl border border-[#304135] bg-[#101713] p-3">
                <p className="text-[10px] font-semibold text-[#D7E3D9]">Server environment-variable presence</p>
                <div className="mt-2 grid gap-1 text-[10px] sm:grid-cols-2">
                  {([
                    ['GOOGLE_SERVICE_ACCOUNT_EMAIL', statuses.configuration.serviceAccountEmail],
                    ['GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY', statuses.configuration.serviceAccountPrivateKey],
                    ['GOOGLE_SEARCH_CONSOLE_PROPERTY', statuses.configuration.searchConsoleProperty],
                    ['GOOGLE_GA4_PROPERTY_ID', statuses.configuration.ga4PropertyId],
                  ] as const).map(([name, value]) => (
                    <p key={name} className={value === 'configured' ? 'text-emerald-300' : value === 'missing' ? 'text-amber-200' : 'text-rose-200'}>
                      {name}: {value}
                    </p>
                  ))}
                </div>
                <p className="mt-1 text-[9px] leading-4 text-[#819087]">Values are never returned. Presence is not proof of valid credentials or property access; a successful report verifies access.</p>
              </div>
            )}
          </>
        )}
      </article>
      {snapshot ? (
        <>
          <SearchConsolePanel report={snapshot.searchConsole} />
          {snapshot.searchConsole.status.state === 'connected' && (
            <AdminSeoGrowthIntelligence snapshot={snapshot} pageMetadata={pageMetadata} />
          )}
          <Ga4Panel report={snapshot.analytics} />
          <LeadDatabaseComparison
            report={snapshot.analytics}
            leadCounts={leadCounts}
            loading={leadCountLoading}
            error={leadCountError}
          />
        </>
      ) : (
        <article className="rounded-2xl border border-[#304135] bg-[#131D16] p-4 text-xs leading-5 text-[#A9B8AD]">
          No live report is loaded. Configure server-only Google credentials and property access, then load a report. CSV imports below are historical previews and are not live synchronization.
        </article>
      )}
    </div>
  );
}
