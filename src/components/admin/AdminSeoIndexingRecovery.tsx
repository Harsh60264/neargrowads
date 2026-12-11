import { useMemo, useState } from 'react';
import { Download, FileSearch, LoaderCircle, Upload } from 'lucide-react';
import type { SearchConsoleIndexingSnapshot, SearchConsoleUrlInspection } from '../../../shared/seoAnalytics';
import {
  mapSearchConsoleInspection,
  normalizeSearchConsoleUrl,
  parseSearchConsoleIndexingCsv,
  parseSearchConsolePerformanceCsv,
  type GoogleIndexingStatus,
  type SearchConsoleIndexingRecord,
  type SearchConsolePerformanceRecord,
} from './seoIndexingRecoveryModel';

interface PublicCanonicalPage {
  path: string;
  name: string;
  source: string;
}

interface ExcludedCanonicalPage {
  path: string;
  name: string;
  reason: string;
}

interface RecoveryPageRow extends PublicCanonicalPage {
  url: string;
  status: GoogleIndexingStatus;
  statusEvidence: string;
  reason: string;
  googleCanonical: string;
  userCanonical: string;
  lastCrawl: string;
  performance?: SearchConsolePerformanceRecord;
}

const ORIGIN = 'https://www.neargrowads.com';
const PHASE_3_PUBLISHED_AT = '2026-12-11T10:02:02Z';
const PHASE_4_MONITORING_URLS = new Set([
  `${ORIGIN}/catalogue/advertising-distribution-package`,
  `${ORIGIN}/catalogue/ai-chatbot-development-package`,
  `${ORIGIN}/catalogue/application-modernization-package`,
  `${ORIGIN}/catalogue/digital-transformation-consulting-package`,
  `${ORIGIN}/catalogue/enterprise-technology-consulting-package`,
  `${ORIGIN}/catalogue/google-business-profile-management-package`,
  `${ORIGIN}/catalogue/it-infrastructure-monitoring-package`,
  `${ORIGIN}/catalogue/it-strategy-consulting-package`,
  `${ORIGIN}/catalogue/local-business-promotion-package`,
  `${ORIGIN}/catalogue/local-seo-multi-location-seo-services-package`,
  `${ORIGIN}/catalogue/managed-technology-services-package`,
  `${ORIGIN}/catalogue/market-research-intelligence-package`,
  `${ORIGIN}/catalogue/marketing-consultation-growth-strategy-package`,
  `${ORIGIN}/catalogue/meta-ads-performance-marketing-package`,
  `${ORIGIN}/catalogue/mobile-app-development-package`,
  `${ORIGIN}/catalogue/saas-development-package`,
  `${ORIGIN}/catalogue/security-monitoring-package`,
  `${ORIGIN}/catalogue/software-testing-quality-assurance-package`,
  `${ORIGIN}/catalogue/vulnerability-assessment-package`,
  `${ORIGIN}/services`,
  `${ORIGIN}/services/ai-automation`,
  `${ORIGIN}/catalogue/e-commerce-development-package`,
  `${ORIGIN}/catalogue/api-security-package`,
  `${ORIGIN}/catalogue/campaign-reporting-package`,
  `${ORIGIN}/catalogue/enterprise-application-development-package`,
]);
const PRIVATE_OR_NOINDEX_PAGES: ExcludedCanonicalPage[] = [
  { path: '/privacy-policy', name: 'Privacy policy', reason: 'Existing server policy sets noindex.' },
  { path: '/terms-and-conditions', name: 'Terms and conditions', reason: 'Existing server policy sets noindex.' },
  { path: '/thank-you', name: 'Thank you', reason: 'Post-submission utility route; server sets noindex.' },
  { path: '/partners/portal-preview', name: 'Partner portal preview', reason: 'Private partner route; server sets noindex.' },
  { path: '/partners/dashboard', name: 'Partner dashboard', reason: 'Private partner route; server sets noindex.' },
  { path: '/partners/recovery', name: 'Partner account recovery', reason: 'Private partner route; server sets noindex.' },
  { path: '/partners/register', name: 'Partner registration', reason: 'Private partner route; server sets noindex.' },
  { path: '/partners/login', name: 'Partner login', reason: 'Private partner route; server sets noindex.' },
  { path: '/admin', name: 'Admin workspace', reason: 'Administrative route; server sets noindex.' },
  { path: '/admin/seo-management', name: 'SEO Management admin', reason: 'Administrative route; server sets noindex.' },
];

