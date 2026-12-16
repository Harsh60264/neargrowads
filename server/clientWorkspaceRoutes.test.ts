import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import express from 'express';
import test from 'node:test';
import { createClientWorkspaceRouter } from './clientWorkspaceRoutes.ts';

const userId = '00000000-0000-4000-8000-000000000001';
const businessId = '00000000-0000-4000-8000-000000000002';

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
}

function countedResponse(count: number): Response {
  return new Response(null, {
    status: 200,
    headers: { 'Content-Range': `*/${count}` },
  });
}

async function withWorkspaceServer(
  databaseRequest: (pathname: string, init?: RequestInit) => Promise<Response>,
  run: (baseUrl: string) => Promise<void>,
  authUser: unknown = { id: userId },
): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use('/workspace', createClientWorkspaceRouter({
    authRequest: async () => jsonResponse(authUser),
    databaseRequest,
    storageRequest: async () => jsonResponse({}),
    supabaseUrl: 'https://supabase.example',
    allowRequest: () => true,
  }));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not start.');
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test('rejects a business ID when the verified account has no active membership', async () => {
  const queriedPaths: string[] = [];
  await withWorkspaceServer(async (pathname) => {
    queriedPaths.push(pathname);
    return jsonResponse([]);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/${businessId}`, {
      headers: { Authorization: 'Bearer user-token' },
    });
    assert.equal(response.status, 403);
    assert.deepEqual(queriedPaths.length, 1);
    assert.match(queriedPaths[0], new RegExp(`user_id=eq\\.${userId}`));
    assert.match(queriedPaths[0], new RegExp(`business_id=eq\\.${businessId}`));
  });
});

test('returns 401 for an invalid or mismatched Auth access token', async () => {
  const app = express();
  app.use(express.json());
  app.use('/workspace', createClientWorkspaceRouter({
    authRequest: async () => jsonResponse({ message: 'invalid JWT' }, 401),
    databaseRequest: async () => jsonResponse([]),
    storageRequest: async () => jsonResponse([]),
    supabaseUrl: 'https://supabase.example',
    allowRequest: () => true,
  }));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not start.');
    const response = await fetch(`http://127.0.0.1:${address.port}/workspace/businesses`, {
      headers: { Authorization: 'Bearer not-the-production-token' },
    });
    assert.equal(response.status, 401);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('counts eligible paid orders read-only and never links them from a workspace request', async () => {
  const queriedPaths: string[] = [];
  let countRequestInit: RequestInit | undefined;
  await withWorkspaceServer(async (pathname, init) => {
    queriedPaths.push(pathname);
    if (pathname.startsWith('rest/v1/service_orders?')) {
      countRequestInit = init;
      return countedResponse(1);
    }
    return jsonResponse([]);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/businesses`, {
      headers: { Authorization: 'Bearer user-token' },
    });
    assert.equal(response.status, 200);
    const payload = await response.json() as { verifiedOrderCount: number };
    assert.equal(payload.verifiedOrderCount, 1);
  }, {
    id: userId,
    email: 'buyer@example.com',
    email_confirmed_at: '2026-12-12T10:00:00.000Z',
  });

  const eligibleOrderQuery = queriedPaths.find((pathname) => pathname.startsWith('rest/v1/service_orders?'));
  assert.ok(eligibleOrderQuery);
  const eligibleOrderParams = new URL(eligibleOrderQuery, 'https://supabase.example').searchParams;
  assert.equal(eligibleOrderParams.get('customer_email'), 'eq.buyer@example.com');
  assert.equal(eligibleOrderParams.get('payment_status'), 'eq.paid');
  assert.equal(eligibleOrderParams.get('provider_mode'), 'eq.live');
  assert.equal(new Headers(countRequestInit?.headers).get('prefer'), 'count=exact');
  assert.equal(new Headers(countRequestInit?.headers).get('range'), '0-0');
  assert.ok(queriedPaths.every((pathname) =>
    !pathname.includes('link_verified_client_workspace_orders')));
  assert.ok(queriedPaths.some((pathname) => pathname.includes('client_business_memberships')));
});

test('does not count or link paid orders for an unconfirmed email', async () => {
  const queriedPaths: string[] = [];
  await withWorkspaceServer(async (pathname) => {
    queriedPaths.push(pathname);
    return jsonResponse([]);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/businesses`, {
      headers: { Authorization: 'Bearer user-token' },
    });
    assert.equal(response.status, 200);
  }, { id: userId, email: 'buyer@example.com' });

  assert.ok(queriedPaths.every((pathname) =>
    !pathname.startsWith('rest/v1/service_orders?') &&
    !pathname.includes('link_verified_client_workspace_orders')));
});

test('returns zero eligible orders without attempting workspace activation', async () => {
  const queriedPaths: string[] = [];
  await withWorkspaceServer(async (pathname) => {
    queriedPaths.push(pathname);
    if (pathname.startsWith('rest/v1/service_orders?')) return countedResponse(0);
    return jsonResponse([]);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/businesses`, {
      headers: { Authorization: 'Bearer user-token' },
    });
    assert.equal(response.status, 200);
    const payload = await response.json() as { verifiedOrderCount: number };
    assert.equal(payload.verifiedOrderCount, 0);
  }, {
    id: userId,
    email: 'buyer@example.com',
    email_confirmed_at: '2026-12-12T10:00:00.000Z',
  });

  assert.ok(queriedPaths.some((pathname) => pathname.startsWith('rest/v1/service_orders?')));
  assert.ok(queriedPaths.every((pathname) =>
    !pathname.includes('link_verified_client_workspace_orders')));
});

test('lists businesses with an eligible paid order without requiring the linking RPC', async () => {
  const queriedPaths: string[] = [];
  await withWorkspaceServer(async (pathname) => {
    queriedPaths.push(pathname);
    if (pathname.startsWith('rest/v1/service_orders?')) {
      return countedResponse(1);
    }
    return jsonResponse([]);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/businesses`, {
      headers: { Authorization: 'Bearer user-token' },
    });
    assert.equal(response.status, 200);
    const payload = await response.json() as { verifiedOrderCount: number };
    assert.equal(payload.verifiedOrderCount, 1);
  }, {
    id: userId,
    email: 'buyer@example.com',
    email_confirmed_at: '2026-12-12T10:00:00.000Z',
  });

  assert.ok(queriedPaths.some((pathname) => pathname.includes('client_business_memberships')));
  assert.ok(queriedPaths.every((pathname) =>
    !pathname.includes('link_verified_client_workspace_orders')));
});

