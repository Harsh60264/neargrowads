import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  DEFAULT_SECURITY_RULES,
  assessUnauthorizedSourceRisk,
  canAccessSecurityMonitoring,
  detectSecurityIndicators,
  detectPossibleInjectionPattern,
  normalizeSecuritySourceIp,
  sanitizeSecurityDetails,
  securityMonitoringFailureMessage,
  securityEventPageOffset,
  resolveSecurityDateRange,
  securityWindowRateLimitQuery,
  SECURITY_WINDOW_KEYS,
  shouldNotifySecurityIndicator,
  validateSecurityRules,
  type SecuritySourceEvent,
} from './securityMonitoring';

const now = Date.parse('2026-10-26T04:00:00.000Z');

function event(overrides: Partial<SecuritySourceEvent> = {}): SecuritySourceEvent {
  return {
    id: crypto.randomUUID(),
    eventType: 'auth.login.failed',
    occurredAt: new Date(now - 60_000).toISOString(),
    subjectHash: 'opaque-subject',
    ...overrides,
  };
}

test('sanitizes security metadata and removes credentials and personal details', () => {
  assert.deepEqual(sanitizeSecurityDetails({
    route: 'leads',
    password: 'must-not-persist',
    apiKey: 'must-not-persist',
    email: 'person@example.test',
    phone: '123456',
    recordCount: 24,
    sourceIp: '203.0.113.12',
    encryptedSourceIp: 'v1.encrypted.value',
    maskedSourceIp: '203.0.113.0/24',
    approximateLocation: { country: 'IN', city: 'Delhi', untrustedField: 'ignored' },
  }), {
    route: 'leads',
    recordCount: 24,
    maskedSourceIp: '203.0.113.0/24',
    approximateLocation: { country: 'IN', city: 'Delhi' },
  });
});

test('sanitizes control characters from untrusted security log strings', () => {
  assert.deepEqual(sanitizeSecurityDetails({
    userAgent: 'Browser\r\nAuthorization: secret\u0000',
    '\u0000route': '/api/admin',
  }), {
    userAgent: 'Browser Authorization=[redacted] ',
    route: '/api/admin',
  });
});

test('validates and canonicalizes IPv4 and IPv6 source addresses', () => {
  assert.equal(normalizeSecuritySourceIp('203.0.113.8'), '203.0.113.8');
  assert.equal(normalizeSecuritySourceIp('2001:0db8:0:0:0:0:0:1'), '2001:db8::1');
  assert.equal(normalizeSecuritySourceIp('::ffff:c000:201'), '::ffff:c000:201');
  assert.equal(normalizeSecuritySourceIp('203.000.113.8'), undefined);
  assert.equal(normalizeSecuritySourceIp('203.0.113.999'), undefined);
  assert.equal(normalizeSecuritySourceIp('2001:db8::gg'), undefined);
  assert.equal(normalizeSecuritySourceIp('fe80::1%eth0'), undefined);
});

test('keeps masked source aggregates under review without treating request volume as identity evidence', () => {
  const assessment = assessUnauthorizedSourceRisk({
    unauthorizedRequests: 3671,
    blockedRequests: 0,
    endpoints: ['delivery-team', 'delivery-team-campaigns'],
    statusCodes: [401, 403],
    maskedSourceIp: '203.0.113.0/24',
    sourceHash: 'opaque-source',
  });

  assert.equal(assessment.riskLevel, 'under_review');
  assert.equal(assessment.confidence, 'low');
  assert.equal(assessment.sourceIdentity, 'masked_network');
  assert.equal(assessment.automaticallyClassified, true);
  assert.equal(assessment.administratorReviewed, false);
  assert.match(assessment.classificationReason, /do not establish malicious intent/);
  assert.match(assessment.supportingEvidence[0], /3671 raw HTTP 401\/403 responses/);
  assert.match(assessment.supportingEvidence.at(-1) || '', /may represent multiple users/);
});