const INDEXED_STATUSES = new Set<GoogleIndexingStatus>(['Indexed']);
const NON_INDEXED_STATUSES = new Set<GoogleIndexingStatus>([
  'Crawled, currently not indexed',
  'Discovered, currently not indexed',
  'Duplicate, Google chose different canonical',
  'Alternate page with canonical',
  'Other Google indexing reason',
]);

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function csvCell(value: string | number): string {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function statusRecommendation(row: RecoveryPageRow): string {
  switch (row.status) {
    case 'Indexed':
      return 'No indexing action indicated by this export.';
    case 'Crawled, currently not indexed':
      return 'Review distinct value, completeness, and internal discovery before considering a request.';
    case 'Discovered, currently not indexed':
      return 'High-priority review candidate; validate the live page, canonical, and useful internal links before a manual request.';
    case 'Duplicate, Google chose different canonical':
      return 'Compare the Google-selected canonical and page differentiation; do not force a canonical without evidence.';
    case 'Alternate page with canonical':
      return 'Usually expected for an alternate URL; verify the declared canonical points to the intended page.';
    case 'Excluded intentionally':
      return row.statusEvidence.includes('Google')
        ? 'Google reports an exclusion matching the local noindex policy.'
        : 'Excluded by the existing local noindex policy; this is not a Google indexing result.';
    case 'Other Google indexing reason':
      return `Review the exact Search Console reason: ${row.reason || 'not included in export'}.`;
    case 'Unverified':
      return 'No matching page-level Search Console evidence was imported; status is unknown.';
  }
}

export function AdminSeoIndexingRecovery({ publicPages }: { publicPages: PublicCanonicalPage[] }) {
  const [indexingRecords, setIndexingRecords] = useState<Map<string, SearchConsoleIndexingRecord>>(new Map());
  const [apiInspectionRecords, setApiInspectionRecords] = useState<Map<string, SearchConsoleIndexingRecord>>(new Map());
  const [performanceRecords, setPerformanceRecords] = useState<Map<string, SearchConsolePerformanceRecord>>(new Map());
  const [inspectionOffset, setInspectionOffset] = useState(0);
  const [inspectionRemaining, setInspectionRemaining] = useState<number | null>(null);
  const [inspectionCheckedAt, setInspectionCheckedAt] = useState('');
  const [inspectionLoading, setInspectionLoading] = useState(false);
  const [inspectionError, setInspectionError] = useState('');
  const [indexingFile, setIndexingFile] = useState('');
  const [performanceFile, setPerformanceFile] = useState('');
  const [performanceStartDate, setPerformanceStartDate] = useState('');
  const [performanceEndDate, setPerformanceEndDate] = useState('');
  const [indexingImportError, setIndexingImportError] = useState('');
  const [performanceImportError, setPerformanceImportError] = useState('');
  const [indexingImportSummary, setIndexingImportSummary] = useState('');
  const [performanceImportSummary, setPerformanceImportSummary] = useState('');

  const intentionallyExcludedUrls = useMemo(
    () => new Set(PRIVATE_OR_NOINDEX_PAGES.map((page) => `${ORIGIN}${page.path}`)),
    [],
  );
  const allRows = useMemo<RecoveryPageRow[]>(() => {
    const publicRows = publicPages.map((page) => {
      const url = `${ORIGIN}${page.path}`;
      const apiRecord = apiInspectionRecords.get(url);
      const record = apiRecord && apiRecord.status !== 'Unverified'
        ? apiRecord
        : indexingRecords.get(url) ?? apiRecord;
      return {
        ...page,
        url,
        status: record?.status ?? 'Unverified',
        statusEvidence: record
          ? apiRecord === record
            ? `Search Console URL Inspection API · ${inspectionCheckedAt}`
            : `Search Console CSV: ${indexingFile}`
          : 'No matching Search Console row',
        reason: record?.reason ?? '',
        googleCanonical: record?.googleCanonical ?? '',
        userCanonical: record?.userCanonical ?? '',
        lastCrawl: record?.lastCrawl ?? '',
        performance: performanceRecords.get(url),
      };
    });
    const excludedRows = PRIVATE_OR_NOINDEX_PAGES.map((page) => {
      const url = `${ORIGIN}${page.path}`;
      const apiRecord = apiInspectionRecords.get(url);
      const record = apiRecord && apiRecord.status !== 'Unverified'
        ? apiRecord
        : indexingRecords.get(url) ?? apiRecord;
      return {
        ...page,
        source: 'Existing route policy',
        url,
        status: record?.status ?? 'Excluded intentionally',
        statusEvidence: record
          ? apiRecord === record
            ? `Search Console URL Inspection API · ${inspectionCheckedAt}`
            : `Search Console CSV: ${indexingFile}`
          : `Local policy only; not Google-confirmed. ${page.reason}`,
        reason: record?.reason ?? page.reason,
        googleCanonical: record?.googleCanonical ?? '',
        userCanonical: record?.userCanonical ?? '',
        lastCrawl: record?.lastCrawl ?? '',
        performance: performanceRecords.get(url),
      };
    });
    return [...publicRows, ...excludedRows];
  }, [indexingFile, indexingRecords, apiInspectionRecords, inspectionCheckedAt, performanceRecords, publicPages]);

  const publicRows = allRows.slice(0, publicPages.length);
  const phase4MonitoringRows = useMemo(
    () => allRows.filter((row) => PHASE_4_MONITORING_URLS.has(row.url)),
    [allRows],
  );
  const hasIndexingEvidence = indexingRecords.size > 0 || apiInspectionRecords.size > 0;
  const counts = useMemo(() => ({
    indexed: publicRows.filter((row) => row.statusEvidence.startsWith('Search Console') && INDEXED_STATUSES.has(row.status)).length,
    notIndexed: publicRows.filter((row) => row.statusEvidence.startsWith('Search Console') && NON_INDEXED_STATUSES.has(row.status)).length,
    unverified: publicRows.filter((row) => row.status === 'Unverified').length,
    canonicalConflicts: publicRows.filter((row) => row.status === 'Duplicate, Google chose different canonical').length,
    contentReview: publicRows.filter((row) => row.status === 'Crawled, currently not indexed').length,
    intentionalExclusions: allRows.filter((row) => row.status === 'Excluded intentionally').length,
  }), [allRows, publicRows]);

  const manualCandidates = useMemo(
    () => publicRows
      .filter((row) => row.status === 'Discovered, currently not indexed')
      .sort((left, right) =>
        (right.performance?.impressions ?? 0) - (left.performance?.impressions ?? 0) ||
        left.url.localeCompare(right.url),
      )
      .slice(0, 10),
    [publicRows],
  );

  const importIndexingCsv = async (file?: File) => {
    setIndexingImportError('');
    setIndexingImportSummary('');
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv') || file.size > 5 * 1024 * 1024) {
      setIndexingImportError('Choose a Search Console CSV no larger than 5 MB.');
      return;
    }
    try {
      const parsed = parseSearchConsoleIndexingCsv(await file.text(), intentionallyExcludedUrls);
      setIndexingRecords(parsed.records);
      setIndexingFile(file.name);
      setIndexingImportSummary(
        `${parsed.rowCount} page rows read · ${parsed.records.size} unique NearGrow URLs · ${parsed.unmatchedUrls.length} invalid or non-NearGrow URLs ignored.`,
      );
    } catch (reason) {
      setIndexingImportError(reason instanceof Error ? reason.message : 'The indexing CSV could not be imported.');
    }
  };

  const importPerformanceCsv = async (file?: File) => {
    setPerformanceImportError('');
    setPerformanceImportSummary('');
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv') || file.size > 5 * 1024 * 1024) {
      setPerformanceImportError('Choose a Search Console performance CSV no larger than 5 MB.');
      return;
    }
    if (!isValidDate(performanceStartDate) || !isValidDate(performanceEndDate) ||
      performanceStartDate > performanceEndDate) {
      setPerformanceImportError('Enter the inclusive start and end dates represented by the Performance export.');
      return;
    }
    try {
      const parsed = parseSearchConsolePerformanceCsv(await file.text());
      setPerformanceRecords(parsed.records);
      setPerformanceFile(file.name);
      setPerformanceImportSummary(
        `${parsed.rowCount} page rows read · ${parsed.records.size} unique NearGrow URLs · ${parsed.unmatchedUrls.length} invalid or non-NearGrow URLs ignored · ${performanceStartDate} to ${performanceEndDate}.`,
      );
    } catch (reason) {
      setPerformanceImportError(reason instanceof Error ? reason.message : 'The performance CSV could not be imported.');
    }
  };

  const inspectNextBatch = async () => {
    if (inspectionLoading || inspectionRemaining === 0) return;
    setInspectionLoading(true);
    setInspectionError('');
    try {
      const response = await fetch(
        `/api/admin/seo-analytics/indexing?scope=all&offset=${inspectionOffset}`,
        { credentials: 'same-origin', cache: 'no-store' },
      );
      let snapshot: SearchConsoleIndexingSnapshot & { message?: string };
      try {
        snapshot = await response.json() as SearchConsoleIndexingSnapshot & { message?: string };
      } catch {
        throw new Error(`Search Console URL Inspection returned a non-JSON response (${response.status}).`);
      }
      if (!response.ok) {
        throw new Error(snapshot.message || `Search Console URL Inspection failed (${response.status}).`);
      }
      if (snapshot.publicSitemapState !== 'available') {
        throw new Error(snapshot.publicSitemapError || 'The authorized inspection could not read the public sitemap.');
      }
      if (!Array.isArray(snapshot.inspections) || !Number.isSafeInteger(snapshot.inspectionLimit) || snapshot.inspectionLimit < 1) {
        throw new Error('The Search Console endpoint returned an invalid inspection batch.');
      }
      const mapped = snapshot.inspections.map((inspection: SearchConsoleUrlInspection) => {
        const url = normalizeSearchConsoleUrl(inspection.url);
        return url
          ? [url, mapSearchConsoleInspection(inspection, intentionallyExcludedUrls.has(url))] as const
          : undefined;
      }).filter((entry): entry is readonly [string, SearchConsoleIndexingRecord] => entry !== undefined);
      if (mapped.length === 0 && snapshot.publicSitemapUrls.length > inspectionOffset) {
        throw new Error('The Search Console inspection returned no page results for this batch.');
      }
      setApiInspectionRecords((current) => new Map([...current, ...mapped]));
      setInspectionCheckedAt(snapshot.checkedAt);
      setInspectionOffset((snapshot.inspectionOffset ?? inspectionOffset) + snapshot.inspections.length);
      setInspectionRemaining(snapshot.urlsAwaitingInspection.length);
    } catch (reason) {
      setInspectionError(reason instanceof Error ? reason.message : 'Search Console URL Inspection is unavailable.');
    } finally {
      setInspectionLoading(false);
    }
  };

  const exportReport = () => {
    const columns = [
      'URL', 'Page', 'Inventory source', 'Google indexing classification', 'Evidence source',
      'Exact Google reason', 'Last crawl', 'User-declared canonical', 'Google-selected canonical',
      'Clicks', 'Impressions', 'CTR percent', 'Average position', 'Recommended next step',
    ];
    const rows = allRows.map((row) => [
      row.url,
      row.name,
      row.source,
      row.status,
      row.statusEvidence,
      row.reason,
      row.lastCrawl,
      row.userCanonical,
      row.googleCanonical,
      row.performance?.clicks ?? '',
      row.performance?.impressions ?? '',
      row.performance?.ctr ?? '',
      row.performance?.position ?? '',
      statusRecommendation(row),
    ].map(csvCell).join(','));
    const blob = new Blob([[columns.map(csvCell).join(','), ...rows].join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `neargrow-google-indexing-recovery-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const panel = 'rounded-2xl border border-[#304135] bg-[#131D16] p-4 sm:p-5';
  const button = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#405648] px-3 py-2 text-xs font-semibold text-[#D7E3D9] transition hover:border-[#67D8B7] disabled:cursor-not-allowed disabled:opacity-50';
  const metric = (label: string, value: number, detail: string) => (
    <article key={label} className="min-w-0 rounded-xl border border-[#304135] bg-[#101713] p-3">
      <p className="text-[10px] text-[#A9B8AD]">{label}</p>
      <p className="mt-1 break-words text-lg font-bold text-[#ECF3EE]">{value}</p>
      <p className="mt-1 text-[10px] leading-4 text-[#819087]">{detail}</p>
    </article>
  );
  const statusList: GoogleIndexingStatus[] = [
    'Indexed',
    'Crawled, currently not indexed',
    'Discovered, currently not indexed',
    'Duplicate, Google chose different canonical',
    'Alternate page with canonical',
    'Excluded intentionally',
    'Other Google indexing reason',
    'Unverified',
  ];

  return (
    <div className="space-y-4">
      <article className={panel}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-bold">Google indexing recovery</h3>
            <p className="mt-1 max-w-4xl text-xs leading-5 text-[#A9B8AD]">
              This report matches owner-exported, page-level Search Console CSVs against the current published canonical URL inventory.
              Imports are parsed in this browser only; they are not uploaded or saved. Sitemap inclusion and HTTP 200 are not Google indexing evidence.
            </p>
          </div>
          <button type="button" onClick={exportReport} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#405648] px-3 py-2 text-xs font-semibold text-[#D7E3D9] hover:border-[#67D8B7]">
            <Download className="h-4 w-4" /> Export matched report
          </button>
        </div>
        <div className="mt-4 rounded-xl border border-[#405648] bg-[#101713] p-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h4 className="text-xs font-semibold text-[#D7E3D9]">Authorized URL Inspection API</h4>
              <p className="mt-1 text-[10px] leading-4 text-[#819087]">
                Uses the existing owner-authenticated, read-only Search Console integration. Each click requests at most 25 sitemap URLs through the official API. It does not send an indexing request.
                {inspectionCheckedAt ? ` Last batch: ${inspectionCheckedAt}.` : ''}
                {inspectionRemaining !== null ? ` ${inspectionRemaining} sitemap URLs remain.` : ''}
              </p>
            </div>
            <button type="button" className={button} onClick={() => void inspectNextBatch()} disabled={inspectionLoading || inspectionRemaining === 0}>
              {inspectionLoading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <FileSearch className="h-4 w-4" />}
              {inspectionRemaining === 0 ? 'Sitemap inspections complete' : `Inspect next ${Math.min(25, inspectionRemaining ?? 25)} URLs`}
            </button>
          </div>
          {inspectionError && <p className="mt-2 text-[10px] text-rose-200" role="alert">{inspectionError}</p>}
        </div>
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          <div className="rounded-xl border border-[#304135] bg-[#101713] p-3">
            <label className="block text-xs font-semibold text-[#D7E3D9]">
              <span className="mb-2 flex items-center gap-2"><Upload className="h-4 w-4" /> Page Indexing or URL Inspection CSV</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => void importIndexingCsv(event.currentTarget.files?.[0])}
                className="block min-h-10 max-w-full text-xs file:mr-3 file:min-h-9 file:rounded-lg file:border-0 file:bg-[#286D3B] file:px-3 file:text-xs file:font-semibold file:text-white"
              />
            </label>
            <p className="mt-2 text-[10px] leading-4 text-[#819087]">Requires a page URL and a Google indexing status/reason column. Aggregate-only Page Indexing exports cannot verify individual URLs.</p>
            {indexingImportSummary && <p className="mt-2 text-[10px] text-emerald-300" role="status">{indexingImportSummary}</p>}
            {indexingImportError && <p className="mt-2 text-[10px] text-rose-200" role="alert">{indexingImportError}</p>}
          </div>
          <div className="rounded-xl border border-[#304135] bg-[#101713] p-3">
            <label className="block text-xs font-semibold text-[#D7E3D9]">
              <span className="mb-2 flex items-center gap-2"><Upload className="h-4 w-4" /> Search Console Performance · Pages CSV</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => void importPerformanceCsv(event.currentTarget.files?.[0])}
                className="block min-h-10 max-w-full text-xs file:mr-3 file:min-h-9 file:rounded-lg file:border-0 file:bg-[#286D3B] file:px-3 file:text-xs file:font-semibold file:text-white"
              />
            </label>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <label className="text-[10px] text-[#A9B8AD]">Inclusive start<input type="date" value={performanceStartDate} onChange={(event) => setPerformanceStartDate(event.target.value)} className="mt-1 min-h-9 w-full rounded-lg border border-[#405648] bg-[#101713] px-2 text-xs text-[#ECF3EE]" /></label>
              <label className="text-[10px] text-[#A9B8AD]">Inclusive end<input type="date" value={performanceEndDate} onChange={(event) => setPerformanceEndDate(event.target.value)} className="mt-1 min-h-9 w-full rounded-lg border border-[#405648] bg-[#101713] px-2 text-xs text-[#ECF3EE]" /></label>
            </div>
            <p className="mt-2 text-[10px] leading-4 text-[#819087]">Requires Top pages/Page, Clicks and Impressions. Imports only page rows and their supplied metrics.</p>
            {performanceImportSummary && <p className="mt-2 text-[10px] text-emerald-300" role="status">{performanceImportSummary}</p>}
            {performanceImportError && <p className="mt-2 text-[10px] text-rose-200" role="alert">{performanceImportError}</p>}
          </div>
        </div>
        {(indexingFile || performanceFile) && (
          <p className="mt-3 text-[10px] text-[#819087]">
            Imported locally in this session: {indexingFile || 'no indexing export'}{performanceFile ? ` · ${performanceFile}` : ''}.
            {' '}Rows absent from an export remain Unverified. Imported files are not retained after leaving this page.
          </p>
        )}
      </article>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metric('Public canonical URLs', publicRows.length, 'Published site inventory; private/noindex utility routes are listed separately.')}
        {metric('Google-confirmed indexed', counts.indexed, hasIndexingEvidence ? 'Only page-level Search Console rows explicitly matched as Indexed.' : 'No Search Console indexing evidence loaded.')}
        {metric('Google-confirmed not indexed', counts.notIndexed, hasIndexingEvidence ? 'Matched page-level non-indexed, duplicate, alternate, or other reported status rows.' : 'No Search Console indexing evidence loaded.')}
        {metric('Unverified', counts.unverified, 'Missing page-level Search Console rows remain unverified.')}
        {metric('Google canonical conflicts', counts.canonicalConflicts, 'Google-selected canonical differs or the export reports a duplicate canonical.')}
        {metric('Crawled · content review candidates', counts.contentReview, 'Google reports crawled but not indexed; this is not proof of a specific content defect.')}
        {metric('Discovered · request review candidates', manualCandidates.length, 'Top 10 discovered-not-indexed URLs for owner review; no request is sent.')}
        {metric('Intentionally excluded routes', counts.intentionalExclusions, 'Local noindex policy unless the imported Search Console row confirms it.')}
      </div>

      <article className={panel}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold">Phase 3 publication monitoring</h3>
            <p className="mt-1 text-[10px] leading-4 text-[#819087]">
              Baseline: 107 indexed, 28 not indexed, 1 unverified and 10 intentionally excluded.
              {' '}Phase 3 package copy published at {PHASE_3_PUBLISHED_AT}. This panel is read-only and does not submit indexing requests.
            </p>
          </div>
        </div>
        <div className="mt-3 overflow-auto rounded-xl border border-[#304135]">
          <table className="w-full min-w-[940px] text-left text-[10px]">
            <thead className="sticky top-0 bg-[#18231C] text-[#A9B8AD]">
              <tr>
                {['URL', 'Before publication', 'After URL Inspection', 'Google canonical', 'Last crawl', 'Fresh post-publication evidence'].map((column) =>
                  <th key={column} className="px-3 py-2 font-semibold">{column}</th>)}
              </tr>
            </thead>
            <tbody>
              {phase4MonitoringRows.map((row) => {
                const postPublication = apiInspectionRecords.get(row.url);
                const beforeStatus = indexingRecords.get(row.url)?.status;
                const isPhase3Package = row.url.startsWith(`${ORIGIN}/catalogue/`) &&
                  [
                    'advertising-distribution-package', 'ai-chatbot-development-package', 'application-modernization-package',
                    'digital-transformation-consulting-package', 'enterprise-technology-consulting-package',
                    'google-business-profile-management-package', 'it-infrastructure-monitoring-package',
                    'it-strategy-consulting-package', 'local-business-promotion-package',
                    'local-seo-multi-location-seo-services-package', 'managed-technology-services-package',
                    'market-research-intelligence-package', 'marketing-consultation-growth-strategy-package',
                    'meta-ads-performance-marketing-package', 'mobile-app-development-package',
                    'saas-development-package', 'security-monitoring-package',
                    'software-testing-quality-assurance-package', 'vulnerability-assessment-package',
                  ].some((slug) => row.url.endsWith(`/${slug}`));
                const crawlIsFresh = Boolean(postPublication?.lastCrawl &&
                  Date.parse(postPublication.lastCrawl) >= Date.parse(PHASE_3_PUBLISHED_AT));
                return (
                  <tr key={row.url} className="border-t border-[#304135] align-top">
                    <td className="max-w-64 break-all px-3 py-2">
                      <a href={row.url} target="_blank" rel="noreferrer" className="text-[#89DDAA] hover:underline">{row.url}</a>
                    </td>
                    <td className="max-w-56 px-3 py-2 text-[#A9B8AD]">
                      {isPhase3Package ? 'Duplicate, Google chose different canonical' : beforeStatus || 'Unverified'}
                    </td>
                    <td className="max-w-56 px-3 py-2 text-[#D7E3D9]">
                      {postPublication?.status ?? 'Not inspected in this session'}
                    </td>
                    <td className="max-w-56 break-all px-3 py-2 text-[#A9B8AD]">
                      {postPublication?.googleCanonical || 'Not supplied'}
                    </td>
                    <td className="px-3 py-2 text-[#A9B8AD]">
                      {postPublication?.lastCrawl || 'Not supplied'}
                    </td>
                    <td className="max-w-56 px-3 py-2 text-[#A9B8AD]">
                      {postPublication ? (crawlIsFresh ? 'Fresh crawl evidence' : 'Stale or pre-publication crawl evidence') : 'No post-publication URL Inspection result'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </article>

      <article className={panel}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold">High-priority manual review candidates</h3>
            <p className="mt-1 text-[10px] leading-4 text-[#819087]">Only Search Console rows explicitly marked Discovered, currently not indexed appear here. Validate the live URL, canonical, and page value first. Any indexing request must be made manually in Search Console; none is submitted here.</p>
          </div>
          <FileSearch className="h-5 w-5 text-[#67D8B7]" />
        </div>
        {manualCandidates.length ? (
          <ul className="mt-3 space-y-2">
            {manualCandidates.map((row) => (
              <li key={row.url} className="rounded-lg border border-[#304135] bg-[#101713] p-3">
                <a className="break-all text-xs font-semibold text-[#89DDAA] hover:underline" href={row.url} target="_blank" rel="noreferrer">{row.url}</a>
                <p className="mt-1 text-[10px] text-[#A9B8AD]">
                  {row.name}{row.performance ? ` · ${row.performance.impressions} impressions · ${row.performance.clicks} clicks` : ''}
                  {row.reason ? ` · ${row.reason}` : ''}
                </p>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-xs text-[#819087]">No page-level Discovered, currently not indexed rows are currently imported.</p>}
      </article>

      <article className={panel}>
        <h3 className="text-sm font-bold">Matched URL status inventory</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {statusList.map((status) => (
            <span key={status} className="rounded-full border border-[#304135] px-2.5 py-1 text-[10px] text-[#B8C7BC]">
              {status}: {allRows.filter((row) => row.status === status).length}
            </span>
          ))}
        </div>
        <div className="mt-3 max-h-[34rem] overflow-auto rounded-xl border border-[#304135]">
          <table className="w-full min-w-[1050px] text-left text-[10px]">
            <thead className="sticky top-0 bg-[#18231C] text-[#A9B8AD]">
              <tr>
                {['URL', 'Google status', 'Evidence / exact reason', 'Google canonical', 'Last crawl', 'Clicks / impressions', 'Next step'].map((column) => <th key={column} className="px-3 py-2 font-semibold">{column}</th>)}
              </tr>
            </thead>
            <tbody>
              {allRows.map((row) => (
                <tr key={row.url} className="border-t border-[#304135] align-top">
                  <td className="max-w-64 break-all px-3 py-2">
                    <a href={row.url} target="_blank" rel="noreferrer" className="text-[#89DDAA] hover:underline">{row.url}</a>
                    <span className="mt-1 block text-[#819087]">{row.name} · {row.source}</span>
                  </td>
                  <td className="max-w-56 px-3 py-2 text-[#D7E3D9]">{row.status}</td>
                  <td className="max-w-72 break-words px-3 py-2 text-[#A9B8AD]">{row.statusEvidence}{row.reason && <span className="mt-1 block">{row.reason}</span>}</td>
                  <td className="max-w-56 break-all px-3 py-2 text-[#A9B8AD]">{row.googleCanonical || 'Not supplied'}</td>
                  <td className="px-3 py-2 text-[#A9B8AD]">{row.lastCrawl || 'Not supplied'}</td>
                  <td className="px-3 py-2 text-[#A9B8AD]">{row.performance ? `${row.performance.clicks} / ${row.performance.impressions}${row.performance.position === null ? '' : ` · pos ${row.performance.position.toFixed(1)}`}` : 'Not supplied'}</td>
                  <td className="max-w-72 whitespace-normal px-3 py-2 text-[#A9B8AD]">{statusRecommendation(row)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
}