test('limits client work and support reads to published items and public replies', async () => {
  const queriedPaths: string[] = [];
  await withWorkspaceServer(async (pathname) => {
    queriedPaths.push(pathname);
    const url = new URL(pathname, 'https://supabase.example');
    const table = url.pathname.split('/').at(-1);
    if (table === 'client_business_memberships') {
      return jsonResponse([{
        business: { id: businessId, name: 'Test business', status: 'active' },
      }]);
    }
    if (table === 'client_work_items') {
      const filter = url.searchParams.get('publication_state');
      return jsonResponse(filter === 'eq.published'
        ? [{ id: 'published-item', title: 'Published', kind: 'task', status: 'planned', current_version: 0 }]
        : [
          { id: 'published-item', title: 'Published', kind: 'task', status: 'planned', current_version: 0 },
          { id: 'draft-item', title: 'Draft', kind: 'task', status: 'planned', current_version: 0 },
        ]);
    }
    if (table === 'client_projects') {
      const filter = url.searchParams.get('publication_state');
      return jsonResponse(filter === 'eq.published'
        ? [{
          id: 'published-project',
          title: 'Published project',
          description: 'Client-visible project.',
          status: 'in_progress',
          updated_at: '2026-01-01',
        }]
        : [
          { id: 'published-project', title: 'Published project', status: 'in_progress', updated_at: '2026-01-01' },
          { id: 'draft-project', title: 'Draft project', status: 'planned', updated_at: '2026-01-01' },
        ]);
    }
    if (table === 'client_support_threads') {
      return jsonResponse([{ id: 'thread', title: 'Support request', status: 'open', created_at: '2026-01-01', updated_at: '2026-01-01' }]);
    }
    if (table === 'client_support_replies') {
      const filter = url.searchParams.get('is_internal');
      return jsonResponse(filter === 'eq.false'
        ? [{ id: 'public-reply', thread_id: 'thread', author_user_id: userId, message: 'Visible reply', created_at: '2026-01-01' }]
        : [
          { id: 'public-reply', thread_id: 'thread', author_user_id: userId, message: 'Visible reply', created_at: '2026-01-01' },
          { id: 'internal-reply', thread_id: 'thread', author_user_id: 'staff', message: 'Private note', created_at: '2026-01-01' },
        ]);
    }
    return jsonResponse([]);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/${businessId}`, {
      headers: { Authorization: 'Bearer user-token' },
    });
    assert.equal(response.status, 200);
    const workspace = await response.json() as {
      items: Array<{ title: string }>;
      projects: Array<{ title: string }>;
      requests: Array<{ messages: Array<{ message: string }> }>;
    };
    assert.deepEqual(workspace.items.map((item) => item.title), ['Published']);
    assert.deepEqual(workspace.projects.map((project) => project.title), ['Published project']);
    assert.deepEqual(workspace.requests[0].messages.map((message) => message.message), ['Visible reply']);
    assert.ok(queriedPaths.some((pathname) => pathname.includes('publication_state=eq.published')));
    const projectQuery = queriedPaths.find((pathname) => pathname.includes('client_projects?'));
    assert.ok(projectQuery);
    const projectParams = new URL(projectQuery, 'https://supabase.example').searchParams;
    assert.equal(projectParams.get('business_id'), `eq.${businessId}`);
    assert.equal(projectParams.get('publication_state'), 'eq.published');
    assert.ok(queriedPaths.some((pathname) => pathname.includes('is_internal=eq.false')));
  });
});

test('returns only orders linked to the authenticated member business', async () => {
  const linkedOrderId = '00000000-0000-4000-8000-000000000016';
  const otherOrderId = '00000000-0000-4000-8000-000000000017';
  const queriedPaths: string[] = [];
  await withWorkspaceServer(async (pathname) => {
    queriedPaths.push(pathname);
    const url = new URL(pathname, 'https://supabase.example');
    const table = url.pathname.split('/').at(-1);
    if (table === 'client_business_memberships') {
      return jsonResponse([{
        business: { id: businessId, name: 'Test business', status: 'active' },
      }]);
    }
    if (table === 'client_workspace_orders') {
      return jsonResponse([{ service_order_id: linkedOrderId }]);
    }
    if (table === 'service_orders') {
      const orders = [{
        id: linkedOrderId,
        order_reference: 'NGO-AAAAAAAAAAAAAAAAAAAAAAAA',
        created_at: '2026-12-12T10:00:00.000Z',
        total_amount_paise: 125000,
        currency: 'INR',
        payment_status: 'paid',
        fulfillment_status: 'in_progress',
        line_items: [{ title: 'Local SEO', quantity: 1 }],
      }, {
        id: otherOrderId,
        order_reference: 'NGO-BBBBBBBBBBBBBBBBBBBBBBBB',
        created_at: '2026-12-11T10:00:00.000Z',
        total_amount_paise: 85000,
        currency: 'INR',
        payment_status: 'paid',
        fulfillment_status: 'completed',
        line_items: [{ title: 'Content Publishing', quantity: 1 }],
      }];
      const requestedIds = (url.searchParams.get('id') || '').replace(/^in\.\(|\)$/g, '').split(',');
      return jsonResponse(orders.filter((order) => requestedIds.includes(order.id)));
    }
    return jsonResponse([]);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/${businessId}`, {
      headers: { Authorization: 'Bearer user-token' },
    });
    assert.equal(response.status, 200);
    const workspace = await response.json() as { orders: Array<{ orderReference: string }> };
    assert.deepEqual(workspace.orders.map((order) => order.orderReference), ['NGO-AAAAAAAAAAAAAAAAAAAAAAAA']);
  });

  const membershipQuery = queriedPaths.find((pathname) => pathname.includes('client_business_memberships?'));
  assert.ok(membershipQuery);
  const membershipParams = new URL(membershipQuery, 'https://supabase.example').searchParams;
  assert.equal(membershipParams.get('user_id'), `eq.${userId}`);
  assert.equal(membershipParams.get('business_id'), `eq.${businessId}`);
  const linkedOrderQuery = queriedPaths.find((pathname) => pathname.includes('client_workspace_orders?'));
  assert.ok(linkedOrderQuery);
  assert.equal(
    new URL(linkedOrderQuery, 'https://supabase.example').searchParams.get('business_id'),
    `eq.${businessId}`,
  );
  const ordersQuery = queriedPaths.find((pathname) => pathname.includes('service_orders?'));
  assert.ok(ordersQuery);
  assert.equal(new URL(ordersQuery, 'https://supabase.example').searchParams.get('id'), `in.(${linkedOrderId})`);
});