test('detects possible injection signatures without persisting user-supplied request content', () => {
  assert.equal(detectPossibleInjectionPattern('/api/admin/users?id=1%20UNION%20SELECT%20id'), 'sql_injection_pattern');
  assert.equal(detectPossibleInjectionPattern('/api/admin/content?q=%3Cscript%3Ealert%281%29'), 'cross_site_scripting_pattern');
  assert.equal(detectPossibleInjectionPattern('/api/admin/files?path=..%2F..%2Fprivate'), 'path_traversal_pattern');
  assert.equal(detectPossibleInjectionPattern('/api/admin/users?search=select%20services'), undefined);

  const events = Array.from({ length: 3 }, (_, index) => event({
    id: `pattern-${index}`,
    eventType: 'security.request.injection_suspected',
    subjectHash: 'opaque-source',
    details: { detectionCategory: 'sql_injection_pattern', route: '/api/admin/users' },
  }));
  const indicators = detectSecurityIndicators(events, DEFAULT_SECURITY_RULES, now);
  assert.equal(indicators[0].ruleId, 'possible_injection_pattern');
  assert.equal(indicators[0].severity, 'medium');
  assert.match(indicators[0].summary, /Request bodies are not inspected or stored/);
  assert.equal(shouldNotifySecurityIndicator(indicators[0], DEFAULT_SECURITY_RULES), false);
});

test('preserves bounded protection-store diagnostics without provider messages or secrets', () => {
  assert.deepEqual(sanitizeSecurityDetails({
    databaseUnavailable: true,
    databaseErrorType: 'TimeoutError',
    databaseStatus: 503,
    databaseCode: 'PGRST000',
    providerMessage: 'Sensitive provider response',
    apiKey: 'must-not-persist',
  }), {
    databaseUnavailable: true,
    databaseErrorType: 'TimeoutError',
    databaseStatus: 503,
    databaseCode: 'PGRST000',
  });
});

test('detection thresholds group only recent events and identify indicators, not attack claims', () => {
  const failures = Array.from({ length: DEFAULT_SECURITY_RULES.failedLogins }, () => event());
  const result = detectSecurityIndicators(failures, DEFAULT_SECURITY_RULES, now);
  assert.equal(result.length, 1);
  assert.equal(result[0].ruleId, 'repeated_failed_logins');
  assert.match(result[0].summary, /suspicious indicator, not a confirmed attack/);
  assert.equal(detectSecurityIndicators(
    [event({ occurredAt: new Date(now - 60 * 60_000).toISOString() })],
    DEFAULT_SECURITY_RULES,
    now,
  ).length, 0);
});

test('detects access denial and bulk export signals without treating normal export as suspicious', () => {
  const denied = Array.from({ length: DEFAULT_SECURITY_RULES.restrictedDenials }, () => event({
    eventType: 'api.unauthorized',
    subjectHash: 'same-source',
    statusCode: 403,
    route: 'users',
  }));
  const unauthorized = Array.from({ length: DEFAULT_SECURITY_RULES.unauthorizedRequests5MinutesHigh }, () => event({
    eventType: 'api.unauthorized',
    subjectHash: 'same-source',
    statusCode: 401,
    route: 'leads',
  }));
  const bulk = event({
    eventType: 'audit',
    action: 'leads.export.generated',
    details: { recordCount: 120 },
  });
  const ordinaryExport = event({
    eventType: 'audit',
    action: 'leads.export.generated',
    details: { recordCount: 20 },
  });
  const results = detectSecurityIndicators([...denied, ...unauthorized, bulk, ordinaryExport], DEFAULT_SECURITY_RULES, now);
  assert.deepEqual(results.map((result) => result.ruleId).sort(), [
    'repeated_restricted_access_denials',
    'unauthorized_request_burst',
    'unusual_bulk_lead_export',
  ]);
});

test('raises severity only as thresholds increase and groups failed attempts by pseudonymous source', () => {
  const failed = Array.from({ length: DEFAULT_SECURITY_RULES.failedLogins * 3 }, () => event({
    subjectHash: undefined,
    details: { sourceHash: 'opaque-source' },
  }));
  const results = detectSecurityIndicators(failed, DEFAULT_SECURITY_RULES, now);
  assert.equal(results.length, 1);
  assert.equal(results[0].ruleId, 'repeated_failed_login_source');
  assert.equal(results[0].severity, 'high');
});

