import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer as createHttpServer } from 'node:http';
import { createServer } from 'node:net';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

async function reservePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Could not reserve a local test port.');
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  return address.port;
}

async function startLocalServer(
  mode: 'development' | 'test' | 'production',
  notificationWebhookUrl = '',
  cmsStorage?: { supabaseUrl: string; serviceRoleKey: string },
  isolateCmsData = false,
): Promise<{
  baseUrl: string;
  stop: () => Promise<void>;
  process: ChildProcess;
  dataDirectory?: string;
}> {
  const port = await reservePort();
  const dataDirectory = mode === 'production' || isolateCmsData
    ? await mkdtemp(path.join(os.tmpdir(), 'neargrow-audit-test-'))
    : undefined;
  const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: mode,
      PORT: String(port),
      DISABLE_HMR: 'true',
      DOTENV_CONFIG_PATH: path.join(os.tmpdir(), `neargrow-no-env-${randomUUID()}`),
      SUPABASE_URL: '',
      SUPABASE_ANON_KEY: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
      ...(cmsStorage ? {
        VERCEL: '1',
        SUPABASE_URL: cmsStorage.supabaseUrl,
        SUPABASE_SERVICE_ROLE_KEY: cmsStorage.serviceRoleKey,
      } : {}),
      ADMIN_OWNER_USER_ID: '',
      ADMIN_SESSION_SECRET: '',
      SITE_URL: mode === 'production' ? 'https://www.neargrowads.com' : '',
      PERSISTENT_DATA_DIR: dataDirectory || '',
      N8N_LEAD_WEBHOOK_URL: notificationWebhookUrl,
      N8N_WEBHOOK_SECRET: '',
    },
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  const baseUrl = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Local ${mode} server exited before becoming ready.`);
    try {
      await fetch(`${baseUrl}/api/__health_probe`);
      return {
        baseUrl,
        process: child,
        ...(dataDirectory ? { dataDirectory } : {}),
        stop: async () => {
          child.kill();
          await new Promise<void>((resolve) => {
            if (child.exitCode !== null) resolve();
            else {
              child.once('exit', () => resolve());
              setTimeout(resolve, 5_000).unref();
            }
          });
          if (dataDirectory) await rm(dataDirectory, { recursive: true, force: true });
        },
      };
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }
  child.kill();
  throw new Error(`Local ${mode} server did not become ready.`);
}

const validLead = (submissionId: string) => ({
  submissionId,
  name: 'Synthetic Audit Visitor',
  businessName: 'Synthetic Audit Company',
  email: 'synthetic@example.test',
  phone: '+1 555 0100',
  serviceInterest: 'general-consultation',
  message: 'A synthetic enquiry for the local API regression check.',
  consent: true,
  sourcePage: '/get-started',
});

test('lead API confirms memory-mode persistence and makes retries idempotent in test mode', async () => {
  const server = await startLocalServer('test');
  try {
    const submissionId = randomUUID();
    const payload = {
      ...validLead(submissionId),
      firstLandingPage: '/services/google-ads/',
      referrerDomain: 'Example.com.',
    };
    const submit = (body: typeof payload = payload) => fetch(`${server.baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const firstResponse = await submit();
    assert.equal(firstResponse.status, 201);
    const firstResult = await firstResponse.json() as {
      success: boolean;
      saved: boolean;
      leadId: string;
      notificationStatus: string;
    };
    assert.equal(firstResult.success, true);
    assert.equal(firstResult.saved, true);
    assert.equal(firstResult.leadId, submissionId);
    assert.equal(firstResult.notificationStatus, 'not_configured');

    const retryResponse = await submit({
      ...payload,
      firstLandingPage: '/services/google-ads',
      referrerDomain: 'example.com',
    });
    assert.equal(retryResponse.status, 200);
    const retryResult = await retryResponse.json() as {
      success: boolean;
      saved: boolean;
      duplicate: boolean;
      leadId: string;
    };
    assert.equal(retryResult.success, true);
    assert.equal(retryResult.saved, true);
    assert.equal(retryResult.duplicate, true);
    assert.equal(retryResult.leadId, submissionId);

    const conflictingAttributionResponse = await fetch(`${server.baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, firstLandingPage: '/services/local-seo' }),
    });
    assert.equal(conflictingAttributionResponse.status, 409);

    const conflictingResponse = await fetch(`${server.baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, message: 'Different content reusing this submission identifier.' }),
    });
    assert.equal(conflictingResponse.status, 409);

    const noConsentResponse = await fetch(`${server.baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...validLead(randomUUID()), consent: false }),
    });
    assert.equal(noConsentResponse.status, 400);

    const invalidLandingPageResponse = await fetch(`${server.baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...validLead(randomUUID()),
        firstLandingPage: '/get-started?token=private',
      }),
    });
    assert.equal(invalidLandingPageResponse.status, 400);

    const honeypotResponse = await fetch(`${server.baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...validLead(randomUUID()), _hpTrap: 'bot' }),
    });
    assert.equal(honeypotResponse.status, 200);
    assert.deepEqual(await honeypotResponse.json(), { success: true, leadId: 'hp-discard' });
  } finally {
    await server.stop();
  }
});

test('public blog fallback serves the expanded mobile and AI articles with focused SEO fields', async () => {
  const server = await startLocalServer('test', '', undefined, true);
  try {
    const response = await fetch(`${server.baseUrl}/api/blogs`, {
      signal: AbortSignal.timeout(5_000),
    });
    assert.equal(response.status, 200);
    const result = await response.json() as { posts: Array<{
      slug: string;
      title: string;
      metaTitle?: string;
      metaDescription: string;
      focusKeywords?: string[];
      publishedDate: string;
      author: { name: string };
      contentSections: Array<{ heading: string; paragraphs: string[] }>;
      faqs?: Array<{ question: string; answer: string }>;
    }> };

    const mobilePost = result.posts.find((post) => post.slug === 'mobile-website-conversion-mistakes');
    const aiPost = result.posts.find((post) => post.slug === 'practical-ai-automation-for-small-business');
    assert.ok(mobilePost);
    assert.ok(aiPost);
    assert.equal(mobilePost.publishedDate, 'September 14, 2026');
    assert.equal(mobilePost.author.name, 'NearGrow Ads Engineering Team');
    assert.equal(mobilePost.metaTitle, '5 Mobile Website Mistakes That Cost You Enquiries');
    assert.equal(mobilePost.contentSections.filter((section) => /^\d\./.test(section.heading)).length, 5);
    assert.equal(mobilePost.faqs?.length, 3);
    assert.ok(mobilePost.contentSections.flatMap((section) => section.paragraphs).some((text) =>
      text.includes('/services/website-development')));

    assert.equal(aiPost.publishedDate, 'August 22, 2026');
    assert.equal(aiPost.author.name, 'NearGrow Ads Automation Team');
    assert.equal(aiPost.metaTitle, 'AI Automation for Small Businesses | Practical Examples');
    assert.equal(aiPost.focusKeywords?.[0], 'AI automation for small businesses');
    assert.equal(aiPost.faqs?.length, 3);
    assert.ok(aiPost.contentSections.flatMap((section) => section.paragraphs).some((text) =>
      text.includes('/services/ai-automation')));

  } finally {
    await server.stop();
  }
});

test('lead API validates custom quotation contact details and keeps project timeline in the existing lead record', async () => {
  const server = await startLocalServer('test');
  try {
    const submissionId = randomUUID();
    const payload = {
      ...validLead(submissionId),
      requestType: 'custom-quotation',
      projectTimeline: '1-3-months',
      serviceCategory: 'Software Engineering & Development',
    };
    const submit = (body: Record<string, unknown>) => fetch(`${server.baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const firstResponse = await submit(payload);
    assert.equal(firstResponse.status, 201);

    const idempotentRetry = await submit(payload);
    assert.equal(idempotentRetry.status, 200);
    assert.equal((await idempotentRetry.json() as { duplicate?: boolean }).duplicate, true);

    const changedTimelineRetry = await submit({ ...payload, projectTimeline: 'within-1-month' });
    assert.equal(changedTimelineRetry.status, 409);

    const changedCategoryRetry = await submit({ ...payload, serviceCategory: 'Cybersecurity & Data Protection' });
    assert.equal(changedCategoryRetry.status, 409);

    const missingPhone = await submit({ ...payload, submissionId: randomUUID(), phone: '' });
    assert.equal(missingPhone.status, 400);

    const invalidTimeline = await submit({ ...payload, submissionId: randomUUID(), projectTimeline: 'guaranteed-next-week' });
    assert.equal(invalidTimeline.status, 400);
  } finally {
    await server.stop();
  }
});

