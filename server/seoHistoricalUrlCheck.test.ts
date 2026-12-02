import assert from 'node:assert/strict';
import test from 'node:test';
import type { Request, Response } from 'express';
import { createSeoHistoricalUrlCheckHandler } from './seoHistoricalUrlCheck.ts';

function mockResponse() {
  const result: { statusCode?: number; headers: Record<string, string>; body?: unknown } = { headers: {} };
  const response = {
    setHeader(name: string, value: string) {
      result.headers[name] = value;
      return this;
    },
    status(code: number) {
      result.statusCode = code;
      return this;
    },
    json(body: unknown) {
      result.body = body;
      return this;
    },
  };
  return { result, response: response as unknown as Response };
}

function mockRequest(paths: unknown) {
  return { body: { paths } } as Request;
}

test('historical URL checks are owner-only and validate all paths before making production requests', async () => {
  let fetchCount = 0;
  const handler = createSeoHistoricalUrlCheckHandler({
    requireOwner: () => false,
    fetcher: async () => {
      fetchCount += 1;
      return new Response(null, { status: 200 });
    },
  });
  const denied = mockResponse();
  await handler(mockRequest(['/about']), denied.response);
  assert.equal(fetchCount, 0);

  const ownerHandler = createSeoHistoricalUrlCheckHandler({
    requireOwner: () => true,
    fetcher: async () => {
      fetchCount += 1;
      return new Response(null, { status: 200 });
    },
  });
  const rejected = mockResponse();
  await ownerHandler(mockRequest(['/about', '//attacker.example/path']), rejected.response);
  assert.equal(rejected.result.statusCode, 400);
  assert.equal(fetchCount, 0);
});

test('production URL checks use a fixed host, redact redirect query strings, and enforce a server-side cooldown', async () => {
  let currentTime = 1_000_000;
  const requestedUrls: string[] = [];
  const handler = createSeoHistoricalUrlCheckHandler({
    requireOwner: () => true,
    now: () => currentTime,
    fetcher: async (input) => {
      requestedUrls.push(String(input));
      return new Response(null, {
        status: 301,
        headers: { Location: 'https://www.neargrowads.com/new-page?email=private@example.com' },
      });
    },
  });
  const first = mockResponse();
  await handler(mockRequest(['/old-page']), first.response);
  const result = first.result.body as { results: Array<{ path: string; status: number; destination?: string }> };
  assert.equal(requestedUrls[0], 'https://www.neargrowads.com/old-page');
  assert.deepEqual(result.results[0], {
    path: '/old-page',
    status: 301,
    destination: 'www.neargrowads.com/new-page',
  });
  assert.ok(!JSON.stringify(result).includes('private@example.com'));

  const limited = mockResponse();
  await handler(mockRequest(['/another-page']), limited.response);
  assert.equal(limited.result.statusCode, 429);
  assert.equal(requestedUrls.length, 1);

  currentTime += 5 * 60 * 1000;
  const afterCooldown = mockResponse();
  await handler(mockRequest(['/another-page']), afterCooldown.response);
  assert.equal(afterCooldown.result.statusCode, undefined);
  assert.equal(requestedUrls.length, 2);
});
