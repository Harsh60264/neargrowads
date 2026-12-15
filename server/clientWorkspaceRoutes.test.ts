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

test('links paid orders only after the authenticated email is confirmed', async () => {
  const queriedPaths: string[] = [];
  await withWorkspaceServer(async (pathname) => {
    queriedPaths.push(pathname);
    if (pathname.startsWith('rest/v1/service_orders?')) return jsonResponse([{ id: '00000000-0000-4000-8000-000000000010' }]);
    if (pathname.includes('rpc/link_verified_client_workspace_orders')) return jsonResponse(0);
    return jsonResponse([]);
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/workspace/businesses`, {
      headers: { Authorization: 'Bearer user-token' },
    });
    assert.equal(response.status, 200);
  }, {
    id: userId,
    email: 'buyer@example.com',
    email_confirmed_at: '2026-12-12T10:00:00.000Z',
  });

  assert.ok(queriedPaths.some((pathname) =>
    pathname === 'rest/v1/rpc/link_verified_client_workspace_orders'));
  assert.ok(queriedPaths.some((pathname) => pathname.includes('client_business_memberships')));
});

test('does not link orders for an unconfirmed email', async () => {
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
    !pathname.includes('link_verified_client_workspace_orders')));
});

test('returns zero eligible orders without calling the RPC when no paid live order matches', async () => {
  const queriedPaths: string[] = [];
  await withWorkspaceServer(async (pathname) => {
    queriedPaths.push(pathname);
    if (pathname.startsWith('rest/v1/service_orders?')) return jsonResponse([]);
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
      requests: Array<{ messages: Array<{ message: string }> }>;
    };
    assert.deepEqual(workspace.items.map((item) => item.title), ['Published']);
    assert.deepEqual(workspace.requests[0].messages.map((message) => message.message), ['Visible reply']);
    assert.ok(queriedPaths.some((pathname) => pathname.includes('publication_state=eq.published')));
    assert.ok(queriedPaths.some((pathname) => pathname.includes('is_internal=eq.false')));
  });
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