test('lead API normalizes source and campaign attribution before idempotent persistence', async () => {
  const server = await startLocalServer('test');
  try {
    const submissionId = randomUUID();
    const submit = (body: Record<string, unknown>) => fetch(`${server.baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const firstResponse = await submit({
      ...validLead(submissionId),
      sourcePage: '/get-started?access_token=private',
      utmSource: 'Google Ads',
      utmMedium: 'CPC',
      utmCampaign: 'access_token_private',
    });
    assert.equal(firstResponse.status, 201);

    const retryResponse = await submit({
      ...validLead(submissionId),
      sourcePage: '/',
      utmSource: 'Google-Ads',
      utmMedium: 'CPC',
    });
    assert.equal(retryResponse.status, 200);
    const retry = await retryResponse.json() as { success: boolean; duplicate: boolean; leadId: string };
    assert.equal(retry.success, true);
    assert.equal(retry.duplicate, true);
    assert.equal(retry.leadId, submissionId);
  } finally {
    await server.stop();
  }
});

test('nested API routes resolve through the Express application', async () => {
  const server = await startLocalServer('test');
  try {
    const sessionResponse = await fetch(`${server.baseUrl}/api/admin/session?source=route-test`);
    assert.equal(sessionResponse.status, 200);
    const session = await sessionResponse.json() as { configured: boolean; authenticated: boolean };
    assert.equal(session.configured, false);
    assert.equal(session.authenticated, false);

    const leadsResponse = await fetch(`${server.baseUrl}/api/admin/leads?page=1`);
    assert.equal(leadsResponse.status, 503);
    assert.equal((await leadsResponse.json() as { code: string }).code, 'SECURITY_PROTECTION_UNAVAILABLE');

    const catalogueResponse = await fetch(`${server.baseUrl}/api/catalogue/payment-availability?source=route-test`);
    assert.equal(catalogueResponse.status, 503);
    const catalogue = await catalogueResponse.json() as { available: boolean };
    assert.equal(catalogue.available, false);

    const loginResponse = await fetch(`${server.baseUrl}/api/admin/login?source=route-test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'invalid@example.test', password: 'synthetic-password' }),
    });
    assert.equal(loginResponse.status, 503);
  } finally {
    await server.stop();
  }
});