test('classifies unauthorized volume without automation corroboration as under review, not critical', () => {
  const normalUnauthenticatedRequest = event({
    eventType: 'api.unauthorized',
    statusCode: 401,
    subjectHash: 'first-time-visitor',
  });
  assert.equal(detectSecurityIndicators([normalUnauthenticatedRequest], DEFAULT_SECURITY_RULES, now).length, 0);

  const warning = Array.from({ length: 10 }, (_, index) => event({
    eventType: 'api.unauthorized',
    subjectHash: 'burst-source',
    occurredAt: new Date(now - (9 - index) * 5_000).toISOString(),
  }));
  const warningResult = detectSecurityIndicators(warning, DEFAULT_SECURITY_RULES, now);
  assert.equal(warningResult.some((result) =>
    result.ruleId === 'unauthorized_request_burst' &&
    result.severity === 'medium' &&
    result.title === 'Unauthorized request warning'), true);
  assert.equal(detectSecurityIndicators(warning.slice(0, 9), DEFAULT_SECURITY_RULES, now)
    .some((result) => result.ruleId === 'unauthorized_request_burst'), false);

  const high = Array.from({ length: 25 }, (_, index) => event({
    eventType: 'api.unauthorized',
    subjectHash: 'burst-source',
    occurredAt: new Date(now - (24 - index) * 10_000).toISOString(),
  }));
  assert.equal(detectSecurityIndicators(high, DEFAULT_SECURITY_RULES, now)
    .some((result) => result.ruleId === 'unauthorized_request_burst' && result.severity === 'high'), true);

  const critical = Array.from({ length: 50 }, (_, index) => event({
    eventType: 'api.unauthorized',
    subjectHash: 'burst-source',
    occurredAt: new Date(now - (49 - index) * 5_000).toISOString(),
  }));
  const volumeOnly = detectSecurityIndicators(critical, DEFAULT_SECURITY_RULES, now);
  assert.equal(volumeOnly.some((result) => result.ruleId === 'unauthorized_request_burst' && result.severity === 'high'), true);
  assert.equal(volumeOnly.some((result) => result.severity === 'critical'), false);

  const corroborated = critical.map((entry, index) => ({
    ...entry,
    route: `delivery-team-${index % 3}`,
    details: { suspectedAutomatedTraffic: true },
  }));
  const corroboratedIndicators = detectSecurityIndicators(corroborated, DEFAULT_SECURITY_RULES, now)
    .filter((result) => result.ruleId === 'unauthorized_request_burst');
  assert.equal(corroboratedIndicators.length, 1);
  assert.equal(corroboratedIndicators[0].severity, 'critical');
  assert.equal(detectSecurityIndicators(corroborated.slice(0, 49), DEFAULT_SECURITY_RULES, now)
    .some((result) => result.severity === 'critical'), false);
});

test('tracks ordinary 401 session responses separately from 403 access-control denials', () => {
  const serverSource = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const dashboardSource = readFileSync(new URL('../src/components/admin/AdminSecurityMonitoring.tsx', import.meta.url), 'utf8');
  assert.match(serverSource, /unauthenticatedSessionParams[\s\S]*status_code: 'eq\.401'/);
  assert.match(serverSource, /accessDeniedParams[\s\S]*status_code: 'eq\.403'/);
  assert.match(dashboardSource, /Unauthenticated \/ Expired Sessions/);
  assert.match(dashboardSource, /Access-Control Denials/);
});

