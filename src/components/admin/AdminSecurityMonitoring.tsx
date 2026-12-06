import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Clock3, LoaderCircle, LockKeyhole, Monitor, RefreshCw, Search, ShieldAlert, ShieldCheck, Smartphone, Tablet, UsersRound } from 'lucide-react';
import { DEFAULT_SECURITY_RULES, type SecurityRuleSettings } from '../../../server/securityMonitoring';

type Severity = 'informational' | 'low' | 'medium' | 'high' | 'critical';
type SourceRiskLevel = Severity | 'under_review';
type AlertStatus = 'new' | 'investigating' | 'monitoring' | 'mitigated' | 'resolved' | 'false_positive';
type SecurityTab = 'overview' | 'events' | 'ip-intelligence' | 'blocked-ips' | 'incidents' | 'alerts' | 'settings' | 'audit-logs';

interface SecurityEvent {
  id: string;
  eventType: string;
  severity: Severity;
  actorId: string | null;
  route: string | null;
  statusCode: number | null;
  details: Record<string, unknown>;
  occurredAt: string;
}

interface SecurityAlert {
  id: string;
  rule_id: string;
  severity: Severity;
  status: AlertStatus;
  title: string;
  summary: string;
  event_ids: string[];
  first_seen_at: string;
  last_seen_at: string;
  acknowledged_at: string | null;
  resolved_at: string | null;
  investigation_notes?: Array<{
    actorId: string;
    note: string;
    createdAt: string;
  }>;
}

interface NotificationHistoryEntry {
  id: string;
  severity: Severity;
  details: Record<string, unknown>;
  occurredAt: string;
}

interface MonitoringData {
  page: number;
  pageSize: number;
  eventTotal: number;
  eventSeverity: Severity | 'all';
  events: SecurityEvent[];
  counters: {
    totalEvents: number;
    failedLogins: number;
    unauthorizedRequests: number;
    unauthenticatedSessions: number;
    accessDeniedRequests: number;
    suspiciousRequests: number;
    blockedRequests: number;
    uniqueSuspiciousIps: number;
    currentlyBlockedIps: number;
    highSeverityEvents: number;
    criticalAlerts: number;
    eventsLast24Hours: number;
    suspiciousAlerts: number;
    highRiskIncidents: number;
    resolvedIncidents: number;
    activeSessions: number;
  };
  rangeStart: string;
  rangeEnd: string;
  securityWindowStats: Array<{
    window: '1m' | '5m' | '15m' | '1h' | '24h' | '30d';
    unauthorizedRequests: number;
    failedLogins: number;
    rateLimitedRequests: number;
  }>;
  alerts: SecurityAlert[];
  notificationHistory: NotificationHistoryEntry[];
  notificationTotal: number;
  alertPage: number;
  alertTotal: number;
  alertStatus: AlertStatus | 'all';
  rules: SecurityRuleSettings;
  rulesUpdatedAt: string;
  recentAccessChanges: Array<{
    id: string;
    actorId: string | null;
    targetId: string | null;
    action: string;
    createdAt: string;
    actorIsPrimaryOwner: boolean | null;
  }>;
  timelineDaily: Array<{ date: string; count: number }>;
  threatSources: Array<{
    sourceHash: string;
    requestCount: number;
    firstSeenAt: string;
    lastSeenAt: string;
    maskedSourceIp: string | null;
    country: string | null;
    region: string | null;
    city: string | null;
    networkProvider: string | null;
    asn: string | null;
    deviceType: string | null;
    browser: string | null;
    operatingSystem: string | null;
  }>;
  geographicDistribution: Array<{ country: string; count: number }>;
  topTargetedEndpoints: Array<{ endpoint: string; count: number; unauthorizedCount: number }>;
}

interface ProtectionData {
  protectionMode: 'monitor' | 'enforce';
  automaticProtectionEnabled: boolean;
  blocks: Array<{
    id: string;
    source_hash: string;
    masked_source_ip: string | null;
    country: string | null;
    reason: string;
    mode: 'monitor' | 'temporary' | 'permanent';
    blocked_at: string;
    expires_at: string | null;
    blocked_by?: string | null;
    unblocked_by?: string | null;
    unblocked_at?: string | null;
    unblocked_reason?: string | null;
  }>;
  history: Array<Record<string, unknown>>;
  allowlist: Array<Record<string, unknown>>;
}

interface WebsiteActivityData {
  activeVisitors: number;
  pages: Array<{ path: string; count: number }>;
  devices: { mobile: number; desktop: number; tablet: number };
  lastActivityAt: string | null;
  generatedAt: string;
}

interface IpIntelligenceSource {
  sourceHash: string;
  observedUnauthorizedEvents: number;
  unauthorizedRequests: number;
  blockedRequests: number;
  firstSeenAt: string;
  lastSeenAt: string;
  riskLevel: SourceRiskLevel;
  originalRiskLevel: Severity;
  classificationReason: string;
  supportingEvidence: string[];
  confidence: 'low';
  automaticallyClassified: true;
  administratorReviewed: false;
  sourceIdentity: 'masked_network' | 'pseudonymous_source' | 'unknown';
  endpoints: string[];
  methods: string[];
  statusCodes: number[];
  maskedSourceIp: string | null;
  approximateLocation: { country?: string; region?: string; city?: string } | null;
  userAgent: string | null;
  networkProvider: string | null;
  asn: string | null;
  block: { mode: 'temporary' | 'permanent'; reason: string; blockedAt: string; expiresAt: string | null } | null;
  allowlisted: boolean;
  allowlistReason: string | null;
}

interface IpIntelligenceData {
  page: number;
  pageSize: number;
  total: number;
  sources: IpIntelligenceSource[];
}

const panel = 'smc-panel';
const input = 'smc-control';
const severityStyle: Record<Severity, string> = {
  informational: 'bg-slate-500/15 text-slate-300',
  low: 'bg-sky-500/15 text-sky-300',
  medium: 'bg-amber-500/15 text-amber-300',
  high: 'bg-orange-500/15 text-orange-300',
  critical: 'bg-rose-500/15 text-rose-300',
};
const sourceRiskStyle: Record<SourceRiskLevel, string> = {
  ...severityStyle,
  under_review: 'bg-slate-500/20 text-slate-200',
};

function dateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unknown' : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function approximateLocation(details: Record<string, unknown>): string {
  const location = details.approximateLocation;
  if (!location || typeof location !== 'object') return 'Approximate location unavailable';
  const values = location as Record<string, unknown>;
  const parts = [values.city, values.region, values.country].filter((value): value is string => typeof value === 'string' && value.length > 0);
  return parts.length ? `Approximate: ${parts.join(', ')}` : 'Approximate location unavailable';
}

async function readResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({})) as { message?: string };
  if (!response.ok) {
    const message = response.status === 401
      ? 'Your admin session has expired. Sign in again to access Security Monitoring.'
      : response.status === 403
        ? 'Your account does not have permission to access this Security Monitoring action.'
        : data.message || `Security Monitoring request failed (${response.status}).`;
    const error = new Error(message) as Error & { status: number };
    error.status = response.status;
    throw error;
  }
  return data as T;
}

function isIpIntelligenceSource(value: unknown): value is IpIntelligenceSource {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const source = value as Record<string, unknown>;
  const location = source.approximateLocation;
  const validLocation = location === null || (
    typeof location === 'object' && !Array.isArray(location) &&
    ['country', 'region', 'city'].every((field) =>
      (location as Record<string, unknown>)[field] === undefined ||
      typeof (location as Record<string, unknown>)[field] === 'string')
  );
  const block = source.block;
  const validBlock = block === null || (
    typeof block === 'object' && !Array.isArray(block) &&
    ['temporary', 'permanent'].includes(String((block as Record<string, unknown>).mode)) &&
    typeof (block as Record<string, unknown>).reason === 'string' &&
    typeof (block as Record<string, unknown>).blockedAt === 'string' &&
    ((block as Record<string, unknown>).expiresAt === null ||
      typeof (block as Record<string, unknown>).expiresAt === 'string')
  );
  return typeof source.sourceHash === 'string' && /^[a-f0-9]{64}$/i.test(source.sourceHash) &&
    Number.isSafeInteger(source.observedUnauthorizedEvents) && Number(source.observedUnauthorizedEvents) >= 0 &&
    Number.isSafeInteger(source.unauthorizedRequests) && Number(source.unauthorizedRequests) >= 0 &&
    Number.isSafeInteger(source.blockedRequests) && Number(source.blockedRequests) >= 0 &&
    typeof source.firstSeenAt === 'string' && Number.isFinite(Date.parse(source.firstSeenAt)) &&
    typeof source.lastSeenAt === 'string' && Number.isFinite(Date.parse(source.lastSeenAt)) &&
    ['low', 'medium', 'high', 'critical', 'under_review'].includes(String(source.riskLevel)) &&
    ['low', 'medium', 'high', 'critical'].includes(String(source.originalRiskLevel)) &&
    typeof source.classificationReason === 'string' &&
    Array.isArray(source.supportingEvidence) && source.supportingEvidence.every((entry) => typeof entry === 'string') &&
    source.confidence === 'low' && source.automaticallyClassified === true &&
    source.administratorReviewed === false &&
    ['masked_network', 'pseudonymous_source', 'unknown'].includes(String(source.sourceIdentity)) &&
    Array.isArray(source.endpoints) && source.endpoints.every((entry) => typeof entry === 'string') &&
    Array.isArray(source.methods) && source.methods.every((entry) => typeof entry === 'string') &&
    Array.isArray(source.statusCodes) && source.statusCodes.every((entry) => Number.isInteger(entry)) &&
    validLocation && validBlock &&
    (source.maskedSourceIp === null || typeof source.maskedSourceIp === 'string') &&
    (source.userAgent === null || typeof source.userAgent === 'string') &&
    (source.networkProvider === null || typeof source.networkProvider === 'string') &&
    (source.asn === null || typeof source.asn === 'string') &&
    typeof source.allowlisted === 'boolean' &&
    (source.allowlistReason === null || typeof source.allowlistReason === 'string');
}

