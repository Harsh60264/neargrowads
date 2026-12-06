import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSecurityNotificationEmail,
  securityNotificationIdempotencyKey,
  sendSecurityEmailWithRetry,
} from './securityNotifications';

test('security email is branded, includes incident context, and escapes untrusted content', () => {
  const email = buildSecurityNotificationEmail({
    incidentReference: 'SEC-123',
    severity: 'high',
    detectedAt: '2026-12-05T00:00:00.000Z',
    title: '<script>alert(1)</script>',
    endpoint: '/api/admin/users?token=private',
    details: 'Bearer sensitive-value password=secret owner@example.test',
    relatedRequests: 17,
    observedClientIp: '203.0.113.0/24',
    mitigationStatus: 'Blocked & monitored',
    recommendedAction: 'Review <incident>',
    dashboardUrl: 'https://www.neargrowads.com/admin',
  });

  assert.match(email.subject, /NearGrow Ads security alert/);
  assert.match(email.text, /Incident reference: SEC-123/);
  assert.match(email.text, /Affected endpoint: \/api\/admin\/users/);
  assert.match(email.text, /17/);
  assert.match(email.text, /203\.0\.113\.0\/24/);
  assert.match(email.text, /\[redacted\]/);
  assert.doesNotMatch(email.text, /sensitive-value|password=secret|owner@example\.test|\?token=/);
  assert.match(email.html, /#071426/);
  assert.match(email.html, /#008A55/);
  assert.match(email.html, /#45A849/);
  assert.match(email.html, /#F5A623/);
  assert.match(email.html, /&lt;script&gt;/);
  assert.doesNotMatch(email.html, /<script>/);
  assert.match(email.html, /https:\/\/www\.neargrowads\.com\/admin\/security-monitoring/);
  assert.doesNotMatch(email.html, /sensitive-value|password=secret|owner@example\.test|\?token=/);
});

test('security email omits unmasked IP values and rejects insecure dashboard URLs', () => {
  const email = buildSecurityNotificationEmail({
    incidentReference: 'SEC-456',
    severity: 'medium',
    detectedAt: 'invalid',
    title: 'Review required',
    endpoint: 'bad?query=secret',
    details: 'Sanitized event summary',
    relatedRequests: -1,
    observedClientIp: '203.0.113.14',
    mitigationStatus: 'Pending',
    recommendedAction: 'Review',
    dashboardUrl: 'javascript:alert(1)',
  });

  assert.match(email.text, /Affected endpoint: bad\n/);
  assert.doesNotMatch(email.text, /query=secret/);
  assert.match(email.text, /Related requests: 0/);
  assert.doesNotMatch(email.text, /203\.0\.113\.14/);
  assert.match(email.text, /1970-01-01T00:00:00\.000Z/);
  assert.match(email.text, /https:\/\/www\.neargrowads\.com\/admin\/security-monitoring/);
});

test('security email links only to NearGrow Ads or a local development dashboard', () => {
  const email = buildSecurityNotificationEmail({
    incidentReference: 'SEC-789',
    severity: 'low',
    detectedAt: '2026-12-05T00:00:00.000Z',
    title: 'Review required',
    endpoint: '/api/admin/security',
    details: 'Sanitized event summary',
    relatedRequests: 1,
    mitigationStatus: 'Pending',
    recommendedAction: 'Review',
    dashboardUrl: 'https://attacker.example/admin',
  });

  assert.match(email.text, /https:\/\/www\.neargrowads\.com\/admin\/security-monitoring/);
  assert.doesNotMatch(email.text, /attacker\.example/);
});

test('security email retries transient failures and stops on permanent provider errors', async () => {
  let attempts = 0;
  const waits: number[] = [];
  const transient = await sendSecurityEmailWithRetry(async () => {
    attempts += 1;
    return new Response(null, { status: attempts === 1 ? 503 : 200 });
  }, async (milliseconds) => { waits.push(milliseconds); });

  assert.deepEqual(transient, { ok: true, attempts: 2, status: 200 });
  assert.deepEqual(waits, [250]);

  attempts = 0;
  const permanent = await sendSecurityEmailWithRetry(async () => {
    attempts += 1;
    return new Response(null, { status: 400 });
  }, async () => assert.fail('A permanent provider error must not be retried.'));
  assert.deepEqual(permanent, {
    ok: false,
    attempts: 1,
    status: 400,
    failureCode: 'provider_error',
  });
  assert.equal(attempts, 1);
});

test('security email retry reports network failure without leaking provider details', async () => {
  const result = await sendSecurityEmailWithRetry(async () => {
    throw new Error('Authorization: secret API key=private');
  }, async () => {});

  assert.deepEqual(result, { ok: false, attempts: 3, failureCode: 'network_error' });
});

test('notification idempotency keys are stable opaque digests', () => {
  const first = securityNotificationIdempotencyKey('alert:incident-1');
  assert.equal(first, securityNotificationIdempotencyKey('alert:incident-1'));
  assert.notEqual(first, securityNotificationIdempotencyKey('alert:incident-2'));
  assert.match(first, /^security-[a-f0-9]{64}$/);
});
