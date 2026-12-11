export const CUSTOMER_GOOGLE_CALLBACK = 'com.neargrowads.app://auth/callback';

export interface CustomerAuthRequest {
  body?: unknown;
  ip?: string;
  socket?: { remoteAddress?: string };
  get(name: string): string | undefined;
}

export interface CustomerAuthResponse {
  status(code: number): this;
  json(body: unknown): this;
  setHeader(name: string, value: string): void;
}

type CustomerAuthHandler = (
  req: CustomerAuthRequest,
  res: CustomerAuthResponse,
) => void | Promise<void>;

export interface CustomerAuthDependencies {
  supabaseUrl(): string | undefined;
  authRequest(pathname: string, init?: RequestInit, accessToken?: string): Promise<Response>;
  databaseRequest(pathname: string, init?: RequestInit): Promise<Response>;
  ordersEnabled?(): boolean;
  allowRequest(
    req: CustomerAuthRequest,
    action: string,
    res: CustomerAuthResponse,
  ): boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEmail(value: unknown): value is string {
  return typeof value === 'string' &&
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isSessionResponse(value: unknown): boolean {
  return isRecord(value) &&
    typeof value.access_token === 'string' &&
    typeof value.refresh_token === 'string' &&
    isRecord(value.user) &&
    typeof value.user.id === 'string' &&
    isEmail(value.user.email);
}

function normalizeEmail(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim().toLowerCase();
  return isEmail(normalized) ? normalized : undefined;
}

function readBearerToken(req: CustomerAuthRequest): string | undefined {
  const authorization = req.get('Authorization') || '';
  const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);
  return match?.[1];
}

function makeErrorStatus(status: number, payload: unknown): { status: number; message: string } {
  const code = isRecord(payload)
    ? String(payload.error_code || payload.code || payload.error || '').toLowerCase()
    : '';
  if (code.includes('invalid_credentials')) {
    return { status: 401, message: 'Email or password is incorrect.' };
  }
  if (code.includes('email_not_confirmed')) {
    return { status: 403, message: 'Verify your email before signing in.' };
  }
  if (code.includes('already_exists') || code.includes('email_exists')) {
    return { status: 409, message: 'An account already exists for this email. Sign in instead.' };
  }
  if (code.includes('weak_password') || code.includes('password')) {
    return { status: 400, message: 'Choose a stronger password and try again.' };
  }
  if (status === 429) return { status, message: 'Too many account requests. Please wait and try again.' };
  if (status >= 400 && status < 500) {
    return { status, message: 'The account request could not be completed. Check your details and try again.' };
  }
  return { status: 503, message: 'The account service is temporarily unavailable.' };
}

function jsonBody(value: unknown): RequestInit {
  return {
    method: 'POST',
    body: JSON.stringify(value),
    headers: { 'Content-Type': 'application/json' },
  };
}

async function responseJson(response: Response): Promise<unknown> {
  try {
    return await response.json() as unknown;
  } catch {
    return undefined;
  }
}

export function buildCustomerGoogleAuthorizationUrl(
  supabaseUrl: string,
  codeChallenge: string,
  state: string,
): string {
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(codeChallenge) ||
    !/^[A-Za-z0-9_-]{32,128}$/.test(state)) {
    throw new Error('The Google sign-in request is invalid.');
  }
  let base: URL;
  try {
    base = new URL(supabaseUrl);
  } catch {
    throw new Error('Supabase Auth is not configured for Google sign-in.');
  }
  if (base.protocol !== 'https:' || base.username || base.password) {
    throw new Error('Supabase Auth must use a secure HTTPS project URL.');
  }
  const authorizationUrl = new URL('/auth/v1/authorize', base.origin);
  authorizationUrl.searchParams.set('provider', 'google');
  authorizationUrl.searchParams.set('redirect_to', CUSTOMER_GOOGLE_CALLBACK);
  authorizationUrl.searchParams.set('code_challenge', codeChallenge);
  authorizationUrl.searchParams.set('code_challenge_method', 's256');
  authorizationUrl.searchParams.set('state', state);
  return authorizationUrl.toString();
}

