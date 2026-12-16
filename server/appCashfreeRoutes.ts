import type {
  CashfreeHttpHandler,
  CashfreeHttpRequest,
  CashfreeHttpResponse,
} from './cashfreePaymentRoutes.ts';

export interface AppCustomerRouteDependencies {
  authRequest(pathname: string, accessToken: string): Promise<Response>;
  databaseRequest(pathname: string): Promise<Response>;
  allowRequest(
    req: CashfreeHttpRequest,
    action: 'cashfree-order' | 'orders',
    res: CashfreeHttpResponse,
  ): boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeEmail(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? email
    : undefined;
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function readBearerToken(req: CashfreeHttpRequest): string | undefined {
  const match = /^Bearer\s+([^\s]+)$/i.exec(req.header('Authorization') || '');
  return match?.[1];
}

async function responseJson(response: Response): Promise<unknown> {
  try {
    return await response.json() as unknown;
  } catch {
    return undefined;
  }
}

async function readCustomerIdentity(
  deps: AppCustomerRouteDependencies,
  req: CashfreeHttpRequest,
  res: CashfreeHttpResponse,
): Promise<{ userId: string; email: string; emailConfirmed: boolean } | undefined> {
  const accessToken = readBearerToken(req);
  if (!accessToken) {
    res.status(401).json({ message: 'Sign in to continue.' });
    return undefined;
  }

  const response = await deps.authRequest('user', accessToken);
  const user = await responseJson(response);
  const email = isRecord(user) ? normalizeEmail(user.email) : undefined;
  const userId = isRecord(user) && isUuid(user.id) ? user.id : undefined;
  if (!response.ok || !email || !userId) {
    const unauthorized = response.status === 401;
    res.status(unauthorized ? 401 : 503).json({
      message: unauthorized ? 'Your session expired. Sign in again.' : 'The account service is temporarily unavailable.',
    });
    return undefined;
  }
  return {
    userId,
    email,
    emailConfirmed: isRecord(user) && typeof user.email_confirmed_at === 'string' &&
      user.email_confirmed_at.trim().length > 0,
  };
}

interface ActiveClientBusiness {
  id: string;
  name: string;
}

async function readActiveClientBusinesses(
  deps: AppCustomerRouteDependencies,
  userId: string,
): Promise<ActiveClientBusiness[]> {
  const query = new URLSearchParams({
    select: 'business_id,business:client_businesses!client_business_memberships_business_id_fkey(id,name,status)',
    user_id: `eq.${userId}`,
    status: 'eq.active',
    'business.status': 'eq.active',
    order: 'created_at.asc',
  });
  const response = await deps.databaseRequest(`rest/v1/client_business_memberships?${query}`);
  const records = await responseJson(response);
  if (!response.ok || !Array.isArray(records)) {
    throw new Error('Active client business membership lookup failed.');
  }

  const businesses = new Map<string, ActiveClientBusiness>();
  for (const record of records) {
    if (!isRecord(record)) throw new Error('Invalid client business membership response.');
    if (record.business === null) continue;
    if (!isRecord(record.business) || !isUuid(record.business.id) ||
      record.business.id !== record.business_id ||
      typeof record.business.name !== 'string' ||
      !record.business.name.trim() ||
      record.business.name.trim().length > 160 ||
      record.business.status !== 'active') {
      throw new Error('Invalid active client business response.');
    }
    businesses.set(record.business.id, {
      id: record.business.id,
      name: record.business.name.trim(),
    });
  }
  return [...businesses.values()];
}

export function createAppCashfreeOrderHandler(
  deps: AppCustomerRouteDependencies,
  createOrder: CashfreeHttpHandler,
): CashfreeHttpHandler {
  return async (req, res): Promise<void> => {
    res.setHeader('Cache-Control', 'no-store');
    if (!deps.allowRequest(req, 'cashfree-order', res)) return;

    let identity: { userId: string; email: string; emailConfirmed: boolean } | undefined;
    try {
      identity = await readCustomerIdentity(deps, req, res);
    } catch (error) {
      console.error('[NearGrow Ads] App checkout identity verification failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      res.status(503).json({ message: 'The account service is temporarily unavailable.' });
      return;
    }
    if (!identity) return;
    if (!identity.emailConfirmed) {
      res.status(403).json({ message: 'Verify your email address before checkout.' });
      return;
    }

    const body = isRecord(req.body) ? req.body : {};
    if (body.customerEmail !== undefined &&
      normalizeEmail(body.customerEmail) !== identity.email) {
      res.status(403).json({ message: 'Use the email address on your signed-in account for checkout.' });
      return;
    }
    const requestedBusinessId = body.clientWorkspaceBusinessId === undefined ||
      body.clientWorkspaceBusinessId === null ||
      body.clientWorkspaceBusinessId === ''
      ? undefined
      : typeof body.clientWorkspaceBusinessId === 'string'
        ? body.clientWorkspaceBusinessId.trim().toLowerCase()
        : null;
    if (requestedBusinessId === null ||
      (requestedBusinessId !== undefined && !isUuid(requestedBusinessId))) {
      res.status(400).json({ message: 'Choose a valid business for this checkout.' });
      return;
    }

    let businesses: ActiveClientBusiness[];
    try {
      businesses = await readActiveClientBusinesses(deps, identity.userId);
    } catch (error) {
      console.error('[NearGrow Ads] App checkout business lookup failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      res.status(503).json({ message: 'Your business access could not be checked. Retry before checkout.' });
      return;
    }

    let selectedBusiness: ActiveClientBusiness | undefined;
    if (businesses.length === 0) {
      if (requestedBusinessId) {
        res.status(403).json({ message: 'You do not have access to the selected business.' });
        return;
      }
      const businessName = typeof body.customerBusinessName === 'string'
        ? body.customerBusinessName.trim()
        : '';
      if (businessName.length < 2 || businessName.length > 160) {
        res.status(400).json({ message: 'Enter your business name to continue.' });
        return;
      }
      body.customerBusinessName = businessName;
    } else if (businesses.length === 1) {
      selectedBusiness = businesses[0];
      if (requestedBusinessId && requestedBusinessId !== selectedBusiness.id) {
        res.status(403).json({ message: 'You do not have access to the selected business.' });
        return;
      }
    } else {
      if (!requestedBusinessId) {
        res.status(409).json({ message: 'Select one of your businesses before checkout.' });
        return;
      }
      selectedBusiness = businesses.find((business) => business.id === requestedBusinessId);
      if (!selectedBusiness) {
        res.status(403).json({ message: 'You do not have access to the selected business.' });
        return;
      }
    }

    const orderBody = { ...body };
    delete orderBody.clientWorkspaceBusinessId;
    if (selectedBusiness) {
      req.verifiedClientWorkspaceBusinessId = selectedBusiness.id;
      orderBody.customerBusinessName = selectedBusiness.name;
    } else {
      req.verifiedClientWorkspaceBusinessId = undefined;
    }
    req.body = { ...orderBody, customerEmail: identity.email };
    await createOrder(req, res);
  };
}

export function createAppCustomerOrdersHandler(
  deps: AppCustomerRouteDependencies,
): CashfreeHttpHandler {
  return async (req, res): Promise<void> => {
    res.setHeader('Cache-Control', 'no-store');
    if (!deps.allowRequest(req, 'orders', res)) return;

    try {
      const identity = await readCustomerIdentity(deps, req, res);
      if (!identity) return;
      if (!identity.emailConfirmed) {
        res.status(403).json({ message: 'Verify your email address before viewing order history.' });
        return;
      }

      const query = new URLSearchParams({
        select: 'id,order_reference,created_at,total_amount_paise,currency,payment_status,fulfillment_status,line_items',
        customer_email: `eq.${identity.email}`,
        order: 'created_at.desc',
        limit: '100',
      });
      const response = await deps.databaseRequest(`rest/v1/service_orders?${query}`);
      const records = await responseJson(response);
      if (!response.ok || !Array.isArray(records)) {
        res.status(503).json({ message: 'Your orders are temporarily unavailable.' });
        return;
      }

      const orderIds = records.flatMap((record) =>
        isRecord(record) && typeof record.id === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(record.id)
          ? [record.id]
          : []);
      if (orderIds.length !== records.length) {
        res.status(502).json({ message: 'The account service returned an invalid order record.' });
        return;
      }

      const attemptsByOrder = new Map<string, { status: string; lastSeenAt: string }>();
      if (orderIds.length > 0) {
        const attemptQuery = new URLSearchParams({
          select: 'service_order_id,payment_status,last_seen_at',
          service_order_id: `in.(${orderIds.join(',')})`,
          order: 'last_seen_at.desc',
          limit: '500',
        });
        const attemptResponse = await deps.databaseRequest(`rest/v1/cashfree_payment_attempts?${attemptQuery}`);
        const attemptRecords = await responseJson(attemptResponse);
        if (!attemptResponse.ok || !Array.isArray(attemptRecords)) {
          res.status(503).json({ message: 'Your payment attempt status is temporarily unavailable.' });
          return;
        }
        for (const attempt of attemptRecords) {
          if (!isRecord(attempt) || typeof attempt.service_order_id !== 'string' ||
            typeof attempt.payment_status !== 'string' || typeof attempt.last_seen_at !== 'string' ||
            attemptsByOrder.has(attempt.service_order_id)) continue;
          attemptsByOrder.set(attempt.service_order_id, {
            status: attempt.payment_status,
            lastSeenAt: attempt.last_seen_at,
          });
        }
      }

      const orders = records.map((record): Record<string, unknown> | undefined => {
        if (!isRecord(record) ||
          typeof record.order_reference !== 'string' ||
          typeof record.created_at !== 'string' ||
          typeof record.total_amount_paise !== 'number' ||
          !Number.isSafeInteger(record.total_amount_paise) ||
          typeof record.currency !== 'string' ||
          typeof record.payment_status !== 'string' ||
          typeof record.fulfillment_status !== 'string') return undefined;
        const lineItems = Array.isArray(record.line_items) ? record.line_items : [];
        const items = lineItems.flatMap((item) => isRecord(item) &&
          typeof item.title === 'string' &&
          typeof item.quantity === 'number' &&
          Number.isSafeInteger(item.quantity) &&
          item.quantity > 0
          ? [{ title: item.title, quantity: item.quantity }]
          : []);
        const attempt = attemptsByOrder.get(String(record.id));
        return {
          orderReference: record.order_reference,
          createdAt: record.created_at,
          amountPaise: record.total_amount_paise,
          currency: record.currency,
          paymentStatus: record.payment_status,
          fulfillmentStatus: record.fulfillment_status,
          items,
          ...(attempt ? {
            paymentAttemptStatus: attempt.status,
            paymentAttemptUpdatedAt: attempt.lastSeenAt,
          } : {}),
        };
      });
      if (orders.some((order) => !order)) {
        res.status(502).json({ message: 'The account service returned an invalid order record.' });
        return;
      }
      res.status(200).json({ orders });
    } catch (error) {
      console.error('[NearGrow Ads] Customer order history request failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      res.status(503).json({ message: 'Your orders are temporarily unavailable.' });
    }
  };
}
