export type SecuritySeverity = 'informational' | 'low' | 'medium' | 'high' | 'critical';
export type SecurityAlertStatus =
  | 'new'
  | 'investigating'
  | 'monitoring'
  | 'mitigated'
  | 'resolved'
  | 'false_positive';
export const SECURITY_WINDOW_KEYS = ['1m', '5m', '15m', '1h', '24h', '30d'] as const;
export type SecurityWindowKey = typeof SECURITY_WINDOW_KEYS[number];
export const SECURITY_DATE_RANGE_KEYS = ['1h', '24h', '7d', '30d', 'custom'] as const;
export type SecurityDateRangeKey = typeof SECURITY_DATE_RANGE_KEYS[number];

export interface SecurityDateRange {
  start: string;
  end: string;
}

export function normalizeSecuritySourceIp(value: string): string | undefined {
  const candidate = value.trim();
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(candidate)) {
    const parts = candidate.split('.');
    const octets = parts.map(Number);
    if (octets.some((octet, index) => !Number.isInteger(octet) || octet < 0 || octet > 255 ||
      String(octet) !== parts[index])) return undefined;
    return octets.join('.');
  }
  if (!candidate.includes(':') || candidate.includes('%')) return undefined;
  try {
    const hostname = new URL(`http://[${candidate}]/`).hostname;
    return hostname.startsWith('[') && hostname.endsWith(']')
      ? hostname.slice(1, -1).toLowerCase()
      : undefined;
  } catch {
    return undefined;
  }
}