export function createCustomerAuthHandlers(deps: CustomerAuthDependencies): {
  signIn: CustomerAuthHandler;
  signUp: CustomerAuthHandler;
  refresh: CustomerAuthHandler;
  recover: CustomerAuthHandler;
  googleStart: CustomerAuthHandler;
  googleExchange: CustomerAuthHandler;
  signOut: CustomerAuthHandler;
  orders: CustomerAuthHandler;
} {
  const prepare = (res: CustomerAuthResponse) => res.setHeader('Cache-Control', 'no-store');
  const requestAuth = async (
    req: CustomerAuthRequest,
    res: CustomerAuthResponse,
    action: string,
    pathname: string,
    init: RequestInit,
    accessToken?: string,
    requireSession = false,
  ): Promise<void> => {
    prepare(res);
    if (!deps.allowRequest(req, action, res)) return;
    try {
      const response = await deps.authRequest(pathname, init, accessToken);
      const payload = await responseJson(response);
      if (!response.ok) {
        if (action === 'recover' && response.status < 500 && response.status !== 429) {
          res.status(200).json({ message: 'If an account exists for this email, a reset email is on its way.' });
          return;
        }
        const failure = makeErrorStatus(response.status, payload);
        res.status(failure.status).json({ message: failure.message });
        return;
      }
      if (requireSession && !isSessionResponse(payload)) {
        res.status(502).json({ message: 'The account service returned an incomplete session.' });
        return;
      }
      if (action === 'recover') {
        res.status(200).json({ message: 'If an account exists for this email, a reset email is on its way.' });
        return;
      }
      if (action === 'sign-out') {
        res.status(200).json({ success: true });
        return;
      }
      if (action === 'sign-up') {
        res.status(200).json({
          ...(isRecord(payload) ? payload : {}),
          message: isSessionResponse(payload)
            ? 'Your account is ready.'
            : 'Check your email to verify your account, then sign in.',
        });
        return;
      }
      res.status(200).json(payload);
    } catch (error) {
      console.error('[NearGrow Ads] Customer authentication request failed.', {
        action,
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      res.status(503).json({ message: 'The account service is temporarily unavailable.' });
    }
  };

  const handlers = {
    signIn: async (req: CustomerAuthRequest, res: CustomerAuthResponse): Promise<void> => {
      const body = isRecord(req.body) ? req.body : {};
      const email = normalizeEmail(body.email);
      if (!email || typeof body.password !== 'string' || body.password.length < 1 || body.password.length > 128) {
        prepare(res);
        res.status(400).json({ message: 'Enter a valid email and password.' });
        return;
      }
      await requestAuth(req, res, 'sign-in', 'token?grant_type=password', jsonBody({
        email,
        password: body.password,
      }), undefined, true);
    },
    signUp: async (req: CustomerAuthRequest, res: CustomerAuthResponse): Promise<void> => {
      const body = isRecord(req.body) ? req.body : {};
      const email = normalizeEmail(body.email);
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!email || !name || name.length > 120 ||
        typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 128) {
        prepare(res);
        res.status(400).json({ message: 'Enter your name, a valid email, and a password of at least 8 characters.' });
        return;
      }
      await requestAuth(req, res, 'sign-up', 'signup', jsonBody({
        email,
        password: body.password,
        data: { full_name: name },
      }));
    },
    refresh: async (req: CustomerAuthRequest, res: CustomerAuthResponse): Promise<void> => {
      const body = isRecord(req.body) ? req.body : {};
      if (typeof body.refreshToken !== 'string' || body.refreshToken.length < 20 || body.refreshToken.length > 8192) {
        prepare(res);
        res.status(400).json({ message: 'The saved account session is invalid. Sign in again.' });
        return;
      }
      await requestAuth(req, res, 'refresh', 'token?grant_type=refresh_token', jsonBody({
        refresh_token: body.refreshToken,
      }), undefined, true);
    },
    recover: async (req: CustomerAuthRequest, res: CustomerAuthResponse): Promise<void> => {
      const body = isRecord(req.body) ? req.body : {};
      const email = normalizeEmail(body.email);
      if (!email) {
        prepare(res);
        res.status(400).json({ message: 'Enter a valid email address.' });
        return;
      }
      await requestAuth(req, res, 'recover', 'recover', jsonBody({ email }));
    },
    googleStart: async (req: CustomerAuthRequest, res: CustomerAuthResponse): Promise<void> => {
      prepare(res);
      if (!deps.allowRequest(req, 'google-start', res)) return;
      const body = isRecord(req.body) ? req.body : {};
      try {
        const supabaseUrl = deps.supabaseUrl();
        if (!supabaseUrl) throw new Error('Supabase Auth is not configured for Google sign-in.');
        const url = buildCustomerGoogleAuthorizationUrl(
          supabaseUrl,
          String(body.codeChallenge || ''),
          String(body.state || ''),
        );
        res.status(200).json({ url });
      } catch (error) {
        res.status(503).json({
          message: error instanceof Error ? error.message : 'Google sign-in is not configured.',
        });
      }
    },
    googleExchange: async (req: CustomerAuthRequest, res: CustomerAuthResponse): Promise<void> => {
      const body = isRecord(req.body) ? req.body : {};
      if (typeof body.code !== 'string' || body.code.length < 1 || body.code.length > 4096 ||
        typeof body.codeVerifier !== 'string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(body.codeVerifier)) {
        prepare(res);
        res.status(400).json({ message: 'The Google sign-in response is invalid. Try again.' });
        return;
      }
      await requestAuth(req, res, 'google-exchange', 'token?grant_type=pkce', jsonBody({
        auth_code: body.code,
        code_verifier: body.codeVerifier,
      }), undefined, true);
    },
    signOut: async (req: CustomerAuthRequest, res: CustomerAuthResponse): Promise<void> => {
      const accessToken = readBearerToken(req);
      if (!accessToken) {
        prepare(res);
        res.status(401).json({ message: 'Sign in again before signing out.' });
        return;
      }
      await requestAuth(req, res, 'sign-out', 'logout', { method: 'POST' }, accessToken);
    },
    orders: async (req: CustomerAuthRequest, res: CustomerAuthResponse): Promise<void> => {
      prepare(res);
      if (!deps.allowRequest(req, 'orders', res)) return;
      if (deps.ordersEnabled && !deps.ordersEnabled()) {
        res.status(503).json({ message: 'Your orders are temporarily unavailable.' });
        return;
      }
      const accessToken = readBearerToken(req);
      if (!accessToken) {
        res.status(401).json({ message: 'Sign in to view your orders.' });
        return;
      }
      try {
        const identityResponse = await deps.authRequest('user', { method: 'GET' }, accessToken);
        const identity = await responseJson(identityResponse);
        if (!identityResponse.ok || !isRecord(identity) || !isEmail(identity.email)) {
          res.status(identityResponse.status === 401 ? 401 : 503)
            .json({ message: identityResponse.status === 401 ? 'Your session expired. Sign in again.' : 'The account service is temporarily unavailable.' });
          return;
        }
        const query = new URLSearchParams({
          select: 'order_reference,created_at,total_amount_paise,currency,payment_status,fulfillment_status,line_items',
          customer_email: `eq.${identity.email.toLowerCase()}`,
          order: 'created_at.desc',
          limit: '100',
        });
        const ordersResponse = await deps.databaseRequest(`rest/v1/service_orders?${query}`);
        const rows = await responseJson(ordersResponse);
        if (!ordersResponse.ok || !Array.isArray(rows)) {
          res.status(503).json({ message: 'Your orders are temporarily unavailable.' });
          return;
        }
        const orders = rows.map((row): Record<string, unknown> | undefined => {
          if (!isRecord(row) ||
            typeof row.order_reference !== 'string' ||
            typeof row.created_at !== 'string' ||
            typeof row.total_amount_paise !== 'number' ||
            !Number.isSafeInteger(row.total_amount_paise) ||
            typeof row.currency !== 'string' ||
            typeof row.payment_status !== 'string' ||
            typeof row.fulfillment_status !== 'string') return undefined;
          const lineItems = Array.isArray(row.line_items) ? row.line_items : [];
          const items = lineItems.flatMap((item) => isRecord(item) &&
            typeof item.title === 'string' &&
            typeof item.quantity === 'number' &&
            Number.isSafeInteger(item.quantity) &&
            item.quantity > 0
            ? [{ title: item.title, quantity: item.quantity }]
            : []);
          return {
            orderReference: row.order_reference,
            createdAt: row.created_at,
            amountPaise: row.total_amount_paise,
            currency: row.currency,
            paymentStatus: row.payment_status,
            fulfillmentStatus: row.fulfillment_status,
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
    },
  };
  return handlers;
}
