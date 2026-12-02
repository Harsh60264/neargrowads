import assert from 'node:assert/strict';
import test from 'node:test';
import type { Request, Response } from 'express';
import { createSeoLeadCountHandler } from './seoLeadCounts.ts';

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

function mockRequest(query: Record<string, string>) {
  return { query } as unknown as Request;
}

test('SEO lead-count endpoint returns only an owner-authorized aggregate for a valid date range', async () => {
  let countCalls = 0;
  const handler = createSeoLeadCountHandler({
    requireOwner: () => true,
    getCount: async (startDate, endDate) => {
      countCalls += 1;
      assert.equal(startDate, '2026-11-02');
      assert.equal(endDate, '2026-11-29');
      return { count: 3, storage: 'supabase' };
    },
  });
  const { result, response } = mockResponse();

  await handler(mockRequest({ startDate: '2026-11-02', endDate: '2026-11-29' }), response);

  assert.equal(countCalls, 1);
  assert.equal(result.statusCode, undefined);
  assert.deepEqual(result.body, {
    startDate: '2026-11-02',
    endDate: '2026-11-29',
    timeZone: 'Asia/Kolkata',
    count: 3,
    storage: 'supabase',
  });
  assert.equal(JSON.stringify(result.body).includes('@'), false);
  assert.equal(result.headers['Cache-Control'], 'private, no-store, no-cache, must-revalidate');
  assert.equal(result.headers.Vary, 'Cookie');
});

test('SEO lead-count endpoint rejects unauthorized and invalid-range requests before reading the database', async () => {
  let countCalls = 0;
  const handler = createSeoLeadCountHandler({
    requireOwner: (_req, res) => {
      res.status(403).json({ message: 'Not authorized.' });
      return false;
    },
    getCount: async () => {
      countCalls += 1;
      return { count: 0, storage: 'supabase' };
    },
  });
  const denied = mockResponse();
  await handler(mockRequest({ startDate: '2026-11-02', endDate: '2026-11-29' }), denied.response);
  assert.equal(denied.result.statusCode, 403);
  assert.equal(countCalls, 0);

  const invalidHandler = createSeoLeadCountHandler({
    requireOwner: () => true,
    getCount: async () => {
      countCalls += 1;
      return { count: 0, storage: 'supabase' };
    },
  });
  const invalid = mockResponse();
  await invalidHandler(mockRequest({ startDate: '2026-11-30', endDate: '2026-11-29' }), invalid.response);
  assert.equal(invalid.result.statusCode, 400);
  assert.equal(countCalls, 0);
});

test('SEO lead-count endpoint reports storage failures without exposing error details', async () => {
  let logged: unknown;
  const handler = createSeoLeadCountHandler({
    requireOwner: () => true,
    getCount: async () => {
      throw new Error('private database connection detail');
    },
    onError: (error) => { logged = error; },
  });
  const { result, response } = mockResponse();

  await handler(mockRequest({ startDate: '2026-11-02', endDate: '2026-11-29' }), response);

  assert.equal(result.statusCode, 503);
  assert.deepEqual(result.body, { message: 'Aggregate lead counts are temporarily unavailable.' });
  assert.equal(logged instanceof Error, true);
  assert.equal(JSON.stringify(result.body).includes('private database connection detail'), false);
});
