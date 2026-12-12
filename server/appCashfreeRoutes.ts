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
): Promise<{ email: string } | undefined> {
  const accessToken = readBearerToken(req);
  if (!accessToken) {
    res.status(401).json({ message: 'Sign in to continue.' });
    return undefined;
  }

  const response = await deps.authRequest('user', accessToken);
  const user = await responseJson(response);
  const email = isRecord(user) ? normalizeEmail(user.email) : undefined;
  if (!response.ok || !email) {
    const unauthorized = response.status === 401;
    res.status(unauthorized ? 401 : 503).json({
      message: unauthorized ? 'Your session expired. Sign in again.' : 'The account service is temporarily unavailable.',
    });
    return undefined;
  }
  return { email };
}

export function createAppCashfreeOrderHandler(
  deps: AppCustomerRouteDependencies,
  createOrder: CashfreeHttpHandler,
): CashfreeHttpHandler {
  return async (req, res): Promise<void> => {
    res.setHeader('Cache-Control', 'no-store');
    if (!deps.allowRequest(req, 'cashfree-order', res)) return;

    let identity: { email: string } | undefined;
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

    const body = isRecord(req.body) ? req.body : {};
    if (body.customerEmail !== undefined &&
      normalizeEmail(body.customerEmail) !== identity.email) {
      res.status(403).json({ message: 'Use the email address on your signed-in account for checkout.' });
      return;
    }
    req.body = { ...body, customerEmail: identity.email };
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

      const query = new URLSearchParams({
        select: 'order_reference,created_at,total_amount_paise,currency,payment_status,fulfillment_status,line_items',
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
        return {
          orderReference: record.order_reference,
          createdAt: record.created_at,
          amountPaise: record.total_amount_paise,
          currency: record.currency,
          paymentStatus: record.payment_status,
          fulfillmentStatus: record.fulfillment_status,
          items,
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