test('does not expose administrator email when a work item has no public author name', async () => {
  const adminUserId = '00000000-0000-4000-8000-000000000003';
  const queriedPaths: string[] = [];
  await withWorkspaceServer(async (pathname) => {
    queriedPaths.push(pathname);
    const url = new URL(pathname, 'https://supabase.example');
    const table = url.pathname.split('/').at(-1);
    if (table === 'client_business_memberships') {
      return jsonResponse([{
        business: { id: businessId, name: 'Test business', status: 'active' },
      }]);
    }
    if (table === 'client_work_items') {
      return jsonResponse([{
        id: 'published-item',
        title: 'Published',
        kind: 'task',
        status: 'planned',
        current_version: 0,
        created_by: adminUserId,
        responsible_team_member: 'private@example.com',
        created_at: '2026-01-01',
        updated_at: '2026-01-01',
      }]);
    }
    if (table === 'admin_users') {
      return jsonResponse([{ id: adminUserId, username: '', email: 'private@example.com' }]);
    }
    return jsonResponse([]);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/${businessId}`, {
      headers: { Authorization: 'Bearer user-token' },
    });
    assert.equal(response.status, 200);
    const workspace = await response.json() as { items: Array<{ addedBy: string }> };
    assert.equal(workspace.items[0].addedBy, 'NearGrow team');
    assert.ok(!JSON.stringify(workspace).includes('private@example.com'));
    const adminUserQuery = queriedPaths.find((pathname) => pathname.includes('admin_users?'));
    assert.ok(adminUserQuery);
    assert.equal(new URL(adminUserQuery, 'https://supabase.example').searchParams.get('select'), 'id,username');
  });
});

test('scopes business enquiries to the verified account and selected business', async () => {
  const queriedPaths: string[] = [];
  await withWorkspaceServer(async (pathname) => {
    queriedPaths.push(pathname);
    const url = new URL(pathname, 'https://supabase.example');
    const table = url.pathname.split('/').at(-1);
    if (table === 'client_business_memberships') {
      return jsonResponse([{
        business: { id: businessId, name: 'Test business', status: 'active' },
      }]);
    }
    if (table === 'client_business_enquiries') {
      return jsonResponse([{
        id: '00000000-0000-4000-8000-000000000011',
        service_topic: 'Local SEO',
        message: 'Please share the next steps.',
        status: 'new',
        response_message: '',
        created_at: '2026-12-15T10:00:00.000Z',
        updated_at: '2026-12-15T10:00:00.000Z',
      }]);
    }
    return jsonResponse([]);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/${businessId}`, {
      headers: { Authorization: 'Bearer user-token' },
    });
    assert.equal(response.status, 200);
    const payload = await response.json() as { enquiries: Array<{ serviceTopic: string }> };
    assert.deepEqual(payload.enquiries.map((enquiry) => enquiry.serviceTopic), ['Local SEO']);
  });

  const enquiryQuery = queriedPaths.find((pathname) => pathname.includes('client_business_enquiries?'));
  assert.ok(enquiryQuery);
  const query = new URL(enquiryQuery, 'https://supabase.example');
  assert.equal(query.searchParams.get('business_id'), `eq.${businessId}`);
  assert.equal(query.searchParams.get('client_user_id'), `eq.${userId}`);
});

