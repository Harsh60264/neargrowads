import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, ExternalLink, LoaderCircle, RefreshCw } from 'lucide-react';
import type {
  SearchConsoleQueryFilters,
  SearchConsoleQueryPageReport,
  SearchConsoleQueryPageRow,
  SearchEntity,
  SearchIntent,
  SeoAnalyticsSnapshot,
} from '../../../shared/seoAnalytics';
import { matchSeoContentTopics, SEO_CONTENT_STRATEGY } from '../../data/seoContentStrategy';

interface PageMetadata {
  path: string;
  title: string;
  description: string;
  canonical: string;
}

interface Props {
  snapshot: SeoAnalyticsSnapshot;
  pageMetadata: PageMetadata[];
}

type ReviewStatus = 'Needs review' | 'Reviewed' | 'Deferred';

const INTENT_LABELS: Record<SearchIntent, string> = {
  informational: 'Informational',
  'commercial-investigation': 'Commercial investigation',
  transactional: 'Transactional',
  navigational: 'Navigational',
  unknown: 'Unknown',
};

const COUNTRY_NAMES: Record<string, string> = {
  ind: 'India',
  usa: 'United States',
  gbr: 'United Kingdom',
  can: 'Canada',
  aus: 'Australia',
  are: 'United Arab Emirates',
  sgp: 'Singapore',
};

const INTENT_OPTIONS: SearchIntent[] = [
  'informational',
  'commercial-investigation',
  'transactional',
  'navigational',
  'unknown',
];

const SERVICE_PAGE_PATHS = [
  { name: 'Google Business Profile', path: '/services/google-business-profile' },
  { name: 'Local SEO', path: '/services/local-seo' },
  { name: 'Google Ads', path: '/services/google-ads' },
  { name: 'Social Media Marketing', path: '/services/social-media-marketing' },
  { name: 'Website Development', path: '/services/website-development' },
  { name: 'SEO and Content Marketing', path: '/services/seo-content-marketing' },
  { name: 'AI Automation', path: '/services/ai-automation' },
  { name: 'Marketing Consultation', path: '/services/marketing-consultation' },
];

function countryName(code: string): string {
  return COUNTRY_NAMES[code.toLowerCase()] || code.toUpperCase();
}

function number(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Unavailable';
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
}

