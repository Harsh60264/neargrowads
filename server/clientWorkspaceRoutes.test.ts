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
): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use('/workspace', createClientWorkspaceRouter({
    authRequest: async () => jsonResponse({ id: userId }),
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