test('requires an authenticated account to read business enquiry history', async () => {
  let databaseCalled = false;
  await withWorkspaceServer(async () => {
    databaseCalled = true;
    return jsonResponse([]);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/${businessId}/enquiries`);
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), {
      message: 'Sign in to access your business workspace.',
    });
  });
  assert.equal(databaseCalled, false);
});

test('returns only enquiries for the verified user and selected active business', async () => {
  const queriedPaths: string[] = [];
  const enquiryId = '00000000-0000-4000-8000-000000000022';
  await withWorkspaceServer(async (pathname) => {
    queriedPaths.push(pathname);
    if (pathname.startsWith('rest/v1/client_business_memberships?')) {
      return jsonResponse([{ business: { id: businessId, name: 'Oak Studio', status: 'active' } }]);
    }
    if (pathname.startsWith('rest/v1/client_business_enquiries?')) {
      return jsonResponse([{
        id: enquiryId,
        service_topic: 'Local SEO',
        message: 'Please share next steps.',
        status: 'replied',
        response_message: 'We will follow up shortly.',
        created_at: '2026-12-12T10:00:00.000Z',
        updated_at: '2026-12-12T11:00:00.000Z',
      }]);
    }
    return jsonResponse([]);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/${businessId}/enquiries`, {
      headers: { Authorization: 'Bearer verified-user-token' },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      enquiries: [{
        id: enquiryId,
        serviceTopic: 'Local SEO',
        message: 'Please share next steps.',
        status: 'replied',
        responseMessage: 'We will follow up shortly.',
        createdAt: '2026-12-12T10:00:00.000Z',
        updatedAt: '2026-12-12T11:00:00.000Z',
      }],
    });
  });

  const membershipQuery = queriedPaths.find((pathname) => pathname.startsWith('rest/v1/client_business_memberships?'));
  assert.ok(membershipQuery);
  const membershipParams = new URL(membershipQuery, 'https://supabase.example').searchParams;
  assert.equal(membershipParams.get('user_id'), `eq.${userId}`);
  assert.equal(membershipParams.get('business_id'), `eq.${businessId}`);
  assert.equal(membershipParams.get('status'), 'eq.active');

  const enquiryQuery = queriedPaths.find((pathname) => pathname.startsWith('rest/v1/client_business_enquiries?'));
  assert.ok(enquiryQuery);
  const enquiryParams = new URL(enquiryQuery, 'https://supabase.example').searchParams;
  assert.equal(enquiryParams.get('business_id'), `eq.${businessId}`);
  assert.equal(enquiryParams.get('client_user_id'), `eq.${userId}`);
  assert.equal(enquiryParams.get('limit'), '100');
});

