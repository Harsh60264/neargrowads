import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import express from 'express';
import test from 'node:test';
import { createNearbyListingsAdminRouter, createNearbyListingsRouter } from './nearbyListingsRoutes.ts';

const listingId = '00000000-0000-4000-8000-000000000001';

async function withServer(app: express.Express, callback: (origin: string) => Promise<void>): Promise<void> {
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not start.');
  try {
    await callback(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test('public listing reads are constrained to published and unexpired database records', async () => {
  let pathname = '';
  const app = express();
  app.use('/api/nearby-listings', createNearbyListingsRouter({
    publicDatabaseRequest: async (requestPath) => {
      pathname = requestPath;
      return Response.json([]);
    },
  }));
  await withServer(app, async (origin) => {
    const response = await fetch(`${origin}/api/nearby-listings?kind=event&area=Central`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { listings: [] });
    const query = new URLSearchParams(pathname.split('?')[1]);
    assert.equal(query.get('publication_state'), 'eq.published');
    assert.equal(query.get('kind'), 'eq.event');
    assert.equal(query.get('area'), 'ilike.*Central*');
    assert.match(query.get('or') || '', /expires_at\.is\.null/);
    assert.match(query.get('or') || '', /expires_at\.gt\./);
  });
});

test('admin listing access is denied before any database read without permission', async () => {
  let databaseCalls = 0;
  const app = express();
  app.use('/api/admin/nearby-listings', createNearbyListingsAdminRouter({
    databaseRequest: async () => {
      databaseCalls += 1;
      return Response.json([]);
    },
    authorize: (_req, res) => {
      res.status(403).json({ message: 'Nearby listing access is not allowed.' });
      return undefined;
    },
    writeAudit: async () => undefined,
  }));
  await withServer(app, async (origin) => {
    const response = await fetch(`${origin}/api/admin/nearby-listings`);
    assert.equal(response.status, 403);
    assert.equal(databaseCalls, 0);
  });
});

test('admin creation validates inputs and requires the correct permission', async () => {
  const actions: string[] = [];
  const savedRecords: Record<string, unknown>[] = [];
  const app = express();
  app.use(express.json());
  app.use('/api/admin/nearby-listings', createNearbyListingsAdminRouter({
    databaseRequest: async (_pathname, init) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      savedRecords.push(body);
      return Response.json([{
        ...body,
        id: listingId,
        created_at: '2026-12-20T12:00:00.000Z',
        updated_at: '2026-12-20T12:00:00.000Z',
      }], { status: 201 });
    },
    authorize: (_req, _res, action) => {
      actions.push(action);
      return { id: '00000000-0000-4000-8000-000000000002' };
    },
    writeAudit: async () => undefined,
  }));

  await withServer(app, async (origin) => {
    const response = await fetch(`${origin}/api/admin/nearby-listings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'event',
        title: 'Local workshop',
        description: 'A real event description.',
        category: 'Workshop',
        area: 'Central',
        imageUrl: 'https://example.com/event.jpg',
        startsAt: '2026-12-21T09:00:00.000Z',
        expiresAt: '2026-12-22T09:00:00.000Z',
        contactLabel: 'Register',
        contactUrl: 'https://example.com/register',
        publicationState: 'draft',
      }),
    });
    assert.equal(response.status, 201);
    assert.deepEqual(actions, ['create']);
    assert.equal(savedRecords[0].kind, 'event');
    assert.equal(savedRecords[0].publication_state, 'draft');

    const invalid = await fetch(`${origin}/api/admin/nearby-listings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'job',
        title: 'Invalid listing',
        description: 'A listing with an unsafe image.',
        category: 'Work',
        area: 'Central',
        imageUrl: 'javascript:alert(1)',
      }),
    });
    assert.equal(invalid.status, 400);
    assert.equal(savedRecords.length, 1);
  });
});

test('publishing an existing listing requires edit and publish permission', async () => {
  const actions: string[] = [];
  const app = express();
  app.use(express.json());
  app.use('/api/admin/nearby-listings', createNearbyListingsAdminRouter({
    databaseRequest: async () => Response.json([{
      id: listingId,
      kind: 'offer',
      title: 'Offer',
      description: 'Description',
      category: 'Retail',
      area: 'Central',
      publication_state: 'published',
      created_at: '2026-12-20T12:00:00.000Z',
      updated_at: '2026-12-20T12:00:00.000Z',
    }]),
    authorize: (_req, _res, action) => {
      actions.push(action);
      return { id: '00000000-0000-4000-8000-000000000002' };
    },
    writeAudit: async () => undefined,
  }));
  await withServer(app, async (origin) => {
    const response = await fetch(`${origin}/api/admin/nearby-listings/${listingId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publicationState: 'published' }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(actions, ['edit', 'publish']);
  });
});

test('creating a published listing requires both create and publish permission', async () => {
  let databaseCalls = 0;
  const actions: string[] = [];
  let deniedAction: 'create' | 'publish' = 'create';
  const app = express();
  app.use(express.json());
  app.use('/api/admin/nearby-listings', createNearbyListingsAdminRouter({
    databaseRequest: async () => {
      databaseCalls += 1;
      return Response.json([{ id: listingId }], { status: 201 });
    },
    authorize: (_req, res, action) => {
      actions.push(action);
      if (action === deniedAction) {
        res.status(403).json({ message: `${action} access is not allowed.` });
        return undefined;
      }
      return { id: '00000000-0000-4000-8000-000000000002' };
    },
    writeAudit: async () => undefined,
  }));
  await withServer(app, async (origin) => {
    for (const action of ['create', 'publish'] as const) {
      deniedAction = action;
      actions.length = 0;
      const response = await fetch(`${origin}/api/admin/nearby-listings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'offer', title: 'Published offer', description: 'Public details',
          category: 'Retail', area: 'Central', publicationState: 'published',
        }),
      });
      assert.equal(response.status, 403);
      assert.deepEqual(actions, action === 'create' ? ['create'] : ['create', 'publish']);
    }
    assert.equal(databaseCalls, 0);
  });
});