function percent(value: number | null | undefined): string {
  return value === null || value === undefined || !Number.isFinite(value)
    ? 'Not comparable'
    : `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;
}

function rowKey(row: SearchConsoleQueryPageRow): string {
  return `${row.query}\u0000${row.page}\u0000${row.country}\u0000${row.device}`;
}

export function escapeSeoCsvCell(value: string | number): string {
  const text = String(value);
  const safeText = typeof value === 'string' && /^[\s\uFEFF]*[=+\-@]/u.test(text)
    ? `'${text}`
    : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

async function responseJson<T>(response: Response): Promise<T> {
  let payload: T & { message?: string };
  try {
    payload = await response.json() as T & { message?: string };
  } catch {
    throw new Error(`The filtered Search Console report returned a non-JSON response (${response.status}).`);
  }
  if (!response.ok) {
    const message = response.status === 401
      ? 'Your admin session has expired. Sign in again to continue.'
      : response.status === 403
        ? 'Your account does not have permission to view this Search Console report.'
        : payload.message || `The filtered Search Console report failed (${response.status}).`;
    throw new Error(message);
  }
  return payload;
}

function snippetForPage(page: string, pageMetadata: PageMetadata[]): PageMetadata | undefined {
  try {
    const path = new URL(page).pathname;
    return pageMetadata.find((item) => item.path === path);
  } catch {
    return undefined;
  }
}

function MetricList({ title, rows }: { title: string; rows: SearchEntity[] }) {
  return (
    <article className="min-w-0 rounded-xl border border-[#304135] bg-[#101713] p-3">
      <h4 className="text-[10px] font-semibold text-[#D7E3D9]">{title}</h4>
      {rows.length ? (
        <div className="mt-1 max-h-60 overflow-auto">
          <table className="w-full min-w-[400px] text-left text-[9px]">
            <thead className="text-[#819087]"><tr><th className="px-2 py-1">Query / page</th><th className="px-2 py-1">Clicks</th><th className="px-2 py-1">Impressions</th><th className="px-2 py-1">CTR</th><th className="px-2 py-1">Position</th></tr></thead>
            <tbody>{rows.slice(0, 25).map((row) => (
              <tr key={row.label} className="border-t border-[#304135]">
                <td className="max-w-56 break-all px-2 py-1 text-[#D7E3D9]">{row.label}</td>
                <td className="px-2 py-1">{number(row.clicks)}</td>
                <td className="px-2 py-1">{number(row.impressions)}</td>
                <td className="px-2 py-1">{number(row.ctr * 100, 2)}%</td>
                <td className="px-2 py-1">{number(row.averagePosition, 1)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <p className="mt-1 text-[9px] text-[#819087]">No rows returned under the selected filters.</p>}
    </article>
  );
}

function actionPriority(row: SearchConsoleQueryPageRow, intent: SearchIntent, hasContentMatch: boolean): string {
  if (['commercial-investigation', 'transactional'].includes(intent) &&
    row.averagePosition >= 4 && row.averagePosition <= 20) return 'High-value commercial opportunity';
  if (row.opportunities.some((item) => item.startsWith('CTR is below'))) return 'CTR improvement';
  if (hasContentMatch) return 'Content opportunity';
  if (row.country !== 'ind' && row.relevantService &&
    ['commercial-investigation', 'transactional'].includes(intent)) return 'International market opportunity';
  return 'Monitoring required';
}

function actionConfidence(row: SearchConsoleQueryPageRow): string {
  if (row.impressions >= 100 && row.ctrCohortCtr !== null) return 'High';
  if (row.impressions >= 25) return 'Medium';
  return 'Low';
}

export function AdminSeoGrowthIntelligence({ snapshot, pageMetadata }: Props) {
  const [country, setCountry] = useState('');
  const [device, setDevice] = useState('');
  const [page, setPage] = useState('');
  const [query, setQuery] = useState('');
  const [minimumImpressions, setMinimumImpressions] = useState(10);
  const [ctrBelowCohortPercent, setCtrBelowCohortPercent] = useState(75);
  const [report, setReport] = useState<SearchConsoleQueryPageReport>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pageNumber, setPageNumber] = useState(0);
  const [intentOverrides, setIntentOverrides] = useState<Record<string, SearchIntent>>({});
  const [reviewStatuses, setReviewStatuses] = useState<Record<string, ReviewStatus>>({});

  const countryOptions = useMemo(() => {
    const codes = new Set([
      'ind', 'usa', 'gbr', 'can', 'aus', 'are', 'sgp',
      ...snapshot.searchConsole.countries.map((item) => item.label.toLowerCase()),
    ]);
    return [...codes].sort((a, b) => countryName(a).localeCompare(countryName(b)));
  }, [snapshot.searchConsole.countries]);

  const allContentOpportunities = useMemo(() => report
    ? matchSeoContentTopics(report.rows.map((row) => ({
      ...row,
      searchIntent: intentOverrides[rowKey(row)] || row.searchIntent,
    })))
    : [], [intentOverrides, report]);
  const contentOpportunities = allContentOpportunities.slice(0, 10);
  const contentTopicIds = useMemo(
    () => new Set(allContentOpportunities.map((item) => item.topic.id)),
    [allContentOpportunities],
  );
  const matchedTopicForRow = useMemo(() => {
    const matches = new Map<string, string>();
    allContentOpportunities.forEach((opportunity) => opportunity.matchedRows.forEach((row) => {
      if (!matches.has(rowKey(row))) matches.set(rowKey(row), opportunity.topic.id);
    }));
    return matches;
  }, [allContentOpportunities]);

  const actions = useMemo(() => (report?.rows ?? []).flatMap((row) => {
    const key = rowKey(row);
    const intent = intentOverrides[key] || row.searchIntent;
    const hasContentMatch = Boolean(matchedTopicForRow.get(key));
    if (!row.opportunities.length && !hasContentMatch) return [];
    return [{
      key,
      row,
      intent,
      hasContentMatch,
      priority: actionPriority(row, intent, hasContentMatch),
      confidence: actionConfidence(row),
    }];
  }).sort((a, b) => {
    const rank = (value: string) => value === 'High-value commercial opportunity' ? 0
      : value === 'CTR improvement' ? 1
        : value === 'International market opportunity' ? 2
          : value === 'Content opportunity' ? 3 : 4;
    return rank(a.priority) - rank(b.priority) || b.row.impressions - a.row.impressions;
  }).slice(0, 30), [intentOverrides, matchedTopicForRow, report]);

  const runReport = async () => {
    if (minimumImpressions < 1 || minimumImpressions > 10_000 ||
      ctrBelowCohortPercent < 25 || ctrBelowCohortPercent > 100) {
      setError('Use a minimum-impression threshold from 1 to 10,000 and a CTR comparison from 25% to 100%.');
      return;
    }
    setLoading(true);
    setError('');
    const body: Record<string, string | number> = {
      range: snapshot.ranges.preset,
      startDate: snapshot.ranges.startDate,
      endDate: snapshot.ranges.endDate,
      minimumImpressions,
      ctrBelowCohortPercent,
    };
    if (country) body.country = country;
    if (device) body.device = device;
    if (page.trim()) body.page = page.trim();
    if (query.trim()) body.query = query.trim();
    try {
      const response = await fetch('/api/admin/seo-analytics/query-pages', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await responseJson<SearchConsoleQueryPageReport>(response);
      setReport(data);
      setPageNumber(0);
      setIntentOverrides({});
      setReviewStatuses({});
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The filtered Search Console report could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  const exportCsv = () => {
    if (!report) return;
    const columns = [
      'query', 'page', 'country', 'device', 'search intent', 'branded',
      'clicks', 'impressions', 'ctr', 'average position', 'previous clicks',
      'previous impressions', 'click change percent', 'impression change percent',
      'relevant service', 'opportunities',
    ];
    const lines = [
      columns.map(escapeSeoCsvCell).join(','),
      ...report.rows.map((row) => {
        const key = rowKey(row);
        const values = [
          row.query,
          row.page,
          row.country,
          row.device,
          intentOverrides[key] || row.searchIntent,
          row.isBranded ? 'Branded heuristic' : 'Non-branded heuristic',
          row.clicks,
          row.impressions,
          row.ctr,
          row.averagePosition,
          row.previousMetrics?.clicks ?? '',
          row.previousMetrics?.impressions ?? '',
          row.clicksChangePercent ?? '',
          row.impressionsChangePercent ?? '',
          row.relevantService || '',
          row.opportunities.join('; '),
        ];
        return values.map(escapeSeoCsvCell).join(',');
      }),
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `neargrow-search-query-pages-${report.ranges.startDate}-to-${report.ranges.endDate}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const rows = report?.rows ?? [];
  const pageSize = 25;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const visibleRows = rows.slice(pageNumber * pageSize, (pageNumber + 1) * pageSize);
  const selectedFilters: SearchConsoleQueryFilters = report?.filters ?? {};

  return (
    <section className="rounded-2xl border border-[#304135] bg-[#131D16] p-4 sm:p-5" aria-labelledby="seo-growth-intelligence-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id="seo-growth-intelligence-heading" className="text-sm font-bold">Global SEO Growth Intelligence</h3>
          <p className="mt-1 max-w-4xl text-[10px] leading-4 text-[#A9B8AD]">
            Explore Search Console query/page/country/device combinations. Intent, brand, service, and cannibalization labels are heuristics; all recommendations are owner-review-only.
          </p>
        </div>
        <button type="button" onClick={runReport} disabled={loading || snapshot.searchConsole.status.state !== 'connected'} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#405648] px-3 text-[10px] font-semibold text-[#D7E3D9] hover:border-[#67D8B7] disabled:cursor-not-allowed disabled:opacity-50">
          {loading ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          {report ? 'Refresh query analysis' : 'Load query analysis'}
        </button>
      </div>

      <div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-6">
        <label className="min-w-0 text-[10px] text-[#A9B8AD]">
          Country
          <select value={country} onChange={(event) => setCountry(event.target.value)} className="mt-1 min-h-9 w-full rounded-lg border border-[#405648] bg-[#101713] px-2 text-[10px] text-[#ECF3EE]">
            <option value="">Worldwide</option>
            {countryOptions.map((code) => <option value={code} key={code}>{countryName(code)} ({code})</option>)}
          </select>
        </label>
        <label className="min-w-0 text-[10px] text-[#A9B8AD]">
          Device
          <select value={device} onChange={(event) => setDevice(event.target.value)} className="mt-1 min-h-9 w-full rounded-lg border border-[#405648] bg-[#101713] px-2 text-[10px] text-[#ECF3EE]">
            <option value="">All devices</option>
            <option value="DESKTOP">Desktop</option>
            <option value="MOBILE">Mobile</option>
            <option value="TABLET">Tablet</option>
          </select>
        </label>
        <label className="min-w-0 text-[10px] text-[#A9B8AD]">
          Page (exact URL)
          <input value={page} onChange={(event) => setPage(event.target.value)} list="seo-page-options" maxLength={2048} placeholder="https://www.neargrowads.com/..." className="mt-1 min-h-9 w-full min-w-0 rounded-lg border border-[#405648] bg-[#101713] px-2 text-[10px] text-[#ECF3EE]" />
          <datalist id="seo-page-options">{snapshot.searchConsole.topPages.map((item) => <option key={item.label} value={item.label} />)}</datalist>
        </label>
        <label className="min-w-0 text-[10px] text-[#A9B8AD]">
          Query contains
          <input value={query} onChange={(event) => setQuery(event.target.value)} maxLength={128} placeholder="Search term" className="mt-1 min-h-9 w-full min-w-0 rounded-lg border border-[#405648] bg-[#101713] px-2 text-[10px] text-[#ECF3EE]" />
        </label>
        <label className="min-w-0 text-[10px] text-[#A9B8AD]">
          Minimum impressions
          <input type="number" min={1} max={10_000} step={1} value={minimumImpressions} onChange={(event) => setMinimumImpressions(Number(event.target.value))} className="mt-1 min-h-9 w-full rounded-lg border border-[#405648] bg-[#101713] px-2 text-[10px] text-[#ECF3EE]" />
        </label>
        <label className="min-w-0 text-[10px] text-[#A9B8AD]">
          CTR cohort threshold (%)
          <input type="number" min={25} max={100} step={5} value={ctrBelowCohortPercent} onChange={(event) => setCtrBelowCohortPercent(Number(event.target.value))} className="mt-1 min-h-9 w-full rounded-lg border border-[#405648] bg-[#101713] px-2 text-[10px] text-[#ECF3EE]" />
        </label>
      </div>
      <p className="mt-2 text-[9px] leading-4 text-[#819087]">
        Current report range: {snapshot.ranges.startDate} through {snapshot.ranges.endDate}, compared with {snapshot.ranges.previousStartDate} through {snapshot.ranges.previousEndDate}. CTA data is not used in Search Console counts.
      </p>
      {error && <p role="alert" className="mt-2 rounded-lg border border-rose-400/30 bg-rose-950/25 p-2 text-[10px] text-rose-200">{error}</p>}

      {report && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#304135] bg-[#101713] p-3">
            <div className="min-w-0 text-[10px] leading-4 text-[#A9B8AD]">
              <p>{report.ranges.startDate}–{report.ranges.endDate} · compared with {report.ranges.previousStartDate}–{report.ranges.previousEndDate} · fetched {new Date(report.fetchedAt).toLocaleString()}</p>
              <p>Filters: {selectedFilters.country ? countryName(selectedFilters.country) : 'Worldwide'} · {selectedFilters.device || 'all devices'} · {selectedFilters.query ? `query contains "${selectedFilters.query}"` : 'all queries'} · {selectedFilters.page || 'all pages'}</p>
              <p>{report.rows.length} query/page rows returned, limit {number(report.rowLimit)}{report.rowLimitReached ? ' · limit reached; additional rows may be omitted' : ''}</p>
            </div>
            <button type="button" onClick={exportCsv} disabled={!report.rows.length} className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[#405648] px-2 text-[10px] font-semibold text-[#D7E3D9] disabled:opacity-50">
              <Download className="h-3 w-3" /> Export CSV
            </button>
          </div>

          {report.totals ? (
            <div className="grid min-w-0 grid-cols-2 gap-2 xl:grid-cols-4">
              {[
                ['Filtered clicks', number(report.totals.clicks), `Prior: ${number(report.previousTotals?.clicks)}`],
                ['Filtered impressions', number(report.totals.impressions), `Prior: ${number(report.previousTotals?.impressions)}`],
                ['Filtered CTR', `${number(report.totals.ctr * 100, 2)}%`, 'Search Console aggregate'],
                ['Average position', number(report.totals.averagePosition, 1), 'Not a fixed rank'],
              ].map(([label, value, note]) => (
                <article key={label} className="min-w-0 rounded-xl border border-[#304135] bg-[#101713] p-3">
                  <p className="text-[9px] text-[#A9B8AD]">{label}</p>
                  <p className="mt-1 break-words text-base font-bold text-[#ECF3EE]">{value}</p>
                  <p className="mt-1 text-[9px] text-[#819087]">{note}</p>
                </article>
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-amber-400/30 bg-amber-950/20 p-3 text-[10px] text-amber-100">No aggregate rows were returned for these filters and dates. This is not evidence that the underlying performance is zero.</p>
          )}

          <div className="grid min-w-0 gap-2 xl:grid-cols-2">
            <MetricList title="Top queries under selected filters" rows={report.topQueries} />
            <MetricList title="Top landing pages under selected filters" rows={report.topPages} />
          </div>

          <article className="rounded-xl border border-[#304135] bg-[#101713] p-3">
            <h4 className="text-xs font-semibold text-[#D7E3D9]">Eight digital service pages · Search Console landing-page performance</h4>
            <p className="mt-1 text-[9px] leading-4 text-[#819087]">Values reflect the selected filters and dates. A missing row means Search Console returned no row under those filters; it is not reported as zero visibility.</p>
            <div className="mt-2 max-w-full overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-[9px]">
                <thead className="text-[#819087]"><tr><th className="px-2 py-2">Service page</th><th className="px-2 py-2">Clicks</th><th className="px-2 py-2">Impressions</th><th className="px-2 py-2">CTR</th><th className="px-2 py-2">Average position</th></tr></thead>
                <tbody>{SERVICE_PAGE_PATHS.map((service) => {
                  const pathUrl = `https://www.neargrowads.com${service.path}`;
                  const metrics = report.topPages.find((item) => item.label === pathUrl);
                  return (
                    <tr key={service.path} className="border-t border-[#304135]">
                      <td className="max-w-[360px] break-all px-2 py-2">
                        <a href={pathUrl} target="_blank" rel="noreferrer" className="text-[#89DDAA] underline decoration-[#67D8B7]/30 underline-offset-2">{service.name}<ExternalLink className="ml-1 inline h-3 w-3" /></a>
                      </td>
                      <td className="px-2 py-2">{metrics ? number(metrics.clicks) : 'No row'}</td>
                      <td className="px-2 py-2">{metrics ? number(metrics.impressions) : 'No row'}</td>
                      <td className="px-2 py-2">{metrics ? `${number(metrics.ctr * 100, 2)}%` : 'Unavailable'}</td>
                      <td className="px-2 py-2">{metrics ? number(metrics.averagePosition, 1) : 'Unavailable'}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          </article>

          <article className="rounded-xl border border-[#304135] bg-[#101713] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-[#D7E3D9]">Query-to-page evidence</h4>
              <div className="flex items-center gap-2 text-[10px] text-[#A9B8AD]">
                <button type="button" aria-label="Previous results page" disabled={pageNumber === 0} onClick={() => setPageNumber((current) => Math.max(0, current - 1))} className="rounded border border-[#405648] p-1 disabled:opacity-40"><ChevronLeft className="h-3.5 w-3.5" /></button>
                Page {pageNumber + 1} of {pageCount}
                <button type="button" aria-label="Next results page" disabled={pageNumber + 1 >= pageCount} onClick={() => setPageNumber((current) => Math.min(pageCount - 1, current + 1))} className="rounded border border-[#405648] p-1 disabled:opacity-40"><ChevronRight className="h-3.5 w-3.5" /></button>
              </div>
            </div>
            {visibleRows.length ? (
              <div className="mt-2 max-w-full overflow-x-auto">
                <table className="w-full min-w-[1050px] text-left text-[9px]">
                  <thead className="text-[#819087]"><tr>
                    <th className="px-2 py-2">Query and landing page</th><th className="px-2 py-2">Country/device</th>
                    <th className="px-2 py-2">Clicks</th><th className="px-2 py-2">Impressions</th>
                    <th className="px-2 py-2">CTR</th><th className="px-2 py-2">Avg. position</th>
                    <th className="px-2 py-2">Impressions vs prior</th><th className="px-2 py-2">Intent / service</th>
                  </tr></thead>
                  <tbody>{visibleRows.map((row) => {
                    const key = rowKey(row);
                    const snippet = snippetForPage(row.page, pageMetadata);
                    const intent = intentOverrides[key] || row.searchIntent;
                    return (
                      <tr key={key} className="border-t border-[#304135] align-top">
                        <td className="max-w-[360px] break-words px-2 py-2">
                          <p className="font-semibold text-[#D7E3D9]">{row.query}</p>
                          <a href={row.page} target="_blank" rel="noreferrer" className="mt-1 inline-block break-all text-[#89DDAA] underline decoration-[#67D8B7]/30 underline-offset-2">{row.page}<ExternalLink className="ml-1 inline h-3 w-3" /></a>
                          <p className="mt-1 text-[#819087]">{row.isBranded ? 'Branded' : 'Non-branded'} · {row.opportunities.length ? row.opportunities[0] : 'No configured opportunity threshold met'}</p>
                        </td>
                        <td className="px-2 py-2 text-[#A9B8AD]">{countryName(row.country)}<br />{row.device}</td>
                        <td className="px-2 py-2">{number(row.clicks)}<br /><span className="text-[#819087]">prior {number(row.previousMetrics?.clicks)}</span></td>
                        <td className="px-2 py-2">{number(row.impressions)}<br /><span className="text-[#819087]">prior {number(row.previousMetrics?.impressions)}</span></td>
                        <td className="px-2 py-2">{number(row.ctr * 100, 2)}%</td>
                        <td className="px-2 py-2">{number(row.averagePosition, 1)}</td>
                        <td className="px-2 py-2">{percent(row.impressionsChangePercent)}</td>
                        <td className="min-w-[180px] px-2 py-2">
                          <select aria-label={`Correct search intent for ${row.query}`} value={intent} onChange={(event) => setIntentOverrides((current) => ({ ...current, [key]: event.target.value as SearchIntent }))} className="min-h-8 max-w-full rounded border border-[#405648] bg-[#101713] px-1 text-[9px] text-[#D7E3D9]">
                            {INTENT_OPTIONS.map((item) => <option key={item} value={item}>{INTENT_LABELS[item]}</option>)}
                          </select>
                          <p className="mt-1 text-[#819087]">{row.relevantService || 'No service match'} · heuristic</p>
                          {row.potentialCannibalization && <p className="mt-1 text-amber-200">Possible overlap; manual review only</p>}
                          {row.opportunities.some((item) => item.startsWith('CTR is below')) && (
                            <details className="mt-1">
                              <summary className="cursor-pointer text-[#89DDAA]">CTR review context</summary>
                              <p className="mt-1 text-[#A9B8AD]">Current title: {snippet?.title || 'Unavailable from loaded SEO inventory'}</p>
                              <p className="mt-1 text-[#A9B8AD]">Current description: {snippet?.description || 'Unavailable from loaded SEO inventory'}</p>
                              <p className="mt-1 text-[#819087]">Compare relevance to the observed query and intent within this device/position cohort; any copy change needs owner approval.</p>
                            </details>
                          )}
                        </td>
                      </tr>
                    );
                  })}</tbody>
                </table>
              </div>
            ) : <p className="mt-2 text-[10px] text-[#819087]">No query/page rows were returned for this filter. Query anonymization and row caps can limit detail.</p>}
          </article>

          <article className="rounded-xl border border-[#304135] bg-[#101713] p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h4 className="text-xs font-semibold text-[#D7E3D9]">SEO Action Centre · review only</h4>
              <span className="text-[9px] text-[#819087]">Review state is held in this browser session; no CMS or database writes.</span>
            </div>
            {actions.length ? (
              <div className="mt-2 grid gap-2 xl:grid-cols-2">
                {actions.map(({ key, row, intent, hasContentMatch, priority, confidence }) => {
                  const metadata = snippetForPage(row.page, pageMetadata);
                  const status = reviewStatuses[key] || 'Needs review';
                  const recommendation = priority === 'CTR improvement'
                    ? `Review the current snippet against “${row.query}”; retain verified scope and do not publish automatically.`
                    : priority === 'Content opportunity'
                      ? 'Check existing published articles first; refresh a relevant article rather than creating duplicate content.'
                      : priority === 'High-value commercial opportunity'
                        ? `Review the existing ${row.relevantService || 'service'} page, deliverables, customer questions, and consultation path for this observed query.`
                        : priority === 'International market opportunity'
                          ? `Review whether the existing ${row.relevantService} page clearly describes its remotely deliverable scope; do not imply a local office or unsupported market capability.`
                          : 'Monitor the exact query/page/country/device row against a comparable future period before changing public content.';
                  return (
                    <article key={key} className="min-w-0 rounded-lg border border-[#304135] p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold text-[#D7E3D9]">{priority}</p>
                          <p className="mt-1 break-words text-[10px] text-[#89DDAA]">{row.query}</p>
                        </div>
                        <select aria-label={`Review status for ${row.query}`} value={status} onChange={(event) => setReviewStatuses((current) => ({ ...current, [key]: event.target.value as ReviewStatus }))} className="min-h-7 rounded border border-[#405648] bg-[#101713] px-1 text-[9px] text-[#D7E3D9]">
                          <option>Needs review</option><option>Reviewed</option><option>Deferred</option>
                        </select>
                      </div>
                      <p className="mt-1 break-all text-[9px] text-[#A9B8AD]">{row.page}</p>
                      <p className="mt-1 text-[9px] leading-4 text-[#A9B8AD]">
                        Evidence: {row.country.toUpperCase()} · {row.device} · {number(row.clicks)} clicks · {number(row.impressions)} impressions · {number(row.ctr * 100, 2)}% CTR · position {number(row.averagePosition, 1)} · {intent}
                      </p>
                      <p className="mt-1 text-[9px] leading-4 text-[#A9B8AD]">Action: {recommendation}</p>
                      {priority === 'CTR improvement' && (
                        <p className="mt-1 break-words text-[9px] leading-4 text-[#819087]">Current title: {metadata?.title || 'Not available'} · Current meta description: {metadata?.description || 'Not available'}</p>
                      )}
                      <p className="mt-1 text-[9px] text-[#819087]">Confidence: {confidence} · selected data: {report.ranges.startDate}–{report.ranges.endDate} · {hasContentMatch ? 'strategy topic overlap is heuristic' : 'Search Console observation'}</p>
                    </article>
                  );
                })}
              </div>
            ) : <p className="mt-2 text-[10px] text-[#819087]">No returned rows meet the current action rules. This does not establish that no opportunities exist.</p>}
          </article>

          <article className="rounded-xl border border-[#304135] bg-[#101713] p-3">
            <h4 className="text-xs font-semibold text-[#D7E3D9]">Content opportunities from the approved 30-topic strategy</h4>
            <p className="mt-1 text-[9px] leading-4 text-[#819087]">Observed-query matches are heuristic wording overlap only; impressions are Search Console observations, not keyword search volume. Topics without a strong returned-query match remain unverified ideas.</p>
            {contentOpportunities.length ? (
              <div className="mt-2 space-y-2">
                {contentOpportunities.map(({ topic, matchedRows, observedImpressions }) => (
                  <article key={topic.id} className="rounded-lg border border-[#304135] p-2">
                    <p className="text-[10px] font-semibold text-[#D7E3D9]">{topic.title}</p>
                    <p className="mt-1 text-[9px] text-[#A9B8AD]">Primary keyword hypothesis: {topic.primaryKeyword} · {INTENT_LABELS[topic.intent]} · target service: {topic.targetService}</p>
                    <p className="mt-1 break-words text-[9px] text-[#A9B8AD]">Observed query/page evidence: {matchedRows.map((row) => `“${row.query}” → ${row.page} (${number(row.impressions)} impressions, ${row.country.toUpperCase()} / ${row.device})`).join('; ')} · summed rows: {number(observedImpressions)}</p>
                    <p className="mt-1 break-all text-[9px] text-[#819087]">Suggested existing service links: {topic.internalLinks.join(', ')}</p>
                    <p className="mt-1 text-[9px] text-[#819087]">Evidence note: {topic.evidenceNote}. No article or CMS draft was created.</p>
                  </article>
                ))}
              </div>
            ) : <p className="mt-2 text-[10px] text-[#819087]">No approved strategy topic strongly matches the currently returned query rows. The {SEO_CONTENT_STRATEGY.length}-topic strategy remains idea-only until supported by customer evidence or relevant Search Console queries.</p>}
            <details className="mt-2">
              <summary className="cursor-pointer text-[9px] text-[#89DDAA]">Show unmatched strategy topics as unverified ideas ({SEO_CONTENT_STRATEGY.length - contentTopicIds.size})</summary>
              <ul className="mt-2 grid gap-1 pl-4 text-[9px] text-[#A9B8AD] sm:grid-cols-2">
                {SEO_CONTENT_STRATEGY.filter((topic) => !contentTopicIds.has(topic.id)).map((topic) => <li key={topic.id}>{topic.title} — {topic.primaryKeyword}; unverified, no strong returned-query match.</li>)}
              </ul>
            </details>
          </article>

          <ul className="list-disc space-y-1 pl-4 text-[9px] leading-4 text-[#819087]">
            {report.limitations.map((limitation) => <li key={limitation}>{limitation}</li>)}
            <li>CSV contains only rows returned by Search Console and uses the active intent corrections; it is not a complete export of anonymized or capped data.</li>
          </ul>
        </div>
      )}
    </section>
  );
}
