import { randomUUID } from 'node:crypto';
import { Router, type Request, type Response } from 'express';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const kinds = new Set(['offer', 'job', 'event', 'service']);
const publicationStates = new Set(['draft', 'published', 'archived']);

type AdminAction = 'view' | 'create' | 'edit' | 'publish';
interface AdminActor { id: string; }

export interface NearbyListingsPublicDependencies {
  publicDatabaseRequest(pathname: string): Promise<globalThis.Response>;
}

export interface NearbyListingsAdminDependencies {
  databaseRequest(pathname: string, init?: RequestInit): Promise<globalThis.Response>;
  authorize(req: Request, res: Response, action: AdminAction): AdminActor | undefined;
  writeAudit(actorId: string, action: string, targetId: string, details: Record<string, unknown>): Promise<void>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function rows(value: unknown): Record<string, unknown>[] | undefined {
  return Array.isArray(value) && value.every(isRecord) ? value : undefined;
}

async function responseJson(response: globalThis.Response): Promise<unknown> {
  try { return await response.json() as unknown; } catch { return undefined; }
}

function jsonFailure(res: Response, status: number, message: string): void {
  res.status(status).json({ message });
}

function parseUuid(value: unknown): string | undefined {
  return typeof value === 'string' && uuidPattern.test(value) ? value : undefined;
}

function safeText(value: unknown, maximum: number, required = false): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  return text.length <= maximum && (!required || text.length > 0) ? text : undefined;
}