test('all four nearby categories can be created as drafts', async () => {
  const kinds = ['offer', 'job', 'event', 'service'];
  const createdKinds: string[] = [];
  const app = express();
  app.use(express.json());
  app.use('/api/admin/nearby-listings', createNearbyListingsAdminRouter({
    databaseRequest: async (_pathname, init) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      createdKinds.push(String(body.kind));
      return Response.json([{ ...body, id: listingId }], { status: 201 });
    },
    authorize: () => ({ id: '00000000-0000-4000-8000-000000000002' }),
    writeAudit: async () => undefined,
  }));
  await withServer(app, async (origin) => {
    for (const kind of kinds) {
      const response = await fetch(`${origin}/api/admin/nearby-listings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind, title: `${kind} listing`, description: 'Published details are entered by an administrator.',
          category: 'Local', area: 'Central', publicationState: 'draft',
        }),
      });
      assert.equal(response.status, 201);
    }
    assert.deepEqual(createdKinds, kinds);
  });
});

test('create, edit, publish and unpublish flow updates the public list and detail', async () => {
  const permissions: string[] = [];
  const auditEvents: string[] = [];
  let record: Record<string, unknown> | undefined;
  const app = express();
  app.use(express.json());
  app.use('/api/admin/nearby-listings', createNearbyListingsAdminRouter({
    databaseRequest: async (_pathname, init) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      record = { ...record, ...body, id: listingId };
      return Response.json([record]);
    },
    authorize: (_req, _res, action) => {
      permissions.push(action);
      return { id: '00000000-0000-4000-8000-000000000002' };
    },
    writeAudit: async (_actorId, action) => { auditEvents.push(action); },
  }));
  app.use('/api/nearby-listings', createNearbyListingsRouter({
    publicDatabaseRequest: async (pathname) => {
      const query = new URLSearchParams(pathname.split('?')[1]);
      const visible = record?.publication_state === 'published' &&
        (!query.has('id') || query.get('id') === `eq.${listingId}`) &&
        (!query.has('kind') || query.get('kind') === `eq.${record.kind}`);
      return Response.json(visible && record ? [record] : []);
    },
  }));

  await withServer(app, async (origin) => {
    const createResponse = await fetch(`${origin}/api/admin/nearby-listings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'offer', title: 'Opening offer', description: 'Initial details',
        category: 'Food', area: 'Central', publicationState: 'draft',
      }),
    });
    assert.equal(createResponse.status, 201);
    assert.deepEqual(await (await fetch(`${origin}/api/nearby-listings?kind=offer`)).json(), { listings: [] });

    const editResponse = await fetch(`${origin}/api/admin/nearby-listings/${listingId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Updated opening offer', description: 'Current details' }),
    });
    assert.equal(editResponse.status, 200);

    const publishResponse = await fetch(`${origin}/api/admin/nearby-listings/${listingId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publicationState: 'published' }),
    });
    assert.equal(publishResponse.status, 200);
    const publicResponse = await fetch(`${origin}/api/nearby-listings?kind=offer`);
    const publicBody = await publicResponse.json() as { listings: Record<string, unknown>[] };
    assert.equal(publicBody.listings[0].title, 'Updated opening offer');
    const detailResponse = await fetch(`${origin}/api/nearby-listings/${listingId}`);
    const detailBody = await detailResponse.json() as { listing: Record<string, unknown> };
    assert.equal(detailBody.listing.description, 'Current details');

    const unpublishResponse = await fetch(`${origin}/api/admin/nearby-listings/${listingId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publicationState: 'draft' }),
    });
    assert.equal(unpublishResponse.status, 200);
    assert.deepEqual(await (await fetch(`${origin}/api/nearby-listings?kind=offer`)).json(), { listings: [] });
    assert.deepEqual(permissions, ['create', 'edit', 'edit', 'publish', 'edit']);
    assert.deepEqual(auditEvents, [
      'nearby_listing.created',
      'nearby_listing.updated',
      'nearby_listing.published',
      'nearby_listing.unpublished',
    ]);

    const archiveResponse = await fetch(`${origin}/api/admin/nearby-listings/${listingId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publicationState: 'archived' }),
    });
    assert.equal(archiveResponse.status, 200);
    assert.equal(permissions.at(-1), 'edit');
    assert.equal(auditEvents.at(-1), 'nearby_listing.archived');
  });
});