test('public blog and team APIs return 503 JSON when serverless CMS storage is unavailable', async () => {
  let cmsDocumentRequests = 0;
  const supabaseServer = createHttpServer((req, res) => {
    cmsDocumentRequests += 1;
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      code: 'PGRST205',
      message: 'The serverless CMS document relation is not available in the schema cache.',
    }));
  });
  await new Promise<void>((resolve, reject) => {
    supabaseServer.once('error', reject);
    supabaseServer.listen(0, '127.0.0.1', resolve);
  });
  const supabaseAddress = supabaseServer.address();
  if (!supabaseAddress || typeof supabaseAddress === 'string') {
    await new Promise<void>((resolve) => supabaseServer.close(() => resolve()));
    throw new Error('Could not start the synthetic Supabase schema test server.');
  }

  const server = await startLocalServer('test', '', {
    supabaseUrl: `http://127.0.0.1:${supabaseAddress.port}`,
    serviceRoleKey: 'synthetic-test-key',
  });
  try {
    const blogsResponse = await fetch(`${server.baseUrl}/api/blogs`, {
      signal: AbortSignal.timeout(5_000),
    });
    assert.equal(blogsResponse.status, 503);
    assert.match(blogsResponse.headers.get('content-type') || '', /application\/json/);
    const blogsResult = await blogsResponse.json() as { message: string };
    assert.equal(blogsResult.message, 'Published blog data is temporarily unavailable.');

    const teamResponse = await fetch(`${server.baseUrl}/api/team`, {
      signal: AbortSignal.timeout(5_000),
    });
    assert.equal(teamResponse.status, 503);
    assert.match(teamResponse.headers.get('content-type') || '', /application\/json/);
    const teamResult = await teamResponse.json() as { message: string };
    assert.equal(teamResult.message, 'Team data is temporarily unavailable.');
    assert.equal(cmsDocumentRequests, 2);
  } finally {
    await server.stop();
    await new Promise<void>((resolve, reject) => {
      supabaseServer.close((error) => error ? reject(error) : resolve());
    });
  }
});

