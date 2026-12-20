import assert from 'node:assert/strict';
import express from 'express';
import test from 'node:test';
import { redirectLegacyToolQuery } from './toolRedirects';

async function requestToolRoute(path: string): Promise<Response> {
  const app = express();
  app.get('/tools', redirectLegacyToolQuery, (_request, response) => {
    response.status(200).send('Tools directory');
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  try {
    return await fetch(`http://127.0.0.1:${address.port}${path}`, { redirect: 'manual' });
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

test('permanently redirects valid tool IDs to clean routes and preserves other query parameters', async () => {
  for (const [legacyId, expectedPath] of [
    ['reminders', '/tools/reminders?utm_source=bookmark&campaign=summer'],
    ['photo-studio', '/tools/photo-editor?utm_source=bookmark&campaign=summer'],
    ['photo-editor', '/tools/photo-editor?utm_source=bookmark&campaign=summer'],
  ]) {
    const response = await requestToolRoute(`/tools?tool=${legacyId}&utm_source=bookmark&campaign=summer`);
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('location'), expectedPath);
  }
});

test('returns 404 for invalid or ambiguous tool identifiers', async () => {
  for (const query of ['tool=unknown-tool', 'tool=', 'tool=reminders&tool=video-editor']) {
    const response = await requestToolRoute(`/tools?${query}`);
    assert.equal(response.status, 404);
  }
});

test('serves the directory when no legacy tool parameter is present', async () => {
  const response = await requestToolRoute('/tools?utm_source=bookmark');
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'Tools directory');
});
