import { randomUUID } from 'node:crypto';
import { Router, type Request, type Response } from 'express';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const allowedFileTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);
const maximumFileBytes = 10 * 1024 * 1024;

type AdminAction = 'view' | 'create' | 'edit' | 'publish';
interface AdminActor { id: string; }
interface AuthenticatedUser { id: string; email: string; emailConfirmed: boolean; }
interface PublishedService { slug: string; title: string; }
interface ActiveTeamMember { id: string; name: string; }

export interface ClientWorkspaceAdminRouteDependencies {
  databaseRequest(pathname: string, init?: RequestInit): Promise<globalThis.Response>;
  storageRequest(pathname: string, init?: RequestInit): Promise<globalThis.Response>;
  supabaseUrl: string;
  authorize(req: Request, res: Response, action: AdminAction): AdminActor | undefined;
  findAuthUserByEmail(email: string): Promise<AuthenticatedUser | undefined>;
  readPublishedServices(): Promise<PublishedService[]>;
  writeAudit(actorId: string, action: string, targetId?: string, details?: Record<string, unknown>): Promise<void>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function responseJson(response: globalThis.Response): Promise<unknown> {
  try { return await response.json() as unknown; } catch { return undefined; }
}

function rows(value: unknown): Record<string, unknown>[] | undefined {
  return Array.isArray(value) && value.every(isRecord) ? value : undefined;
}

class ClientWorkspaceDatabaseReadError extends Error {
  constructor(readonly status: number, readonly code?: string, readonly resource?: string) {
    super('Client workspace data could not be loaded.');
    this.name = 'ClientWorkspaceDatabaseReadError';
  }
}

function parseUuid(value: unknown): string | undefined {
  return typeof value === 'string' && uuidPattern.test(value) ? value : undefined;
}

function bodyRecord(req: Request): Record<string, unknown> | undefined {
  return isRecord(req.body) ? req.body : undefined;
}

function queryPath(table: string, fields: Record<string, string>, select: string): string {
  return `rest/v1/${table}?${new URLSearchParams({ select, ...fields }).toString()}`;
}

function filter(value: string): string {
  return `eq.${value}`;
}

function storagePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

function safeFileName(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const name = value.trim().replace(/[\\/\u0000-\u001f\u007f]/g, '_').slice(0, 240);
  return name || undefined;
}

function safeText(value: unknown, maximum: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  return text.length <= maximum ? text : undefined;
}

function safeUrl(value: unknown): string | null | undefined {
  if (value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}
function jsonFailure(res: Response, status: number, message: string): void {
  res.status(status).json({ message });
}

function signedUrl(supabaseUrl: string, rawUrl: unknown, expected: string, token?: unknown): string {
  if (typeof rawUrl !== 'string' || !rawUrl) throw new Error('Storage returned an invalid URL.');
  const base = new URL(supabaseUrl);
  const url = new URL(rawUrl.startsWith('http') ? rawUrl : `${base.origin}/storage/v1${rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`}`);
  if (typeof token === 'string' && token && !url.searchParams.has('token')) {
    url.searchParams.set('token', token);
  }
  if (url.origin !== base.origin || !url.pathname.endsWith(`/storage/v1/object/${expected}`) ||
    !url.searchParams.has('token')) {
    throw new Error('Storage returned an unexpected URL.');
  }
  return url.toString();
}

export function createClientWorkspaceAdminRouter(deps: ClientWorkspaceAdminRouteDependencies): Router {
  const router = Router();

  async function readRows(path: string): Promise<Record<string, unknown>[]> {
    const response = await deps.databaseRequest(path);
    const payload = await responseJson(response);
    const result = rows(payload);
    if (!response.ok || !result) {
      const code = isRecord(payload) && typeof payload.code === 'string' && /^[A-Z0-9_]{1,32}$/.test(payload.code)
        ? payload.code
        : undefined;
      const message = isRecord(payload) && typeof payload.message === 'string' ? payload.message : '';
      const missingResource = code === 'PGRST205'
        ? message.match(/(?:table|relation) ['"](?:public\.)?([a-z0-9_]+)['"] in the schema cache/i)?.[1]
          || path.match(/\/rest\/v1\/([a-z0-9_]+)/i)?.[1]
        : undefined;
      throw new ClientWorkspaceDatabaseReadError(response.status, code, missingResource);
    }
    return result;
  }

  async function assertBusiness(businessId: string): Promise<boolean> {
    const matches = await readRows(queryPath('client_businesses', { id: filter(businessId), limit: '1' }, 'id'));
    return matches.length > 0;
  }

  async function assignedService(businessId: string, serviceSlug: string): Promise<PublishedService | undefined> {
    const assigned = await readRows(queryPath('client_business_services', {
      business_id: filter(businessId),
      service_slug: filter(serviceSlug),
      limit: '1',
    }, 'service_slug,service_name,assignment_source'));
    if (!assigned.length) return undefined;
    if (assigned[0].assignment_source === 'purchase' &&
      typeof assigned[0].service_slug === 'string' &&
      typeof assigned[0].service_name === 'string') {
      return { slug: assigned[0].service_slug, title: assigned[0].service_name };
    }
    return (await deps.readPublishedServices()).find((service) => service.slug === serviceSlug);
  }

  async function activeTeamMember(userId: string): Promise<ActiveTeamMember | undefined> {
    const members = await readRows(queryPath('admin_users', {
      id: filter(userId),
      status: filter('active'),
      limit: '1',
    }, 'id,username'));
    const member = members[0];
    if (!member || typeof member.id !== 'string') return undefined;
    const name = typeof member.username === 'string' && member.username.trim()
      ? member.username.trim()
      : 'NearGrow team';
    return { id: member.id, name };
  }

  async function requireBusiness(
    req: Request,
    res: Response,
    action: AdminAction,
    businessId: string,
  ): Promise<AdminActor | undefined> {
    const actor = deps.authorize(req, res, action);
    if (!actor) return undefined;
    try {
      if (!await assertBusiness(businessId)) {
        jsonFailure(res, 404, 'The business was not found.');
        return undefined;
      }
    } catch (error) {
      console.error('[NearGrow Ads] Admin business access check failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      jsonFailure(res, 503, 'Business access could not be verified. Please retry.');
      return undefined;
    }
    return actor;
  }

  async function audit(actor: AdminActor, action: string, targetId: string | undefined, details: Record<string, unknown>, res: Response): Promise<boolean> {
    try {
      await deps.writeAudit(actor.id, action, targetId, details);
      return true;
    } catch (error) {
      console.error('[NearGrow Ads] Client workspace audit event could not be written.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      jsonFailure(res, 503, 'The change was saved, but its audit record could not be written. Contact support.');
      return false;
    }
  }

  router.get('/businesses', async (req, res) => {
    if (!deps.authorize(req, res, 'view')) return;
    try {
      const [businesses, memberships] = await Promise.all([
        readRows(queryPath('client_businesses', { order: 'updated_at.desc', limit: '500' }, 'id,name,status,logo_path,created_at,updated_at')),
        readRows(queryPath('client_business_memberships', { order: 'created_at.asc', limit: '2000' }, 'id,business_id,user_id,user_email,status,created_at')),
      ]);
      const membershipsByBusiness = new Map<string, Record<string, unknown>[]>();
      for (const membership of memberships) {
        const businessId = String(membership.business_id);
        const group = membershipsByBusiness.get(businessId) || [];
        group.push(membership);
        membershipsByBusiness.set(businessId, group);
      }
      res.json({
        businesses: businesses.map((business) => ({
          id: String(business.id),
          name: String(business.name),
          status: String(business.status),
          memberCount: membershipsByBusiness.get(String(business.id))?.filter((item) => item.status === 'active').length || 0,
          createdAt: String(business.created_at),
        })),
      });

    } catch (error) {
      const databaseError = error instanceof ClientWorkspaceDatabaseReadError ? error : undefined;
      console.error('[NearGrow Ads] Admin client workspace list failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
        databaseStatus: databaseError?.status,
        databaseCode: databaseError?.code,
        databaseResource: databaseError?.resource,
      });
      let message = 'Client businesses could not be loaded. Please retry.';
      if (databaseError?.code === 'PGRST205' && databaseError.resource) {
        message = `Client Workspace data is unavailable: public.${databaseError.resource} is missing from the database schema cache (PGRST205).`;
      }
      jsonFailure(res, 503, message);
    }
  });

  router.get('/orders', async (req, res) => {
    if (!deps.authorize(req, res, 'view')) return;
    try {
      const orders = await readRows(queryPath('service_orders', {
        order: 'created_at.desc',
        limit: '100',
      }, 'id,order_reference,created_at,total_amount_paise,currency,payment_status,fulfillment_status,line_items'));
      const orderIds = orders.flatMap((order) =>
        typeof order.id === 'string' && parseUuid(order.id) ? [order.id] : []);
      if (orderIds.length !== orders.length) {
        jsonFailure(res, 502, 'The service order list contains an invalid record.');
        return;
      }

      const [links, attempts] = orderIds.length
        ? await Promise.all([
          readRows(queryPath('client_workspace_orders', {
            service_order_id: `in.(${orderIds.join(',')})`,
          }, 'service_order_id,business_id')),
          readRows(queryPath('cashfree_payment_attempts', {
            service_order_id: `in.(${orderIds.join(',')})`,
            order: 'last_seen_at.desc',
            limit: '500',
          }, 'service_order_id,payment_status,last_seen_at')),
        ])
        : [[], []];
      const businessByOrder = new Map(links.flatMap((link) =>
        typeof link.service_order_id === 'string' && typeof link.business_id === 'string'
          ? [[link.service_order_id, link.business_id] as const]
          : []));
      const attemptByOrder = new Map<string, Record<string, unknown>>();
      for (const attempt of attempts) {
        if (typeof attempt.service_order_id === 'string' &&
          typeof attempt.payment_status === 'string' &&
          typeof attempt.last_seen_at === 'string' &&
          !attemptByOrder.has(attempt.service_order_id)) {
          attemptByOrder.set(attempt.service_order_id, attempt);
        }
      }

      const result = orders.map((order) => {
        const amountPaise = Number(order.total_amount_paise);
        const attempt = attemptByOrder.get(String(order.id));
        const lineItems = Array.isArray(order.line_items) ? order.line_items : [];
        return {
          id: String(order.id),
          orderReference: String(order.order_reference),
          createdAt: String(order.created_at),
          amountPaise,
          currency: String(order.currency),
          paymentStatus: String(order.payment_status),
          fulfillmentStatus: String(order.fulfillment_status),
          ...(businessByOrder.has(String(order.id))
            ? { businessId: businessByOrder.get(String(order.id)) }
            : {}),
          ...(typeof attempt?.payment_status === 'string'
            ? {
              paymentAttemptStatus: attempt.payment_status,
              paymentAttemptUpdatedAt: String(attempt.last_seen_at),
            }
            : {}),
          items: lineItems.flatMap((item) => isRecord(item) &&
            typeof item.title === 'string' &&
            typeof item.quantity === 'number' &&
            Number.isSafeInteger(item.quantity) &&
            item.quantity > 0
            ? [{ title: item.title, quantity: item.quantity }]
            : []),
        };
      });
      if (result.some((order) =>
        !order.orderReference || !order.createdAt || !Number.isSafeInteger(order.amountPaise) ||
        order.amountPaise < 1 || order.currency !== 'INR' ||
        !order.paymentStatus || !order.fulfillmentStatus)) {
        jsonFailure(res, 502, 'The service order list contains an incomplete record.');
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json({ orders: result });
    } catch (error) {
      console.error('[NearGrow Ads] Admin client workspace orders could not be loaded.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      jsonFailure(res, 503, 'Service orders could not be loaded. Please retry.');
    }
  });

  router.get('/team-members', async (req, res) => {
    if (!deps.authorize(req, res, 'view')) return;
    try {
      const members = await readRows(queryPath('admin_users', {
        status: filter('active'),
        order: 'username.asc',
        limit: '300',
      }, 'id,username'));
      res.json({
        teamMembers: members.flatMap((member) => {
          if (typeof member.id !== 'string') return [];
          const name = typeof member.username === 'string' && member.username.trim()
            ? member.username.trim()
            : 'NearGrow team';
          return [{ id: member.id, name }];
        }),
      });
    } catch (error) {
      console.error('[NearGrow Ads] Client workspace team list failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      jsonFailure(res, 503, 'Active team members could not be loaded.');
    }
  });

  router.post('/businesses', async (req, res) => {
    const actor = deps.authorize(req, res, 'create');
    if (!actor) return;
    const name = safeText(bodyRecord(req)?.name, 160);
    if (!name || name.length < 2) {
      jsonFailure(res, 400, 'Enter a business name between 2 and 160 characters.');
      return;
    }
    try {
      const response = await deps.databaseRequest('rest/v1/client_businesses?select=id,name,status,created_at', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({ name, created_by: actor.id }),
      });
      const saved = rows(await responseJson(response));
      const business = saved?.[0];
      if (!response.ok || !business || typeof business.id !== 'string') {
        jsonFailure(res, 503, 'The business could not be created.');
        return;
      }
      if (!await audit(actor, 'client_workspace.business.created', business.id, { name }, res)) return;
      res.status(201).json({ business });
    } catch (error) {
      console.error('[NearGrow Ads] Admin client business creation failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      jsonFailure(res, 503, 'The business could not be created. Please retry.');
    }
  });

  router.patch('/businesses/:businessId', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    if (!businessId) { jsonFailure(res, 400, 'The business selection is invalid.'); return; }
    const actor = await requireBusiness(req, res, 'edit', businessId);
    if (!actor) return;
    const body = bodyRecord(req);
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body?.name !== undefined) {
      const name = safeText(body.name, 160);
      if (!name || name.length < 2) { jsonFailure(res, 400, 'Enter a valid business name.'); return; }
      update.name = name;
    }
    if (body?.status !== undefined) {
      if (!['active', 'archived'].includes(String(body.status))) { jsonFailure(res, 400, 'Choose a valid business status.'); return; }
      update.status = body.status;
    }
    try {
    if (body?.logoFileId !== undefined) {
      const fileId = parseUuid(body.logoFileId);
      if (!fileId) { jsonFailure(res, 400, 'Choose a valid uploaded brand image.'); return; }
      const files = await readRows(queryPath('client_files', {
        id: filter(fileId),
        business_id: filter(businessId),
        category: filter('brand_asset'),
        upload_state: filter('complete'),
        limit: '1',
      }, 'storage_path'));
      if (!files[0] || typeof files[0].storage_path !== 'string') {
        jsonFailure(res, 400, 'Choose a completed brand image uploaded to this business.');
        return;
      }
      update.logo_path = files[0].storage_path;
    }
      const response = await deps.databaseRequest(queryPath('client_businesses', { id: filter(businessId) }, 'id,name,status,logo_path'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify(update),
      });
      const saved = rows(await responseJson(response));
      if (!response.ok || !saved?.[0]) { jsonFailure(res, 503, 'The business could not be updated.'); return; }
      if (!await audit(actor, 'client_workspace.business.updated', businessId, { fields: Object.keys(update).filter((key) => key !== 'updated_at') }, res)) return;
      res.json({ business: saved[0] });
    } catch (error) {
      console.error('[NearGrow Ads] Admin client business update failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The business could not be updated. Please retry.');
    }
  });

  router.get('/businesses/:businessId', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    if (!businessId) { jsonFailure(res, 400, 'The business selection is invalid.'); return; }
    const actor = await requireBusiness(req, res, 'view', businessId);
    if (!actor) return;
    try {
      const businessFilter = filter(businessId);
      const [
        business,
        memberships,
        services,
        projects,
        items,
        versions,
        approvals,
        decisions,
        files,
        enquiries,
        threads,
        replies,
      ] = await Promise.all([
        readRows(queryPath('client_businesses', { id: businessFilter, limit: '1' }, 'id,name,status,logo_path,owner_email,created_at,updated_at')),
        readRows(queryPath('client_business_memberships', { business_id: businessFilter, order: 'created_at.asc' }, 'id,user_id,user_email,status,created_at')),
        readRows(queryPath('client_business_services', { business_id: businessFilter, order: 'service_name.asc' }, 'id,service_slug,service_name,assignment_source,assigned_at,assigned_by')),
        readRows(queryPath('client_projects', { business_id: businessFilter, order: 'updated_at.desc' }, 'id,service_slug,title,description,responsible_team_member_id,responsible_team_member,status,publication_state,published_at,created_at,updated_at')),
        readRows(queryPath('client_work_items', { business_id: businessFilter, order: 'updated_at.desc' }, 'id,project_id,service_slug,service_name,kind,title,description,internal_notes,status,publication_state,current_version,platform,scheduled_at,due_at,published_url,responsible_team_member_id,responsible_team_member,published_at,created_by,created_at,updated_at,updated_by')),
        readRows(queryPath('client_work_item_versions', { business_id: businessFilter, order: 'created_at.desc' }, 'id,work_item_id,version_number,title,description,caption,scheduled_at,file_id,external_url,created_by,created_at')),
        readRows(queryPath('client_approval_requests', { business_id: businessFilter, order: 'requested_at.desc' }, 'id,work_item_id,version_id,version_number,status,requested_by,requested_at,decided_by,decided_at')),
        readRows(queryPath('client_approval_decisions', { business_id: businessFilter, order: 'decided_at.desc' }, 'id,approval_request_id,reviewer_user_id,decision,feedback,decided_at')),
        readRows(queryPath('client_files', { business_id: businessFilter, order: 'uploaded_at.desc' }, 'id,storage_path,name,category,content_type,size_bytes,publication_state,upload_state,uploaded_by,published_by,uploaded_at,published_at')),
        readRows(queryPath('client_business_enquiries', { business_id: businessFilter, order: 'created_at.desc', limit: '200' }, 'id,client_user_id,service_topic,message,status,response_message,responded_by,responded_at,created_at,updated_at')),
        readRows(queryPath('client_support_threads', { business_id: businessFilter, order: 'updated_at.desc' }, 'id,title,status,created_by,created_at,updated_at')),
        readRows(queryPath('client_support_replies', { business_id: businessFilter, order: 'created_at.asc' }, 'id,thread_id,author_user_id,message,is_internal,idempotency_key,created_at')),
      ]);
      res.json({
        business: business[0],
        memberships,
        services,
        projects,
        items,
        versions,
        approvals,
        decisions,
        files,
        enquiries,
        threads,
        replies,
      });
    } catch (error) {
      console.error('[NearGrow Ads] Admin client workspace detail failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      jsonFailure(res, 503, 'Business workspace records could not be loaded.');
    }
  });

  router.post('/businesses/:businessId/memberships', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    if (!businessId) { jsonFailure(res, 400, 'The business selection is invalid.'); return; }
    const actor = await requireBusiness(req, res, 'create', businessId);
    if (!actor) return;
    const email = safeText(bodyRecord(req)?.email, 254)?.toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      jsonFailure(res, 400, 'Enter the email address of an existing authenticated client account.');
      return;
    }
    try {
      const user = await deps.findAuthUserByEmail(email);
      if (!user || !user.emailConfirmed) {
        jsonFailure(res, 404, 'No confirmed NearGrow account was found for that email.');
        return;
      }
      const response = await deps.databaseRequest('rest/v1/client_business_memberships?on_conflict=business_id,user_id&select=id,business_id,user_id,user_email,status,created_at', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          business_id: businessId,
          user_id: user.id,
          user_email: user.email.toLowerCase(),
          status: 'active',
          created_by: actor.id,
        }),
      });
      const saved = rows(await responseJson(response));
      if (!response.ok || !saved?.[0]) { jsonFailure(res, 503, 'The business membership could not be saved.'); return; }
      if (!await audit(actor, 'client_workspace.membership.assigned', String(saved[0].id), { businessId, userId: user.id }, res)) return;
      res.status(201).json({ membership: saved[0] });
    } catch (error) {
      console.error('[NearGrow Ads] Admin business membership assignment failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      jsonFailure(res, 503, 'The business membership could not be saved. Please retry.');
    }
  });

  router.patch('/businesses/:businessId/memberships/:membershipId', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    const membershipId = parseUuid(req.params.membershipId);
    const status = bodyRecord(req)?.status;
    if (!businessId || !membershipId || !['active', 'suspended', 'revoked'].includes(String(status))) {
      jsonFailure(res, 400, 'Choose a valid membership status.');
      return;
    }
    const actor = await requireBusiness(req, res, 'edit', businessId);
    if (!actor) return;
    try {
      const response = await deps.databaseRequest(queryPath('client_business_memberships', {
        id: filter(membershipId), business_id: filter(businessId),
      }, 'id,status'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({ status }),
      });
      const saved = rows(await responseJson(response));
      if (!response.ok || !saved?.[0]) { jsonFailure(res, 404, 'The membership was not found.'); return; }
      if (!await audit(actor, 'client_workspace.membership.status_changed', membershipId, { businessId, status }, res)) return;
      res.json({ membership: saved[0] });
    } catch (error) {
      console.error('[NearGrow Ads] Admin membership status update failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The membership status could not be updated.');
    }
  });

  router.post('/businesses/:businessId/services', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    if (!businessId) { jsonFailure(res, 400, 'The business selection is invalid.'); return; }
    const actor = await requireBusiness(req, res, 'create', businessId);
    if (!actor) return;
    const serviceSlug = safeText(bodyRecord(req)?.serviceSlug, 120);
    if (!serviceSlug) { jsonFailure(res, 400, 'Choose a published website service.'); return; }
    try {
      const service = (await deps.readPublishedServices()).find((entry) => entry.slug === serviceSlug);
      if (!service) { jsonFailure(res, 400, 'Choose a published website service.'); return; }
      const response = await deps.databaseRequest('rest/v1/client_business_services?on_conflict=business_id,service_slug&select=id,business_id,service_slug,service_name,assigned_at', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({ business_id: businessId, service_slug: service.slug, service_name: service.title, assigned_by: actor.id }),
      });
      const saved = rows(await responseJson(response));
      if (!response.ok || !saved?.[0]) { jsonFailure(res, 503, 'The service assignment could not be saved.'); return; }
      if (!await audit(actor, 'client_workspace.service.assigned', String(saved[0].id), { businessId, serviceSlug }, res)) return;
      res.status(201).json({ service: saved[0] });
    } catch (error) {
      console.error('[NearGrow Ads] Admin service assignment failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The service assignment could not be saved.');
    }
  });

  router.delete('/businesses/:businessId/services/:serviceSlug', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    const serviceSlug = safeText(req.params.serviceSlug, 120);
    if (!businessId || !serviceSlug) { jsonFailure(res, 400, 'The service selection is invalid.'); return; }
    const actor = await requireBusiness(req, res, 'edit', businessId);
    if (!actor) return;
    try {
      const assigned = await readRows(queryPath('client_business_services', {
        business_id: filter(businessId), service_slug: filter(serviceSlug), limit: '1',
      }, 'id,assignment_source'));
      if (!assigned[0]) { jsonFailure(res, 404, 'The service assignment was not found.'); return; }
      if (assigned[0].assignment_source === 'purchase') {
        jsonFailure(res, 409, 'Purchased services remain linked to their service order.');
        return;
      }
      const response = await deps.databaseRequest(queryPath('client_business_services', {
        business_id: filter(businessId), service_slug: filter(serviceSlug),
      }, 'id'), { method: 'DELETE', headers: { Prefer: 'return=representation' } });
      const deleted = rows(await responseJson(response));
      if (!response.ok || !deleted?.length) { jsonFailure(res, 404, 'The service assignment was not found.'); return; }
      if (!await audit(actor, 'client_workspace.service.unassigned', String(deleted[0].id), { businessId, serviceSlug }, res)) return;
      res.json({ success: true });
    } catch (error) {
      console.error('[NearGrow Ads] Admin service unassignment failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The service assignment could not be removed.');
    }
  });

  router.post('/businesses/:businessId/projects', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    if (!businessId) { jsonFailure(res, 400, 'The business selection is invalid.'); return; }
    const actor = await requireBusiness(req, res, 'create', businessId);
    if (!actor) return;
    const body = bodyRecord(req);
    const title = safeText(body?.title, 200);
    const description = safeText(body?.description ?? '', 6000);
    const status = body?.status ?? 'planned';
    const publicationState = body?.publicationState ?? 'draft';
    const responsibleTeamMemberId = parseUuid(body?.responsibleTeamMemberId);
    if (!title || !description || !responsibleTeamMemberId || title.length < 1 ||
      !['planned', 'in_progress', 'completed', 'on_hold'].includes(String(status)) ||
      !['draft', 'published'].includes(String(publicationState))) {
      jsonFailure(res, 400, 'Check the project title, description and status.');
      return;
    }
    if (publicationState === 'published' && !deps.authorize(req, res, 'publish')) return;
    const serviceSlug = body?.serviceSlug === undefined || body.serviceSlug === '' ? null : safeText(body.serviceSlug, 120);
    if (body?.serviceSlug && !serviceSlug) { jsonFailure(res, 400, 'The assigned service is invalid.'); return; }
    try {
      if (serviceSlug && !await assignedService(businessId, serviceSlug)) {
        jsonFailure(res, 400, 'Assign a published service to this business before using it on a project.');
        return;
      }
      const teamMember = await activeTeamMember(responsibleTeamMemberId);
      if (!teamMember) { jsonFailure(res, 400, 'Choose an active team member.'); return; }
      const now = new Date().toISOString();
      const response = await deps.databaseRequest('rest/v1/client_projects?select=id,business_id,title,status,publication_state,created_at', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({
          business_id: businessId, service_slug: serviceSlug, title, description,
          responsible_team_member_id: teamMember.id, responsible_team_member: teamMember.name,
          status, publication_state: publicationState,
          published_at: publicationState === 'published' ? now : null,
          published_by: publicationState === 'published' ? actor.id : null,
          created_by: actor.id, updated_by: actor.id,
        }),
      });
      const saved = rows(await responseJson(response));
      if (!response.ok || !saved?.[0]) { jsonFailure(res, 503, 'The project could not be created.'); return; }
      if (!await audit(actor, publicationState === 'published' ? 'client_workspace.project.published' : 'client_workspace.project.created', String(saved[0].id), { businessId, publicationState }, res)) return;
      res.status(201).json({ project: saved[0] });
    } catch (error) {
      console.error('[NearGrow Ads] Admin client project creation failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The project could not be created. Please retry.');
    }
  });

  router.patch('/businesses/:businessId/projects/:projectId', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    const projectId = parseUuid(req.params.projectId);
    if (!businessId || !projectId) { jsonFailure(res, 400, 'The project selection is invalid.'); return; }
    const actor = await requireBusiness(req, res, 'edit', businessId);
    if (!actor) return;
    const body = bodyRecord(req);
    const update: Record<string, unknown> = { updated_at: new Date().toISOString(), updated_by: actor.id };
    if (body?.title !== undefined) {
      const value = safeText(body.title, 200);
      if (!value) { jsonFailure(res, 400, 'Enter a valid project title.'); return; }
      update.title = value;
    }
    if (body?.description !== undefined) {
      const value = safeText(body.description, 6000);
      if (value === undefined) { jsonFailure(res, 400, 'The project description is too long.'); return; }
      update.description = value;
    }
    try {
    if (body?.serviceSlug !== undefined) {
      const serviceSlug = body.serviceSlug === null || body.serviceSlug === '' ? null : safeText(body.serviceSlug, 120);
      if (body.serviceSlug && !serviceSlug) { jsonFailure(res, 400, 'The assigned service is invalid.'); return; }
      if (serviceSlug && !await assignedService(businessId, serviceSlug)) {
        jsonFailure(res, 400, 'Assign a published service to this business before using it on a project.');
        return;
      }
      update.service_slug = serviceSlug;
    }
    if (body?.responsibleTeamMemberId !== undefined) {
      const teamMemberId = parseUuid(body.responsibleTeamMemberId);
      if (!teamMemberId) { jsonFailure(res, 400, 'Choose an active team member.'); return; }
      const teamMember = await activeTeamMember(teamMemberId);
      if (!teamMember) { jsonFailure(res, 400, 'Choose an active team member.'); return; }
      update.responsible_team_member_id = teamMember.id;
      update.responsible_team_member = teamMember.name;
    }
    if (body?.status !== undefined) {
      if (!['planned', 'in_progress', 'completed', 'on_hold'].includes(String(body.status))) { jsonFailure(res, 400, 'Choose a valid project status.'); return; }
      update.status = body.status;
    }
    if (body?.publicationState !== undefined) {
      if (!['draft', 'published', 'archived'].includes(String(body.publicationState))) { jsonFailure(res, 400, 'Choose a valid publication state.'); return; }
      if (body.publicationState === 'published' && !deps.authorize(req, res, 'publish')) return;
      update.publication_state = body.publicationState;
      update.published_at = body.publicationState === 'published' ? new Date().toISOString() : null;
      update.published_by = body.publicationState === 'published' ? actor.id : null;
    }
      const response = await deps.databaseRequest(queryPath('client_projects', {
        id: filter(projectId), business_id: filter(businessId),
      }, 'id,title,status,publication_state,updated_at'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify(update),
      });
      const saved = rows(await responseJson(response));
      if (!response.ok || !saved?.[0]) { jsonFailure(res, 404, 'The project was not found.'); return; }
      if (!await audit(actor, 'client_workspace.project.updated', projectId, { businessId, fields: Object.keys(update) }, res)) return;
      res.json({ project: saved[0] });
    } catch (error) {
      console.error('[NearGrow Ads] Admin client project update failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The project could not be updated.');
    }
  });

  router.post('/businesses/:businessId/items', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    if (!businessId) { jsonFailure(res, 400, 'The business selection is invalid.'); return; }
    const actor = await requireBusiness(req, res, 'create', businessId);
    if (!actor) return;
    const body = bodyRecord(req);
    const title = safeText(body?.title, 200);
    const description = safeText(body?.description ?? '', 6000);
    const internalNotes = safeText(body?.internalNotes ?? '', 6000);
    const kind = body?.kind ?? 'task';
    const status = body?.status ?? 'planned';
    const publicationState = body?.publicationState ?? 'draft';
    if (!title || !description || internalNotes === undefined ||
      !['task', 'creative', 'milestone', 'report', 'deliverable'].includes(String(kind)) ||
      !['planned', 'in_progress', 'awaiting_client_approval', 'completed', 'on_hold'].includes(String(status)) ||
      !['draft', 'published', 'archived'].includes(String(publicationState)) ||
      (status === 'awaiting_client_approval' && (kind !== 'creative' || body?.requestApproval !== true)) ||
      (body?.requestApproval === true && (kind !== 'creative' || publicationState !== 'published'))) {
      jsonFailure(res, 400, 'Check the work item title, description, type and status.');
      return;
    }
    if (publicationState === 'published' && !deps.authorize(req, res, 'publish')) return;
    const serviceSlug = body?.serviceSlug === undefined || body.serviceSlug === '' ? null : safeText(body.serviceSlug, 120);
    const projectId = body?.projectId === undefined || body.projectId === '' ? null : parseUuid(body.projectId);
    const platform = safeText(body?.platform ?? '', 120);
    const responsibleTeamMemberId = parseUuid(body?.responsibleTeamMemberId);
    const publishedUrl = body?.publishedUrl === undefined ? null : safeUrl(body.publishedUrl);
    const attachmentFileIds = Array.isArray(body?.attachmentFileIds)
      ? body.attachmentFileIds.flatMap((value) => typeof value === 'string' && parseUuid(value) ? [value] : [])
      : [];
    if (Array.isArray(body?.attachmentFileIds) &&
      body.attachmentFileIds.length !== attachmentFileIds.length) {
      jsonFailure(res, 400, 'One or more attachment selections are invalid.');
      return;
    }
    const versionBody = isRecord(body?.version) ? body.version : undefined;
    const versionTitle = versionBody ? safeText(versionBody.title ?? title, 200) : undefined;
    const versionDescription = versionBody ? safeText(versionBody.description ?? description, 6000) : undefined;
    const versionCaption = versionBody ? safeText(versionBody.caption ?? '', 2000) : undefined;
    const versionFileId = versionBody?.fileId ? parseUuid(versionBody.fileId) : null;
    const versionExternalUrl = versionBody ? safeUrl(versionBody.externalUrl ?? null) : null;
    if ((body?.serviceSlug && !serviceSlug) || (body?.projectId && !projectId) ||
      platform === undefined || !responsibleTeamMemberId || publishedUrl === undefined ||
      (kind === 'creative' && (!versionBody || !versionTitle || versionDescription === undefined ||
        versionCaption === undefined || (versionBody.fileId && !versionFileId) || versionExternalUrl === undefined ||
        (body?.requestApproval === true && !versionFileId && !versionExternalUrl)))) {
      jsonFailure(res, 400, 'One or more work item fields are invalid.');
      return;
    }
    try {
      const service = serviceSlug ? await assignedService(businessId, serviceSlug) : undefined;
      if (!serviceSlug) {
        const assignedServices = await readRows(queryPath('client_business_services', {
          business_id: filter(businessId),
          limit: '1',
        }, 'id'));
        if (assignedServices.length) {
          jsonFailure(res, 400, 'Choose an assigned service before saving this work update.');
          return;
        }
      }
      if (serviceSlug && !service) { jsonFailure(res, 400, 'Assign a published service to this business before using it on work.'); return; }
      const teamMember = await activeTeamMember(responsibleTeamMemberId);
      if (!teamMember) { jsonFailure(res, 400, 'Choose an active team member.'); return; }
      if (projectId && !(await readRows(queryPath('client_projects', {
        id: filter(projectId), business_id: filter(businessId), limit: '1',
      }, 'id'))).length) {
        jsonFailure(res, 400, 'Choose a project from this business.');
        return;
      }
      if (attachmentFileIds.length) {
        const attachedFiles = await readRows(queryPath('client_files', {
          business_id: filter(businessId),
          id: `in.(${attachmentFileIds.join(',')})`,
        }, 'id,upload_state'));
        if (attachedFiles.length !== attachmentFileIds.length ||
          attachedFiles.some((file) => file.upload_state !== 'complete')) {
          jsonFailure(res, 400, 'Choose completed files uploaded to this business.');
          return;
        }
      }
      const schedule = body?.scheduledAt ? new Date(String(body.scheduledAt)) : undefined;
      const due = body?.dueAt ? new Date(String(body.dueAt)) : undefined;
      if ((schedule && !Number.isFinite(schedule.getTime())) || (due && !Number.isFinite(due.getTime()))) {
        jsonFailure(res, 400, 'The scheduled and due dates must be valid.');
        return;
      }
      const now = new Date().toISOString();
      const response = await deps.databaseRequest('rest/v1/client_work_items?select=id,business_id,title,kind,status,publication_state,current_version', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({
          business_id: businessId, project_id: projectId, service_slug: serviceSlug,
          service_name: service?.title || 'General business work', kind, title, description, internal_notes: internalNotes,
          status: body?.requestApproval === true ? 'in_progress' : status,
          publication_state: publicationState, current_version: 0, platform,
          scheduled_at: schedule?.toISOString() || null, due_at: due?.toISOString() || null,
          published_url: publishedUrl, responsible_team_member_id: teamMember.id,
          responsible_team_member: teamMember.name,
          published_at: publicationState === 'published' ? now : null,
          published_by: publicationState === 'published' ? actor.id : null,
          created_by: actor.id, updated_by: actor.id, updated_at: now,
        }),
      });
      const saved = rows(await responseJson(response));
      const item = saved?.[0];
      if (!response.ok || !item || typeof item.id !== 'string') { jsonFailure(res, 503, 'The work item could not be created.'); return; }
      if (publicationState === 'published' && attachmentFileIds.length) {
        const publishFiles = await deps.databaseRequest(queryPath('client_files', {
          business_id: filter(businessId),
          id: `in.(${attachmentFileIds.join(',')})`,
        }, 'id'), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
          body: JSON.stringify({
            publication_state: 'published',
            published_at: now,
            published_by: actor.id,
          }),
        });
        if (!publishFiles.ok) {
          jsonFailure(res, 503, 'The work update was saved, but its attachments could not be published.');
          return;
        }
      }
      if (kind === 'creative' && versionBody) {
        const initialVersion = await deps.databaseRequest('rest/v1/rpc/client_workspace_create_item_version', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            p_business_id: businessId, p_work_item_id: item.id, p_actor_id: actor.id,
            p_expected_version: 0, p_title: versionTitle,
            p_description: versionDescription,
            p_caption: versionCaption,
            p_scheduled_at: schedule?.toISOString() || null,
            p_file_id: versionFileId,
            p_external_url: versionExternalUrl,
            p_request_approval: body?.requestApproval === true,
          }),
        });
        if (!initialVersion.ok) {
          await deps.databaseRequest(queryPath('client_work_items', {
            id: filter(String(item.id)),
            business_id: filter(businessId),
            current_version: filter('0'),
          }, 'id'), { method: 'DELETE' });
          jsonFailure(res, 503, 'The work item could not be created because its first version was not saved.');
          return;
        }
      }
      const event = publicationState === 'published' ? 'client_workspace.work_item.published' : 'client_workspace.work_item.created';
      if (!await audit(actor, event, String(item.id), { businessId, kind, publicationState }, res)) return;
      res.status(201).json({ item });
    } catch (error) {
      console.error('[NearGrow Ads] Admin client work item creation failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The work item could not be created. Please retry.');
    }
  });

  router.patch('/businesses/:businessId/items/:itemId', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    const itemId = parseUuid(req.params.itemId);
    if (!businessId || !itemId) { jsonFailure(res, 400, 'The work item selection is invalid.'); return; }
    const actor = await requireBusiness(req, res, 'edit', businessId);
    if (!actor) return;
    const body = bodyRecord(req);
    const attachmentFileIds = Array.isArray(body?.attachmentFileIds)
      ? body.attachmentFileIds.flatMap((value): string[] => typeof value === 'string' && parseUuid(value) ? [value] : [])
      : [];
    if (Array.isArray(body?.attachmentFileIds) &&
      body.attachmentFileIds.length !== attachmentFileIds.length) {
      jsonFailure(res, 400, 'One or more attachment selections are invalid.');
      return;
    }
    const update: Record<string, unknown> = { updated_by: actor.id, updated_at: new Date().toISOString() };
    const fields: Array<[string, string, number]> = [
      ['title', 'title', 200], ['description', 'description', 6000],
      ['internalNotes', 'internal_notes', 6000], ['serviceName', 'service_name', 160],
      ['platform', 'platform', 120],
    ];
    for (const [input, column, maximum] of fields) {
      if (body?.[input] !== undefined) {
        const value = safeText(body[input], maximum);
        if (value === undefined || (input === 'title' && !value)) { jsonFailure(res, 400, `The ${input} value is invalid.`); return; }
        update[column] = value;
      }
    }
    try {
      if (attachmentFileIds.length) {
        const attachedFiles = await readRows(queryPath('client_files', {
          business_id: filter(businessId),
          id: `in.(${attachmentFileIds.join(',')})`,
        }, 'id,upload_state'));
        if (attachedFiles.length !== attachmentFileIds.length ||
          attachedFiles.some((file) => file.upload_state !== 'complete')) {
          jsonFailure(res, 400, 'Choose completed files uploaded to this business.');
          return;
        }
      }
      if (body?.serviceSlug !== undefined) {
        const serviceSlug = body.serviceSlug === null || body.serviceSlug === '' ? null : safeText(body.serviceSlug, 120);
        if (body.serviceSlug && !serviceSlug) { jsonFailure(res, 400, 'The assigned service is invalid.'); return; }
        if (serviceSlug) {
          const service = await assignedService(businessId, serviceSlug);
          if (!service) { jsonFailure(res, 400, 'Assign a published service to this business before using it on work.'); return; }
          update.service_slug = serviceSlug;
          update.service_name = service.title;
        } else {
          const assignedServices = await readRows(queryPath('client_business_services', {
            business_id: filter(businessId),
            limit: '1',
          }, 'id'));
          if (assignedServices.length) {
            jsonFailure(res, 400, 'Choose an assigned service before updating this work item.');
            return;
          }
          update.service_slug = null;
          update.service_name = 'General business work';
        }
      }
      if (body?.responsibleTeamMemberId !== undefined) {
        const teamMemberId = parseUuid(body.responsibleTeamMemberId);
        if (!teamMemberId) { jsonFailure(res, 400, 'Choose an active team member.'); return; }
        const teamMember = await activeTeamMember(teamMemberId);
        if (!teamMember) { jsonFailure(res, 400, 'Choose an active team member.'); return; }
        update.responsible_team_member_id = teamMember.id;
        update.responsible_team_member = teamMember.name;
      }
      if (body?.projectId !== undefined) {
        const projectId = body.projectId === null || body.projectId === '' ? null : parseUuid(body.projectId);
        if (body.projectId && !projectId) { jsonFailure(res, 400, 'The assigned project is invalid.'); return; }
        if (projectId && !(await readRows(queryPath('client_projects', {
          id: filter(projectId), business_id: filter(businessId), limit: '1',
        }, 'id'))).length) {
          jsonFailure(res, 400, 'Choose a project from this business.');
          return;
        }
        update.project_id = projectId;
      }
      for (const [input, column] of [['scheduledAt', 'scheduled_at'], ['dueAt', 'due_at']] as const) {
        if (body?.[input] === undefined) continue;
        if (body[input] === null || body[input] === '') {
          update[column] = null;
          continue;
        }
        const date = new Date(String(body[input]));
        if (!Number.isFinite(date.getTime())) { jsonFailure(res, 400, `The ${input} value is invalid.`); return; }
        update[column] = date.toISOString();
      }
    if (body?.status !== undefined) {
      if (!['planned', 'in_progress', 'awaiting_client_approval', 'completed', 'on_hold'].includes(String(body.status))) {
        jsonFailure(res, 400, 'Choose a valid work status.'); return;
      }
      update.status = body.status;
    }
    if (body?.publicationState !== undefined) {
      if (!['draft', 'published', 'archived'].includes(String(body.publicationState))) { jsonFailure(res, 400, 'Choose a valid publication state.'); return; }
      if (body.publicationState === 'published' && !deps.authorize(req, res, 'publish')) return;
      update.publication_state = body.publicationState;
      update.published_at = body.publicationState === 'published' ? new Date().toISOString() : null;
      update.published_by = body.publicationState === 'published' ? actor.id : null;
    }
    if (body?.publishedUrl !== undefined) {
      const url = safeUrl(body.publishedUrl);
      if (url === undefined) { jsonFailure(res, 400, 'Use a valid HTTPS published link.'); return; }
      update.published_url = url;
    }
      const response = await deps.databaseRequest(queryPath('client_work_items', {
        id: filter(itemId), business_id: filter(businessId),
      }, 'id,title,status,publication_state,updated_at'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify(update),
      });
      const saved = rows(await responseJson(response));
      if (!response.ok || !saved?.[0]) { jsonFailure(res, 404, 'The work item was not found.'); return; }
      if (body?.publicationState === 'published' && attachmentFileIds.length) {
        const publishFiles = await deps.databaseRequest(queryPath('client_files', {
          business_id: filter(businessId),
          id: `in.(${attachmentFileIds.join(',')})`,
        }, 'id'), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
          body: JSON.stringify({
            publication_state: 'published',
            published_at: new Date().toISOString(),
            published_by: actor.id,
          }),
        });
        if (!publishFiles.ok) {
          jsonFailure(res, 503, 'The work update was saved, but its attachments could not be published.');
          return;
        }
      }
      if (!await audit(actor, 'client_workspace.work_item.updated', itemId, { businessId, fields: Object.keys(update) }, res)) return;
      res.json({ item: saved[0] });
    } catch (error) {
      console.error('[NearGrow Ads] Admin client work item update failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The work item could not be updated.');
    }
  });

  router.post('/businesses/:businessId/items/:itemId/versions', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    const itemId = parseUuid(req.params.itemId);
    if (!businessId || !itemId) { jsonFailure(res, 400, 'The work item selection is invalid.'); return; }
    const actor = await requireBusiness(req, res, 'edit', businessId);
    if (!actor) return;
    const body = bodyRecord(req);
    const expectedVersion = body?.expectedVersion;
    const title = safeText(body?.title, 200);
    const description = safeText(body?.description ?? '', 6000);
    const caption = safeText(body?.caption ?? '', 2000);
    const fileId = body?.fileId ? parseUuid(body.fileId) : null;
    const externalUrl = safeUrl(body?.externalUrl);
    if (!Number.isSafeInteger(expectedVersion) || Number(expectedVersion) < 0 ||
      !title || !description || caption === undefined || (body?.fileId && !fileId) || externalUrl === undefined) {
      jsonFailure(res, 400, 'Check the deliverable version details.');
      return;
    }
    const requestApproval = body?.requestApproval === true;
    if (requestApproval && !deps.authorize(req, res, 'publish')) return;
    if (requestApproval && !fileId && !externalUrl) {
      jsonFailure(res, 400, 'Attach a completed file or HTTPS preview link before requesting approval.');
      return;
    }
    const scheduledAt = body?.scheduledAt ? new Date(String(body.scheduledAt)) : undefined;
    if (scheduledAt && !Number.isFinite(scheduledAt.getTime())) { jsonFailure(res, 400, 'The scheduled date is invalid.'); return; }
    try {
      const result = await deps.databaseRequest('rest/v1/rpc/client_workspace_create_item_version', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          p_business_id: businessId, p_work_item_id: itemId, p_actor_id: actor.id,
          p_expected_version: expectedVersion, p_title: title, p_description: description,
          p_caption: caption, p_scheduled_at: scheduledAt?.toISOString() || null,
          p_file_id: fileId, p_external_url: externalUrl, p_request_approval: requestApproval,
        }),
      });
      const value = await responseJson(result);
      if (!result.ok || !isRecord(value) || typeof value.version !== 'number') {
        const code = isRecord(value) && typeof value.code === 'string' ? value.code : '';
        jsonFailure(res, code === '40001' ? 409 : code === '22023' ? 400 : 503,
          code === '40001' ? 'The work item changed. Refresh and retry.' : 'The deliverable version could not be saved.');
        return;
      }
      if (!await audit(actor, requestApproval ? 'client_workspace.approval.requested' : 'client_workspace.version.created', itemId, {
        businessId, version: value.version, requestApproval,
      }, res)) return;
      res.status(201).json({ version: value.version, approvalRequestId: value.approvalRequestId });
    } catch (error) {
      console.error('[NearGrow Ads] Admin deliverable version creation failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The deliverable version could not be saved.');
    }
  });

  router.post('/businesses/:businessId/files/upload-url', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    if (!businessId) { jsonFailure(res, 400, 'The business selection is invalid.'); return; }
    const actor = await requireBusiness(req, res, 'create', businessId);
    if (!actor) return;
    const body = bodyRecord(req);
    const name = safeFileName(body?.name);
    const contentType = typeof body?.contentType === 'string' ? body.contentType.toLowerCase() : '';
    const size = body?.sizeBytes;
    const category = body?.category;
    if (!name || !allowedFileTypes.has(contentType) || !Number.isSafeInteger(size) ||
      Number(size) < 1 || Number(size) > maximumFileBytes ||
      !['brand_asset', 'report', 'deliverable', 'attachment', 'other'].includes(String(category))) {
      jsonFailure(res, 400, 'Choose a supported file smaller than 10 MB.');
      return;
    }
    try {
      const fileId = randomUUID();
      const objectPath = `${businessId}/${actor.id}/${fileId}`;
      const signedResponse = await deps.storageRequest(
        `storage/v1/object/upload/sign/client-workspace-files/${storagePath(objectPath)}`,
        { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-upsert': 'false' }, body: '{}' },
      );
      const signed = await responseJson(signedResponse);
      if (!signedResponse.ok || !isRecord(signed)) {
        const storageError = isRecord(signed)
          ? (typeof signed.error === 'string' ? signed.error : typeof signed.message === 'string' ? signed.message : '')
          : '';
        console.error('[NearGrow Ads] Private workspace upload preparation failed.', {
          storageStatus: signedResponse.status,
          storageError,
        });
        jsonFailure(res, 503, 'A protected upload could not be prepared.');
        return;
      }
      const rawUploadUrl = typeof signed.signedURL === 'string'
        ? signed.signedURL
        : typeof signed.signedUrl === 'string'
          ? signed.signedUrl
          : typeof signed.url === 'string'
            ? signed.url
            : undefined;
      const uploadToken = typeof signed.token === 'string' ? signed.token : undefined;
      const uploadUrl = signedUrl(
        deps.supabaseUrl,
        rawUploadUrl,
        `upload/sign/client-workspace-files/${storagePath(objectPath)}`,
        uploadToken,
      );
      const saved = await deps.databaseRequest('rest/v1/client_files?select=id', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({
          id: fileId, business_id: businessId, storage_path: objectPath, name, category,
          content_type: contentType, size_bytes: size, publication_state: 'draft',
          upload_state: 'pending', uploaded_by: actor.id,
        }),
      });
      const inserted = rows(await responseJson(saved));
      if (!saved.ok || !inserted?.some((row) => row.id === fileId)) { jsonFailure(res, 503, 'The file record could not be prepared.'); return; }
      res.status(201).json({ fileId, uploadUrl });
    } catch (error) {
      console.error('[NearGrow Ads] Admin client file upload preparation failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The file upload could not be prepared.');
    }
  });

  router.delete('/businesses/:businessId/files/:fileId', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    const fileId = parseUuid(req.params.fileId);
    if (!businessId || !fileId) { jsonFailure(res, 400, 'The file selection is invalid.'); return; }
    const actor = await requireBusiness(req, res, 'edit', businessId);
    if (!actor) return;
    try {
      const files = await readRows(queryPath('client_files', {
        id: filter(fileId), business_id: filter(businessId), limit: '1',
      }, 'id,storage_path'));
      const file = files[0];
      if (!file || typeof file.storage_path !== 'string') { jsonFailure(res, 404, 'The file was not found.'); return; }
      const [versions, businesses] = await Promise.all([
        readRows(queryPath('client_work_item_versions', {
          business_id: filter(businessId),
          file_id: filter(fileId),
          limit: '1',
        }, 'id')),
        readRows(queryPath('client_businesses', {
          id: filter(businessId),
          limit: '1',
        }, 'logo_path')),
      ]);
      if (versions.length > 0) {
        jsonFailure(res, 409, 'This file is attached to a deliverable version. Replace that version before removing the file.');
        return;
      }
      if (businesses[0]?.logo_path === file.storage_path) {
        jsonFailure(res, 409, 'This file is the business logo. Choose a different logo before removing the file.');
        return;
      }
      const removed = await deps.storageRequest(
        'storage/v1/object/client-workspace-files',
        {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prefixes: [file.storage_path] }),
        },
      );
      if (!removed.ok && removed.status !== 404) {
        jsonFailure(res, 503, 'The protected file could not be removed.');
        return;
      }
      const deleted = await deps.databaseRequest(queryPath('client_files', {
        id: filter(fileId), business_id: filter(businessId),
      }, 'id'), { method: 'DELETE', headers: { Prefer: 'return=representation' } });
      const deletedRows = rows(await responseJson(deleted));
      if (!deleted.ok || !deletedRows?.some((row) => row.id === fileId)) {
        jsonFailure(res, 503, 'The file record could not be removed.');
        return;
      }
      if (!await audit(actor, 'client_workspace.file.deleted', fileId, { businessId }, res)) return;
      res.json({ deleted: true, fileId });
    } catch (error) {
      console.error('[NearGrow Ads] Admin client file deletion failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The protected file could not be removed.');
    }
  });

  router.post('/businesses/:businessId/files/:fileId/complete', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    const fileId = parseUuid(req.params.fileId);
    if (!businessId || !fileId) { jsonFailure(res, 400, 'The file selection is invalid.'); return; }
    const actor = await requireBusiness(req, res, 'edit', businessId);
    if (!actor) return;
    try {
      const files = await readRows(queryPath('client_files', {
        id: filter(fileId), business_id: filter(businessId), uploaded_by: filter(actor.id), limit: '1',
      }, 'id,storage_path,size_bytes,content_type,upload_state'));
      const file = files[0];
      if (!file || typeof file.storage_path !== 'string') { jsonFailure(res, 404, 'The upload record was not found.'); return; }
      if (file.upload_state === 'complete') { res.json({ fileId, complete: true, alreadyComplete: true }); return; }
      const stored = await deps.storageRequest(`storage/v1/object/client-workspace-files/${storagePath(file.storage_path)}`, { method: 'HEAD' });
      if (!stored.ok || Number(stored.headers.get('content-length')) !== Number(file.size_bytes)) {
        jsonFailure(res, 422, 'The uploaded file could not be verified. Please upload it again.');
        return;
      }
      const response = await deps.databaseRequest(queryPath('client_files', {
        id: filter(fileId), business_id: filter(businessId), uploaded_by: filter(actor.id), upload_state: filter('pending'),
      }, 'id'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({ upload_state: 'complete' }),
      });
      const updated = rows(await responseJson(response));
      if (!response.ok || !updated?.[0]) { jsonFailure(res, 503, 'The verified file could not be finalized.'); return; }
      if (!await audit(actor, 'client_workspace.file.uploaded', fileId, { businessId, category: 'client_workspace' }, res)) return;
      res.json({ fileId, complete: true, alreadyComplete: false });
    } catch (error) {
      console.error('[NearGrow Ads] Admin client file verification failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The uploaded file could not be verified.');
    }
  });

  router.get('/businesses/:businessId/files/:fileId/url', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    const fileId = parseUuid(req.params.fileId);
    if (!businessId || !fileId) { jsonFailure(res, 400, 'The file selection is invalid.'); return; }
    if (!await requireBusiness(req, res, 'view', businessId)) return;
    try {
      const files = await readRows(queryPath('client_files', {
        id: filter(fileId),
        business_id: filter(businessId),
        upload_state: filter('complete'),
        limit: '1',
      }, 'storage_path,name,content_type'));
      const file = files[0];
      if (!file || typeof file.storage_path !== 'string') { jsonFailure(res, 404, 'The file was not found or is incomplete.'); return; }
      const signed = await deps.storageRequest(
        `storage/v1/object/sign/client-workspace-files/${storagePath(file.storage_path)}`,
        { method: 'POST', body: JSON.stringify({ expiresIn: 600 }) },
      );
      const result = await responseJson(signed);
      if (!signed.ok || !isRecord(result)) { jsonFailure(res, 503, 'A protected file link could not be created.'); return; }
      res.json({
        url: signedUrl(deps.supabaseUrl, result.signedURL, `sign/client-workspace-files/${storagePath(file.storage_path)}`),
        name: file.name,
        contentType: file.content_type,
      });
    } catch (error) {
      console.error('[NearGrow Ads] Admin client file access failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The protected file could not be opened.');
    }
  });

  router.patch('/businesses/:businessId/files/:fileId', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    const fileId = parseUuid(req.params.fileId);
    const publicationState = bodyRecord(req)?.publicationState;
    if (!businessId || !fileId || !['draft', 'published', 'archived'].includes(String(publicationState))) {
      jsonFailure(res, 400, 'Choose a valid file publication state.');
      return;
    }
    const actor = await requireBusiness(req, res, 'edit', businessId);
    if (!actor) return;
    if (publicationState === 'published' && !deps.authorize(req, res, 'publish')) return;
    try {
      const response = await deps.databaseRequest(queryPath('client_files', {
        id: filter(fileId), business_id: filter(businessId), upload_state: filter('complete'),
      }, 'id,publication_state'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({
          publication_state: publicationState,
          published_by: publicationState === 'published' ? actor.id : null,
          published_at: publicationState === 'published' ? new Date().toISOString() : null,
        }),
      });
      const updated = rows(await responseJson(response));
      if (!response.ok || !updated?.[0]) { jsonFailure(res, 404, 'The file was not found or is not complete.'); return; }
      if (!await audit(actor, publicationState === 'published' ? 'client_workspace.file.published' : 'client_workspace.file.visibility_changed', fileId, { businessId, publicationState }, res)) return;
      res.json({ file: updated[0] });
    } catch (error) {
      console.error('[NearGrow Ads] Admin file publication update failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The file publication state could not be updated.');
    }
  });

  router.patch('/businesses/:businessId/enquiries/:enquiryId', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    const enquiryId = parseUuid(req.params.enquiryId);
    const body = bodyRecord(req);
    const status = body?.status;
    const responseMessage = safeText(body?.responseMessage, 4000);
    if (!businessId || !enquiryId ||
      !['new', 'in_progress', 'replied', 'closed'].includes(String(status)) ||
      responseMessage === undefined ||
      (status === 'replied' && !responseMessage)) {
      jsonFailure(res, 400, 'Choose a valid enquiry status and response.');
      return;
    }
    const actor = await requireBusiness(req, res, 'edit', businessId);
    if (!actor) return;
    try {
      const response = await deps.databaseRequest(`rest/v1/client_business_enquiries?${new URLSearchParams({
        id: filter(enquiryId),
        business_id: filter(businessId),
      }).toString()}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({
          status,
          response_message: responseMessage,
          responded_by: responseMessage ? actor.id : null,
          responded_at: responseMessage ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
        }),
      });
      const saved = rows(await responseJson(response));
      if (!response.ok || !saved?.[0]) {
        jsonFailure(res, response.ok ? 404 : 503, 'The business enquiry could not be updated.');
        return;
      }
      if (!await audit(actor, 'client_workspace.enquiry.updated', enquiryId, {
        businessId,
        status,
        hasResponse: Boolean(responseMessage),
      }, res)) return;
      res.json({ enquiry: saved[0] });
    } catch (error) {
      console.error('[NearGrow Ads] Admin business enquiry update failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      jsonFailure(res, 503, 'The business enquiry could not be updated. Please retry.');
    }
  });

  router.post('/businesses/:businessId/support/:threadId/replies', async (req, res) => {
    const businessId = parseUuid(req.params.businessId);
    const threadId = parseUuid(req.params.threadId);
    if (!businessId || !threadId) { jsonFailure(res, 400, 'The support thread selection is invalid.'); return; }
    const actor = await requireBusiness(req, res, 'edit', businessId);
    if (!actor) return;
    const body = bodyRecord(req);
    const message = safeText(body?.message, 4000);
    const idempotencyKey = parseUuid(body?.idempotencyKey);
    const isInternal = body?.isInternal === true;
    if (!message || !idempotencyKey) { jsonFailure(res, 400, 'Enter a reply and retry key.'); return; }
    try {
      const result = await deps.databaseRequest('rest/v1/rpc/client_workspace_post_support_reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          p_user_id: actor.id, p_business_id: businessId, p_thread_id: threadId,
          p_idempotency_key: idempotencyKey, p_message: message, p_is_internal: isInternal,
        }),
      });
      const value = await responseJson(result);
      if (!result.ok || !isRecord(value) || typeof value.replyId !== 'string') {
        jsonFailure(res, result.status === 404 ? 404 : 503, 'The support reply could not be saved.');
        return;
      }
      if (!await audit(actor, isInternal ? 'client_workspace.support.internal_note' : 'client_workspace.support.reply', value.replyId, { businessId, threadId }, res)) return;
      res.status(value.alreadyRecorded === true ? 200 : 201).json(value);
    } catch (error) {
      console.error('[NearGrow Ads] Admin support reply failed.', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      jsonFailure(res, 503, 'The support reply could not be saved.');
    }
  });

  return router;
}