test('returns a successful empty history only when the enquiry query succeeds with no records', async () => {
  await withWorkspaceServer(async (pathname) => {
    if (pathname.startsWith('rest/v1/client_business_memberships?')) {
      return jsonResponse([{ business: { id: businessId, name: 'Oak Studio', status: 'active' } }]);
    }
    return jsonResponse([]);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/${businessId}/enquiries`, {
      headers: { Authorization: 'Bearer verified-user-token' },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { enquiries: [] });
  });
});

test('does not read enquiry history for a business without active membership', async () => {
  const queriedPaths: string[] = [];
  await withWorkspaceServer(async (pathname) => {
    queriedPaths.push(pathname);
    return jsonResponse([]);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/${businessId}/enquiries`, {
      headers: { Authorization: 'Bearer verified-user-token' },
    });
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), { message: 'You do not have access to this business.' });
  });
  assert.equal(queriedPaths.length, 1);
  assert.ok(queriedPaths[0].startsWith('rest/v1/client_business_memberships?'));
});

test('surfaces enquiry database failures instead of returning a false empty history', async () => {
  await withWorkspaceServer(async (pathname) => {
    if (pathname.startsWith('rest/v1/client_business_memberships?')) {
      return jsonResponse([{ business: { id: businessId, name: 'Oak Studio', status: 'active' } }]);
    }
    return jsonResponse({ message: 'Database unavailable' }, 500);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/${businessId}/enquiries`, {
      headers: { Authorization: 'Bearer verified-user-token' },
    });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      message: 'Your business enquiry history could not be loaded. Please retry.',
    });
  });
});

test('creates an idempotent business enquiry using only the verified account identity', async () => {
  const enquiryId = '00000000-0000-4000-8000-000000000012';
  let rpcRequest: { pathname: string; init?: RequestInit } | undefined;
  await withWorkspaceServer(async (pathname, init) => {
    if (pathname === 'rest/v1/rpc/client_workspace_create_business_enquiry') {
      rpcRequest = { pathname, init };
      return jsonResponse({ enquiryId, alreadyRecorded: false });
    }
    return jsonResponse([]);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/${businessId}/enquiries`, {
      method: 'POST',
      headers: { Authorization: 'Bearer user-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        serviceTopic: 'Local SEO',
        message: 'Please share the next steps.',
        idempotencyKey: '00000000-0000-4000-8000-000000000013',
      }),
    });
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { enquiryId, alreadyRecorded: false });
  });

  assert.equal(rpcRequest?.pathname, 'rest/v1/rpc/client_workspace_create_business_enquiry');
  assert.deepEqual(JSON.parse(String(rpcRequest?.init?.body)), {
    p_user_id: userId,
    p_business_id: businessId,
    p_idempotency_key: '00000000-0000-4000-8000-000000000013',
    p_service_topic: 'Local SEO',
    p_message: 'Please share the next steps.',
  });
});