function safeImageUrl(value: unknown): string | null | undefined {
  if (value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function safeActionUrl(value: unknown): string | null | undefined {
  if (value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    return ['https:', 'http:', 'mailto:', 'tel:'].includes(url.protocol) &&
      !url.username && !url.password ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function listingPath(fields: Record<string, string>, select: string): string {
  return `rest/v1/nearby_listings?${new URLSearchParams({ select, ...fields }).toString()}`;
}

export function createNearbyListingsRouter(deps: NearbyListingsPublicDependencies): Router {
  const router = Router();
  const select = 'id,kind,title,description,category,area,image_url,starts_at,expires_at,contact_label,contact_url,publication_state,created_at,updated_at';

  router.get('/', async (req, res) => {
    const fields: Record<string, string> = {
      publication_state: 'eq.published',
      order: 'starts_at.asc.nullslast,created_at.desc',
      limit: '300',
      or: `(expires_at.is.null,expires_at.gt.${new Date().toISOString()})`,
    };
    const kind = typeof req.query.kind === 'string' ? req.query.kind : '';
    const area = typeof req.query.area === 'string' ? req.query.area.trim().slice(0, 120) : '';
    if (kind) {
      if (!kinds.has(kind)) { jsonFailure(res, 400, 'Choose a valid listing category.'); return; }
      fields.kind = `eq.${kind}`;
    }
    if (area) fields.area = `ilike.*${area.replace(/[%*,()]/g, '')}*`;
    try {
      const response = await deps.publicDatabaseRequest(listingPath(fields, select));
      const result = rows(await responseJson(response));
      if (!response.ok || !result) { jsonFailure(res, 503, 'Nearby listings are temporarily unavailable.'); return; }
      res.setHeader('Cache-Control', 'no-store');
      res.json({ listings: result });
    } catch (error) {
      console.error('[NearGrow Ads] Nearby listing read failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'Nearby listings are temporarily unavailable.');
    }
  });

  router.get('/:listingId', async (req, res) => {
    const listingId = parseUuid(req.params.listingId);
    if (!listingId) { jsonFailure(res, 400, 'The listing selection is invalid.'); return; }
    try {
      const response = await deps.publicDatabaseRequest(listingPath({
        id: `eq.${listingId}`,
        publication_state: 'eq.published',
        or: `(expires_at.is.null,expires_at.gt.${new Date().toISOString()})`,
        limit: '1',
      }, select));
      const result = rows(await responseJson(response));
      if (!response.ok || !result) { jsonFailure(res, 503, 'The listing could not be loaded.'); return; }
      if (!result[0]) { jsonFailure(res, 404, 'This listing is not available.'); return; }
      res.setHeader('Cache-Control', 'no-store');
      res.json({ listing: result[0] });
    } catch (error) {
      console.error('[NearGrow Ads] Nearby listing detail read failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The listing could not be loaded.');
    }
  });

  return router;
}

export function createNearbyListingsAdminRouter(deps: NearbyListingsAdminDependencies): Router {
  const router = Router();
  const select = 'id,kind,title,description,category,area,image_url,starts_at,expires_at,contact_label,contact_url,publication_state,created_at,updated_at,published_at,published_by,updated_by';

  async function audit(actor: AdminActor, action: string, id: string, details: Record<string, unknown>, res: Response): Promise<boolean> {
    try {
      await deps.writeAudit(actor.id, action, id, details);
      return true;
    } catch (error) {
      console.error('[NearGrow Ads] Nearby listing audit event could not be written.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The listing was saved, but its audit record could not be written. Contact support.');
      return false;
    }
  }

  function parseListing(body: unknown, partial: boolean): Record<string, unknown> | undefined {
    if (!isRecord(body)) return undefined;
    const value: Record<string, unknown> = {};
    const fields: Array<[string, string, number, boolean?]> = [
      ['title', 'title', 200, true],
      ['description', 'description', 6000, true],
      ['category', 'category', 120, true],
      ['area', 'area', 120, true],
      ['contactLabel', 'contact_label', 100],
    ];
    if (!partial && !kinds.has(String(body.kind))) return undefined;
    if (body.kind !== undefined) {
      if (!kinds.has(String(body.kind))) return undefined;
      value.kind = body.kind;
    }
    for (const [input, column, maximum, required] of fields) {
      if (body[input] === undefined && partial) continue;
      const text = safeText(body[input] ?? '', maximum, required === true);
      if (text === undefined) return undefined;
      value[column] = text;
    }
    for (const [input, column] of [['imageUrl', 'image_url'], ['contactUrl', 'contact_url']] as const) {
      if (body[input] === undefined) {
        if (partial) continue;
        value[column] = null;
        continue;
      }
      const url = input === 'imageUrl' ? safeImageUrl(body[input]) : safeActionUrl(body[input]);
      if (url === undefined) return undefined;
      value[column] = url;
    }
    for (const [input, column] of [['startsAt', 'starts_at'], ['expiresAt', 'expires_at']] as const) {
      if (body[input] === undefined) {
        if (partial) continue;
        value[column] = null;
        continue;
      }
      if (body[input] === null || body[input] === '') {
        value[column] = null;
        continue;
      }
      const date = new Date(String(body[input]));
      if (!Number.isFinite(date.getTime())) return undefined;
      value[column] = date.toISOString();
    }
    if (body.publicationState !== undefined) {
      if (!publicationStates.has(String(body.publicationState))) return undefined;
      value.publication_state = body.publicationState;
    } else if (!partial) {
      value.publication_state = 'draft';
    }
    const starts = value.starts_at === undefined ? undefined : value.starts_at === null ? null : new Date(String(value.starts_at));
    const expires = value.expires_at === undefined ? undefined : value.expires_at === null ? null : new Date(String(value.expires_at));
    if (starts instanceof Date && expires instanceof Date && expires <= starts) return undefined;
    return value;
  }

  async function save(req: Request, res: Response, id?: string): Promise<void> {
    const body = isRecord(req.body) ? req.body : undefined;
    const publicationState = body?.publicationState;
    const actor = deps.authorize(req, res, id ? 'edit' : 'create');
    if (!actor) return;
    if (publicationState === 'published' && !deps.authorize(req, res, 'publish')) return;
    const update = parseListing(req.body, Boolean(id));
    if (!update || Object.keys(update).length === 0) {
      jsonFailure(res, 400, 'Check the listing title, description, category, area, image, dates and contact action.');
      return;
    }
    const now = new Date().toISOString();
    update.updated_at = now;
    update.updated_by = actor.id;
    if (update.publication_state === 'published') {
      update.published_at = now;
      update.published_by = actor.id;
    } else if (update.publication_state !== undefined) {
      update.published_at = null;
      update.published_by = null;
    }
    const response = await deps.databaseRequest(listingPath(
      id ? { id: `eq.${id}` } : {},
      select,
    ), {
      method: id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify(id ? update : { ...update, id: randomUUID(), created_by: actor.id, created_at: now }),
    });
    const saved = rows(await responseJson(response));
    const listing = saved?.[0];
    if (!response.ok || !listing || typeof listing.id !== 'string') {
      jsonFailure(res, response.status === 404 ? 404 : 503, 'The listing could not be saved.');
      return;
    }
    const event = id
      ? update.publication_state === 'published' ? 'nearby_listing.published' :
        update.publication_state === 'draft' ? 'nearby_listing.unpublished' :
          update.publication_state === 'archived' ? 'nearby_listing.archived' : 'nearby_listing.updated'
      : update.publication_state === 'published' ? 'nearby_listing.published' : 'nearby_listing.created';
    if (!await audit(actor, event, listing.id, { kind: listing.kind, publicationState: listing.publication_state }, res)) return;
    res.status(id ? 200 : 201).json({ listing });
  }

  router.get('/', async (req, res) => {
    if (!deps.authorize(req, res, 'view')) return;
    try {
      const response = await deps.databaseRequest(listingPath({ order: 'updated_at.desc', limit: '500' }, select));
      const result = rows(await responseJson(response));
      if (!response.ok || !result) { jsonFailure(res, 503, 'Nearby listings could not be loaded.'); return; }
      res.json({ listings: result });
    } catch (error) {
      console.error('[NearGrow Ads] Admin nearby listing read failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'Nearby listings could not be loaded.');
    }
  });

  router.post('/', async (req, res) => {
    try { await save(req, res); }
    catch (error) {
      console.error('[NearGrow Ads] Admin nearby listing create failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The listing could not be created.');
    }
  });

  router.patch('/:listingId', async (req, res) => {
    const listingId = parseUuid(req.params.listingId);
    if (!listingId) { jsonFailure(res, 400, 'The listing selection is invalid.'); return; }
    try { await save(req, res, listingId); }
    catch (error) {
      console.error('[NearGrow Ads] Admin nearby listing update failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The listing could not be updated.');
    }
  });

  return router;
}