test('does not request verification data from client-controlled forwarded headers', () => {
  const serverSource = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  assert.match(serverSource, /isVerifiedSearchCrawlerAddress\(observedSourceIp\)/);
  assert.match(serverSource, /if \(await isVerifiedSearchCrawlerAddress\(observedSourceIp\)\)/);
  assert.match(serverSource, /The observed source is verified as a search-engine crawler and cannot be blocked/);
  assert.doesNotMatch(serverSource, /req\.get\(['"]x-forwarded-for['"]\)/i);
  assert.match(serverSource, /p_suspected_automation: requestMetadata\.suspectedAutomatedTraffic === true/);
  assert.match(serverSource, /detectPossibleInjectionPattern\(req\.originalUrl \|\| req\.url\)/);
  assert.match(serverSource, /detectionCategory: injectionCategory/);
  assert.doesNotMatch(serverSource, /details:\s*\{\s*[^}]*originalUrl\s*[,}]/);
});

test('requires owner confirmation for real test emails and uses authenticated daily summaries', () => {
  const serverSource = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const testStart = serverSource.indexOf("app.post('/api/admin/security-monitoring/test-notification'");
  const testEnd = serverSource.indexOf("\n  app.put('/api/admin/security-monitoring/rules'", testStart);
  const testRoute = serverSource.slice(testStart, testEnd);
  const cronStart = serverSource.indexOf("app.get('/api/cron/security-daily-summary'");
  const cronEnd = serverSource.indexOf("\n  app.get('/api/gtm-noscript'", cronStart);
  const cronRoute = serverSource.slice(cronStart, cronEnd);

  assert.ok(testStart >= 0 && testEnd > testStart);
  assert.match(testRoute, /if \(!requireOwner\(req, res\)\) return;/);
  assert.match(testRoute, /req\.body\?\.confirmed !== true/);
  assert.match(testRoute, /severity: 'informational'/);
  assert.ok(cronStart >= 0 && cronEnd > cronStart);
  assert.match(cronRoute, /CRON_SECRET/);
  assert.match(cronRoute, /timingSafeEqual/);
  assert.match(cronRoute, /rules\.dailySummaryEnabled/);
  assert.match(cronRoute, /security-daily-summary:\$\{summaryDate\}/);
});

test('keeps global email alert preferences in the owner-managed JSON rules and SQL gate', () => {
  const migration = readFileSync(
    new URL('../supabase/migrations/20261215130000_security_email_alert_toggle.sql', import.meta.url),
    'utf8',
  );
  assert.equal(DEFAULT_SECURITY_RULES.dailySummaryEnabled, false);
  assert.equal(DEFAULT_SECURITY_RULES.dailySummaryUtcHour, 9);
  assert.match(migration, /securityEmailAlertsEnabled/);
  assert.match(migration, /pg_get_functiondef/);
  assert.match(migration, /raise exception 'Could not safely connect/);
  const serverSource = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  assert.match(serverSource, /severity: 'in\.\(high,critical\)'/);
  assert.match(serverSource, /suspiciousRequests: suspiciousRequestCount/);
});

test('surfaces delegated privileged changes only when the audit actor is known non-owner', () => {
  const privileged = (actorIsPrimaryOwner: boolean) => event({
    eventType: 'audit',
    action: 'admin.role.changed',
    actorIsPrimaryOwner,
  });
  const results = detectSecurityIndicators([privileged(false), privileged(true)], DEFAULT_SECURITY_RULES, now);
  const alerts = results.filter((result) => result.ruleId === 'non_owner_privileged_change');
  assert.equal(alerts.length, 1);
  assert.match(alerts[0].summary, /not proof of misuse/);
});

test('notifies only configured alert types and detects explicitly confirmed vulnerabilities', () => {
  const vulnerability = event({ eventType: 'security.vulnerability.confirmed' });
  const alerts = detectSecurityIndicators([vulnerability], DEFAULT_SECURITY_RULES, now);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].ruleId, 'confirmed_security_vulnerability');
  assert.equal(shouldNotifySecurityIndicator(alerts[0], DEFAULT_SECURITY_RULES), true);

  const disabled = { ...DEFAULT_SECURITY_RULES, notifyConfirmedVulnerabilities: false };
  assert.equal(detectSecurityIndicators([vulnerability], disabled, now).length, 0);
  assert.equal(shouldNotifySecurityIndicator(
    { ruleId: 'unauthorized_request_burst', severity: 'high' },
    { ...DEFAULT_SECURITY_RULES, notifyHighRiskRepeatedActivity: false },
  ), false);
  assert.equal(shouldNotifySecurityIndicator(
    { ruleId: 'repeated_failed_logins', severity: 'high' },
    { ...DEFAULT_SECURITY_RULES, securityEmailAlertsEnabled: false },
  ), false);
  assert.equal(shouldNotifySecurityIndicator(
    { ruleId: 'repeated_failed_logins', severity: 'high' },
    { ...DEFAULT_SECURITY_RULES, notifyHighRiskRepeatedActivity: false, notifyRepeatedFailedLogins: false },
  ), false);
});

test('requires Primary Owner or explicit view permission, with edit separately required for alert actions', () => {
  assert.equal(canAccessSecurityMonitoring({ isPrimaryOwner: true }, 'edit'), true);
  assert.equal(canAccessSecurityMonitoring({ isPrimaryOwner: false }, 'view'), false);
  assert.equal(canAccessSecurityMonitoring({ isPrimaryOwner: false, permissions: { securityMonitoring: { view: true } } }, 'view'), true);
  assert.equal(canAccessSecurityMonitoring({ isPrimaryOwner: false, permissions: { securityMonitoring: { edit: true } } }, 'edit'), false);
  assert.equal(canAccessSecurityMonitoring({ isPrimaryOwner: false, permissions: { securityMonitoring: { view: true, edit: true } } }, 'edit'), true);
});

test('validates bounded owner-configurable thresholds and paginates safely', () => {
  assert.equal(validateSecurityRules({ ...DEFAULT_SECURITY_RULES, failedLogins: 1 }), undefined);
  assert.equal(validateSecurityRules({ ...DEFAULT_SECURITY_RULES, windowMinutes: 1441 }), undefined);
  assert.equal(validateSecurityRules({ ...DEFAULT_SECURITY_RULES, automaticBlockDurationMinutes: 20 }), undefined);
  assert.equal(validateSecurityRules({ ...DEFAULT_SECURITY_RULES, notificationCooldownSeconds: 30 }), undefined);
  assert.equal(validateSecurityRules({ ...DEFAULT_SECURITY_RULES, dailySummaryUtcHour: 24 }), undefined);
  assert.equal(validateSecurityRules({ ...DEFAULT_SECURITY_RULES, dailySummaryEnabled: 'yes' }), undefined);
  assert.deepEqual(validateSecurityRules(DEFAULT_SECURITY_RULES), DEFAULT_SECURITY_RULES);
  const legacySettings = { ...DEFAULT_SECURITY_RULES };
  delete (legacySettings as Partial<typeof DEFAULT_SECURITY_RULES>).dailySummaryEnabled;
  assert.equal(validateSecurityRules(legacySettings)?.dailySummaryEnabled, false);
  assert.equal(securityEventPageOffset(3, 50), 100);
  assert.throws(() => securityEventPageOffset(0, 50));
  assert.throws(() => securityEventPageOffset(1, 101));
});

test('resolves preset and bounded inclusive custom security date ranges', () => {
  const now = Date.parse('2026-12-02T00:00:00.000Z');
  assert.deepEqual(resolveSecurityDateRange('1h', undefined, undefined, now), {
    start: '2026-12-01T23:00:00.000Z',
    end: '2026-12-02T00:00:00.000Z',
  });
  assert.deepEqual(resolveSecurityDateRange('custom', '2026-12-01', '2026-12-02', now), {
    start: '2026-12-01T00:00:00.000Z',
    end: '2026-12-02T00:00:00.000Z',
  });
  assert.deepEqual(resolveSecurityDateRange(
    'custom',
    '2026-12-02',
    '2026-12-02',
    Date.parse('2026-12-02T12:00:00.000Z'),
  ), {
    start: '2026-12-02T00:00:00.000Z',
    end: '2026-12-02T12:00:00.000Z',
  });
  assert.equal(resolveSecurityDateRange('custom', '2026-12-03', '2026-12-02', now), undefined);
  assert.equal(resolveSecurityDateRange('custom', '2026-08-01', '2026-12-02', now), undefined);
  assert.equal(resolveSecurityDateRange('custom', '2026-02-30', '2026-03-01', now), undefined);
});

test('counts HTTP 429s across legacy and current event types in each dashboard window', () => {
  const now = Date.parse('2026-11-29T17:00:00.000Z');
  const durations = {
    '1m': 60_000,
    '5m': 5 * 60_000,
    '15m': 15 * 60_000,
    '1h': 60 * 60_000,
    '24h': 24 * 60 * 60_000,
    '30d': 30 * 24 * 60 * 60_000,
  };

  assert.deepEqual(SECURITY_WINDOW_KEYS, ['1m', '5m', '15m', '1h', '24h', '30d']);
  for (const window of SECURITY_WINDOW_KEYS) {
    const query = securityWindowRateLimitQuery(window, now).split('?')[1];
    const params = new URLSearchParams(query);
    assert.equal(params.get('status_code'), 'eq.429');
    assert.equal(params.has('event_type'), false);
    assert.equal(Date.parse(params.get('occurred_at')?.slice(4) || ''), now - durations[window]);
  }
});

test('exact source IP reveal is owner-only, audited before response, and non-cacheable', () => {
  const serverSource = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const routeStart = serverSource.indexOf("app.get('/api/admin/security-monitoring/events/:id/source-ip'");
  const routeEnd = serverSource.indexOf("\n  app.put('/api/admin/security-monitoring/rules'", routeStart);
  const route = serverSource.slice(routeStart, routeEnd);

  assert.ok(routeStart >= 0);
  assert.ok(routeEnd > routeStart);
  assert.match(route, /if \(!requireOwner\(req, res\)\) return;/);
  assert.match(route, /event_type: 'eq\.api\.unauthorized'/);
  assert.match(route, /await writeAdminAudit\(actor\.id, 'security\.source_ip\.viewed'/);
  assert.ok(route.indexOf("await writeAdminAudit(actor.id, 'security.source_ip.viewed'") <
    route.indexOf('res.json({ sourceIp })'));
  assert.match(route, /Cache-Control', 'no-store'/);
  assert.match(route, /Pragma', 'no-cache'/);
  assert.match(route, /Referrer-Policy', 'no-referrer'/);
  assert.match(route, /Date\.now\(\) - 7 \* 24 \* 60 \* 60 \* 1000/);
});

test('security source tracking trusts configured proxy hops and never parses forwarded headers directly', () => {
  const serverSource = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  assert.match(serverSource, /app\.set\('trust proxy', proxyHops\)/);
  assert.match(serverSource, /serverless \? 1 : Number\(process\.env\.TRUST_PROXY_HOPS \?\? 0\)/);
  assert.doesNotMatch(serverSource, /req\.get\(['"]x-forwarded-for['"]\)/i);
  assert.match(serverSource, /normalizeSecuritySourceIp\(req\.ip \|\| req\.socket\.remoteAddress \|\| ''\)/);
});

test('security IP retention cron persists completion evidence after redaction succeeds', () => {
  const serverSource = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const routeStart = serverSource.indexOf("app.get('/api/cron/redact-expired-security-source-ips'");
  const routeEnd = serverSource.indexOf("\n  app.get('/api/gtm-noscript'", routeStart);
  const route = serverSource.slice(routeStart, routeEnd);
  const rpcIndex = route.indexOf('rpc/redact_expired_security_source_ips');
  const validationIndex = route.indexOf('Number.isSafeInteger(redactedEvents)');
  const completionIndex = route.indexOf("eventType: 'security.source_ip.retention.completed'");
  const responseIndex = route.indexOf('res.json({ redactedEvents })');

  assert.ok(routeStart >= 0);
  assert.ok(routeEnd > routeStart);
  assert.ok(rpcIndex >= 0 && validationIndex > rpcIndex);
  assert.ok(completionIndex > validationIndex && responseIndex > completionIndex);
  assert.match(route, /eventType: 'security\.source_ip\.retention\.failed'/);
});

test('permanent blocks require owner confirmation and exact-source lockout protection', () => {
  const serverSource = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const routeStart = serverSource.indexOf("app.post('/api/admin/security-monitoring/sources/:sourceHash/permanent-block'");
  const routeEnd = serverSource.indexOf("\n  app.post('/api/admin/security-monitoring/sources/:sourceHash/unblock'", routeStart);
  const route = serverSource.slice(routeStart, routeEnd);

  assert.ok(routeStart >= 0);
  assert.ok(routeEnd > routeStart);
  assert.match(route, /if \(!requireOwner\(req, res\)\) return;/);
  assert.match(route, /req\.body\?\.permanentConfirmed !== true/);
  assert.match(route, /requestSourceHash === sourceHash\.toLowerCase\(\)/);
  assert.match(route, /manage_security_source_permanent_block/);
  assert.match(route, /event_type: 'eq\.api\.unauthorized'/);
});

test('manual source protection is owner-only, reasoned, bounded, and lockout-guarded', () => {
  const serverSource = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const temporaryStart = serverSource.indexOf("app.post('/api/admin/security-monitoring/sources/:sourceHash/block'");
  const permanentStart = serverSource.indexOf("app.post('/api/admin/security-monitoring/sources/:sourceHash/permanent-block'", temporaryStart);
  const unblockStart = serverSource.indexOf("app.post('/api/admin/security-monitoring/sources/:sourceHash/unblock'", permanentStart);
  const allowlistStart = serverSource.indexOf("app.post('/api/admin/security-monitoring/sources/:sourceHash/allowlist'", unblockStart);
  const temporaryRoute = serverSource.slice(temporaryStart, permanentStart);
  const unblockRoute = serverSource.slice(unblockStart, allowlistStart);
  const allowlistRoute = serverSource.slice(allowlistStart, serverSource.indexOf("\n  app.patch('/api/admin/security-monitoring/alerts", allowlistStart));

  assert.ok(temporaryStart >= 0 && permanentStart > temporaryStart);
  assert.ok(unblockStart > permanentStart && allowlistStart > unblockStart);
  assert.match(temporaryRoute, /if \(!requireOwner\(req, res\)\) return;/);
  assert.match(temporaryRoute, /!\[15, 60, 360, 1440, 10080\]\.includes\(durationMinutes\)/);
  assert.match(temporaryRoute, /manage_security_source_block_v2/);
  assert.match(temporaryRoute, /normalizeSecuritySourceIp/);
  assert.match(temporaryRoute, /requestSourceHash === sourceHash\.toLowerCase\(\)/);
  assert.match(unblockRoute, /reason\.length < 3/);
  assert.match(unblockRoute, /manage_security_source_block_v2/);
  assert.match(allowlistRoute, /if \(!requireOwner\(req, res\)\) return;/);
  assert.match(allowlistRoute, /manage_security_source_allowlist/);
  assert.ok(serverSource.includes(String.raw`/^\/security-monitoring\/sources\/[^/]+(?:\/allowlist)?$/.test(req.path)`));
});

test('seven-day IP cleanup preserves security event rows and only redacts encrypted IP fields', () => {
  const migration = readFileSync(
    new URL('../supabase/migrations/20261129224500_security_permanent_blocks_and_ip_retention.sql', import.meta.url),
    'utf8',
  );

  assert.match(migration, /check \(mode in \('monitor', 'temporary', 'permanent'\)\)/);
  assert.match(migration, /sources\.mode = ''permanent''/);
  assert.match(migration, /cannot be converted to temporary; unblock it first/);
  assert.match(migration, /current_setting\('app\.security_retention', true\) = 'on'/);
  assert.match(migration, /new\.details = old\.details - 'encryptedSourceIp' - 'encryptedSourceIpExpiresAt'/);
  assert.match(migration, /events\.occurred_at <= clock_timestamp\(\) - interval '7 days'/);
  assert.match(migration, /details = events\.details - 'encryptedSourceIp' - 'encryptedSourceIpExpiresAt'/);
  assert.doesNotMatch(migration, /delete\s+from\s+public\.security_events/i);
  assert.match(migration, /grant execute on function public\.redact_expired_security_source_ips\(integer\)\s+to service_role/i);
});

test('distinguishes missing schema, database grants, expired sessions, and connection errors', () => {
  assert.match(securityMonitoringFailureMessage(404, 'PGRST205'), /configured database.*schema/i);
  assert.match(securityMonitoringFailureMessage(400, '42703'), /does not match/i);
  assert.match(securityMonitoringFailureMessage(500, '42501'), /service-role grants/i);
  assert.match(securityMonitoringFailureMessage(503, '42501'), /service-role grants/i);
  assert.match(securityMonitoringFailureMessage(401), /session has expired/i);
  assert.match(securityMonitoringFailureMessage(403), /permission to access/i);
  assert.match(securityMonitoringFailureMessage(0), /could not be reached/i);
});