export function AdminSecurityMonitoring({
  isPrimaryOwner,
  canManageAlerts,
  sessionExpired = false,
  onSessionExpired,
}: {
  isPrimaryOwner: boolean;
  canManageAlerts: boolean;
  sessionExpired?: boolean;
  onSessionExpired?: () => void;
}) {
  const [data, setData] = useState<MonitoringData | null>(null);
  const [eventPage, setEventPage] = useState(1);
  const [alertPage, setAlertPage] = useState(1);
  const [activeTab, setActiveTab] = useState<SecurityTab>('overview');
  const [dateRange, setDateRange] = useState<'1h' | '24h' | '7d' | '30d' | 'custom'>('24h');
  const [customFrom, setCustomFrom] = useState(() => new Date(Date.now() - 6 * 24 * 60 * 60_000).toISOString().slice(0, 10));
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [alertStatus, setAlertStatus] = useState<AlertStatus | 'all'>('all');
  const [eventSeverity, setEventSeverity] = useState<Severity | 'all'>('all');
  const [searchInput, setSearchInput] = useState('');
  const [eventSearch, setEventSearch] = useState('');
  const [rulesDraft, setRulesDraft] = useState<SecurityRuleSettings>(DEFAULT_SECURITY_RULES);
  const [loading, setLoading] = useState(true);
  const [savingRules, setSavingRules] = useState(false);
  const [sendingTestNotification, setSendingTestNotification] = useState(false);
  const [busyAlert, setBusyAlert] = useState('');
  const [busyNote, setBusyNote] = useState('');
  const [incidentNoteDrafts, setIncidentNoteDrafts] = useState<Record<string, string>>({});
  const [busySource, setBusySource] = useState('');
  const [revealingSourceIp, setRevealingSourceIp] = useState('');
  const [revealedSourceIps, setRevealedSourceIps] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [websiteActivity, setWebsiteActivity] = useState<WebsiteActivityData | null>(null);
  const [websiteActivityLoading, setWebsiteActivityLoading] = useState(true);
  const [websiteActivityRefreshing, setWebsiteActivityRefreshing] = useState(false);
  const [websiteActivityError, setWebsiteActivityError] = useState('');
  const [accessDenied, setAccessDenied] = useState(false);
  const [protection, setProtection] = useState<ProtectionData | null>(null);
  const [protectionError, setProtectionError] = useState('');
  const [blockDurationMinutes, setBlockDurationMinutes] = useState(15);
  const [ipIntelligence, setIpIntelligence] = useState<IpIntelligenceData | null>(null);
  const [ipPage, setIpPage] = useState(1);
  const [ipLoading, setIpLoading] = useState(false);
  const [ipError, setIpError] = useState('');
  const rateLimited = useRef(false);
  const rateLimitTimer = useRef<number | null>(null);
  const websiteActivityRequest = useRef(false);
  const monitoringRequest = useRef(false);
  const protectionRequest = useRef(false);
  const ipRequest = useRef(false);
  const rulesDirty = useRef(false);
  const activeRequests = useRef(new Set<AbortController>());

  const cancelRequests = useCallback((except?: AbortController) => {
    for (const controller of activeRequests.current) {
      if (controller !== except) controller.abort();
    }
  }, []);

  const securityFetch = useCallback(async (url: string, init?: RequestInit): Promise<Response> => {
    if (sessionExpired) throw Object.assign(new Error('The admin session has expired.'), { status: 401 });
    if (accessDenied) throw Object.assign(new Error('Security Monitoring access is denied.'), { status: 403 });
    if (rateLimited.current) throw Object.assign(new Error('Security Monitoring is temporarily rate-limited.'), { status: 429 });
    const controller = new AbortController();
    activeRequests.current.add(controller);
    try {
      const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...init, signal: controller.signal });
      if (response.status === 401 || response.status === 403) {
        cancelRequests(controller);
        if (response.status === 401) onSessionExpired?.();
        else setAccessDenied(true);
      } else if (response.status === 429) {
        cancelRequests(controller);
        rateLimited.current = true;
        if (rateLimitTimer.current !== null) window.clearTimeout(rateLimitTimer.current);
        const retryAfter = response.headers.get('Retry-After');
        const retrySeconds = Number(retryAfter);
        const retryAt = retryAfter && !Number.isFinite(retrySeconds) ? Date.parse(retryAfter) : NaN;
        const delay = Number.isFinite(retrySeconds) && retrySeconds > 0
          ? retrySeconds * 1000
          : Number.isFinite(retryAt)
            ? Math.max(1000, retryAt - Date.now())
            : 60_000;
        rateLimitTimer.current = window.setTimeout(() => {
          rateLimited.current = false;
          rateLimitTimer.current = null;
        }, Math.min(delay, 24 * 60 * 60 * 1000));
      } else if (response.status === 503) {
        const body = await response.clone().json().catch(() => ({})) as { code?: unknown };
        if (body.code === 'SECURITY_PROTECTION_UNAVAILABLE') {
          cancelRequests(controller);
          setAccessDenied(true);
        }
      }
      return response;
    } finally {
      activeRequests.current.delete(controller);
    }
  }, [accessDenied, cancelRequests, onSessionExpired, sessionExpired]);

  useEffect(() => {
    if (sessionExpired || accessDenied) cancelRequests();
    return () => {
      cancelRequests();
      if (rateLimitTimer.current !== null) window.clearTimeout(rateLimitTimer.current);
    };
  }, [accessDenied, cancelRequests, sessionExpired]);

  useEffect(() => {
    setRevealedSourceIps({});
  }, [eventPage, eventSearch, eventSeverity]);

  const load = useCallback(async (silent = false) => {
    if (sessionExpired || accessDenied || monitoringRequest.current) return;
    monitoringRequest.current = true;
    if (!silent) setLoading(true);
    if (!silent) setError('');
    try {
      const query = new URLSearchParams({
        eventPage: String(eventPage),
        alertPage: String(alertPage),
        alertStatus,
        eventSearch,
        eventSeverity,
        range: dateRange,
        ...(dateRange === 'custom' ? { from: customFrom, to: customTo } : {}),
      });
      const result = await readResponse<MonitoringData>(await securityFetch(`/api/admin/security-monitoring?${query}`));
      setData(result);
      if (!rulesDirty.current) setRulesDraft(result.rules);
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') return;
      if (!silent) setData(null);
      setError(reason instanceof Error ? reason.message : 'Security Monitoring could not be loaded.');
    } finally {
      monitoringRequest.current = false;
      if (!silent) setLoading(false);
    }
  }, [accessDenied, alertPage, alertStatus, customFrom, customTo, dateRange, eventPage, eventSearch, eventSeverity, securityFetch, sessionExpired]);

  useEffect(() => { void load(); }, [load]);

  const refreshWebsiteActivity = useCallback(async () => {
    if (sessionExpired || accessDenied || rateLimited.current ||
      document.visibilityState !== 'visible' || websiteActivityRequest.current) return;
    websiteActivityRequest.current = true;
    setWebsiteActivityRefreshing(true);
    setWebsiteActivityError('');
    try {
      const result = await readResponse<WebsiteActivityData>(await securityFetch('/api/admin/security-monitoring/website-activity'));
      if (!Number.isSafeInteger(result.activeVisitors) || result.activeVisitors < 0 ||
        !Array.isArray(result.pages) || !result.devices ||
        !Number.isFinite(Date.parse(result.generatedAt))) {
        throw new Error('The live website activity response was incomplete.');
      }
      setWebsiteActivity(result);
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
        setWebsiteActivityError(reason instanceof Error ? reason.message : 'Live website activity could not be loaded.');
      }
    } finally {
      websiteActivityRequest.current = false;
      setWebsiteActivityLoading(false);
      setWebsiteActivityRefreshing(false);
    }
  }, [accessDenied, securityFetch, sessionExpired]);

  const loadProtection = useCallback(async () => {
    if (sessionExpired || accessDenied || protectionRequest.current) return;
    protectionRequest.current = true;
    try {
      const current = await readResponse<ProtectionData>(
        await securityFetch('/api/admin/security-monitoring/protection'),
      );
      setProtection(current);
      setProtectionError('');
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') return;
      setProtection(null);
      setProtectionError(reason instanceof Error ? reason.message : 'Persistent protection status could not be loaded.');
    } finally {
      protectionRequest.current = false;
    }
  }, [accessDenied, securityFetch, sessionExpired]);

  const loadIpIntelligence = useCallback(async () => {
    if (sessionExpired || accessDenied || activeTab !== 'ip-intelligence' || ipRequest.current) return;
    ipRequest.current = true;
    setIpLoading(true);
    setIpError('');
    try {
      const query = new URLSearchParams({
        range: dateRange,
        page: String(ipPage),
        pageSize: '50',
        ...(dateRange === 'custom' ? { from: customFrom, to: customTo } : {}),
      });
      const result = await readResponse<IpIntelligenceData>(
        await securityFetch(`/api/admin/security-monitoring/ip-intelligence?${query}`),
      );
      if (!Number.isSafeInteger(result.total) || result.total < 0 ||
        result.page !== ipPage || !Array.isArray(result.sources) ||
        !result.sources.every(isIpIntelligenceSource)) {
        throw new Error('The IP intelligence response was incomplete.');
      }
      setIpIntelligence(result);
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
        setIpIntelligence(null);
        setIpError(reason instanceof Error ? reason.message : 'IP intelligence data could not be loaded.');
      }
    } finally {
      ipRequest.current = false;
      setIpLoading(false);
    }
  }, [accessDenied, activeTab, customFrom, customTo, dateRange, ipPage, securityFetch, sessionExpired]);

  useEffect(() => { void loadIpIntelligence(); }, [loadIpIntelligence]);

  useEffect(() => { void loadProtection(); }, [loadProtection]);

  useEffect(() => {
    if (sessionExpired || accessDenied) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void load(true);
      void loadProtection();
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [accessDenied, load, loadProtection, sessionExpired]);

  useEffect(() => {
    if (sessionExpired || accessDenied) return;
    void refreshWebsiteActivity();
    const interval = window.setInterval(() => { void refreshWebsiteActivity(); }, 30_000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') void refreshWebsiteActivity();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [accessDenied, refreshWebsiteActivity, sessionExpired]);

  const applySearch = () => {
    setEventPage(1);
    setEventSearch(searchInput.trim());
  };

  const saveRules = async (nextRules: SecurityRuleSettings = rulesDraft) => {
    setSavingRules(true);
    setError('');
    setNotice('');
    try {
      const result = await readResponse<{ rules: SecurityRuleSettings }>(await securityFetch('/api/admin/security-monitoring/rules', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextRules),
      }));
      rulesDirty.current = false;
      setRulesDraft(result.rules);
      setNotice('Detection thresholds saved.');
      await load();
      await loadProtection();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Detection thresholds could not be saved.');
    } finally {
      setSavingRules(false);
    }
  };

  const sendTestNotification = async () => {
    if (!isPrimaryOwner || sendingTestNotification ||
      !window.confirm('Send one real test email to the active Primary Owner address using the configured Resend account?')) return;
    setSendingTestNotification(true);
    setError('');
    setNotice('');
    try {
      const result = await readResponse<{ sent: boolean; attempts: number }>(
        await securityFetch('/api/admin/security-monitoring/test-notification', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ confirmed: true }),
        }),
      );
      if (result.sent !== true || !Number.isSafeInteger(result.attempts) || result.attempts < 1) {
        throw new Error('The notification test response was incomplete.');
      }
      setNotice(`Test email delivered to the active Primary Owner address (${result.attempts} attempt${result.attempts === 1 ? '' : 's'}).`);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The security notification test could not be sent.');
    } finally {
      setSendingTestNotification(false);
    }
  };

  const updateAlert = async (alert: SecurityAlert, status: Exclude<AlertStatus, 'new'>) => {
    setBusyAlert(alert.id);
    setError('');
    setNotice('');
    try {
      await readResponse(await securityFetch(`/api/admin/security-monitoring/alerts/${encodeURIComponent(alert.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      }));
      setNotice(status === 'investigating' ? 'Alert acknowledged and marked Investigating.' : 'Alert marked Resolved.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The alert could not be updated.');
    } finally {
      setBusyAlert('');
    }
  };

  const addIncidentNote = async (alert: SecurityAlert) => {
    if (!isPrimaryOwner) return;
    const note = incidentNoteDrafts[alert.id]?.trim() || '';
    if (note.length < 3 || note.length > 1000) {
      setError('Investigation notes must be between 3 and 1000 characters.');
      return;
    }
    setBusyNote(alert.id);
    setError('');
    setNotice('');
    try {
      await readResponse(await securityFetch(`/api/admin/security-monitoring/alerts/${encodeURIComponent(alert.id)}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note }),
      }));
      setIncidentNoteDrafts((current) => ({ ...current, [alert.id]: '' }));
      setNotice('Investigation note added to the audit history.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The investigation note could not be saved.');
    } finally {
      setBusyNote('');
    }
  };

  const blockSource = async (sourceHash: string, durationMinutes: number) => {
    if (!isPrimaryOwner) return;
    const reason = window.prompt('Enter the review reason for temporarily blocking this exact source.');
    if (reason === null) return;
    const reviewedReason = reason.trim();
    if (reviewedReason.length < 3 || reviewedReason.length > 300) {
      setError('The temporary-block reason must be between 3 and 300 characters.');
      return;
    }
    if (!window.confirm(`Temporarily restrict this exact source for ${durationMinutes} minute(s)? Shared networks may contain legitimate users; the displayed subnet is not blocked.`)) return;
    setBusySource(sourceHash);
    setError('');
    setNotice('');
    try {
      await readResponse(await securityFetch(`/api/admin/security-monitoring/sources/${encodeURIComponent(sourceHash)}/block`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reviewedReason, durationMinutes }),
      }));
      setNotice('Temporary restriction recorded for the exact pseudonymous source.');
      await load();
      await loadProtection();
      await loadIpIntelligence();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The source could not be recorded.');
    } finally {
      setBusySource('');
    }
  };

  const unblockSource = async (sourceHash: string) => {
    if (!isPrimaryOwner) return;
    const reason = window.prompt('Enter the review reason for unblocking this exact source.');
    if (reason === null) return;
    const reviewedReason = reason.trim();
    if (reviewedReason.length < 3 || reviewedReason.length > 300) {
      setError('The unblock reason must be between 3 and 300 characters.');
      return;
    }
    if (!window.confirm('Remove the active block for this exact source?')) return;
    setBusySource(sourceHash);
    setError('');
    setNotice('');
    try {
      await readResponse(await securityFetch(`/api/admin/security-monitoring/sources/${encodeURIComponent(sourceHash)}/unblock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reviewedReason }),
      }));
      setNotice('Source protection removed.');
      await load();
      await loadProtection();
      await loadIpIntelligence();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The source could not be unblocked.');
    } finally {
      setBusySource('');
    }
  };

  const updateSourceAllowlist = async (sourceHash: string, action: 'add' | 'remove') => {
    if (!isPrimaryOwner) return;
    const reason = window.prompt(`Enter the review reason to ${action === 'add' ? 'allowlist' : 'remove'} this exact source.`);
    if (reason === null) return;
    const reviewedReason = reason.trim();
    if (reviewedReason.length < 3 || reviewedReason.length > 300) {
      setError('The allowlist reason must be between 3 and 300 characters.');
      return;
    }
    if (!window.confirm(`${action === 'add' ? 'Add this exact source to' : 'Remove this exact source from'} the automatic-block allowlist? This never bypasses authentication or rate limits.`)) return;
    setBusySource(sourceHash);
    setError('');
    setNotice('');
    try {
      await readResponse(await securityFetch(
        `/api/admin/security-monitoring/sources/${encodeURIComponent(sourceHash)}/allowlist`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, reason: reviewedReason }),
        },
      ));
      setNotice(action === 'add' ? 'Exact source added to the automatic-block allowlist.' : 'Exact source removed from the allowlist.');
      await loadProtection();
      await loadIpIntelligence();
    } catch (reasonValue) {
      setError(reasonValue instanceof Error ? reasonValue.message : 'The source allowlist could not be updated.');
    } finally {
      setBusySource('');
    }
  };

  const permanentlyBlockSource = async (sourceHash: string) => {
    if (!isPrimaryOwner) return;
    const reason = window.prompt('Enter the review reason for permanently blocking this exact source.');
    if (reason === null) return;
    const reviewedReason = reason.trim();
    if (reviewedReason.length < 3 || reviewedReason.length > 300) {
      setError('The permanent-block review reason must be between 3 and 300 characters.');
      return;
    }
    if (!window.confirm(`Permanently block exact source IP ${sourceHash.slice(0, 12)}…? This may affect other users sharing that IP, but will not block the displayed subnet. You can unblock it later.`)) return;
    setBusySource(sourceHash);
    setError('');
    setNotice('');
    try {
      await readResponse(await securityFetch(`/api/admin/security-monitoring/sources/${encodeURIComponent(sourceHash)}/permanent-block`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reviewedReason, permanentConfirmed: true }),
      }));
      setNotice('Permanent restriction recorded with the Primary Owner review reason.');
      await load();
      await loadProtection();
    } catch (reasonValue) {
      setError(reasonValue instanceof Error ? reasonValue.message : 'The permanent block could not be recorded.');
    } finally {
      setBusySource('');
    }
  };

  const revealSourceIp = async (eventId: string) => {
    if (!isPrimaryOwner || !window.confirm('Reveal this exact source IP? This owner-only access is recorded in the security audit log.')) return;
    setRevealingSourceIp(eventId);
    setError('');
    try {
      const result = await readResponse<{ sourceIp: string }>(await securityFetch(
        `/api/admin/security-monitoring/events/${encodeURIComponent(eventId)}/source-ip`,
      ));
      if (typeof result.sourceIp !== 'string' || result.sourceIp.length > 45) {
        throw new Error('The exact source IP response was invalid.');
      }
      setRevealedSourceIps((current) => ({ ...current, [eventId]: result.sourceIp }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The exact source IP could not be retrieved.');
    } finally {
      setRevealingSourceIp('');
    }
  };

  const emergencyDisableProtection = async () => {
    if (!isPrimaryOwner || rulesDraft.protectionMode !== 'enforce') return;
    if (!window.confirm('Emergency disable automatic enforcement now? Detection and evidence collection will continue in monitoring-only mode.')) return;
    await saveRules({ ...rulesDraft, protectionMode: 'monitor' });
  };

  const counters = data?.counters;
  const rangeLabel = dateRange === 'custom' ? `${customFrom} to ${customTo}` :
    ({ '1h': 'Last hour', '24h': 'Last 24 hours', '7d': 'Last 7 days', '30d': 'Last 30 days' } as const)[dateRange];
  const statCards = [
    { label: 'Total Security Events', detail: rangeLabel, value: counters?.totalEvents, icon: Activity, tone: 'blue', waiting: loading, unavailable: Boolean(error && !data) },
    {
      label: 'Unauthorized API Requests',
      detail: 'Raw HTTP 401/403 responses · not breach evidence',
      value: counters?.unauthorizedRequests,
      icon: ShieldAlert,
      tone: 'orange',
      waiting: loading,
      unavailable: Boolean(error && !data),
      onClick: () => {
        setActiveTab('events');
        setEventSearch('api.unauthorized');
        setSearchInput('api.unauthorized');
        setEventSeverity('all');
        setEventPage(1);
      },
    },
    { label: 'Suspicious Requests', detail: 'High or critical unauthorized API events', value: counters?.suspiciousRequests, icon: AlertTriangle, tone: 'rose', waiting: loading, unavailable: Boolean(error && !data) },
    { label: 'Blocked Requests', detail: 'HTTP 429 records', value: counters?.blockedRequests, icon: LockKeyhole, tone: 'orange', waiting: loading, unavailable: Boolean(error && !data) },
    { label: 'Unique Suspicious IPs', detail: rangeLabel, value: counters?.uniqueSuspiciousIps, icon: ShieldAlert, tone: 'amber', waiting: loading, unavailable: Boolean(error && !data) },
    { label: 'Currently Blocked IPs', detail: 'Active exact-source blocks', value: counters?.currentlyBlockedIps, icon: LockKeyhole, tone: 'rose', waiting: loading, unavailable: Boolean(error && !data) },
    { label: 'Failed Admin Sign-ins', detail: 'Invalid credentials or disabled accounts', value: counters?.failedLogins, icon: UsersRound, tone: 'amber', waiting: loading, unavailable: Boolean(error && !data) },
    { label: 'Unauthenticated / Expired Sessions', detail: 'HTTP 401 admin API responses', value: counters?.unauthenticatedSessions, icon: UsersRound, tone: 'amber', waiting: loading, unavailable: Boolean(error && !data) },
    { label: 'Access-Control Denials', detail: 'HTTP 403 admin API responses', value: counters?.accessDeniedRequests, icon: ShieldAlert, tone: 'orange', waiting: loading, unavailable: Boolean(error && !data) },
    { label: 'High Severity Events', detail: rangeLabel, value: counters?.highSeverityEvents, icon: AlertTriangle, tone: 'orange', waiting: loading, unavailable: Boolean(error && !data) },
    { label: 'High-Risk Incidents', detail: 'Open high or critical grouped incidents', value: counters?.highRiskIncidents, icon: AlertTriangle, tone: 'orange', waiting: loading, unavailable: Boolean(error && !data) },
    { label: 'Active Critical Incidents', detail: 'Critical alerts not marked resolved or false positive', value: counters?.criticalAlerts, icon: ShieldAlert, tone: 'rose', waiting: loading, unavailable: Boolean(error && !data) },
    { label: 'Resolved Incidents', detail: rangeLabel, value: counters?.resolvedIncidents, icon: CheckCircle2, tone: 'blue', waiting: loading, unavailable: Boolean(error && !data) },
    { label: 'Events in Last 24 Hours', detail: 'Rolling 24 hours', value: counters?.eventsLast24Hours, icon: Clock3, tone: 'blue', waiting: loading, unavailable: Boolean(error && !data) },
  ];
  const devices = [
    { label: 'Mobile', icon: Smartphone, count: websiteActivity?.devices.mobile },
    { label: 'Desktop', icon: Monitor, count: websiteActivity?.devices.desktop },
    { label: 'Tablet', icon: Tablet, count: websiteActivity?.devices.tablet },
  ];
  const pages = websiteActivity?.pages.slice(0, 5) ?? [];
  const highestPageCount = Math.max(0, ...pages.map((page) => page.count));
  const timeline = data?.timelineDaily ?? [];
  const timelineMaximum = Math.max(0, ...timeline.map((day) => day.count));
  const timelineScaleMaximum = Math.max(1, timelineMaximum);
  const timelineHasEvents = timeline.some((day) => day.count > 0);

  return (
    <section className="admin-security-monitoring smc-dashboard" aria-label="Security Monitoring Center">
      <header className="smc-hero">
        <div className="smc-hero-copy">
          <span className="smc-hero-mark" aria-hidden="true"><ShieldCheck /></span>
          <div>
            <p className="smc-eyebrow">NearGrow Ads · Admin</p>
            <h2>Security Monitoring Center</h2>
            <p>Live indicators from administrator authentication, authorization, access audit logs, and sessions. Suspicious patterns are for review, not confirmation of an attack.</p>
          </div>
        </div>
        <button type="button" onClick={() => { void load(); void loadProtection(); void refreshWebsiteActivity(); }} disabled={loading || websiteActivityRefreshing} className="smc-button smc-button--hero">
          <RefreshCw className={loading || websiteActivityRefreshing ? 'animate-spin' : ''} /> Refresh
        </button>
        <ShieldCheck className="smc-hero-watermark" aria-hidden="true" />
      </header>
      <nav className="smc-tab-nav" role="tablist" aria-label="Security operations sections">
        {([
          ['overview', 'Overview'],
          ['events', 'Security Events'],
          ['ip-intelligence', 'IP Intelligence'],
          ['blocked-ips', 'Blocked IPs'],
          ['incidents', 'Incidents'],
          ['alerts', 'Alerts'],
          ['settings', 'Security Settings'],
          ['audit-logs', 'Audit Logs'],
        ] as const).map(([tab, label]) => (
          <button
            key={tab}
            id={`security-tab-${tab}`}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            aria-controls={`security-panel-${tab}`}
            onClick={() => setActiveTab(tab)}
            className={`smc-tab-button${activeTab === tab ? ' is-active' : ''}`}
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="smc-range-controls">
        <label className="smc-filter-field" htmlFor="security-date-range">Date range
          <select
            id="security-date-range"
            value={dateRange}
            onChange={(event) => {
              setEventPage(1);
              setIpPage(1);
              setDateRange(event.target.value as typeof dateRange);
            }}
            className={input}
          >
            <option value="1h">Last hour</option>
            <option value="24h">Last 24 hours</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="custom">Custom date range</option>
          </select>
        </label>
        {dateRange === 'custom' && <>
          <label className="smc-filter-field" htmlFor="security-date-from">From
            <input id="security-date-from" type="date" value={customFrom} max={customTo} onChange={(event) => setCustomFrom(event.target.value)} className={input} />
          </label>
          <label className="smc-filter-field" htmlFor="security-date-to">To
            <input id="security-date-to" type="date" value={customTo} max={new Date().toISOString().slice(0, 10)} onChange={(event) => setCustomTo(event.target.value)} className={input} />
          </label>
        </>}
        <span className="smc-muted">{rangeLabel}</span>
      </div>
      {error && <div role="alert" className="smc-inline-error smc-data-error">
        <span>{error}</span>
        <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg border border-rose-300/30 px-2.5 font-semibold hover:bg-rose-900/30 disabled:opacity-50">
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} /> Retry
        </button>
      </div>}
      {notice && <p role="status" className="smc-notice">{notice}</p>}

      <div id="security-panel-overview" className="smc-tab-panel" role="tabpanel" aria-labelledby="security-tab-overview" hidden={activeTab !== 'overview'}>
      <div className="smc-metric-grid" aria-live="polite">
        {statCards.map(({ label, detail, value, icon: Icon, tone, waiting, unavailable, onClick }) => {
          const metric = waiting && value === undefined ? '…' : unavailable ? 'Unavailable' : value ?? '—';
          const content = <>
            <span className={`smc-metric-icon smc-tone-${tone}`}><Icon aria-hidden="true" /></span>
            <span className="smc-metric-copy">
              <span className="smc-metric-label">{label}</span>
              <span className="smc-metric-value">{metric}</span>
              <span className="smc-muted smc-metric-detail">{detail}</span>
            </span>
          </>;
          return onClick ? (
            <button key={label} type="button" onClick={onClick} aria-label={`${label}: ${metric}. Show matching events.`} className="smc-metric-card smc-metric-card--action">
              {content}
            </button>
          ) : (
            <article key={label} className="smc-metric-card">{content}</article>
          );
        })}
      </div>

      <section className={`${panel} smc-protection-panel`}>
        <div className="smc-section-heading">
          <div><h3 className="smc-title">Unauthorized Request Trends</h3><p className="smc-muted">Persistent event counts from production security records; these counts do not infer an attack from HTTP 401 alone</p></div>
          <span className="smc-section-icon"><Activity aria-hidden="true" /></span>
        </div>
        <div className="smc-window-grid">
          {(data?.securityWindowStats || []).map((stat) => (
            <article key={stat.window} className="smc-metric-card smc-window-card">
              <span className="smc-metric-label">Last {stat.window}</span>
              <strong className="smc-metric-value">{stat.unauthorizedRequests}</strong>
              <span className="smc-muted smc-window-detail">
                401/403 · {stat.failedLogins} failed logins · {stat.rateLimitedRequests} HTTP 429
              </span>
            </article>
          ))}
          {!data && <p className="smc-empty-state">{loading ? 'Loading request windows…' : 'Request window counts are unavailable.'}</p>}
        </div>
      </section>

      <div className="smc-overview-grid">
        <section className={`${panel} smc-timeline-panel`}>
          <div className="smc-section-heading">
            <div><h3 className="smc-title">Security Event Timeline</h3><p className="smc-muted">Observed security events · last 7 days</p></div>
            <span className="smc-section-icon"><Activity aria-hidden="true" /></span>
          </div>

          <div className="smc-timeline-chart" role="img" aria-label={`Daily security event counts for the last seven days: ${timeline.map((day) => `${day.date}, ${day.count}`).join('; ') || 'unavailable'}`}>
            <div className="smc-timeline-scale" aria-hidden="true">
              <span>{timelineMaximum}</span>
              <span>{Math.ceil(timelineMaximum / 2)}</span>
              <span>0</span>
            </div>
            {timeline.map((day) => {
              const height = day.count ? (day.count / timelineScaleMaximum) * 100 : 0;
              return <div key={day.date} className="smc-timeline-day">
                <span className="smc-timeline-count">{day.count}</span>
                <span title={`${day.date}: ${day.count} events`} className={`smc-timeline-bar${day.count ? ' is-active' : ''}`} style={{ height: `${height}%` }} />
                <span className="smc-timeline-date">{day.date.slice(5)}</span>
              </div>;
            })}
            {!data && !loading && error && <p className="smc-empty-state">Timeline unavailable. Retry after resolving the data-loading error.</p>}
            {!data && loading && <p className="smc-empty-state">Loading timeline…</p>}
            {data && !timelineHasEvents && <p className="smc-empty-state">No security events recorded in the chart window.</p>}
          </div>
        </section>

        <section className="smc-activity-grid" aria-label="Live website activity" aria-live="polite">
          <article className={panel}>
            <div className="smc-section-heading">
              <div><h3 className="smc-title">Most-Viewed Active Pages</h3><p className="smc-muted">Public pages with activity in the last 5 minutes</p></div>
              <span className="smc-section-icon"><Activity aria-hidden="true" /></span>
            </div>
            {pages.length ? (
              <ol className="smc-page-list">
                {pages.map((page, index) => (
                  <li key={page.path} className="smc-page-row">
                    <span className="smc-page-rank">{index + 1}</span>
                    <span className="smc-page-details">
                      <span className="smc-page-path" title={page.path}>{page.path}</span>
                      <span className="smc-page-track"><span style={{ width: `${highestPageCount ? (page.count / highestPageCount) * 100 : 0}%` }} /></span>
                    </span>
                    <span className="smc-page-count">{page.count}</span>
                  </li>
                ))}
              </ol>
            ) : websiteActivity ? (
              <p className="smc-empty-state">No public visitors are active in this window.</p>
            ) : (
              <p className="smc-empty-state">{websiteActivityLoading ? 'Loading active pages…' : 'Active pages unavailable.'}</p>
            )}
          </article>

          <article className={panel}>
            <div className="smc-section-heading">
              <div><h3 className="smc-title">Active Visitor Devices</h3><p className="smc-muted">Estimated devices in the last 5 minutes</p></div>
              <button type="button" onClick={() => void refreshWebsiteActivity()} disabled={websiteActivityRefreshing} className="smc-button smc-button--subtle" aria-label="Refresh visitor activity">
                <RefreshCw className={websiteActivityRefreshing ? 'animate-spin' : ''} /> Refresh
              </button>
            </div>
            {websiteActivityError && (
              <div role="alert" className="smc-inline-error">
                <span>{websiteActivity ? `Stale data — refresh failed: ${websiteActivityError}` : websiteActivityError}</span>
                <button type="button" onClick={() => void refreshWebsiteActivity()} disabled={websiteActivityRefreshing}>Retry</button>
              </div>
            )}
            <div className="smc-device-grid">
              {devices.map(({ label, icon: Icon, count }) => (
                <div key={label} className="smc-device-card">
                  <span className="smc-device-icon"><Icon aria-hidden="true" /></span>
                  <span className="smc-device-name">{label}</span>
                  <span className="smc-device-count">{count ?? (websiteActivityLoading ? '…' : '—')}</span>
                </div>
              ))}
            </div>
            <p className="smc-muted smc-activity-footnote">
              {websiteActivity
                ? `Distinct anonymous browsers, not identified people. Last update: ${dateTime(websiteActivity.generatedAt)}${websiteActivity.lastActivityAt ? ` · Latest activity: ${dateTime(websiteActivity.lastActivityAt)}` : ''}.`
                : websiteActivityLoading ? 'Loading live activity…' : 'Last successful update unavailable.'}
              {' '}Admin-panel activity is excluded.
            </p>
          </article>
        </section>
      </div>

      <section className={`${panel} smc-threat-intelligence`}>
        <div className="smc-section-heading">
          <div><h3 className="smc-title">Threat Intelligence</h3><p className="smc-muted">Observed source and endpoint metadata; approximate location is shown only when trusted infrastructure provides it</p></div>
          <span className="smc-section-icon"><ShieldAlert aria-hidden="true" /></span>
        </div>
        <div className="smc-threat-overview-grid">
          <section className={`${panel} smc-live-threats`}>
            <div className="smc-section-heading">
              <div><h3 className="smc-title">Live Threat Sources</h3><p className="smc-muted">Pseudonymous sources active in the last 15 minutes</p></div>
            </div>
            {data?.threatSources.length ? (
              <div className="smc-live-threat-list">
                {data.threatSources.slice(0, 8).map((source) => (
                  <details key={source.sourceHash} className="smc-threat-source">
                    <summary>
                      <span title={source.sourceHash}>Source {source.sourceHash.slice(0, 12)}…</span>
                      <strong>{source.requestCount} requests</strong>
                    </summary>
                    <dl>
                      <div><dt>Masked source</dt><dd>{source.maskedSourceIp || 'Unavailable'}</dd></div>
                      <div><dt>Approximate location</dt><dd>{[source.city, source.region, source.country].filter(Boolean).join(', ') || 'Unavailable'}</dd></div>
                      <div><dt>Network provider / ASN</dt><dd>{[source.networkProvider, source.asn].filter(Boolean).join(' · ') || 'Unavailable'}</dd></div>
                      <div><dt>Device / browser / OS</dt><dd>{[source.deviceType, source.browser, source.operatingSystem].filter(Boolean).join(' · ') || 'Unavailable'}</dd></div>
                      <div><dt>First / last seen</dt><dd>{dateTime(source.firstSeenAt)} · {dateTime(source.lastSeenAt)}</dd></div>
                    </dl>
                    {isPrimaryOwner && (
                      <div className="smc-source-actions">
                        <select value={blockDurationMinutes} onChange={(event) => setBlockDurationMinutes(Number(event.target.value))} className={input} aria-label={`Temporary block duration for ${source.sourceHash.slice(0, 12)}`}>
                          <option value={15}>15 minutes</option><option value={60}>1 hour</option><option value={360}>6 hours</option><option value={1440}>24 hours</option><option value={10080}>7 days</option>
                        </select>
                        <button type="button" disabled={busySource === source.sourceHash} onClick={() => void blockSource(source.sourceHash, blockDurationMinutes)} className="smc-button smc-button--resolve">Temporary block</button>
                        <button type="button" disabled={busySource === source.sourceHash} onClick={() => void permanentlyBlockSource(source.sourceHash)} className="smc-button smc-button--resolve">Permanent block…</button>
                        <button type="button" disabled={busySource === source.sourceHash} onClick={() => void unblockSource(source.sourceHash)} className="smc-button smc-button--subtle">Unblock</button>
                      </div>
                    )}
                  </details>
                ))}
              </div>
            ) : <p className="smc-empty-state">{loading ? 'Loading live sources…' : 'No unauthorized request sources are recorded in the detection window.'}</p>}
          </section>

          <section className={`${panel} smc-geo-threats`}>
            <div className="smc-section-heading">
              <div><h3 className="smc-title">Geographic Source Distribution</h3><p className="smc-muted">Approximate countries reported by trusted Vercel infrastructure only</p></div>
            </div>
            {data?.geographicDistribution.length ? (
              <ol className="smc-geo-list">
                {data.geographicDistribution.map((entry) => (
                  <li key={entry.country}><span>{entry.country}</span><strong>{entry.count}</strong></li>
                ))}
              </ol>
            ) : <p className="smc-empty-state">{loading ? 'Loading approximate geography…' : 'No approximate country metadata is available.'}</p>}
          </section>

          <section className={`${panel} smc-endpoint-threats`}>
            <div className="smc-section-heading">
              <div><h3 className="smc-title">Top Targeted API Endpoints</h3><p className="smc-muted">Observed in recent security-event detection data</p></div>
            </div>
            {data?.topTargetedEndpoints.length ? (
              <ol className="smc-endpoint-list">
                {data.topTargetedEndpoints.map((entry) => (
                  <li key={entry.endpoint}><code title={entry.endpoint}>{entry.endpoint}</code><span>{entry.unauthorizedCount} unauthorized · {entry.count} total</span></li>
                ))}
              </ol>
            ) : <p className="smc-empty-state">{loading ? 'Loading targeted endpoints…' : 'No endpoint activity is available.'}</p>}
          </section>
        </div>
      </section>
      <section className={`${panel} smc-health-panel`}>
        <div className="smc-section-heading">
          <div><h3 className="smc-title">Security System Health</h3><p className="smc-muted">Only verified request and data-path signals are shown as operational.</p></div>
          <span className="smc-section-icon"><ShieldCheck aria-hidden="true" /></span>
        </div>
        <dl className="smc-health-grid">
          <div><dt>Admin authentication</dt><dd>{data ? 'Verified for this authenticated dashboard request' : 'Unknown'}</dd></div>
          <div><dt>Event ingestion</dt><dd>{data ? 'Database query verified' : 'Unknown'}</dd></div>
          <div><dt>Rate-limit engine</dt><dd>{data?.securityWindowStats.length ? 'Window counters available; enforcement state separately configured' : 'Unknown'}</dd></div>
          <div><dt>IP block enforcement</dt><dd>{protection ? 'Application-level unauthenticated /api/admin checks only' : 'Unknown'}</dd></div>
          <div><dt>Database connectivity</dt><dd>{data && protection ? 'Verified' : 'Unknown or degraded'}</dd></div>
          <div><dt>Alert delivery</dt><dd>Unknown until a delivery result is recorded</dd></div>
          <div><dt>Detection engine</dt><dd>{data ? 'Indicators evaluated on dashboard refresh' : 'Unknown'}</dd></div>
          <div><dt>Last monitoring activity</dt><dd>{data?.events[0] ? dateTime(data.events[0].occurredAt) : 'No event in the selected page'}</dd></div>
        </dl>
        <p className="smc-muted">Application blocks do not cover static assets, edge-handled traffic, or requests served outside this backend. No network-wide protection is implied.</p>
      </section>
      </div>

      <section id="security-panel-ip-intelligence" className={`${panel} smc-tab-panel`} role="tabpanel" aria-labelledby="security-tab-ip-intelligence" hidden={activeTab !== 'ip-intelligence'}>
        <div className="smc-section-heading">
          <div><h3 className="smc-title">IP Intelligence</h3><p className="smc-muted">Raw unauthorized API events remain counted. Masked /24 profiles can represent multiple people and do not identify an individual.</p></div>
          <button type="button" onClick={() => void loadIpIntelligence()} disabled={ipLoading} className="smc-button smc-button--subtle">
            <RefreshCw className={ipLoading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
        {ipError && <p role="alert" className="smc-inline-error">{ipError}</p>}
        {ipLoading && <p className="smc-empty-state">Loading IP intelligence…</p>}
        <div className="smc-ip-list">
          {(ipIntelligence?.sources || []).map((source) => (
            <details key={source.sourceHash} className="smc-threat-source">
              <summary>
                <span>{source.maskedSourceIp || `Source ${source.sourceHash.slice(0, 12)}…`} · {source.sourceIdentity === 'masked_network' ? 'masked network profile' : 'pseudonymous source'}</span>
                <strong className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${sourceRiskStyle[source.riskLevel]}`}>{source.riskLevel.replaceAll('_', ' ')} · {source.unauthorizedRequests} raw 401/403</strong>
              </summary>
              <dl className="smc-threat-grid">
                <div><dt>Derived classification</dt><dd>{source.riskLevel.replaceAll('_', ' ')} · {source.confidence} confidence · {source.automaticallyClassified ? 'automatic' : 'manual'} · {source.administratorReviewed ? 'administrator reviewed' : 'not reviewed'}</dd></div>
                <div><dt>Classification reason</dt><dd>{source.classificationReason}</dd></div>
                <div><dt>Supporting evidence</dt><dd>{source.supportingEvidence.join(' · ')}</dd></div>
                <div><dt>Original recorded severity</dt><dd>{source.originalRiskLevel}</dd></div>
                <div><dt>Source identity</dt><dd>{source.sourceIdentity === 'masked_network'
                  ? 'Masked network display; this profile may aggregate multiple users sharing a source IP or network.'
                  : 'Pseudonymous source; no individual identity is established.'}</dd></div>
                <div><dt>Observed security events</dt><dd>{source.observedUnauthorizedEvents}</dd></div>
                <div><dt>Unauthorized requests</dt><dd>{source.unauthorizedRequests}</dd></div>
                <div><dt>Blocked requests</dt><dd>{source.blockedRequests}</dd></div>
                <div><dt>First / last seen</dt><dd>{dateTime(source.firstSeenAt)} · {dateTime(source.lastSeenAt)}</dd></div>
                <div><dt>Requested endpoints</dt><dd>{source.endpoints.join(', ') || 'Not Available'}</dd></div>
                <div><dt>HTTP methods</dt><dd>{source.methods.join(', ') || 'Not Available'}</dd></div>
                <div><dt>Response status codes</dt><dd>{source.statusCodes.join(', ') || 'Not Available'}</dd></div>
                <div><dt>User agent</dt><dd>{source.userAgent || 'Not Available'}</dd></div>
                <div><dt>Approximate location</dt><dd>{[source.approximateLocation?.city, source.approximateLocation?.region, source.approximateLocation?.country].filter(Boolean).join(', ') || 'Not Available'}</dd></div>
                <div><dt>Network / ASN</dt><dd>{[source.networkProvider, source.asn].filter(Boolean).join(' · ') || 'Not Available'}</dd></div>
                <div><dt>Hosting / proxy / VPN indicators</dt><dd>Not Available · no verified intelligence source configured</dd></div>
                <div><dt>Current block</dt><dd>{source.block ? `${source.block.mode} · ${source.block.reason} · ${source.block.expiresAt ? dateTime(source.block.expiresAt) : 'no expiry'}` : 'Not blocked'}</dd></div>
                <div><dt>Allowlist</dt><dd>{source.allowlisted ? `Allowlisted for automatic blocks only · ${source.allowlistReason || 'Reason unavailable'}` : 'Not allowlisted'}</dd></div>
                <div><dt>Exact address visibility</dt><dd>Masked in this profile. Exact source reveal is owner-only, audited, and retained for up to 7 days in Security Events. A masked /24 is not an individual IP.</dd></div>
              </dl>
              {isPrimaryOwner && <div className="smc-source-actions">
                <select value={blockDurationMinutes} onChange={(event) => setBlockDurationMinutes(Number(event.target.value))} className={input} aria-label={`Temporary block duration for ${source.sourceHash.slice(0, 12)}`}>
                  <option value={15}>15 minutes</option><option value={60}>1 hour</option><option value={360}>6 hours</option><option value={1440}>24 hours</option><option value={10080}>7 days</option>
                </select>
                {source.block
                  ? <button type="button" disabled={busySource === source.sourceHash} onClick={() => void unblockSource(source.sourceHash)} className="smc-button smc-button--subtle">Unblock</button>
                  : <button type="button" disabled={busySource === source.sourceHash} onClick={() => void blockSource(source.sourceHash, blockDurationMinutes)} className="smc-button smc-button--resolve">Block exact source IP</button>}
                <button type="button" disabled={busySource === source.sourceHash || Boolean(source.block)} onClick={() => void permanentlyBlockSource(source.sourceHash)} className="smc-button smc-button--resolve">Permanent block…</button>
                <button type="button" disabled={busySource === source.sourceHash} onClick={() => void updateSourceAllowlist(source.sourceHash, source.allowlisted ? 'remove' : 'add')} className="smc-button smc-button--subtle">{source.allowlisted ? 'Remove allowlist' : 'Add to allowlist'}</button>
                {source.block?.mode === 'permanent' && <p className="smc-muted">Permanent block active. Remove it before creating a temporary block.</p>}
              </div>}
            </details>
          ))}
          {ipIntelligence && ipIntelligence.sources.length === 0 && <p className="smc-empty-state">No source records in the selected date range.</p>}
          {!ipIntelligence && !ipLoading && !ipError && <p className="smc-empty-state">IP intelligence has not been loaded.</p>}
        </div>
        <div className="smc-pagination">
          <span>{ipIntelligence ? `${ipIntelligence.total} source profiles · page ${ipPage}` : 'Source profile count unavailable'}</span>
          <div>
            <button type="button" disabled={ipPage <= 1 || ipLoading} onClick={() => setIpPage((page) => page - 1)} className="smc-button smc-button--subtle">Previous</button>
            <button type="button" disabled={!ipIntelligence || ipPage * ipIntelligence.pageSize >= ipIntelligence.total || ipLoading} onClick={() => setIpPage((page) => page + 1)} className="smc-button smc-button--subtle">Next</button>
          </div>
        </div>
      </section>

      <section id="security-panel-blocked-ips" className={`smc-tab-panel ${panel} smc-protection-panel`} role="tabpanel" aria-labelledby="security-tab-blocked-ips" hidden={activeTab !== 'blocked-ips'}>
        <div className="smc-section-heading">
          <div><h3 className="smc-title">Automatic Protection Status</h3><p className="smc-muted">Exact pseudonymous sources only; expired blocks are not enforced</p></div>
          <span className="smc-section-icon"><LockKeyhole aria-hidden="true" /></span>
        </div>
        {protectionError ? <p role="alert" className="smc-inline-error">{protectionError}</p> : protection ? <>
          <p className="smc-empty-state">
            {protection.automaticProtectionEnabled
              ? 'Enforcement is enabled by the Primary Owner.'
              : 'Monitoring only · automatic restrictions are disabled.'}
            {' '}Active source blocks: {protection.blocks.length}.
          </p>
          {protection.blocks.length > 0 && <div className="smc-live-threat-list">
            {protection.blocks.map((block) => (
              <article key={block.id} className="smc-threat-source">
                <strong>{block.masked_source_ip || 'Masked source unavailable'}</strong>
                <p>{block.reason}</p>
                <p className="smc-muted">
                  Approximate country: {block.country || 'Unavailable'} ·
                  {' '}{block.mode === 'permanent' ? 'Permanent · no automatic expiry' : `Expires ${block.expires_at ? dateTime(block.expires_at) : 'Unavailable'}`}
                </p>
                {isPrimaryOwner && <div className="smc-source-actions">
                  {block.mode !== 'permanent' && <>
                    <select value={blockDurationMinutes} onChange={(event) => setBlockDurationMinutes(Number(event.target.value))} className={input} aria-label="Temporary block duration">
                      <option value={15}>15 minutes</option><option value={60}>1 hour</option><option value={360}>6 hours</option><option value={1440}>24 hours</option><option value={10080}>7 days</option>
                    </select>
                    <button type="button" disabled={busySource === block.source_hash} onClick={() => void blockSource(block.source_hash, blockDurationMinutes)} className="smc-button smc-button--subtle">Extend</button>
                  </>}
                  <button type="button" disabled={busySource === block.source_hash} onClick={() => void unblockSource(block.source_hash)} className="smc-button smc-button--resolve">Unblock</button>
                </div>}
              </article>
            ))}
          </div>}
          {protection.allowlist.length > 0 && <section className="smc-history-disclosure">
            <h4 className="smc-title">Exact-source allowlist</h4>
            <p className="smc-muted">This list suppresses automatic IP blocks only. Authentication, authorization, and rate limits remain in force.</p>
            <ul className="smc-access-list">
              {protection.allowlist.map((entry) => {
                const sourceHash = typeof entry.source_hash === 'string' ? entry.source_hash : '';
                return <li key={String(entry.id)}>
                  <span>{String(entry.masked_source_ip || `Source ${sourceHash.slice(0, 12)}…`)} · {String(entry.reason || 'Reason unavailable')}</span>
                  {isPrimaryOwner && sourceHash && <button type="button" disabled={busySource === sourceHash} onClick={() => void updateSourceAllowlist(sourceHash, 'remove')} className="smc-button smc-button--subtle">Remove</button>}
                </li>;
              })}
            </ul>
          </section>}
          {protection.history.length > 0 && <details className="smc-history-disclosure">
            <summary>Block and unblock history · {protection.history.length} recent records</summary>
            <ul className="smc-access-list">
              {protection.history.map((entry) => (
                <li key={String(entry.id)}>
                  <span>
                    {String(entry.masked_source_ip || `Source ${String(entry.source_hash || '').slice(0, 12)}…`)} · {String(entry.active === true ? 'Active' : 'Inactive')}
                    {' '}· {String(entry.mode || 'unknown')} · {String(entry.reason || 'Reason unavailable')}
                    {typeof entry.unblocked_reason === 'string' ? ` · Unblocked: ${entry.unblocked_reason}` : ''}
                  </span>
                  <time className="smc-muted">{typeof entry.blocked_at === 'string' ? dateTime(entry.blocked_at) : 'Time unavailable'}</time>
                </li>
              ))}
            </ul>
          </details>}
        </> : <p className="smc-empty-state">{loading ? 'Loading persisted protection status…' : 'Persistent protection status is unavailable.'}</p>}
      </section>

      {isPrimaryOwner && (
        <section id="security-panel-settings" role="tabpanel" aria-labelledby="security-tab-settings" hidden={activeTab !== 'settings'} className={`${panel} smc-rules-panel`}>
          <div className="smc-section-heading">
            <div><h3 className="smc-title">Detection Rules</h3><p className="smc-muted">Owner-controlled thresholds · indicators are for review, not confirmed-attack verdicts</p></div>
            <button type="button" disabled={!data || savingRules} onClick={() => {
              rulesDirty.current = true;
              setRulesDraft(DEFAULT_SECURITY_RULES);
            }} className="smc-button smc-button--subtle">Restore Defaults</button>
          </div>
          {data ? <>
            <div className="smc-rules-grid">
              {([
                ['windowMinutes', 'Detection window (minutes)', 1, 1440],
                ['failedLogins', 'Failed logins per account', 2, 100],
                ['unauthorizedRequests', 'Unauthorized requests per source', 3, 500],
                ['unauthorizedRequests60Seconds', 'Unauthorized warning threshold · 60 seconds', 2, 500],
                ['unauthorizedRequests5MinutesHigh', 'Unauthorized high-risk threshold · 5 minutes', 2, 500],
                ['unauthorizedRequests5MinutesCritical', 'Unauthorized critical threshold · 5 minutes', 2, 500],
                ['restrictedDenials', 'Restricted-module denials', 2, 100],
                ['bulkLeadExportRecords', 'Large export threshold (records)', 10, 100000],
                ['notificationCooldownSeconds', 'Alert cooldown (seconds)', 60, 86400],
              ] as const).map(([key, label, min, max]) => (
                <label key={key} className="smc-field">{label}
                  <input type="number" min={min} max={max} disabled={savingRules} value={rulesDraft[key]} onChange={(event) => {
                    rulesDirty.current = true;
                    setRulesDraft((current) => ({ ...current, [key]: Number(event.target.value) }));
                  }} className={`${input} w-full disabled:opacity-50`} />
                </label>
              ))}
              <label className="smc-checkbox-field">
                <input type="checkbox" disabled={savingRules} checked={rulesDraft.securityEmailAlertsEnabled} onChange={(event) => {
                  rulesDirty.current = true;
                  setRulesDraft((current) => ({ ...current, securityEmailAlertsEnabled: event.target.checked }));
                }} />
                Enable security email alerts
              </label>
              <label className="smc-checkbox-field">
                <input type="checkbox" disabled={savingRules} checked={rulesDraft.notifyHighRiskRepeatedActivity} onChange={(event) => {
                  rulesDirty.current = true;
                  setRulesDraft((current) => ({ ...current, notifyHighRiskRepeatedActivity: event.target.checked }));
                }} />
                Email repeated high-risk activity
              </label>
              <label className="smc-checkbox-field">
                <input type="checkbox" disabled={savingRules} checked={rulesDraft.alertNonOwnerPrivilegeChanges} onChange={(event) => {
                  rulesDirty.current = true;
                  setRulesDraft((current) => ({ ...current, alertNonOwnerPrivilegeChanges: event.target.checked }));
                }} />
                Alert on delegated privileged account changes
              </label>
              {([
                ['notifyCriticalUnauthorizedSpikes', 'Email critical unauthorized request spikes'],
                ['notifyRepeatedFailedLogins', 'Email repeated administrator login failures'],
                ['notifyAutomaticBlocks', 'Email confirmed automatic source blocks'],
                ['notifyPrivilegedChanges', 'Email suspicious privileged account changes'],
                ['notifyUnusualDataAccess', 'Email unusual data access or exports'],
                ['notifyConfirmedVulnerabilities', 'Email confirmed security vulnerabilities'],
              ] as const).map(([key, label]) => (
                <label key={key} className="smc-checkbox-field">
                  <input type="checkbox" disabled={savingRules} checked={rulesDraft[key]} onChange={(event) => {
                    rulesDirty.current = true;
                    setRulesDraft((current) => ({ ...current, [key]: event.target.checked }));
                  }} />
                  {label}
                </label>
              ))}
              <label className="smc-checkbox-field">
                <input type="checkbox" disabled={savingRules} checked={rulesDraft.dailySummaryEnabled} onChange={(event) => {
                  rulesDirty.current = true;
                  setRulesDraft((current) => ({ ...current, dailySummaryEnabled: event.target.checked }));
                }} />
                Send daily security summary
              </label>
              <label className="smc-field">Daily summary time (UTC)
                <select
                  disabled={savingRules || !rulesDraft.dailySummaryEnabled}
                  value={rulesDraft.dailySummaryUtcHour}
                  onChange={(event) => {
                    rulesDirty.current = true;
                    setRulesDraft((current) => ({ ...current, dailySummaryUtcHour: Number(event.target.value) }));
                  }}
                  className={`${input} w-full disabled:opacity-50`}
                >
                  {Array.from({ length: 24 }, (_unused, hour) => (
                    <option key={hour} value={hour}>{String(hour).padStart(2, '0')}:00 UTC</option>
                  ))}
                </select>
              </label>
              <label className="smc-field">Automatic protection mode
                <select
                  disabled={savingRules}
                  value={rulesDraft.protectionMode}
                  onChange={(event) => {
                    const protectionMode = event.target.value as SecurityRuleSettings['protectionMode'];
                    if (protectionMode === 'enforce' &&
                      !window.confirm('Enable shared rate limits and temporary source blocks? Only corroborated automated traffic may be blocked.')) return;
                    rulesDirty.current = true;
                    setRulesDraft((current) => ({ ...current, protectionMode }));
                  }}
                  className={`${input} w-full disabled:opacity-50`}
                >
                  <option value="monitor">Monitoring only</option>
                  <option value="enforce" disabled={!protection || Boolean(protectionError)}>
                    Enforce rate limits and temporary blocks
                  </option>
                </select>
              </label>
            </div>
            <div className="smc-source-actions">
              <button type="button" onClick={() => void saveRules()} disabled={savingRules} className="smc-button smc-button--primary smc-save-button">
                {savingRules ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} Save detection rules
              </button>
              <button type="button" onClick={() => void sendTestNotification()} disabled={sendingTestNotification} className="smc-button smc-button--subtle">
                {sendingTestNotification ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Send owner-approved test email
              </button>
              {rulesDraft.protectionMode === 'enforce' && <button type="button" onClick={() => void emergencyDisableProtection()} disabled={savingRules} className="smc-button smc-button--resolve">Emergency disable enforcement</button>}
            </div>
            <p className="smc-muted">Daily summaries cover the previous UTC day. Test email sends only after explicit Primary Owner confirmation and always targets the active owner address.</p>
          </> : <p className="smc-empty-state">{loading ? 'Loading saved detection rules…' : 'Saved detection rules are unavailable. Default values have not been applied.'}</p>}
        </section>
      )}

      <section id="security-panel-incidents" role="tabpanel" aria-labelledby="security-tab-incidents" hidden={activeTab !== 'incidents'} className={`${panel} smc-alerts-panel`}>
        <div className="smc-section-heading">
          <div><h3 className="smc-title">Active Security Incidents</h3><p className="smc-muted">Grouped indicators for repeated failures, unauthorized bursts, denied access, bulk exports, and privileged changes</p></div>
          <label className="smc-filter-field">Alert status
            <select value={alertStatus} onChange={(event) => { setAlertPage(1); setAlertStatus(event.target.value as AlertStatus | 'all'); }} className={input}>
              <option value="all">All history</option><option value="new">New</option><option value="investigating">Under Review</option><option value="monitoring">Monitoring</option><option value="mitigated">Mitigated</option><option value="resolved">Resolved</option><option value="false_positive">False Positive</option>
            </select>
          </label>
        </div>
        <div className="smc-alert-list">
          {(data?.alerts || []).map((alert) => {
            const isVolumeOnlyUnauthorizedAlert = alert.rule_id === 'unauthorized_request_burst'
              || alert.rule_id === 'excessive_unauthorized_requests';

            return (
            <article key={alert.id} className="smc-alert-card">
              <div className="smc-alert-copy">
                <div className="smc-alert-heading"><h4 className="smc-title">{alert.title}</h4>{isVolumeOnlyUnauthorizedAlert
                  ? <span className="rounded-full bg-slate-500/20 px-2 py-0.5 text-[9px] font-bold uppercase text-slate-200">Under Review</span>
                  : <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${severityStyle[alert.severity]}`}>{alert.severity}</span>}<span className="smc-status-pill">{alert.status}</span></div>
                <p className="smc-alert-summary">{alert.summary}</p>
                {isVolumeOnlyUnauthorizedAlert && <p className="smc-muted smc-alert-meta">
                  Automatic classification · low confidence · administrator review required · recorded severity: {alert.severity}. Raw request events and counts are unchanged.
                </p>}
                <p className="smc-muted smc-alert-meta">First seen {dateTime(alert.first_seen_at)} · Last seen {dateTime(alert.last_seen_at)} · {alert.event_ids.length} linked event(s)</p>
                {isPrimaryOwner && alert.investigation_notes?.map((entry, index) => (
                  <p key={`${alert.id}-note-${index}`} className="smc-muted smc-alert-meta">
                    Note · {dateTime(entry.createdAt)} · {entry.note}
                  </p>
                ))}
                {isPrimaryOwner && <div className="smc-source-actions">
                  <label className="sr-only" htmlFor={`incident-note-${alert.id}`}>Add investigation note for {alert.title}</label>
                  <textarea
                    id={`incident-note-${alert.id}`}
                    maxLength={1000}
                    value={incidentNoteDrafts[alert.id] || ''}
                    onChange={(event) => setIncidentNoteDrafts((current) => ({ ...current, [alert.id]: event.target.value }))}
                    placeholder="Add investigation note · do not include credentials or raw payloads"
                    className={`${input} min-h-20 w-full`}
                  />
                  <button type="button" disabled={busyNote === alert.id} onClick={() => void addIncidentNote(alert)} className="smc-button smc-button--subtle">
                    {busyNote === alert.id ? 'Saving…' : 'Add note'}
                  </button>
                </div>}
              </div>
              {canManageAlerts && !['resolved', 'mitigated', 'false_positive'].includes(alert.status) && <div className="smc-alert-actions">
                {alert.status === 'new' && <button type="button" disabled={busyAlert === alert.id} onClick={() => void updateAlert(alert, 'investigating')} className="smc-button smc-button--subtle">Acknowledge</button>}
                <button type="button" disabled={busyAlert === alert.id} onClick={() => void updateAlert(alert, 'monitoring')} className="smc-button smc-button--subtle">Monitoring</button>
                <button type="button" disabled={busyAlert === alert.id} onClick={() => void updateAlert(alert, 'mitigated')} className="smc-button smc-button--subtle">Mitigated</button>
                <button type="button" disabled={busyAlert === alert.id} onClick={() => void updateAlert(alert, 'false_positive')} className="smc-button smc-button--subtle">False positive</button>
                <button type="button" disabled={busyAlert === alert.id} onClick={() => void updateAlert(alert, 'resolved')} className="smc-button smc-button--resolve">Resolve</button>
              </div>}
            </article>
            );
          })}
          {data && !data.alerts.length && <p className="smc-empty-state"><CheckCircle2 aria-hidden="true" />No alert indicators match this filter.</p>}
          {!data && !loading && error && <p className="smc-empty-state">Suspicious activity indicators are unavailable. Retry after resolving the data-loading error.</p>}
        </div>
        <div className="smc-pagination">
          <span>{data ? `${data.alertTotal} alert history records` : loading ? 'Loading alert history…' : 'Alert history unavailable'}</span>
          <div>
            <button type="button" disabled={alertPage <= 1} onClick={() => setAlertPage((page) => page - 1)} className="smc-button smc-button--subtle">Previous</button>
            <button type="button" disabled={!data || alertPage * 50 >= data.alertTotal} onClick={() => setAlertPage((page) => page + 1)} className="smc-button smc-button--subtle">Next</button>
          </div>
        </div>
      </section>

      <section id="security-panel-alerts" className={`smc-tab-panel ${panel} smc-alerts-panel`} role="tabpanel" aria-labelledby="security-tab-alerts" hidden={activeTab !== 'alerts'}>
        <div className="smc-section-heading">
          <div><h3 className="smc-title">Security Alert Delivery History</h3><p className="smc-muted">Sanitized Resend delivery outcomes and bounded retry counts. Test emails require Primary Owner confirmation.</p></div>
          <span className="smc-section-icon"><AlertTriangle aria-hidden="true" /></span>
        </div>
        <div className="smc-table-wrap">
          <table className="smc-table">
            <thead><tr><th>Alert</th><th>Severity</th><th>Delivery</th><th>Provider</th><th>Recorded</th></tr></thead>
            <tbody>
              {(data?.notificationHistory || []).map((entry) => (
                <tr key={entry.id}>
                  <td>
                    <strong>{String(entry.details.title || 'Security notification')}</strong>
                    <span className="smc-muted block">{String(entry.details.incidentReference || entry.details.notificationId || 'No reference')}</span>
                  </td>
                  <td><span className={`rounded-full px-2 py-1 text-[9px] font-semibold uppercase ${severityStyle[entry.severity]}`}>{entry.severity}</span></td>
                  <td>{entry.details.deliveryStatus === 'sent' ? 'Sent' : entry.details.deliveryStatus === 'failed' ? `Failed · ${String(entry.details.failureCode || 'reason unavailable')}` : 'Unknown'} · {String(entry.details.attempts || 0)} attempt(s)</td>
                  <td>{String(entry.details.provider || 'Not Available')}</td>
                  <td>{dateTime(entry.occurredAt)}</td>
                </tr>
              ))}
              {data && !data.notificationHistory.length && <tr><td colSpan={5} className="smc-table-empty">No notification delivery attempts are recorded in this date range.</td></tr>}
              {!data && <tr><td colSpan={5} className="smc-table-empty">Notification history is unavailable.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="smc-muted">Notifications always target the active Primary Owner address; recipients and delivery credentials are not exposed in the dashboard. The history contains sanitized status and retry metadata only.</p>
        <div className="smc-pagination">
          <span>{data ? `${data.notificationTotal} delivery records · latest page` : 'Delivery history unavailable'}</span>
          <div>
            <button type="button" disabled={alertPage <= 1} onClick={() => setAlertPage((page) => page - 1)} className="smc-button smc-button--subtle">Previous</button>
            <button type="button" disabled={!data || alertPage * 50 >= data.notificationTotal} onClick={() => setAlertPage((page) => page + 1)} className="smc-button smc-button--subtle">Next</button>
          </div>
        </div>
      </section>

      <section id="security-panel-events" role="tabpanel" aria-labelledby="security-tab-events" hidden={activeTab !== 'events'} tabIndex={-1} className={`${panel} smc-events-panel`}>
        <div className="smc-section-heading smc-events-heading">
          <div><h3 className="smc-title">Security Event Viewer</h3><p className="smc-muted">Sanitized observed events · {rangeLabel} · paginated server-side</p></div>
          <form className="smc-event-filters" onSubmit={(event) => { event.preventDefault(); applySearch(); }}>
            <label className="sr-only" htmlFor="security-event-search">Search event types</label>
            <span className="smc-search-field"><Search aria-hidden="true" /><input id="security-event-search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} className={input} placeholder="Search event types" /></span>
            <label className="sr-only" htmlFor="security-event-severity">Filter event severity</label>
            <select id="security-event-severity" value={eventSeverity} onChange={(event) => { setEventPage(1); setEventSeverity(event.target.value as Severity | 'all'); }} className={input}>
              <option value="all">All severities</option><option value="informational">Informational</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option>
            </select>
            <button type="submit" className="smc-button smc-button--subtle">Filter</button>
          </form>
        </div>
        <details className="smc-history-disclosure">
          <summary>Expand investigation history · {data ? `${data.eventTotal} events` : loading ? 'Loading' : 'Unavailable'}</summary>
          <div className="smc-table-wrap">
          <table className="smc-table">
            <thead><tr><th>Event ID</th><th>Category</th><th>Severity</th><th>Endpoint / status</th><th>Detection reason / action</th><th>Actor</th><th>Time</th></tr></thead>
            <tbody>
              {(data?.events || []).map((event) => {
                const isUnauthorizedFailure = event.eventType === 'api.unauthorized'
                  && (event.statusCode === 401 || event.statusCode === 403);
                const displayedSeverity = isUnauthorizedFailure ? 'Under Review' : event.severity;

                return (
                <Fragment key={event.id}>
                  <tr key={event.id}>
                    <td className="smc-event-name" title={event.id}>{event.id.slice(0, 8)}…</td>
                    <td>{event.eventType.replaceAll('.', ' ')}</td>
                    <td><span className={`rounded-full px-2 py-1 text-[9px] font-semibold uppercase ${isUnauthorizedFailure ? 'bg-slate-500/20 text-slate-200' : severityStyle[event.severity]}`}>{displayedSeverity}</span></td>
                    <td>{event.route || '—'}{event.statusCode ? ` · HTTP ${event.statusCode}` : ''}</td>
                    <td>{String(event.details.detectionReason || event.details.reason || event.details.enforcementAction || 'Observed event; no classification reason recorded')}</td>
                    <td className="smc-actor">{event.actorId ? `${event.actorId.slice(0, 8)}…` : 'Unauthenticated'}</td>
                    <td className="smc-event-time"><Clock3 aria-hidden="true" />{dateTime(event.occurredAt)}</td>
                  </tr>
                  {event.eventType === 'api.unauthorized' && (
                    <tr key={`${event.id}-details`} className="smc-event-detail-row">
                      <td colSpan={7}>
                        <details className="smc-threat-details">
                          <summary>Threat details</summary>
                          <dl className="smc-threat-grid">
                            <div><dt>Masked source</dt><dd>{String(event.details.maskedSourceIp || 'Unavailable')}</dd></div>
                            <div><dt>Approximate location</dt><dd>{approximateLocation(event.details)}</dd></div>
                            <div><dt>Network provider / ASN</dt><dd>{String(event.details.networkProvider || event.details.asn || 'Unavailable')}</dd></div>
                            <div><dt>Target endpoint</dt><dd>{String(event.details.route || event.route || 'Unavailable')}</dd></div>
                            <div><dt>HTTP method</dt><dd>{String(event.details.method || 'Unavailable')}</dd></div>
                            <div><dt>Response status</dt><dd>{event.statusCode ?? 'Unavailable'}</dd></div>
                            <div><dt>Incident ID</dt><dd>{String(event.details.incidentId || 'No grouped incident')}</dd></div>
                            <div><dt>Request correlation ID</dt><dd>{String(event.details.requestCorrelationId || 'Unavailable')}</dd></div>
                            {isPrimaryOwner && <div><dt>Exact source IP · Primary Owner only · 7-day retention</dt><dd>
                              {revealedSourceIps[event.id]
                                ? <><span>{revealedSourceIps[event.id]}</span>{' '}<button type="button" className="smc-inline-action" onClick={() => setRevealedSourceIps((current) => {
                                  const next = { ...current };
                                  delete next[event.id];
                                  return next;
                                })}>Hide</button></>
                                : <button type="button" className="smc-inline-action" disabled={revealingSourceIp === event.id} onClick={() => void revealSourceIp(event.id)}>
                                  {revealingSourceIp === event.id ? 'Auditing…' : 'Reveal · audited'}
                                </button>}
                            </dd></div>}
                            <div><dt>User agent</dt><dd>{String(event.details.userAgent || 'Unavailable')}</dd></div>
                            <div><dt>Authentication</dt><dd>{event.actorId ? 'Authenticated actor' : 'No valid authenticated actor'}</dd></div>
                            <div><dt>Device / browser / OS</dt><dd>{`${String(event.details.deviceType || 'Unknown')} · ${String(event.details.browser || 'Unknown')} · ${String(event.details.operatingSystem || 'Unknown')}`}</dd></div>
                            <div><dt>Suspected automated traffic</dt><dd>{event.details.suspectedAutomatedTraffic === true ? 'Yes' : event.details.suspectedAutomatedTraffic === false ? 'No' : 'Unconfirmed'}</dd></div>
                            <div><dt>Threat classification</dt><dd>{event.statusCode === 401 ? 'Unauthorized session/request; not confirmed attack' : event.statusCode === 403 ? 'Restricted access denial; not confirmed attack' : event.statusCode === 429 ? 'Rate-limited unauthorized request; not confirmed attack' : 'Suspicious indicator; unconfirmed'}</dd></div>
                            {(event.statusCode === 401 || event.statusCode === 403) && <div><dt>Risk review</dt><dd>Under Review · low confidence · automatically classified · not administrator reviewed. Recorded severity: {event.severity}.</dd></div>}
                            <div><dt>Current protection status</dt><dd>{!protection
                              ? 'Unavailable'
                              : protection.blocks.some((block) => block.source_hash === event.details.sourceHash)
                                ? 'Temporary source block active'
                                : protection.automaticProtectionEnabled
                                  ? 'Enforcement enabled; no active source block'
                                  : 'Monitoring only'}</dd></div>
                            <div><dt>First / last seen</dt><dd>{dateTime(event.occurredAt)} · single event timestamp</dd></div>
                            <div><dt>Request frequency</dt><dd>
                              {typeof event.details.requestCount60Seconds === 'number'
                                ? `${event.details.requestCount60Seconds} in 60 seconds · ${String(event.details.requestCount5Minutes ?? 'Unavailable')} in 5 minutes`
                                : 'Use the grouped incident for source frequency.'}
                            </dd></div>
                          </dl>
                        </details>
                      </td>
                    </tr>
                  )}
                </Fragment>
                );
              })}
              {data && !data.events.length && <tr><td colSpan={7} className="smc-table-empty">No security events recorded for this period and filter.</td></tr>}
              {!data && !loading && error && <tr><td colSpan={7} className="smc-table-empty">Security events are unavailable. Retry after resolving the data-loading error.</td></tr>}
            </tbody>
          </table>
          </div>
        </details>
        <div className="smc-pagination">
          <span>{data ? `${data.eventTotal} events match` : loading ? 'Loading event count…' : 'Event count unavailable'}</span>
          <div>
            <button type="button" disabled={eventPage <= 1} onClick={() => setEventPage((page) => page - 1)} className="smc-button smc-button--subtle">Previous</button>
            <button type="button" disabled={!data || eventPage * data.pageSize >= data.eventTotal} onClick={() => setEventPage((page) => page + 1)} className="smc-button smc-button--subtle">Next</button>
          </div>
        </div>
      </section>

      <section id="security-panel-audit-logs" role="tabpanel" aria-labelledby="security-tab-audit-logs" hidden={activeTab !== 'audit-logs'} className={`${panel} smc-access-panel`}>
        <div className="smc-section-heading"><div><h3 className="smc-title">Recent Administrator Access Changes</h3><p className="smc-muted">Recent changes to administrator access and permissions</p></div><span className="smc-section-icon"><UsersRound aria-hidden="true" /></span></div>
        {data?.recentAccessChanges.length ? <ul className="smc-access-list">
          {data.recentAccessChanges.map((change) => <li key={change.id}><span>{change.action.replaceAll('.', ' ')} <span className="smc-muted">· {change.actorIsPrimaryOwner === null ? 'Actor unavailable' : change.actorIsPrimaryOwner ? 'Primary Owner action' : 'Delegated admin action'}</span></span><time className="smc-muted">{dateTime(change.createdAt)}</time></li>)}
        </ul> : <p className="smc-empty-state">{loading ? 'Loading access history…' : error && !data ? 'Access history unavailable.' : 'No administrator access changes are recorded.'}</p>}
      </section>
      {loading && <p role="status" className="smc-loading"><LoaderCircle aria-hidden="true" />Loading security data…</p>}
      {!isPrimaryOwner && <p className="smc-muted smc-view-only">Detection rules are configured by the Primary Owner. Security events are view-only for this account.</p>}
    </section>
  );
}