test('lead notification HTTP failures remain distinct from saved leads and changing XFF cannot evade throttling', async () => {
  const webhookRequests: Array<{ idempotencyKey: string; body: string }> = [];
  const webhookServer = createHttpServer((req, res) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => { body += chunk; });
    req.on('end', () => {
      const idempotencyHeader = req.headers['idempotency-key'];
      webhookRequests.push({
        idempotencyKey: Array.isArray(idempotencyHeader)
          ? idempotencyHeader[0] || ''
          : idempotencyHeader || '',
        body,
      });
      res.statusCode = 500;
      res.end('synthetic notification failure');
    });
  });
  await new Promise<void>((resolve, reject) => {
    webhookServer.once('error', reject);
    webhookServer.listen(0, '127.0.0.1', resolve);
  });
  const webhookAddress = webhookServer.address();
  if (!webhookAddress || typeof webhookAddress === 'string') throw new Error('Could not start the local webhook test server.');
  const server = await startLocalServer('development', `http://127.0.0.1:${webhookAddress.port}`);
  try {
    const firstPayload = validLead(randomUUID());
    const firstResponse = await fetch(`${server.baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.1' },
      body: JSON.stringify(firstPayload),
    });
    assert.equal(firstResponse.status, 201);
    const firstResult = await firstResponse.json() as {
      success: boolean;
      saved: boolean;
      leadId: string;
      notificationStatus: string;
    };
    assert.equal(firstResult.success, true);
    assert.equal(firstResult.saved, true);
    assert.equal(firstResult.leadId, firstPayload.submissionId);
    assert.equal(firstResult.notificationStatus, 'failed');
    assert.equal(webhookRequests[0]?.idempotencyKey, firstPayload.submissionId);
    assert.equal((JSON.parse(webhookRequests[0]?.body || '{}') as { id?: string }).id, firstPayload.submissionId);

    for (let index = 1; index < 10; index += 1) {
      const response = await fetch(`${server.baseUrl}/api/leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `198.51.100.${index + 1}` },
        body: JSON.stringify(validLead(randomUUID())),
      });
      assert.equal(response.status, 201);
    }

    const throttledResponse = await fetch(`${server.baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.99' },
      body: JSON.stringify(validLead(randomUUID())),
    });
    assert.equal(throttledResponse.status, 429);
    assert.equal(webhookRequests.length, 10);
  } finally {
    await server.stop();
    await new Promise<void>((resolve, reject) => {
      webhookServer.close((error) => error ? reject(error) : resolve());
    });
  }
});

test('production lead API rejects submissions when durable database configuration is absent', async () => {
  const server = await startLocalServer('production');
  try {
    const response = await fetch(`${server.baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validLead(randomUUID())),
    });
    assert.equal(response.status, 503);
    const result = await response.json() as { success: boolean; message: string };
    assert.equal(result.success, false);
    assert.match(result.message, /storage|Supabase/i);

    const paymentResponse = await fetch(`${server.baseUrl}/api/catalogue/payment-availability`);
    assert.equal(paymentResponse.status, 503);
    const paymentAvailability = await paymentResponse.json() as { available?: boolean; message?: string };
    assert.equal(paymentAvailability.available, false);
    assert.match(paymentAvailability.message || '', /payment/i);

    const missingPage = await fetch(`${server.baseUrl}/this-route-does-not-exist`);
    assert.equal(missingPage.status, 404);
  } finally {
    await server.stop();
  }
});
