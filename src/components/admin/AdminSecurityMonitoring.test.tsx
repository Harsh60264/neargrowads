import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminSecurityMonitoring } from './AdminSecurityMonitoring';

const source = readFileSync(new URL('./AdminSecurityMonitoring.tsx', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../../index.css', import.meta.url), 'utf8');

test('security monitoring renders the operational metrics and responsive dashboard sections', () => {
  const markup = renderToStaticMarkup(
    <AdminSecurityMonitoring isPrimaryOwner canManageAlerts />,
  );

  for (const label of [
    'Security Monitoring Center',
    'Total Security Events',
    'Failed Admin Sign-ins',
    'Unauthenticated / Expired Sessions',
    'Access-Control Denials',
    'Unauthorized API Requests',
    'Suspicious Requests',
    'Blocked Requests',
    'Unique Suspicious IPs',
    'Currently Blocked IPs',
    'High Severity Events',
    'High-Risk Incidents',
    'Active Critical Incidents',
    'Resolved Incidents',
    'Events in Last 24 Hours',
    'Security Event Timeline',
    'Most-Viewed Active Pages',
    'Active Visitor Devices',
    'Detection Rules',
    'Active Security Incidents',
    'Security Events',
  ]) {
    assert.ok(markup.includes(label), `expected dashboard to render ${label}`);
  }

  assert.equal((markup.match(/class="smc-metric-card/g) || []).length, 14);
  assert.match(markup, /Critical alerts not marked resolved or false positive/);
  assert.match(markup, /role="img" aria-label="Daily security event counts/);
  assert.match(markup, /Restore Defaults/);
  assert.match(source, /Save detection rules/);
  assert.match(source, /Send owner-approved test email/);
  assert.match(source, /dailySummaryUtcHour/);
  assert.match(markup, /security-event-severity/);
});

test('overview pairs the timeline with compact activity and keeps visual bars tied to real counts', () => {
  const markup = renderToStaticMarkup(
    <AdminSecurityMonitoring isPrimaryOwner canManageAlerts />,
  );

  assert.match(markup, /class="smc-overview-grid"/);
  assert.match(markup, /class="smc-timeline-scale"/);
  assert.match(source, /const height = day\.count \? \(day\.count \/ timelineScaleMaximum\) \* 100 : 0/);
  assert.match(source, /className="smc-timeline-count">\{day\.count\}/);
  assert.match(source, /page\.count \/ highestPageCount/);
  assert.doesNotMatch(source, /Math\.max\(3,/);
  assert.doesNotMatch(source, /deviceTotal|smc-device-track/);
  assert.match(styles, /\.admin-security-monitoring \{\s*--smc-surface: #19251e/);
  assert.match(styles, /html\[data-theme='light'\] \.admin-portal \.admin-security-monitoring \{\s*--smc-surface: #fff/);
  assert.match(styles, /\.smc-overview-grid \{\s*display: grid;\s*grid-template-columns: minmax\(0, 3fr\) minmax\(18rem, 2fr\)/);
  assert.match(styles, /@media \(max-width: 900px\) \{\s*\.smc-overview-grid \{\s*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(styles, /@media \(min-width: 1100px\) \{\s*\.smc-metric-grid \{\s*grid-template-columns: repeat\(6, minmax\(0, 1fr\)\)/);
  assert.match(styles, /\.smc-window-grid \{\s*display: grid/);
  assert.match(source, /className="smc-window-grid"/);
  assert.match(source, /smc-threat-intelligence/);
  assert.match(source, /smc-history-disclosure/);
  assert.match(styles, /\.smc-endpoint-list code \{\s*min-width: 0;\s*flex: 1 1 auto;\s*overflow-wrap: anywhere/);
});

test('detection rules remain hidden for delegated admins', () => {
  const markup = renderToStaticMarkup(
    <AdminSecurityMonitoring isPrimaryOwner={false} canManageAlerts={false} />,
  );

  assert.doesNotMatch(markup, /Detection Rules|Restore Defaults|Save detection rules/);
  assert.match(markup, /Detection rules are configured by the Primary Owner/);
});

test('existing refresh, filters, detection-rule saves, alert permissions, and alert updates remain wired', () => {
  assert.match(source, /securityFetch\(`\/api\/admin\/security-monitoring\?\$\{query\}`/);
  assert.match(source, /securityFetch\('\/api\/admin\/security-monitoring\/website-activity'/);
  assert.match(source, /setEventSearch\('api\.unauthorized'\)/);
  assert.match(source, /method: 'PUT'[\s\S]*body: JSON\.stringify\(nextRules\)/);
  assert.match(source, /canManageAlerts && !\['resolved', 'mitigated', 'false_positive'\]\.includes\(alert\.status\)/);
  assert.match(source, /method: 'PATCH'[\s\S]*body: JSON\.stringify\(\{ status \}\)/);
  assert.match(source, /onClick=\{\(\) => \{ void load\(\); void loadProtection\(\); void refreshWebsiteActivity\(\); \}\}/);
});

test('unauthorized event rows expose sanitized expandable threat details', () => {
  assert.match(source, /event\.eventType === 'api\.unauthorized'[\s\S]*event\.statusCode === 401 \|\| event\.statusCode === 403/);
  assert.match(source, /displayedSeverity = isUnauthorizedFailure \? 'Under Review' : event\.severity/);
  assert.match(source, /<details className="smc-threat-details"/);
  assert.match(source, /Masked source/);
  assert.match(source, /Approximate location/);
  assert.match(source, /Target endpoint/);
  assert.match(source, /Reveal · audited/);
  assert.match(source, /Exact source IP · Primary Owner only/);
  assert.match(source, /Monitoring only · automatic restrictions are disabled/);
  assert.doesNotMatch(source, /event\.details\.sourceIp/);
  assert.match(source, /smc-history-disclosure/);
  assert.doesNotMatch(source, /Bearer\s+[A-Za-z0-9]|password\s*:|cookie\s*:/i);
});

test('historical volume-only unauthorized alerts retain recorded severity under review', () => {
  assert.match(source, /alert\.rule_id === 'unauthorized_request_burst'\s*\|\|\s*alert\.rule_id === 'excessive_unauthorized_requests'/);
  assert.match(source, /isVolumeOnlyUnauthorizedAlert\s*\?\s*<span[\s\S]*?>Under Review<\/span>/);
  assert.match(source, /isVolumeOnlyUnauthorizedAlert && <p[\s\S]*?recorded severity: \{alert\.severity\}/);
});

test('renders live source, geographic, endpoint, and monitoring-only protection sections', () => {
  assert.match(source, /Live Threat Sources/);
  assert.match(source, /Geographic Source Distribution/);
  assert.match(source, /Top Targeted API Endpoints/);
  assert.match(source, /Temporary block/);
  assert.match(source, /Permanent block…/);
  assert.match(source, /permanentConfirmed: true/);
  assert.match(source, /7-day retention/);
  assert.match(source, /Monitoring only · automatic restrictions are disabled/);
  assert.match(source, /unauthorizedRequests60Seconds/);
  assert.match(source, /unauthorizedRequests5MinutesHigh/);
  assert.match(source, /unauthorizedRequests5MinutesCritical/);
});

test('threat source endpoints render masked metadata and preserve unavailable network intelligence', () => {
  assert.match(source, /Masked source/);
  assert.match(source, /Network provider \/ ASN/);
  assert.match(source, /source\.networkProvider, source\.asn/);
  assert.match(source, /source\.riskLevel\.replaceAll\('_', ' '\)/);
  assert.match(source, /Classification reason/);
  assert.match(source, /Supporting evidence/);
  assert.match(source, /masked network profile/);
  assert.match(source, /Block exact source IP/);
  assert.match(source, /may affect other users sharing that IP/);
  assert.match(source, /Automatic classification · low confidence · administrator review required · recorded severity/);
  assert.match(source, /Under Review · low confidence · automatically classified/);
  assert.match(source, /Temporary block/);
  assert.match(styles, /\.smc-endpoint-list code \{\s*min-width: 0;\s*flex: 1 1 auto;\s*overflow-wrap: anywhere/);
});

test('renders compact operations tabs, date filters, IP profiles, and owner-only enforcement actions', () => {
  const markup = renderToStaticMarkup(
    <AdminSecurityMonitoring isPrimaryOwner canManageAlerts />,
  );
  for (const tab of ['Overview', 'Security Events', 'IP Intelligence', 'Blocked IPs', 'Incidents', 'Alerts', 'Security Settings', 'Audit Logs']) {
    assert.ok(markup.includes(tab), `expected a ${tab} operations tab`);
  }
  assert.match(markup, /Custom date range/);
  assert.match(source, /security-monitoring\/ip-intelligence/);
  assert.match(source, /15 minutes<\/option><option value=\{60\}>1 hour<\/option><option value=\{360\}>6 hours<\/option>/);
  assert.match(source, /never bypasses authentication or rate limits/i);
  assert.match(source, /Exact address visibility/);
  assert.match(source, /Not Available · no verified intelligence source configured/);
});
