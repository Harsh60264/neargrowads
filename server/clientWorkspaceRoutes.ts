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
const signedUrlLifetimeSeconds = 600;

export interface ClientWorkspaceRouteDependencies {
  authRequest(pathname: string, accessToken: string): Promise<globalThis.Response>;
  databaseRequest(pathname: string, init?: RequestInit): Promise<globalThis.Response>;
  storageRequest(pathname: string, init?: RequestInit): Promise<globalThis.Response>;
  supabaseUrl: string;
  allowRequest(req: Request, res: Response): boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function responseJson(response: globalThis.Response): Promise<unknown> {
  try {
    return await response.json() as unknown;
  } catch {
    return undefined;
  }
}

function sendFailure(res: Response, status: number, message: string): void {
  res.status(status).json({ message });
}

function asRows(value: unknown): Record<string, unknown>[] | undefined {
  return Array.isArray(value) && value.every(isRecord) ? value : undefined;
}

class ClientWorkspaceDatabaseReadError extends Error {
  constructor(
    readonly status: number,
    readonly code?: string,
    readonly resource?: string,
  ) {
    super('Client workspace data is unavailable.');
    this.name = 'ClientWorkspaceDatabaseReadError';
  }
}

function queryPath(table: string, fields: Record<string, string>, select: string): string {
  const query = new URLSearchParams({ select, ...fields });
  return `rest/v1/${table}?${query.toString()}`;
}

function restFilter(value: string): string {
  return `eq.${value}`;
}

function mapClientBusinessEnquiry(enquiry: Record<string, unknown>) {
  return {
    id: String(enquiry.id),
    serviceTopic: String(enquiry.service_topic),
    message: String(enquiry.message),
    status: String(enquiry.status),
    responseMessage: String(enquiry.response_message || ''),
    createdAt: String(enquiry.created_at),
    updatedAt: String(enquiry.updated_at),
  };
}

function exactCount(response: globalThis.Response): number | undefined {
  const total = /\/(\d+)$/.exec(response.headers.get('Content-Range') || '')?.[1];
  if (!total) return undefined;
  const count = Number(total);
  return Number.isSafeInteger(count) && count >= 0 ? count : undefined;
}

function encodeStoragePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

function verifiedSignedUrl(supabaseUrl: string, rawUrl: unknown, expectedPath: string): string {
  if (typeof rawUrl !== 'string' || !rawUrl) throw new Error('Storage returned an invalid signed URL.');
  const base = new URL(supabaseUrl);
  const url = new URL(rawUrl.startsWith('http') ? rawUrl : `${base.origin}/storage/v1${rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`}`);
  const suffix = `/storage/v1/object/${expectedPath}`;
  if (url.origin !== base.origin || !url.pathname.endsWith(suffix) || !url.searchParams.has('token')) {
    throw new Error('Storage returned an unexpected signed URL.');
  }
  return url.toString();
}

function readBody(req: Request): Record<string, unknown> | undefined {
  return isRecord(req.body) ? req.body : undefined;
}

function safeFileName(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const name = value.trim().replace(/[\\/\u0000-\u001f\u007f]/g, '_').slice(0, 240);
  return name.length > 0 ? name : undefined;
}

function parseUuid(value: unknown): string | undefined {
  return typeof value === 'string' && uuidPattern.test(value) ? value : undefined;
}

function publicTeamMemberName(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const name = value.trim();
  return name && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name) ? name : undefined;
}

function errorStatus(value: unknown): number {
  if (!isRecord(value) || typeof value.code !== 'string') return 503;
  if (value.code === '42501') return 403;
  if (value.code === '22023') return 400;
  if (value.code === '40001' || value.code === '23505') return 409;
  if (value.code === 'P0002') return 404;
  return 503;
}

export function createClientWorkspaceRouter(deps: ClientWorkspaceRouteDependencies): Router {
  const router = Router();

  async function identity(
    req: Request,
    res: Response,
    onPaidOrdersChecked?: (count: number) => void,
  ): Promise<string | undefined> {
    res.setHeader('Cache-Control', 'no-store');
    if (!deps.allowRequest(req, res)) return undefined;
    const match = /^Bearer\s+([^\s]+)$/i.exec(req.header('Authorization') || '');
    if (!match) {
      sendFailure(res, 401, 'Sign in to access your business workspace.');
      return undefined;
    }

    let response: globalThis.Response;
    let user: unknown;
    try {
      response = await deps.authRequest('user', match[1]);
      user = await responseJson(response);
    } catch (error) {
      console.error('[NearGrow Ads] Client workspace identity verification failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      sendFailure(res, 503, 'The account service is temporarily unavailable.');
      return undefined;
    }
    const userId = isRecord(user) ? parseUuid(user.id) : undefined;
    if (!response.ok || !userId) {
      sendFailure(res, response.status === 401 ? 401 : 503,
        response.status === 401 ? 'Your session expired. Sign in again.' : 'The account service is temporarily unavailable.');
      return undefined;
    }

    const email = isRecord(user) && typeof user.email === 'string'
      ? user.email.trim().toLowerCase()
      : '';
    if (onPaidOrdersChecked && isRecord(user) && typeof user.email_confirmed_at === 'string' &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      try {
        const eligibleOrdersResponse = await deps.databaseRequest(
          `rest/v1/service_orders?${new URLSearchParams({
            select: 'id',
            customer_email: restFilter(email),
            payment_status: restFilter('paid'),
            provider_mode: restFilter('live'),
          }).toString()}`,
          { headers: { Prefer: 'count=exact', Range: '0-0' } },
        );
        if (!eligibleOrdersResponse.ok) {
          const eligibleError = await responseJson(eligibleOrdersResponse);
          const errorCode = isRecord(eligibleError) && typeof eligibleError.code === 'string' &&
            /^[A-Z0-9_]{1,32}$/.test(eligibleError.code)
            ? eligibleError.code
            : undefined;
          throw new ClientWorkspaceDatabaseReadError(eligibleOrdersResponse.status, errorCode);
        }
        const count = exactCount(eligibleOrdersResponse);
        if (count === undefined) throw new Error('The paid-order count response was invalid.');
        onPaidOrdersChecked(count);
      } catch (error) {
        const databaseError = error instanceof ClientWorkspaceDatabaseReadError
          ? error
          : undefined;
        console.error('[NearGrow Ads] Eligible Client Workspace purchases could not be counted.', {
          errorName: error instanceof Error ? error.name : 'UnknownError',
          ...(databaseError ? {
            databaseStatus: databaseError.status,
            ...(databaseError.code ? { databaseCode: databaseError.code } : {}),
          } : {}),
        });
        if (databaseError?.code === 'PGRST202' ||
          databaseError?.code === 'PGRST205' ||
          databaseError?.code === '42P01') {
          sendFailure(res, 503, `Client Workspace database setup is incomplete (${databaseError.code}). Please contact support.`);
          return undefined;
        }
        sendFailure(res, 503, 'A server error prevented checking eligible paid purchases. This is not a result saying no eligible paid purchase was found. Please retry or contact support.');
        return undefined;
      }
    }
    return userId;
  }

  async function rows(path: string): Promise<Record<string, unknown>[]> {
    const response = await deps.databaseRequest(path);
    const payload = await responseJson(response);
    const result = asRows(payload);
    if (!response.ok || !result) {
      const code = isRecord(payload) && typeof payload.code === 'string' &&
        /^[A-Z0-9_]{1,32}$/.test(payload.code) ? payload.code : undefined;
      const message = isRecord(payload) && typeof payload.message === 'string' ? payload.message : '';
      const resource = code === 'PGRST205'
        ? message.match(/table ['"](?:public\.)?([a-z0-9_]+)['"] in the schema cache/i)?.[1]
        : undefined;
      throw new ClientWorkspaceDatabaseReadError(response.status, code, resource);
    }
    return result;
  }

  async function memberBusiness(
    userId: string,
    businessId: string,
  ): Promise<Record<string, unknown> | undefined> {
    const records = await rows(queryPath('client_business_memberships', {
      user_id: restFilter(userId),
      business_id: restFilter(businessId),
      status: restFilter('active'),
      limit: '1',
    }, 'business:client_businesses!client_business_memberships_business_id_fkey(id,name,logo_path,status)'));
    const business = records[0]?.business;
    if (!isRecord(business) || business.status !== 'active') return undefined;
    return business;
  }

  async function downloadUrl(storagePath: string): Promise<string> {
    const encodedPath = encodeStoragePath(storagePath);
    const signedResponse = await deps.storageRequest(
      `storage/v1/object/sign/client-workspace-files/${encodedPath}`,
      {
        method: 'POST',
        body: JSON.stringify({ expiresIn: signedUrlLifetimeSeconds }),
      },
    );
    const signed = await responseJson(signedResponse);
    if (!signedResponse.ok || !isRecord(signed)) throw new Error('A protected file link could not be created.');
    return verifiedSignedUrl(
      deps.supabaseUrl,
      signed.signedURL,
      `sign/client-workspace-files/${encodedPath}`,
    );
  }

  router.get('/businesses', async (req, res) => {
    let verifiedOrderCount: number | null = null;
    const userId = await identity(req, res, (count) => {
      verifiedOrderCount = count;
    });
    if (!userId) return;
    try {
      const records = await rows(queryPath('client_business_memberships', {
        user_id: restFilter(userId),
        status: restFilter('active'),
        'business.status': restFilter('active'),
        order: 'created_at.asc',
      }, 'business_id,business:client_businesses!client_business_memberships_business_id_fkey(id,name,logo_path,status)'));
      const businesses = records.flatMap((record) => {
        const business = record.business;
        if (!isRecord(business) || typeof business.id !== 'string' || typeof business.name !== 'string') return [];
        return [{ id: business.id, name: business.name, logoAvailable: typeof business.logo_path === 'string' }];
      });
      res.json({ businesses, verifiedOrderCount });
    } catch (error) {
      const databaseError = error instanceof ClientWorkspaceDatabaseReadError ? error : undefined;
      console.error('[NearGrow Ads] Client workspace business list failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
        ...(databaseError ? {
          databaseStatus: databaseError.status,
          ...(databaseError.code ? { databaseCode: databaseError.code } : {}),
          ...(databaseError.resource ? { databaseResource: databaseError.resource } : {}),
        } : {}),
      });
      sendFailure(res, 503, databaseError?.code === 'PGRST205'
        ? 'Client Workspace database setup is incomplete (PGRST205). Please contact support.'
        : 'Your business access could not be loaded. Please try again.');
    }
  });

  router.get('/:businessId', async (req, res) => {
    const userId = await identity(req, res);
    if (!userId) return;
    const businessId = parseUuid(req.params.businessId);
    if (!businessId) {
      sendFailure(res, 400, 'The business selection is invalid.');
      return;
    }
    try {
      const business = await memberBusiness(userId, businessId);
      if (!business) {
        sendFailure(res, 403, 'You do not have access to this business.');
        return;
      }
      const businessFilter = restFilter(businessId);
      const [
        services,
        projects,
        items,
        versions,
        approvals,
        enquiries,
        files,
        threads,
        replies,
        notifications,
        preferences,
        orderLinks,
      ] = await Promise.all([
        rows(queryPath('client_business_services', { business_id: businessFilter, order: 'service_name.asc' }, 'id,service_slug,service_name')),
        rows(queryPath('client_projects', { business_id: businessFilter, publication_state: restFilter('published'), order: 'updated_at.desc', limit: '200' }, 'id,service_slug,title,description,status,updated_at,updated_by')),
        rows(queryPath('client_work_items', { business_id: businessFilter, publication_state: restFilter('published'), order: 'updated_at.desc', limit: '500' }, 'id,project_id,service_slug,service_name,kind,title,description,status,current_version,platform,scheduled_at,due_at,published_url,responsible_team_member,created_by,created_at,updated_at')),
        rows(queryPath('client_work_item_versions', { business_id: businessFilter, order: 'created_at.desc', limit: '1000' }, 'id,work_item_id,version_number,title,description,caption,scheduled_at,file_id,external_url,created_at')),
        rows(queryPath('client_approval_requests', { business_id: businessFilter, order: 'requested_at.desc', limit: '500' }, 'id,work_item_id,version_number,status,requested_at,decided_at')),
        rows(queryPath('client_business_enquiries', {
          business_id: businessFilter,
          client_user_id: restFilter(userId),
          order: 'created_at.desc',
          limit: '100',
        }, 'id,service_topic,message,status,response_message,created_at,updated_at')),
        rows(queryPath('client_files', { business_id: businessFilter, upload_state: restFilter('complete'), 'or': `(publication_state.eq.published,uploaded_by.eq.${userId})`, order: 'uploaded_at.desc', limit: '500' }, 'id,storage_path,name,category,publication_state,uploaded_by,uploaded_at,content_type,size_bytes')),
        rows(queryPath('client_support_threads', { business_id: businessFilter, order: 'updated_at.desc', limit: '200' }, 'id,title,status,created_at,updated_at')),
        rows(queryPath('client_support_replies', { business_id: businessFilter, is_internal: restFilter('false'), order: 'created_at.asc', limit: '1000' }, 'id,thread_id,author_user_id,message,created_at')),
        rows(queryPath('client_workspace_notifications', { business_id: businessFilter, recipient_user_id: restFilter(userId), order: 'created_at.desc', limit: '100' }, 'id,type,title,body,destination,is_read,created_at')),
        rows(queryPath('client_workspace_notification_preferences', { business_id: businessFilter, user_id: restFilter(userId), limit: '1' }, 'update_reminders,approval_reminders,support_reminders')),
        rows(queryPath('client_workspace_orders', { business_id: businessFilter, order: 'linked_at.desc', limit: '100' }, 'service_order_id,linked_at')),
      ]);

      const serviceOrderIds = orderLinks.map((link) => {
        if (typeof link.service_order_id !== 'string' || !parseUuid(link.service_order_id)) {
          throw new Error('A linked client order has an invalid service order ID.');
        }
        return link.service_order_id;
      });
      const serviceOrders = serviceOrderIds.length
        ? await rows(queryPath('service_orders', {
          id: `in.(${serviceOrderIds.join(',')})`,
          order: 'created_at.desc',
        }, 'id,order_reference,created_at,total_amount_paise,currency,payment_status,fulfillment_status,line_items'))
        : [];
      if (serviceOrders.length !== serviceOrderIds.length) {
        throw new Error('A linked client order could not be loaded.');
      }
      const clientOrders = serviceOrders.map((order) => {
        const amountPaise = Number(order.total_amount_paise);
        if (typeof order.order_reference !== 'string' || !order.order_reference ||
          typeof order.created_at !== 'string' || !order.created_at ||
          !Number.isSafeInteger(amountPaise) || amountPaise < 1 ||
          order.currency !== 'INR' ||
          typeof order.payment_status !== 'string' || typeof order.fulfillment_status !== 'string' ||
          !Array.isArray(order.line_items)) {
          throw new Error('A linked client order record is incomplete.');
        }
        const lineItems = order.line_items;
        const items = lineItems.flatMap((item) => isRecord(item) &&
          typeof item.title === 'string' &&
          typeof item.quantity === 'number' &&
          Number.isSafeInteger(item.quantity) &&
          item.quantity > 0
          ? [{ title: item.title, quantity: item.quantity }]
          : []);
        if (items.length !== lineItems.length) {
          throw new Error('A linked client order contains an invalid purchased service.');
        }
        return {
          orderReference: order.order_reference,
          createdAt: order.created_at,
          amountPaise,
          currency: order.currency,
          paymentStatus: order.payment_status,
          fulfillmentStatus: order.fulfillment_status,
          items,
        };
      });

      const fileById = new Map(files.map((file) => [String(file.id), file]));
      const versionByItem = new Map<string, Record<string, unknown>[]>();
      for (const version of versions) {
        const id = String(version.work_item_id);
        const group = versionByItem.get(id) || [];
        group.push(version);
        versionByItem.set(id, group);
      }
      const pendingVersions = new Set(approvals
        .filter((approval) => approval.status === 'pending')
        .map((approval) => `${approval.work_item_id}:${approval.version_number}`));
      const createdByIds = [...new Set(items.flatMap((item) =>
        typeof item.created_by === 'string' && parseUuid(item.created_by) ? [item.created_by] : []))];
      const teamUsers = createdByIds.length
        ? await rows(queryPath('admin_users', {
          id: `in.(${createdByIds.join(',')})`,
        }, 'id,username'))
        : [];
      const teamNameById = new Map(teamUsers.flatMap((member) => {
        if (typeof member.id !== 'string') return [];
        const name = typeof member.username === 'string' && member.username.trim()
          ? member.username.trim()
          : '';
        return name ? [[member.id, name] as const] : [];
      }));
      const workspaceItems = await Promise.all(items.map(async (item) => {
        const itemVersions = versionByItem.get(String(item.id)) || [];
        const version = itemVersions.find((candidate) => candidate.version_number === item.current_version);
        const file = version?.file_id ? fileById.get(String(version.file_id)) : undefined;
        let previewUrl = typeof version?.external_url === 'string' ? version.external_url : undefined;
        if (file && file.publication_state === 'published' && typeof file.storage_path === 'string') {
          previewUrl = await downloadUrl(file.storage_path);
        }
        const pending = pendingVersions.has(`${item.id}:${item.current_version}`);
        const rawStatus = pending ? 'awaiting_approval' : item.status;
        const status = rawStatus === 'awaiting_client_approval' ? 'awaiting_approval' : rawStatus;
        return {
          id: String(item.id),
          projectId: typeof item.project_id === 'string' ? item.project_id : undefined,
          serviceSlug: typeof item.service_slug === 'string' ? item.service_slug : undefined,
          service: typeof item.service_name === 'string' ? item.service_name : 'NearGrow service',
          kind: String(item.kind || 'task'),
          title: String(version?.title || item.title),
          status,
          updatedAt: String(item.updated_at),
          scheduledAt: typeof version?.scheduled_at === 'string'
            ? version.scheduled_at
            : typeof item.scheduled_at === 'string' ? item.scheduled_at : undefined,
          dueAt: typeof item.due_at === 'string' ? item.due_at : undefined,
          description: typeof version?.description === 'string'
            ? version.description
            : typeof item.description === 'string' ? item.description : undefined,
          caption: typeof version?.caption === 'string' ? version.caption : undefined,
          platform: typeof item.platform === 'string' ? item.platform : undefined,
          publishedUrl: typeof item.published_url === 'string' ? item.published_url : undefined,
          previewUrl,
          version: Number(item.current_version) || 0,
          addedBy: typeof item.created_by === 'string'
            ? teamNameById.get(item.created_by) || publicTeamMemberName(item.responsible_team_member) || 'NearGrow team'
            : publicTeamMemberName(item.responsible_team_member) || 'NearGrow team',
          addedAt: typeof item.created_at === 'string' ? item.created_at : String(item.updated_at),
        };
      }));

      const workspaceFiles = await Promise.all(files.map(async (file) => ({
        id: String(file.id),
        name: String(file.name),
        category: String(file.category),
        uploadedAt: String(file.uploaded_at),
        contentType: String(file.content_type),
        sizeBytes: Number(file.size_bytes),
      })));
      const businessLogo = typeof business.logo_path === 'string' && business.logo_path
        ? await downloadUrl(business.logo_path)
        : undefined;
      const requestMessages = new Map<string, Record<string, unknown>[]>();
      for (const reply of replies) {
        const threadId = String(reply.thread_id);
        const group = requestMessages.get(threadId) || [];
        group.push(reply);
        requestMessages.set(threadId, group);
      }
      const workspaceRequests = threads.map((thread) => ({
        id: String(thread.id),
        title: String(thread.title),
        status: String(thread.status),
        createdAt: String(thread.created_at),
        updatedAt: String(thread.updated_at),
        messages: (requestMessages.get(String(thread.id)) || []).map((reply) => ({
          id: String(reply.id),
          message: String(reply.message),
          createdAt: String(reply.created_at),
          fromTeam: reply.author_user_id !== userId,
        })),
      }));

      res.json({
        businessId,
        businessName: String(business.name),
        businessLogo,
        services: services.map((service) => ({ slug: service.service_slug, name: service.service_name })),
        orders: clientOrders,
        projects: projects.map((project) => ({
          id: String(project.id),
          serviceSlug: typeof project.service_slug === 'string' ? project.service_slug : undefined,
          title: String(project.title),
          description: String(project.description || ''),
          status: String(project.status),
          updatedAt: String(project.updated_at),
        })),
        items: workspaceItems,
        files: workspaceFiles,
        enquiries: enquiries.map(mapClientBusinessEnquiry),
        requests: workspaceRequests,
        notifications: notifications.map((notification) => ({
          id: String(notification.id),
          type: String(notification.type),
          title: String(notification.title),
          body: String(notification.body || ''),
          destination: String(notification.destination),
          read: notification.is_read === true,
          createdAt: String(notification.created_at),
        })),
        notificationPreferences: {
          updateReminders: preferences[0]?.update_reminders !== false,
          approvalReminders: preferences[0]?.approval_reminders !== false,
          supportReminders: preferences[0]?.support_reminders !== false,
        },
      });
    } catch (error) {
      console.error('[NearGrow Ads] Client workspace data request failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
        ...(error instanceof ClientWorkspaceDatabaseReadError
          ? {
            databaseStatus: error.status,
            ...(error.code ? { databaseCode: error.code } : {}),
            ...(error.resource ? { databaseResource: error.resource } : {}),
          }
          : {}),
      });
      sendFailure(res, 503, error instanceof ClientWorkspaceDatabaseReadError && error.code === 'PGRST205'
        ? 'Client Workspace database setup is incomplete (PGRST205). Please contact support.'
        : 'Your business workspace is temporarily unavailable. Please retry.');
    }
  });

  router.get('/:businessId/enquiries', async (req, res) => {
    const userId = await identity(req, res);
    if (!userId) return;
    const businessId = parseUuid(req.params.businessId);
    if (!businessId) {
      sendFailure(res, 400, 'The business selection is invalid.');
      return;
    }
    try {
      if (!await memberBusiness(userId, businessId)) {
        sendFailure(res, 403, 'You do not have access to this business.');
        return;
      }
      const enquiries = await rows(queryPath('client_business_enquiries', {
        business_id: restFilter(businessId),
        client_user_id: restFilter(userId),
        order: 'created_at.desc',
        limit: '100',
      }, 'id,service_topic,message,status,response_message,created_at,updated_at'));
      res.json({ enquiries: enquiries.map(mapClientBusinessEnquiry) });
    } catch (error) {
      console.error('[NearGrow Ads] Client business enquiry history failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
        ...(error instanceof ClientWorkspaceDatabaseReadError
          ? {
            databaseStatus: error.status,
            ...(error.code ? { databaseCode: error.code } : {}),
            ...(error.resource ? { databaseResource: error.resource } : {}),
          }
          : {}),
      });
      sendFailure(res, 503, error instanceof ClientWorkspaceDatabaseReadError && error.code === 'PGRST205'
        ? 'Client Workspace database setup is incomplete (PGRST205). Please contact support.'
        : 'Your business enquiry history could not be loaded. Please retry.');
    }
  });

  router.post('/:businessId/enquiries', async (req, res) => {
    const userId = await identity(req, res);
    if (!userId) return;
    const businessId = parseUuid(req.params.businessId);
    const body = readBody(req);
    const idempotencyKey = parseUuid(body?.idempotencyKey);
    const serviceTopic = typeof body?.serviceTopic === 'string' ? body.serviceTopic.trim() : '';
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    if (!businessId || !idempotencyKey || serviceTopic.length < 1 || serviceTopic.length > 120 ||
      message.length < 1 || message.length > 4000) {
      sendFailure(res, 400, 'Add a service topic and message to your enquiry.');
      return;
    }
    try {
      const response = await deps.databaseRequest('rest/v1/rpc/client_workspace_create_business_enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          p_user_id: userId,
          p_business_id: businessId,
          p_idempotency_key: idempotencyKey,
          p_service_topic: serviceTopic,
          p_message: message,
        }),
      });
      const result = await responseJson(response);
      if (!response.ok) {
        if (isRecord(result) && ['PGRST202', 'PGRST205', '42P01'].includes(String(result.code))) {
          sendFailure(res, 503, `Client Workspace database setup is incomplete (${String(result.code)}). Please contact support.`);
          return;
        }
        const status = errorStatus(result);
        sendFailure(res, status, status === 403
          ? 'You do not have access to this business.'
          : 'The business enquiry could not be saved.');
        return;
      }
      if (!isRecord(result) || typeof result.enquiryId !== 'string' || !parseUuid(result.enquiryId)) {
        sendFailure(res, 502, 'The enquiry service returned an invalid response.');
        return;
      }
      res.status(result.alreadyRecorded === true ? 200 : 201).json({
        enquiryId: result.enquiryId,
        alreadyRecorded: result.alreadyRecorded === true,
      });
    } catch (error) {
      console.error('[NearGrow Ads] Client business enquiry failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      sendFailure(res, 503, 'The business enquiry could not be saved. Please retry.');
    }
  });

  router.post('/:businessId/approvals/:itemId/decision', async (req, res) => {
    const userId = await identity(req, res);
    if (!userId) return;
    const businessId = parseUuid(req.params.businessId);
    const itemId = parseUuid(req.params.itemId);
    const body = readBody(req);
    const version = body?.expectedVersion;
    const decision = body?.decision;
    const feedback = typeof body?.feedback === 'string' ? body.feedback.trim() : '';
    if (!businessId || !itemId || !Number.isSafeInteger(version) || Number(version) < 1 ||
      !['approved', 'changes_requested'].includes(String(decision)) ||
      feedback.length > 2000 ||
      (decision === 'changes_requested' && feedback.length < 3)) {
      sendFailure(res, 400, 'Check the decision and feedback, then try again.');
      return;
    }
    try {
      const result = await deps.databaseRequest('rest/v1/rpc/client_workspace_decide_approval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          p_user_id: userId,
          p_business_id: businessId,
          p_work_item_id: itemId,
          p_expected_version: version,
          p_decision: decision,
          p_feedback: feedback,
        }),
      });
      const value = await responseJson(result);
      if (!result.ok) {
        sendFailure(res, errorStatus(value), errorStatus(value) === 409
          ? 'This version already has a decision or has changed. Refresh before trying again.'
          : errorStatus(value) === 403 ? 'You do not have access to this business.' : 'The approval decision could not be saved.');
        return;
      }
      if (!isRecord(value) || typeof value.decisionId !== 'string') {
        sendFailure(res, 502, 'The approval service returned an invalid response.');
        return;
      }
      res.json({ decisionId: value.decisionId, alreadyRecorded: value.alreadyRecorded === true });
    } catch (error) {
      console.error('[NearGrow Ads] Client approval decision failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      sendFailure(res, 503, 'The approval decision could not be saved. Please retry.');
    }
  });

  router.get('/:businessId/files/:fileId/url', async (req, res) => {
    const userId = await identity(req, res);
    if (!userId) return;
    const businessId = parseUuid(req.params.businessId);
    const fileId = parseUuid(req.params.fileId);
    if (!businessId || !fileId) {
      sendFailure(res, 400, 'The file selection is invalid.');
      return;
    }
    try {
      if (!await memberBusiness(userId, businessId)) {
        sendFailure(res, 403, 'You do not have access to this business.');
        return;
      }
      const files = await rows(queryPath('client_files', {
        id: restFilter(fileId),
        business_id: restFilter(businessId),
        upload_state: restFilter('complete'),
        'or': `(publication_state.eq.published,uploaded_by.eq.${userId})`,
        limit: '1',
      }, 'storage_path,name,content_type'));
      if (!files[0] || typeof files[0].storage_path !== 'string') {
        sendFailure(res, 404, 'This file is not available to your account.');
        return;
      }
      res.json({
        url: await downloadUrl(files[0].storage_path),
        name: String(files[0].name),
        contentType: String(files[0].content_type),
      });
    } catch (error) {
      console.error('[NearGrow Ads] Client workspace file access failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      sendFailure(res, 503, 'The file could not be opened. Please retry.');
    }
  });

  router.post('/:businessId/files/upload-url', async (req, res) => {
    const userId = await identity(req, res);
    if (!userId) return;
    const businessId = parseUuid(req.params.businessId);
    const body = readBody(req);
    const name = safeFileName(body?.name);
    const contentType = typeof body?.contentType === 'string' ? body.contentType.toLowerCase() : '';
    const size = body?.sizeBytes;
    const category = body?.category;
    if (!businessId || !name || !allowedFileTypes.has(contentType) ||
      !Number.isSafeInteger(size) || Number(size) < 1 || Number(size) > maximumFileBytes ||
      !['brand_asset', 'attachment', 'other'].includes(String(category))) {
      sendFailure(res, 400, 'Choose a supported file smaller than 10 MB.');
      return;
    }
    try {
      if (!await memberBusiness(userId, businessId)) {
        sendFailure(res, 403, 'You do not have access to this business.');
        return;
      }
      const fileId = randomUUID();
      const storagePath = `${businessId}/${userId}/${fileId}`;
      const signedResponse = await deps.storageRequest(
        `storage/v1/object/upload/sign/client-workspace-files/${encodeStoragePath(storagePath)}`,
        { method: 'POST', headers: { 'x-upsert': 'false' } },
      );
      const signed = await responseJson(signedResponse);
      if (!signedResponse.ok || !isRecord(signed)) {
        sendFailure(res, 503, 'A protected upload could not be prepared.');
        return;
      }
      const uploadUrl = verifiedSignedUrl(
        deps.supabaseUrl,
        signed.signedURL,
        `upload/sign/client-workspace-files/${encodeStoragePath(storagePath)}`,
      );
      const saved = await deps.databaseRequest('rest/v1/client_files?select=id', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({
          id: fileId,
          business_id: businessId,
          storage_path: storagePath,
          name,
          category,
          content_type: contentType,
          size_bytes: size,
          publication_state: 'published',
          upload_state: 'pending',
          uploaded_by: userId,
        }),
      });
      const savedRows = asRows(await responseJson(saved));
      if (!saved.ok || !savedRows?.some((row) => row.id === fileId)) {
        sendFailure(res, 503, 'The file record could not be prepared.');
        return;
      }
      res.status(201).json({ fileId, uploadUrl, storagePath });
    } catch (error) {
      console.error('[NearGrow Ads] Client file upload preparation failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      sendFailure(res, 503, 'The file upload could not be prepared. Please retry.');
    }
  });

  router.post('/:businessId/files/:fileId/complete', async (req, res) => {
    const userId = await identity(req, res);
    if (!userId) return;
    const businessId = parseUuid(req.params.businessId);
    const fileId = parseUuid(req.params.fileId);
    if (!businessId || !fileId) {
      sendFailure(res, 400, 'The uploaded file selection is invalid.');
      return;
    }
    try {
      if (!await memberBusiness(userId, businessId)) {
        sendFailure(res, 403, 'You do not have access to this business.');
        return;
      }
      const files = await rows(queryPath('client_files', {
        id: restFilter(fileId),
        business_id: restFilter(businessId),
        uploaded_by: restFilter(userId),
        limit: '1',
      }, 'storage_path,size_bytes,content_type,upload_state'));
      const file = files[0];
      if (!file || typeof file.storage_path !== 'string') {
        sendFailure(res, 404, 'The upload record was not found.');
        return;
      }
      if (file.upload_state === 'complete') {
        res.json({ fileId, complete: true, alreadyComplete: true });
        return;
      }
      const storageResponse = await deps.storageRequest(
        `storage/v1/object/client-workspace-files/${encodeStoragePath(file.storage_path)}`,
        { method: 'HEAD' },
      );
      const contentLength = Number(storageResponse.headers.get('content-length'));
      const storedType = storageResponse.headers.get('content-type')?.split(';')[0].toLowerCase();
      if (!storageResponse.ok || !Number.isSafeInteger(contentLength) ||
        contentLength !== Number(file.size_bytes) ||
        (storedType && storedType !== String(file.content_type))) {
        sendFailure(res, 422, 'The uploaded file could not be verified. Please upload it again.');
        return;
      }
      const updated = await deps.databaseRequest(queryPath('client_files', {
        id: restFilter(fileId),
        business_id: restFilter(businessId),
        uploaded_by: restFilter(userId),
        upload_state: restFilter('pending'),
      }, 'id'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({ upload_state: 'complete' }),
      });
      const updatedRows = asRows(await responseJson(updated));
      if (!updated.ok || !updatedRows?.some((row) => row.id === fileId)) {
        sendFailure(res, 503, 'The upload was verified, but the file could not be finalized.');
        return;
      }
      res.json({ fileId, complete: true, alreadyComplete: false });
    } catch (error) {
      console.error('[NearGrow Ads] Client file upload verification failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      sendFailure(res, 503, 'The uploaded file could not be verified. Please retry.');
    }
  });

  router.post('/:businessId/requests', async (req, res) => {
    const userId = await identity(req, res);
    if (!userId) return;
    const businessId = parseUuid(req.params.businessId);
    const body = readBody(req);
    const idempotencyKey = parseUuid(body?.idempotencyKey);
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    if (!businessId || !idempotencyKey || title.length < 3 || title.length > 160 || message.length < 1 || message.length > 4000) {
      sendFailure(res, 400, 'Add a short title and message to your request.');
      return;
    }
    try {
      const result = await deps.databaseRequest('rest/v1/rpc/client_workspace_create_support_request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          p_user_id: userId,
          p_business_id: businessId,
          p_idempotency_key: idempotencyKey,
          p_title: title,
          p_message: message,
        }),
      });
      const value = await responseJson(result);
      if (!result.ok) {
        const status = errorStatus(value);
        sendFailure(res, status, status === 403 ? 'You do not have access to this business.' : 'The support request could not be created.');
        return;
      }
      if (!isRecord(value) || typeof value.threadId !== 'string') {
        sendFailure(res, 502, 'The support service returned an invalid response.');
        return;
      }
      res.status(value.alreadyRecorded === true ? 200 : 201).json(value);
    } catch (error) {
      console.error('[NearGrow Ads] Client support request failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      sendFailure(res, 503, 'The support request could not be created. Please retry.');
    }
  });

  router.post('/:businessId/requests/:threadId/replies', async (req, res) => {
    const userId = await identity(req, res);
    if (!userId) return;
    const businessId = parseUuid(req.params.businessId);
    const threadId = parseUuid(req.params.threadId);
    const body = readBody(req);
    const idempotencyKey = parseUuid(body?.idempotencyKey);
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    if (!businessId || !threadId || !idempotencyKey || message.length < 1 || message.length > 4000) {
      sendFailure(res, 400, 'Enter a message before replying.');
      return;
    }
    try {
      const result = await deps.databaseRequest('rest/v1/rpc/client_workspace_post_support_reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          p_user_id: userId,
          p_business_id: businessId,
          p_thread_id: threadId,
          p_idempotency_key: idempotencyKey,
          p_message: message,
          p_is_internal: false,
        }),
      });
      const value = await responseJson(result);
      if (!result.ok) {
        const status = errorStatus(value);
        sendFailure(res, status, status === 403 ? 'You do not have access to this business.' : 'The reply could not be sent.');
        return;
      }
      if (!isRecord(value) || typeof value.replyId !== 'string') {
        sendFailure(res, 502, 'The support service returned an invalid response.');
        return;
      }
      res.status(value.alreadyRecorded === true ? 200 : 201).json(value);
    } catch (error) {
      console.error('[NearGrow Ads] Client support reply failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      sendFailure(res, 503, 'The reply could not be sent. Please retry.');
    }
  });

  router.post('/:businessId/notifications/:notificationId/read', async (req, res) => {
    const userId = await identity(req, res);
    if (!userId) return;
    const businessId = parseUuid(req.params.businessId);
    const notificationId = parseUuid(req.params.notificationId);
    if (!businessId || !notificationId) {
      sendFailure(res, 400, 'The notification selection is invalid.');
      return;
    }
    try {
      const result = await deps.databaseRequest('rest/v1/rpc/client_workspace_mark_notification_read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_user_id: userId, p_business_id: businessId, p_notification_id: notificationId }),
      });
      const value = await responseJson(result);
      if (!result.ok) {
        const status = errorStatus(value);
        sendFailure(res, status, status === 403 ? 'You do not have access to this business.' : 'The notification could not be updated.');
        return;
      }
      if (value !== true) {
        sendFailure(res, 404, 'The notification was not found.');
        return;
      }
      res.json({ read: true });
    } catch (error) {
      console.error('[NearGrow Ads] Client workspace notification update failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      sendFailure(res, 503, 'The notification could not be updated. Please retry.');
    }
  });

  router.patch('/:businessId/notification-preferences', async (req, res) => {
    const userId = await identity(req, res);
    if (!userId) return;
    const businessId = parseUuid(req.params.businessId);
    const body = readBody(req);
    const preferences = {
      update_reminders: body?.updateReminders,
      approval_reminders: body?.approvalReminders,
      support_reminders: body?.supportReminders,
    };
    if (!businessId || Object.values(preferences).some((value) => typeof value !== 'boolean')) {
      sendFailure(res, 400, 'The reminder preferences are invalid.');
      return;
    }
    try {
      if (!await memberBusiness(userId, businessId)) {
        sendFailure(res, 403, 'You do not have access to this business.');
        return;
      }
      const result = await deps.databaseRequest('rest/v1/client_workspace_notification_preferences?on_conflict=business_id,user_id', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ business_id: businessId, user_id: userId, ...preferences, updated_at: new Date().toISOString() }),
      });
      if (!result.ok) {
        sendFailure(res, 503, 'The reminder preferences could not be saved.');
        return;
      }
      res.json({ preferences: { updateReminders: preferences.update_reminders, approvalReminders: preferences.approval_reminders, supportReminders: preferences.support_reminders } });
    } catch (error) {
      console.error('[NearGrow Ads] Client workspace preferences update failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      sendFailure(res, 503, 'The reminder preferences could not be saved. Please retry.');
    }
  });

  return router;
}
