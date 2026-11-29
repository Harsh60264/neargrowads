import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cancelDeliveryTeamRequests,
  requestDeliveryTeamJson,
  retryAfterSeconds,
  subscribeDeliveryTeamRequestFailures,
} from './deliveryTeamApi';

test('Retry-After accepts both seconds and HTTP dates', () => {
  const now = Date.parse('Wed, 21 Oct 2015 07:27:00 GMT');
  assert.equal(retryAfterSeconds('60'), 60);
  assert.equal(retryAfterSeconds('Wed, 21 Oct 2015 07:28:00 GMT', now), 60);
  assert.equal(retryAfterSeconds('invalid', now), undefined);
});

test('a protected API failure aborts other pending Delivery Team requests', async () => {
  const originalFetch = globalThis.fetch;
  let slowSignal: AbortSignal | undefined;
  let observedFailure: { status: number; code?: string } | undefined;
  const unsubscribe = subscribeDeliveryTeamRequestFailures((failure) => {
    observedFailure = failure;
  });

  globalThis.fetch = async (input, init) => {
    if (String(input) === '/slow') {
      slowSignal = init?.signal || undefined;
      return new Promise<Response>((_resolve, reject) => {
        slowSignal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
      });
    }
    return new Response(JSON.stringify({ message: 'Session expired.' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const slowRequest = requestDeliveryTeamJson('/slow').catch((error: unknown) => error);
    await Promise.resolve();
    const unauthorizedRequest = requestDeliveryTeamJson('/unauthorized').catch((error: unknown) => error);
    const unauthorizedError = await unauthorizedRequest;
    await slowRequest;

    assert.equal((unauthorizedError as { status?: number }).status, 401);
    assert.equal(observedFailure?.status, 401);
    assert.equal(slowSignal?.aborted, true);
  } finally {
    cancelDeliveryTeamRequests();
    unsubscribe();
    globalThis.fetch = originalFetch;
  }
});

test('a 429 carries its Retry-After value to Delivery Team callers', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ message: 'Wait.' }), {
    status: 429,
    headers: { 'Content-Type': 'application/json', 'Retry-After': '60' },
  });

  try {
    await assert.rejects(
      requestDeliveryTeamJson('/rate-limited'),
      (error: unknown) => (error as { status?: number; retryAfterSeconds?: number }).status === 429 &&
        (error as { retryAfterSeconds?: number }).retryAfterSeconds === 60,
    );
  } finally {
    cancelDeliveryTeamRequests();
    globalThis.fetch = originalFetch;
  }
});