export function resolveSecurityDateRange(
  range: SecurityDateRangeKey,
  from?: string,
  to?: string,
  now = Date.now(),
): SecurityDateRange | undefined {
  const duration = range === '1h' ? 60 * 60_000
    : range === '24h' ? 24 * 60 * 60_000
      : range === '7d' ? 7 * 24 * 60 * 60_000
        : range === '30d' ? 30 * 24 * 60 * 60_000
          : undefined;
  if (duration !== undefined) {
    return {
      start: new Date(now - duration).toISOString(),
      end: new Date(now).toISOString(),
    };
  }
  if (range !== 'custom' || !from || !to ||
    !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return undefined;
  const startTime = Date.parse(`${from}T00:00:00.000Z`);
  const endTime = Date.parse(`${to}T23:59:59.999Z`);
  if (!Number.isFinite(startTime) || !Number.isFinite(endTime) ||
    new Date(startTime).toISOString().slice(0, 10) !== from ||
    new Date(endTime).toISOString().slice(0, 10) !== to ||
    startTime > endTime || to > new Date(now).toISOString().slice(0, 10)) return undefined;
  const endExclusive = Math.min(endTime + 1, now);
  if (startTime >= endExclusive || startTime < endExclusive - 90 * 24 * 60 * 60_000) return undefined;
  return {
    start: new Date(startTime).toISOString(),
    end: new Date(endExclusive).toISOString(),
  };
}

const SECURITY_WINDOW_MILLISECONDS: Record<SecurityWindowKey, number> = {
  '1m': 60_000,
  '5m': 5 * 60_000,
  '15m': 15 * 60_000,
  '1h': 60 * 60_000,
  '24h': 24 * 60 * 60_000,
  '30d': 30 * 24 * 60 * 60_000,
};

export function securityWindowRateLimitQuery(window: SecurityWindowKey, now = Date.now()): string {
  const params = new URLSearchParams({
    select: 'id',
    status_code: 'eq.429',
    occurred_at: `gte.${new Date(now - SECURITY_WINDOW_MILLISECONDS[window]).toISOString()}`,
  });
  return `rest/v1/security_events?${params}`;
}

export interface SecurityRuleSettings {
  windowMinutes: number;
  failedLogins: number;
  unauthorizedRequests: number;
  restrictedDenials: number;
  bulkLeadExportRecords: number;
  alertNonOwnerPrivilegeChanges: boolean;
  unauthorizedRequests60Seconds: number;
  unauthorizedRequests5MinutesHigh: number;
  unauthorizedRequests5MinutesCritical: number;
  protectionMode: 'monitor' | 'enforce';
  automaticBlockDurationMinutes: number;
  notificationCooldownSeconds: number;
  securityEmailAlertsEnabled: boolean;
  notifyHighRiskRepeatedActivity: boolean;
  dailySummaryEnabled: boolean;
  dailySummaryUtcHour: number;
  notifyCriticalUnauthorizedSpikes: boolean;
  notifyRepeatedFailedLogins: boolean;
  notifyAutomaticBlocks: boolean;
  notifyPrivilegedChanges: boolean;
  notifyUnusualDataAccess: boolean;
  notifyConfirmedVulnerabilities: boolean;
}

export interface SecuritySourceEvent {
  id: string;
  eventType: string;
  occurredAt: string;
  actorId?: string | null;
  subjectHash?: string | null;
  route?: string | null;
  statusCode?: number | null;
  action?: string | null;
  details?: Record<string, unknown> | null;
  actorIsPrimaryOwner?: boolean;
}

export interface SecurityAccessDescriptor {
  isPrimaryOwner: boolean;
  permissions?: {
    securityMonitoring?: {
      view?: boolean;
      edit?: boolean;
    };
  };
}

export interface SecurityIndicator {
  ruleId: string;
  fingerprint: string;
  severity: SecuritySeverity;
  title: string;
  summary: string;
  eventIds: string[];
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface SecuritySourceRiskAssessment {
  riskLevel: 'under_review';
  classificationReason: string;
  supportingEvidence: string[];
  confidence: 'low';
  automaticallyClassified: true;
  administratorReviewed: false;
  sourceIdentity: 'masked_network' | 'pseudonymous_source' | 'unknown';
}

export function assessUnauthorizedSourceRisk(source: {
  unauthorizedRequests: number;
  blockedRequests: number;
  endpoints: readonly string[];
  statusCodes: readonly number[];
  maskedSourceIp?: string | null;
  sourceHash?: string | null;
}): SecuritySourceRiskAssessment {
  const identity = source.maskedSourceIp
    ? 'masked_network'
    : source.sourceHash
      ? 'pseudonymous_source'
      : 'unknown';
  return {
    riskLevel: 'under_review',
    classificationReason: 'Raw unauthorized responses and a masked source profile do not establish malicious intent or identify an individual.',
    supportingEvidence: [
      `${source.unauthorizedRequests} raw HTTP 401/403 responses`,
      `Observed status codes: ${source.statusCodes.length ? source.statusCodes.join(', ') : 'unavailable'}`,
      `${source.endpoints.length} distinct endpoint(s) observed`,
      `${source.blockedRequests} HTTP 429 responses`,
      identity === 'masked_network'
        ? 'Displayed subnet is a masked network profile and may represent multiple users.'
        : 'Source identity is pseudonymous; an individual has not been verified.',
    ],
    confidence: 'low',
    automaticallyClassified: true,
    administratorReviewed: false,
    sourceIdentity: identity,
  };
}

export function detectPossibleInjectionPattern(
  requestTarget: string,
): 'sql_injection_pattern' | 'cross_site_scripting_pattern' | 'path_traversal_pattern' | undefined {
  const boundedTarget = requestTarget.slice(0, 4000);
  let candidate: string;
  try {
    candidate = decodeURIComponent(boundedTarget.replace(/\+/g, ' '));
  } catch {
    candidate = boundedTarget;
  }
  if (/\bunion\s+(?:all\s+)?select\b|(?:['"]|\b)\s*(?:or|and)\s+['"]?\d+['"]?\s*=\s*['"]?\d+['"]?(?:\b|--)|;\s*(?:drop|alter|truncate|delete|update)\b|\b(?:sleep|benchmark)\s*\(/i.test(candidate)) {
    return 'sql_injection_pattern';
  }
  if (/<\s*script\b|\bon[a-z]{2,}\s*=|javascript\s*:/i.test(candidate)) {
    return 'cross_site_scripting_pattern';
  }
  if (/\.\.(?:\/|\\)|(?:%2e){2}(?:%2f|%5c)/i.test(candidate)) {
    return 'path_traversal_pattern';
  }
  return undefined;
}

export function shouldNotifySecurityIndicator(
  alert: Pick<SecurityIndicator, 'ruleId' | 'severity'>,
  rules: SecurityRuleSettings,
): boolean {
  if (!rules.securityEmailAlertsEnabled) return false;
  return (alert.severity === 'high' && rules.notifyHighRiskRepeatedActivity) ||
    (alert.ruleId === 'unauthorized_request_burst' &&
      alert.severity === 'critical' && rules.notifyCriticalUnauthorizedSpikes) ||
    (alert.ruleId.startsWith('repeated_failed_login') && rules.notifyRepeatedFailedLogins) ||
    (alert.ruleId === 'non_owner_privileged_change' && rules.notifyPrivilegedChanges) ||
    (alert.ruleId === 'unusual_bulk_lead_export' && rules.notifyUnusualDataAccess) ||
    (alert.ruleId === 'confirmed_security_vulnerability' && rules.notifyConfirmedVulnerabilities);
}

export const DEFAULT_SECURITY_RULES: SecurityRuleSettings = Object.freeze({
  windowMinutes: 15,
  failedLogins: 5,
  unauthorizedRequests: 15,
  restrictedDenials: 5,
  bulkLeadExportRecords: 100,
  alertNonOwnerPrivilegeChanges: true,
  unauthorizedRequests60Seconds: 10,
  unauthorizedRequests5MinutesHigh: 25,
  unauthorizedRequests5MinutesCritical: 50,
  protectionMode: 'monitor',
  automaticBlockDurationMinutes: 15,
  notificationCooldownSeconds: 900,
  securityEmailAlertsEnabled: true,
  notifyHighRiskRepeatedActivity: true,
  dailySummaryEnabled: false,
  dailySummaryUtcHour: 9,
  notifyCriticalUnauthorizedSpikes: true,
  notifyRepeatedFailedLogins: true,
  notifyAutomaticBlocks: true,
  notifyPrivilegedChanges: true,
  notifyUnusualDataAccess: true,
  notifyConfirmedVulnerabilities: true,
});

export function securityMonitoringFailureMessage(status?: number, code?: string): string {
  if (code === 'PGRST202' || code === '42883') {
    return 'Persistent Security Protection is unavailable. Verify that the reviewed security protection migration is applied to the configured database.';
  }
  if (code === 'PGRST205' || code === '42P01') {
    return 'The configured database does not expose the Security Monitoring schema. Verify the Supabase project and apply supabase/migrations/20261027130000_create_security_monitoring.sql, or refresh the PostgREST schema cache if it was already applied.';
  }
  if (code === 'PGRST204' || code === '42703') {
    return 'The Security Monitoring database schema does not match this application version. Review the applied monitoring migration and database schema.';
  }
  if (code === '42501') {
    return 'The server database role cannot read the Security Monitoring data. Verify the service-role grants and database access configuration.';
  }
  if (status === 401) return 'Your admin session has expired. Sign in again to access Security Monitoring.';
  if (status === 403) return 'Your account does not have permission to access Security Monitoring.';
  if (status === 0) return 'The monitoring database could not be reached. Check the server database connection and retry.';
  return 'Security Monitoring data is unavailable. Check the server database connection, schema and access configuration, then retry.';
}

const SECRET_KEY = /password|passwd|token|secret|api.?key|credential|cookie|authorization|jwt|session.?id|source.?ip/i;
const PII_KEY = /email|phone|mobile|address|name|message|contact/i;

function sanitizeSecurityString(value: string): string {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/-]+=*/gi, '$1 [redacted]')
    .replace(/\b(password|passwd|token|secret|api[\s_-]?key|credential|cookie|authorization|jwt|session[\s_-]?id)\b\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1=[redacted]')
    .replace(/([?&](?:access_token|refresh_token|token|api_key|key|secret|password)=)[^&#\s]*/gi, '$1[redacted]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted-email]')
    .slice(0, 160);
}

export function sanitizeSecurityDetails(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const safe: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (key === 'maskedSourceIp' && typeof raw === 'string' &&
      (/^(?:\d{1,3}\.){3}0\/24$/.test(raw) || /^[0-9a-f:]+::\/64$/i.test(raw))) {
      safe[key] = raw;
      continue;
    }
    if (key === 'approximateLocation' && raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const location = raw as Record<string, unknown>;
      const sanitizedLocation: Record<string, string> = {};
      for (const field of ['country', 'region', 'city']) {
        const entry = location[field];
        if (typeof entry === 'string' && entry.length <= 100) sanitizedLocation[field] = entry;
      }
      if (Object.keys(sanitizedLocation).length) safe[key] = sanitizedLocation;
      continue;
    }
    if (SECRET_KEY.test(key) || PII_KEY.test(key)) continue;
    const safeKey = key.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 48);
    if (!safeKey) continue;
    if (typeof raw === 'string') {
      safe[safeKey] = sanitizeSecurityString(raw);
    } else if (typeof raw === 'number' && Number.isFinite(raw)) safe[safeKey] = raw;
    else if (typeof raw === 'boolean' || raw === null) safe[safeKey] = raw;
  }
  return safe;
}

export function validateSecurityRules(value: unknown): SecurityRuleSettings | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const candidate = value as Record<string, unknown>;
  const integerWithin = (key: keyof SecurityRuleSettings, min: number, max: number) =>
    Number.isInteger(candidate[key]) && Number(candidate[key]) >= min && Number(candidate[key]) <= max;
  if (!integerWithin('windowMinutes', 1, 1440) ||
    !integerWithin('failedLogins', 2, 100) ||
    !integerWithin('unauthorizedRequests', 3, 500) ||
    !integerWithin('restrictedDenials', 2, 100) ||
    !integerWithin('bulkLeadExportRecords', 10, 100_000) ||
    typeof candidate.alertNonOwnerPrivilegeChanges !== 'boolean') return undefined;
  const sixty = candidate.unauthorizedRequests60Seconds === undefined
    ? DEFAULT_SECURITY_RULES.unauthorizedRequests60Seconds
    : candidate.unauthorizedRequests60Seconds;
  const high = candidate.unauthorizedRequests5MinutesHigh === undefined
    ? DEFAULT_SECURITY_RULES.unauthorizedRequests5MinutesHigh
    : candidate.unauthorizedRequests5MinutesHigh;
  const critical = candidate.unauthorizedRequests5MinutesCritical === undefined
    ? DEFAULT_SECURITY_RULES.unauthorizedRequests5MinutesCritical
    : candidate.unauthorizedRequests5MinutesCritical;
  const protectionMode = candidate.protectionMode === undefined
    ? DEFAULT_SECURITY_RULES.protectionMode
    : candidate.protectionMode;
  const automaticBlockDurationMinutes = candidate.automaticBlockDurationMinutes === undefined
    ? DEFAULT_SECURITY_RULES.automaticBlockDurationMinutes
    : candidate.automaticBlockDurationMinutes;
  const notificationCooldownSeconds = candidate.notificationCooldownSeconds === undefined
    ? DEFAULT_SECURITY_RULES.notificationCooldownSeconds
    : candidate.notificationCooldownSeconds;
  const dailySummaryUtcHour = candidate.dailySummaryUtcHour === undefined
    ? DEFAULT_SECURITY_RULES.dailySummaryUtcHour
    : candidate.dailySummaryUtcHour;
  if (!Number.isInteger(sixty) || Number(sixty) < 2 || Number(sixty) > 500 ||
    !Number.isInteger(high) || Number(high) < 2 || Number(high) > 500 ||
    !Number.isInteger(critical) || Number(critical) < 2 || Number(critical) > 500 ||
    Number(critical) < Number(high) || Number(high) < Number(sixty) ||
    ![15, 60, 360, 1440, 10080].includes(Number(automaticBlockDurationMinutes)) ||
    !Number.isInteger(notificationCooldownSeconds) ||
    Number(notificationCooldownSeconds) < 60 || Number(notificationCooldownSeconds) > 86_400 ||
    !Number.isInteger(dailySummaryUtcHour) || Number(dailySummaryUtcHour) < 0 || Number(dailySummaryUtcHour) > 23 ||
    (protectionMode !== 'monitor' && protectionMode !== 'enforce')) return undefined;
  const generalNotificationKeys = [
    'securityEmailAlertsEnabled',
    'notifyHighRiskRepeatedActivity',
    'dailySummaryEnabled',
  ] as const;
  if (generalNotificationKeys.some((key) =>
    candidate[key] !== undefined && typeof candidate[key] !== 'boolean')) return undefined;
  const notificationKeys = [
    'notifyCriticalUnauthorizedSpikes',
    'notifyRepeatedFailedLogins',
    'notifyAutomaticBlocks',
    'notifyPrivilegedChanges',
    'notifyUnusualDataAccess',
    'notifyConfirmedVulnerabilities',
  ] as const;
  if (notificationKeys.some((key) => candidate[key] !== undefined && typeof candidate[key] !== 'boolean')) return undefined;
  const notificationSetting = (key: typeof notificationKeys[number]) =>
    typeof candidate[key] === 'boolean' ? candidate[key] : DEFAULT_SECURITY_RULES[key];
  return {
    windowMinutes: Number(candidate.windowMinutes),
    failedLogins: Number(candidate.failedLogins),
    unauthorizedRequests: Number(candidate.unauthorizedRequests),
    restrictedDenials: Number(candidate.restrictedDenials),
    bulkLeadExportRecords: Number(candidate.bulkLeadExportRecords),
    alertNonOwnerPrivilegeChanges: candidate.alertNonOwnerPrivilegeChanges,
    unauthorizedRequests60Seconds: Number.isInteger(candidate.unauthorizedRequests60Seconds)
      ? Number(candidate.unauthorizedRequests60Seconds)
      : DEFAULT_SECURITY_RULES.unauthorizedRequests60Seconds,
    unauthorizedRequests5MinutesHigh: Number.isInteger(candidate.unauthorizedRequests5MinutesHigh)
      ? Number(candidate.unauthorizedRequests5MinutesHigh)
      : DEFAULT_SECURITY_RULES.unauthorizedRequests5MinutesHigh,
    unauthorizedRequests5MinutesCritical: Number.isInteger(candidate.unauthorizedRequests5MinutesCritical)
      ? Number(candidate.unauthorizedRequests5MinutesCritical)
      : DEFAULT_SECURITY_RULES.unauthorizedRequests5MinutesCritical,
    protectionMode,
    automaticBlockDurationMinutes: Number(automaticBlockDurationMinutes),
    notificationCooldownSeconds: Number(notificationCooldownSeconds),
    securityEmailAlertsEnabled: typeof candidate.securityEmailAlertsEnabled === 'boolean'
      ? candidate.securityEmailAlertsEnabled
      : DEFAULT_SECURITY_RULES.securityEmailAlertsEnabled,
    notifyHighRiskRepeatedActivity: typeof candidate.notifyHighRiskRepeatedActivity === 'boolean'
      ? candidate.notifyHighRiskRepeatedActivity
      : DEFAULT_SECURITY_RULES.notifyHighRiskRepeatedActivity,
    dailySummaryEnabled: typeof candidate.dailySummaryEnabled === 'boolean'
      ? candidate.dailySummaryEnabled
      : DEFAULT_SECURITY_RULES.dailySummaryEnabled,
    dailySummaryUtcHour: Number(dailySummaryUtcHour),
    notifyCriticalUnauthorizedSpikes: notificationSetting('notifyCriticalUnauthorizedSpikes'),
    notifyRepeatedFailedLogins: notificationSetting('notifyRepeatedFailedLogins'),
    notifyAutomaticBlocks: notificationSetting('notifyAutomaticBlocks'),
    notifyPrivilegedChanges: notificationSetting('notifyPrivilegedChanges'),
    notifyUnusualDataAccess: notificationSetting('notifyUnusualDataAccess'),
    notifyConfirmedVulnerabilities: notificationSetting('notifyConfirmedVulnerabilities'),
  };
}

function eventTime(event: SecuritySourceEvent): number {
  const timestamp = Date.parse(event.occurredAt);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function indicator(
  ruleId: string,
  fingerprint: string,
  severity: SecuritySeverity,
  title: string,
  summary: string,
  events: SecuritySourceEvent[],
): SecurityIndicator {
  const ordered = [...events].sort((a, b) => eventTime(a) - eventTime(b));
  return {
    ruleId,
    fingerprint,
    severity,
    title,
    summary,
    eventIds: ordered.map((event) => event.id),
    firstSeenAt: ordered[0]?.occurredAt || new Date(0).toISOString(),
    lastSeenAt: ordered.at(-1)?.occurredAt || new Date(0).toISOString(),
  };
}

export function detectSecurityIndicators(
  sourceEvents: readonly SecuritySourceEvent[],
  rules: SecurityRuleSettings,
  now = Date.now(),
): SecurityIndicator[] {
  const windowStart = now - rules.windowMinutes * 60_000;
  const recent = sourceEvents.filter((event) => eventTime(event) >= windowStart && eventTime(event) <= now);
  const indicators: SecurityIndicator[] = [];
  const groupBy = (events: SecuritySourceEvent[], keyOf: (event: SecuritySourceEvent) => string | undefined) => {
    const groups = new Map<string, SecuritySourceEvent[]>();
    events.forEach((event) => {
      const key = keyOf(event);
      if (!key) return;
      groups.set(key, [...(groups.get(key) || []), event]);
    });
    return groups;
  };

  for (const [subject, events] of groupBy(
    recent.filter((event) => event.eventType === 'auth.login.failed'),
    (event) => event.subjectHash || undefined,
  )) {
    if (events.length >= rules.failedLogins) indicators.push(indicator(
      'repeated_failed_logins', subject, events.length >= rules.failedLogins * 2 ? 'high' : 'medium',
      'Repeated authentication failures', `${events.length} failed login attempts for one pseudonymous account identifier in ${rules.windowMinutes} minutes. This is a suspicious indicator, not a confirmed attack.`,
      events,
    ));
  }
  for (const [source, events] of groupBy(
    recent.filter((event) => event.eventType === 'auth.login.failed'),
    (event) => typeof event.details?.sourceHash === 'string' ? event.details.sourceHash : undefined,
  )) {
    if (events.length >= rules.failedLogins) indicators.push(indicator(
      'repeated_failed_login_source',
      `source:${source}`,
      events.length >= rules.failedLogins * 2 ? 'high' : 'medium',
      'Repeated sign-in failures from one source',
      `${events.length} failed login attempts from one pseudonymous source in ${rules.windowMinutes} minutes. This may also reflect a shared network or user error.`,
      events,
    ));
  }

  const unauthorizedEvents = recent.filter((event) => event.eventType === 'api.unauthorized');
  for (const [sourceAndCategory, events] of groupBy(
    recent.filter((event) => event.eventType === 'security.request.injection_suspected'),
    (event) => {
      const source = event.subjectHash || event.actorId;
      const category = event.details?.detectionCategory;
      return source && typeof category === 'string' ? `${source}:${category}` : undefined;
    },
  )) {
    if (events.length >= 3) {
      const category = String(events[0].details?.detectionCategory || 'request pattern');
      indicators.push(indicator(
        'possible_injection_pattern',
        sourceAndCategory,
        'medium',
        'Repeated possible injection-pattern requests',
        `${events.length} request paths or query strings matched the ${category} signature in ${rules.windowMinutes} minutes. Request bodies are not inspected or stored; a pattern match does not establish a successful exploit.`,
        events,
      ));
    }
  }

  for (const [source, sourceEvents] of groupBy(
    unauthorizedEvents,
    (event) => event.subjectHash || event.actorId || undefined,
  )) {
    const sourceEventsInFiveMinutes = sourceEvents.filter((event) => eventTime(event) >= now - 5 * 60_000);
    const sourceEventsInSixtySeconds = sourceEvents.filter((event) => eventTime(event) >= now - 60_000);
    const distinctEndpoints = new Set(sourceEventsInFiveMinutes.map((event) => event.route).filter(Boolean));
    const hasAutomationEvidence = sourceEventsInFiveMinutes.some(
      (event) => event.details?.suspectedAutomatedTraffic === true,
    );
    let severity: SecuritySeverity | undefined;
    let windowLabel = '';
    let threshold = 0;
    if (sourceEventsInSixtySeconds.length >= rules.unauthorizedRequests60Seconds) {
      severity = 'medium';
      windowLabel = '60 seconds';
      threshold = rules.unauthorizedRequests60Seconds;
    }
    if (sourceEventsInFiveMinutes.length >= rules.unauthorizedRequests5MinutesHigh) {
      severity = 'high';
      windowLabel = '5 minutes';
      threshold = rules.unauthorizedRequests5MinutesHigh;
    }
    const corroboratedAutomatedBurst = hasAutomationEvidence && distinctEndpoints.size >= 3;
    if (sourceEventsInFiveMinutes.length >= rules.unauthorizedRequests5MinutesCritical && corroboratedAutomatedBurst) {
      severity = 'critical';
      windowLabel = '5 minutes';
      threshold = rules.unauthorizedRequests5MinutesCritical;
    }
    if (severity && sourceEventsInFiveMinutes.length) indicators.push(indicator(
      'unauthorized_request_burst',
      source,
      severity,
      severity === 'critical' ? 'Corroborated automated unauthorized request burst'
        : severity === 'high' ? 'High-volume unauthorized request activity · under review'
          : 'Unauthorized request warning',
      `${sourceEventsInFiveMinutes.length} unauthorized API requests from one pseudonymous source across ${distinctEndpoints.size} distinct endpoint(s) in 5 minutes; ${sourceEventsInSixtySeconds.length} occurred in 60 seconds. ${corroboratedAutomatedBurst ? 'An automated user-agent signal was also observed.' : 'Volume alone is insufficient to confirm malicious activity.'} Threshold: ${threshold} in ${windowLabel}.`,
      sourceEventsInFiveMinutes,
    ));
  }

  for (const [subject, events] of groupBy(
    unauthorizedEvents.filter((event) => event.statusCode === 403),
    (event) => {
      const source = event.subjectHash || event.actorId;
      return source ? `${source}:${event.route || 'unknown'}` : undefined;
    },
  )) {
    if (events.length >= rules.restrictedDenials) indicators.push(indicator(
      'repeated_restricted_access_denials', subject, events.length >= rules.restrictedDenials * 2 ? 'high' : 'medium',
      'Repeated restricted-module denials', `${events.length} access denials for the same module in ${rules.windowMinutes} minutes. This is a suspicious indicator, not a confirmed attack.`,
      events,
    ));
  }

  for (const event of recent.filter((candidate) =>
    candidate.action === 'leads.export.generated' &&
    Number(candidate.details?.recordCount) >= rules.bulkLeadExportRecords)) {
    indicators.push(indicator(
      'unusual_bulk_lead_export', event.id,
      'high',
      'Unusually large lead export', `A single export included ${Number(event.details?.recordCount)} records, meeting the configured ${rules.bulkLeadExportRecords}-record threshold.`,
      [event],
    ));
  }

  if (rules.notifyConfirmedVulnerabilities) {
    for (const event of recent.filter((candidate) => candidate.eventType === 'security.vulnerability.confirmed')) {
      indicators.push(indicator(
        'confirmed_security_vulnerability',
        event.id,
        'critical',
        'Confirmed security vulnerability',
        'A security vulnerability was explicitly recorded as confirmed. Review its evidence and remediation status.',
        [event],
      ));
    }
  }

  if (rules.alertNonOwnerPrivilegeChanges) {
    const privilegedActions = new Set([
      'admin.created_with_temporary_password',
      'admin.invited',
      'admin.role.changed',
      'admin.permissions.updated',
      'admin.disabled',
      'admin.removed',
      'admin.access.updated',
    ]);
    for (const event of recent.filter((candidate) =>
      candidate.action && privilegedActions.has(candidate.action) && candidate.actorIsPrimaryOwner === false)) {
      indicators.push(indicator(
        'non_owner_privileged_change', event.id,
        event.details?.role === 'owner' ? 'critical' : 'high',
        'Privileged account change by delegated administrator',
        'A sensitive administrator-account change was made by an actor who is not the Primary Owner. Review the associated audit event; this is not proof of misuse.',
        [event],
      ));
    }
  }
  return indicators;
}

export function canAccessSecurityMonitoring(
  identity: SecurityAccessDescriptor,
  action: 'view' | 'edit',
): boolean {
  return identity.isPrimaryOwner || (
    identity.permissions?.securityMonitoring?.view === true &&
    (action === 'view' || identity.permissions.securityMonitoring.edit === true)
  );
}

export function securityEventPageOffset(page: number, pageSize: number): number {
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new Error('Invalid security event pagination.');
  }
  return (page - 1) * pageSize;
}