test('reports incomplete workspace schema when the business enquiry RPC is missing', async () => {
  let rpcRequest: { pathname: string; init?: RequestInit } | undefined;
  await withWorkspaceServer(async (pathname, init) => {
    if (pathname === 'rest/v1/rpc/client_workspace_create_business_enquiry') {
      rpcRequest = { pathname, init };
      return jsonResponse({
        code: 'PGRST202',
        message: 'Could not find the function in the schema cache',
      }, 404);
    }
    return jsonResponse([]);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/${businessId}/enquiries`, {
      method: 'POST',
      headers: { Authorization: 'Bearer user-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        serviceTopic: 'Local SEO',
        message: 'Please share the next steps.',
        idempotencyKey: '00000000-0000-4000-8000-000000000018',
      }),
    });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      message: 'Client Workspace database setup is incomplete (PGRST202). Please contact support.',
    });
  });
  assert.equal(rpcRequest?.pathname, 'rest/v1/rpc/client_workspace_create_business_enquiry');
  assert.equal(JSON.parse(String(rpcRequest?.init?.body)).p_user_id, userId);
});

test('rejects a business enquiry when the selected business does not grant active membership', async () => {
  let rpcCalled = false;
  await withWorkspaceServer(async (pathname) => {
    if (pathname === 'rest/v1/rpc/client_workspace_create_business_enquiry') {
      rpcCalled = true;
      return jsonResponse({ code: '42501', message: 'Business membership is required.' }, 403);
    }
    return jsonResponse([]);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/${businessId}/enquiries`, {
      method: 'POST',
      headers: { Authorization: 'Bearer user-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        serviceTopic: 'Local SEO',
        message: 'Please share the next steps.',
        idempotencyKey: '00000000-0000-4000-8000-000000000014',
      }),
    });
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), { message: 'You do not have access to this business.' });
  });
  assert.equal(rpcCalled, true);
});

test('reports an incomplete Client Workspace schema instead of misdiagnosing a sign-in failure', async () => {
  await withWorkspaceServer(async () => jsonResponse({
    code: 'PGRST205',
    message: "Could not find the table 'public.client_businesses' in the schema cache",
  }, 404), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/businesses`, {
      headers: { Authorization: 'Bearer user-token' },
    });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      message: 'Client Workspace database setup is incomplete (PGRST205). Please contact support.',
    });
  });
});
