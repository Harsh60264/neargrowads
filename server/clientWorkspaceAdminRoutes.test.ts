import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import express from 'express';
import test from 'node:test';
import { createClientWorkspaceAdminRouter } from './clientWorkspaceAdminRoutes.ts';

test('requires the existing admin permission check before loading businesses', async () => {
  let databaseCalls = 0;
  const app = express();
  app.use('/workspace', createClientWorkspaceAdminRouter({
    databaseRequest: async () => {
      databaseCalls += 1;
      return new Response('[]', { status: 200 });
    },
    storageRequest: async () => new Response('{}', { status: 200 }),
    supabaseUrl: 'https://supabase.example',
    authorize: (_req, res) => {
      res.status(403).json({ message: 'Client workspace access is not allowed.' });
      return undefined;
    },
    findAuthUserByEmail: async () => undefined,
    readPublishedServices: async () => [],
    writeAudit: async () => undefined,
  }));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not start.');
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/workspace/businesses`);
    assert.equal(response.status, 403);
    assert.equal(databaseCalls, 0);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('registers the team-member route independently of the businesses route', async () => {
  let databaseCalls = 0;
  const app = express();
  app.use('/workspace', createClientWorkspaceAdminRouter({
    databaseRequest: async () => {
      databaseCalls += 1;
      return Response.json([{
        id: '00000000-0000-4000-8000-000000000001',
        username: 'Workspace Admin',
        email: 'admin@example.com',
      }]);
    },
    storageRequest: async () => new Response('{}', { status: 200 }),
    supabaseUrl: 'https://supabase.example',
    authorize: () => ({ id: '00000000-0000-4000-8000-000000000002' }),
    findAuthUserByEmail: async () => undefined,
    readPublishedServices: async () => [],
    writeAudit: async () => undefined,
  }));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not start.');
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/workspace/team-members`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      teamMembers: [{ id: '00000000-0000-4000-8000-000000000001', name: 'Workspace Admin' }],
    });
    assert.equal(databaseCalls, 1);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('shows real service and payment-attempt statuses without customer contact fields', async () => {
  const serviceOrderId = '00000000-0000-4000-8000-000000000003';
  const app = express();
  app.use('/workspace', createClientWorkspaceAdminRouter({
    databaseRequest: async (pathname) => {
      const url = new URL(pathname, 'https://supabase.example');
      const table = url.pathname.split('/').at(-1);
      if (table === 'service_orders') {
        return Response.json([{
          id: serviceOrderId,
          order_reference: 'NGO-AAAAAAAAAAAAAAAAAAAAAAAA',
          created_at: '2026-12-12T10:00:00.000Z',
          total_amount_paise: 125000,
          currency: 'INR',
          payment_status: 'pending',
          fulfillment_status: 'awaiting_payment',
          customer_email: 'private@example.com',
          line_items: [{ title: 'Local SEO', quantity: 1 }],
        }]);
      }
      if (table === 'client_workspace_orders') {
        return Response.json([{ service_order_id: serviceOrderId, business_id: 'workspace-business' }]);
      }
      if (table === 'cashfree_payment_attempts') {
        return Response.json([{
          service_order_id: serviceOrderId,
          payment_status: 'FAILED',
          last_seen_at: '2026-12-12T10:05:00.000Z',
        }]);
      }
      return Response.json([]);
    },
    storageRequest: async () => Response.json({}),
    supabaseUrl: 'https://supabase.example',
    authorize: () => ({ id: '00000000-0000-4000-8000-000000000004' }),
    findAuthUserByEmail: async () => undefined,
    readPublishedServices: async () => [],
    writeAudit: async () => undefined,
  }));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not start.');
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/workspace/orders`);
    assert.equal(response.status, 200);
    const body = await response.json() as { orders: Array<Record<string, unknown>> };
    assert.deepEqual(body.orders[0], {
      id: serviceOrderId,
      orderReference: 'NGO-AAAAAAAAAAAAAAAAAAAAAAAA',
      createdAt: '2026-12-12T10:00:00.000Z',
      amountPaise: 125000,
      currency: 'INR',
      paymentStatus: 'pending',
      fulfillmentStatus: 'awaiting_payment',
      businessId: 'workspace-business',
      paymentAttemptStatus: 'FAILED',
      paymentAttemptUpdatedAt: '2026-12-12T10:05:00.000Z',
      items: [{ title: 'Local SEO', quantity: 1 }],
    });
    assert.equal(JSON.stringify(body).includes('private@example.com'), false);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('loads purchased services for the selected business and saves drafts and publications by assigned service', async () => {
  const businessId = '00000000-0000-4000-8000-000000000010';
  const teamMemberId = '00000000-0000-4000-8000-000000000011';
  const app = express();
  app.use(express.json());
  app.use('/workspace', createClientWorkspaceAdminRouter({
    databaseRequest: async (pathname, init) => {
      const url = new URL(pathname, 'https://supabase.example');
      const table = url.pathname.split('/').at(-1);
      if (table === 'client_businesses') return Response.json([{
        id: businessId,
        name: 'Selected business',
        status: 'active',
        owner_email: 'owner@example.com',
        logo_path: null,
      }]);
      if (table === 'client_business_memberships') return Response.json([{
        id: '00000000-0000-4000-8000-000000000012',
        business_id: businessId,
        user_email: 'owner@example.com',
        status: 'active',
      }]);
      if (table === 'client_business_services') return Response.json([{
        id: '00000000-0000-4000-8000-000000000013',
        business_id: businessId,
        service_slug: 'meow',
        service_name: 'meow',
        assignment_source: 'purchase',
      }]);
      if (table === 'admin_users') return Response.json([{
        id: teamMemberId,
        username: 'Workspace Admin',
        email: 'admin@example.com',
        status: 'active',
      }]);
      if (table === 'client_work_items' && init?.method === 'POST') {
        return Response.json([{
          id: '00000000-0000-4000-8000-000000000014',
          business_id: businessId,
          title: 'Draft update',
          kind: 'milestone',
          status: 'planned',
          publication_state: 'draft',
          current_version: 0,
        }]);
      }
      if (table === 'client_work_items') return Response.json([]);
      if (table === 'client_projects') return Response.json([]);
      if (table === 'client_files') return Response.json([]);
      if (table === 'client_work_item_versions') return Response.json([]);
      if (table === 'client_approval_requests') return Response.json([]);
      if (table === 'client_approval_decisions') return Response.json([]);
      if (table === 'client_support_threads') return Response.json([]);
      if (table === 'client_support_replies') return Response.json([]);
      return Response.json([]);
    },
    storageRequest: async () => Response.json({}),
    supabaseUrl: 'https://supabase.example',
    authorize: (_req, _res, action) => action === 'publish'
      ? { id: '00000000-0000-4000-8000-000000000015' }
      : { id: '00000000-0000-4000-8000-000000000015' },
    findAuthUserByEmail: async () => undefined,
    readPublishedServices: async () => [{ slug: 'meow', title: 'meow' }],
    writeAudit: async () => undefined,
  }));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not start.');
  try {
    const base = `http://127.0.0.1:${address.port}`;
    const detail = await fetch(`${base}/workspace/businesses/${businessId}`);
    assert.equal(detail.status, 200);
    const payload = await detail.json() as { services: Array<Record<string, unknown>> };
    assert.equal(payload.services[0]?.service_slug, 'meow');
    assert.equal(payload.services[0]?.assignment_source, 'purchase');

    const draft = await fetch(`${base}/workspace/businesses/${businessId}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Draft update',
        description: 'Real draft details',
        kind: 'milestone',
        status: 'planned',
        publicationState: 'draft',
        serviceSlug: 'meow',
        responsibleTeamMemberId: teamMemberId,
        attachmentFileIds: [],
      }),
    });
    assert.equal(draft.status, 201);

    const published = await fetch(`${base}/workspace/businesses/${businessId}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Published update',
        description: 'Real published details',
        kind: 'milestone',
        status: 'completed',
        publicationState: 'published',
        serviceSlug: 'meow',
        responsibleTeamMemberId: teamMemberId,
        attachmentFileIds: [],
      }),
    });
    assert.equal(published.status, 201);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('archives and restores a business while preserving linked records and audit events', async () => {
  const businessId = '00000000-0000-4000-8000-000000000020';
  const auditEvents: Array<Record<string, unknown>> = [];
  let patchStatus: unknown;
  const app = express();
  app.use(express.json());
  app.use('/workspace', createClientWorkspaceAdminRouter({
    databaseRequest: async (pathname, init) => {
      const url = new URL(pathname, 'https://supabase.example');
      const table = url.pathname.split('/').at(-1);
      if (table === 'client_businesses' && init?.method === 'PATCH') {
        patchStatus = JSON.parse(String(init.body)).status;
        return Response.json([{ id: businessId, name: 'Safe archive candidate', status: patchStatus }]);
      }
      if (table === 'client_businesses') return Response.json([{ id: businessId }]);
      return Response.json([]);
    },
    storageRequest: async () => Response.json({}),
    supabaseUrl: 'https://supabase.example',
    authorize: () => ({ id: '00000000-0000-4000-8000-000000000021' }),
    findAuthUserByEmail: async () => undefined,
    readPublishedServices: async () => [],
    writeAudit: async (_actorId, action, targetId, details) => {
      auditEvents.push({ action, targetId, details });
    },
  }));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not start.');
    const base = `http://127.0.0.1:${address.port}`;
    const archived = await fetch(`${base}/workspace/businesses/${businessId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'archived' }),
    });
    assert.equal(archived.status, 200);
    assert.equal(patchStatus, 'archived');
    const restored = await fetch(`${base}/workspace/businesses/${businessId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'active' }),
    });
    assert.equal(restored.status, 200);
    assert.equal(patchStatus, 'active');
    assert.equal(auditEvents.length, 2);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('links a manually confirmed existing account without creating credentials', async () => {
  const businessId = '00000000-0000-4000-8000-000000000030';
  let membershipBody: Record<string, unknown> | undefined;
  const app = express();
  app.use(express.json());
  app.use('/workspace', createClientWorkspaceAdminRouter({
    databaseRequest: async (pathname, init) => {
      const url = new URL(pathname, 'https://supabase.example');
      const table = url.pathname.split('/').at(-1);
      if (table === 'client_businesses') return Response.json([{ id: businessId }]);
      if (table === 'client_business_memberships' && init?.method === 'POST') {
        membershipBody = JSON.parse(String(init.body));
        if (!membershipBody) throw new Error('Membership body was not captured.');
        return Response.json([{
          id: '00000000-0000-4000-8000-000000000031',
          business_id: businessId,
          user_id: membershipBody.user_id,
          user_email: membershipBody.user_email,
          status: 'active',
        }]);
      }
      return Response.json([]);
    },
    storageRequest: async () => Response.json({}),
    supabaseUrl: 'https://supabase.example',
    authorize: () => ({ id: '00000000-0000-4000-8000-000000000032' }),
    findAuthUserByEmail: async (email) => ({
      id: '00000000-0000-4000-8000-000000000033',
      email,
      emailConfirmed: true,
    }),
    readPublishedServices: async () => [],
    writeAudit: async () => undefined,
  }));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not start.');
    const response = await fetch(`http://127.0.0.1:${address.port}/workspace/businesses/${businessId}/memberships`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'confirmed@example.com' }),
    });
    assert.equal(response.status, 201);
    assert.equal(membershipBody?.user_id, '00000000-0000-4000-8000-000000000033');
    assert.equal(membershipBody?.status, 'active');
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('returns a service error when business access cannot be verified', async () => {
  const businessId = '00000000-0000-4000-8000-000000000040';
  const app = express();
  app.use('/workspace', createClientWorkspaceAdminRouter({
    databaseRequest: async () => { throw new Error('Temporary database failure.'); },
    storageRequest: async () => Response.json({}),
    supabaseUrl: 'https://supabase.example',
    authorize: () => ({ id: '00000000-0000-4000-8000-000000000041' }),
    findAuthUserByEmail: async () => undefined,
    readPublishedServices: async () => [],
    writeAudit: async () => undefined,
  }));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not start.');
    const response = await fetch(`http://127.0.0.1:${address.port}/workspace/businesses/${businessId}`);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      message: 'Business access could not be verified. Please retry.',
    });
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('preserves storage files referenced by a deliverable version', async () => {
  const businessId = '00000000-0000-4000-8000-000000000050';
  const fileId = '00000000-0000-4000-8000-000000000051';
  let storageCalls = 0;
  const app = express();
  app.use('/workspace', createClientWorkspaceAdminRouter({
    databaseRequest: async (pathname) => {
      const table = new URL(pathname, 'https://supabase.example').pathname.split('/').at(-1);
      if (table === 'client_businesses') return Response.json([{ id: businessId }]);
      if (table === 'client_files') return Response.json([{
        id: fileId,
        storage_path: `${businessId}/${fileId}/deliverable.pdf`,
      }]);
      if (table === 'client_work_item_versions') return Response.json([{ id: '00000000-0000-4000-8000-000000000052' }]);
      return Response.json([]);
    },
    storageRequest: async () => {
      storageCalls += 1;
      return Response.json({});
    },
    supabaseUrl: 'https://supabase.example',
    authorize: () => ({ id: '00000000-0000-4000-8000-000000000053' }),
    findAuthUserByEmail: async () => undefined,
    readPublishedServices: async () => [],
    writeAudit: async () => undefined,
  }));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not start.');
    const response = await fetch(`http://127.0.0.1:${address.port}/workspace/businesses/${businessId}/files/${fileId}`, {
      method: 'DELETE',
    });
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), {
      message: 'This file is attached to a deliverable version. Replace that version before removing the file.',
    });
    assert.equal(storageCalls, 0);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('preserves the current business logo when a file is removed', async () => {
  const businessId = '00000000-0000-4000-8000-000000000060';
  const fileId = '00000000-0000-4000-8000-000000000061';
  const storagePath = `${businessId}/${fileId}/logo.png`;
  let storageCalls = 0;
  const app = express();
  app.use('/workspace', createClientWorkspaceAdminRouter({
    databaseRequest: async (pathname) => {
      const table = new URL(pathname, 'https://supabase.example').pathname.split('/').at(-1);
      if (table === 'client_businesses') return Response.json([{ id: businessId, logo_path: storagePath }]);
      if (table === 'client_files') return Response.json([{ id: fileId, storage_path: storagePath }]);
      return Response.json([]);
    },
    storageRequest: async () => {
      storageCalls += 1;
      return Response.json({});
    },
    supabaseUrl: 'https://supabase.example',
    authorize: () => ({ id: '00000000-0000-4000-8000-000000000062' }),
    findAuthUserByEmail: async () => undefined,
    readPublishedServices: async () => [],
    writeAudit: async () => undefined,
  }));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not start.');
    const response = await fetch(`http://127.0.0.1:${address.port}/workspace/businesses/${businessId}/files/${fileId}`, {
      method: 'DELETE',
    });
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), {
      message: 'This file is the business logo. Choose a different logo before removing the file.',
    });
    assert.equal(storageCalls, 0);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
