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
