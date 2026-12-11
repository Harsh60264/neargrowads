import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCustomerGoogleAuthorizationUrl,
  createCustomerAuthHandlers,
  CUSTOMER_GOOGLE_CALLBACK,
  type CustomerAuthRequest,
  type CustomerAuthResponse,
} from './customerAuthRoutes.ts';

class TestResponse implements CustomerAuthResponse {
  statusCode = 200;
  body: unknown;
  headers = new Map<string, string>();

  status(code: number): this {
    this.statusCode = code;
    return this;
  }

  json(body: unknown): this {
    this.body = body;
    return this;
  }

  setHeader(name: string, value: string): void {
    this.headers.set(name.toLowerCase(), value);
  }
}

function request(body?: unknown, headers: Record<string, string> = {}): CustomerAuthRequest {
  return {
    body,
    ip: '127.0.0.1',
    get: (name) => headers[name.toLowerCase()],
  };
}

function responseWith(payload: unknown, status = 200): Response {
  return new Response(payload === undefined ? null : JSON.stringify(payload), {
    status,
    headers: payload === undefined ? undefined : { 'Content-Type': 'application/json' },
  });
}

const session = {
  access_token: 'access-token',
  refresh_token: 'refresh-token',
  expires_in: 3600,
  user: { id: 'user-id', email: 'person@example.com', user_metadata: { full_name: 'NearGrow Customer' } },
};

test('builds a Google authorization URL for the native callback and PKCE challenge', () => {
  const challenge = 'a'.repeat(43);
  const state = 'b'.repeat(43);
  const url = new URL(buildCustomerGoogleAuthorizationUrl('https://project.supabase.co', challenge, state));

  assert.equal(url.origin, 'https://project.supabase.co');
  assert.equal(url.pathname, '/auth/v1/authorize');
  assert.equal(url.searchParams.get('provider'), 'google');
  assert.equal(url.searchParams.get('redirect_to'), CUSTOMER_GOOGLE_CALLBACK);
  assert.equal(url.searchParams.get('code_challenge'), challenge);
  assert.equal(url.searchParams.get('code_challenge_method'), 's256');
  assert.equal(url.searchParams.get('state'), state);
});

test('rejects insecure or malformed Google authorization inputs', () => {
  assert.throws(() => buildCustomerGoogleAuthorizationUrl('http://project.supabase.co', 'a'.repeat(43), 'b'.repeat(43)));
  assert.throws(() => buildCustomerGoogleAuthorizationUrl('https://project.supabase.co', 'short', 'b'.repeat(43)));
});

test('sign-in proxies the intended POST endpoint and validates a complete session', async () => {
  let calledPath = '';
  let calledBody: unknown;
  const handlers = createCustomerAuthHandlers({
    supabaseUrl: () => 'https://project.supabase.co',
    authRequest: async (pathname, init) => {
      calledPath = pathname;
      calledBody = JSON.parse(String(init?.body));
      return responseWith(session);
    },
    databaseRequest: async () => responseWith([]),
    allowRequest: () => true,
  });
  const res = new TestResponse();

  await handlers.signIn(request({ email: ' Person@Example.com ', password: 'valid-password' }), res);

  assert.equal(calledPath, 'token?grant_type=password');
  assert.deepEqual(calledBody, { email: 'person@example.com', password: 'valid-password' });
  assert.equal(res.statusCode, 200);
  assert.equal((res.body as typeof session).user.id, 'user-id');
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('Google code exchange uses PKCE and returns only a valid session', async () => {
  let calledPath = '';
  let calledBody: unknown;
  const handlers = createCustomerAuthHandlers({
    supabaseUrl: () => 'https://project.supabase.co',
    authRequest: async (pathname, init) => {
      calledPath = pathname;
      calledBody = JSON.parse(String(init?.body));
      return responseWith(session);
    },
    databaseRequest: async () => responseWith([]),
    allowRequest: () => true,
  });
  const res = new TestResponse();

  await handlers.googleExchange(request({
    code: 'oauth-code',
    codeVerifier: 'a'.repeat(43),
  }), res);

  assert.equal(calledPath, 'token?grant_type=pkce');
  assert.deepEqual(calledBody, { auth_code: 'oauth-code', code_verifier: 'a'.repeat(43) });
  assert.equal(res.statusCode, 200);
  assert.equal((res.body as typeof session).access_token, 'access-token');
});

test('password recovery does not reveal whether an account exists', async () => {
  const handlers = createCustomerAuthHandlers({
    supabaseUrl: () => 'https://project.supabase.co',
    authRequest: async () => responseWith({ message: 'User not found' }, 400),
    databaseRequest: async () => responseWith([]),
    allowRequest: () => true,
  });
  const res = new TestResponse();

  await handlers.recover(request({ email: 'person@example.com' }), res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { message: 'If an account exists for this email, a reset email is on its way.' });
});

test('orders are scoped to the verified account email and normalized to app records', async () => {
  let orderQuery = '';
  const handlers = createCustomerAuthHandlers({
    supabaseUrl: () => 'https://project.supabase.co',
    authRequest: async (pathname, _init, token) => {
      assert.equal(pathname, 'user');
      assert.equal(token, 'valid-access-token');
      return responseWith({ id: 'user-id', email: 'Person@Example.com' });
    },
    databaseRequest: async (pathname) => {
      orderQuery = pathname;
      return responseWith([{
        order_reference: 'NGO-123',
        created_at: '2026-01-02T03:04:05.000Z',
        total_amount_paise: 450000,
        currency: 'INR',
        payment_status: 'paid',
        fulfillment_status: 'processing',
        line_items: [{ title: 'Website package', quantity: 1 }],
      }]);
    },
    allowRequest: () => true,
  });
  const res = new TestResponse();

  await handlers.orders(request(undefined, { authorization: 'Bearer valid-access-token' }), res);

  assert.match(orderQuery, /customer_email=eq\.Person%40Example\.com/i);
  assert.deepEqual(res.body, {
    orders: [{
      orderReference: 'NGO-123',
      createdAt: '2026-01-02T03:04:05.000Z',
      amountPaise: 450000,
      currency: 'INR',
      paymentStatus: 'paid',
      fulfillmentStatus: 'processing',
      items: [{ title: 'Website package', quantity: 1 }],
    }],
  });
});

test('does not use a staging service-role database for Production-authenticated Preview orders', async () => {
  let databaseReads = 0;
  const handlers = createCustomerAuthHandlers({
    supabaseUrl: () => 'https://project.supabase.co',
    authRequest: async () => responseWith(session),
    databaseRequest: async () => {
      databaseReads += 1;
      return responseWith([]);
    },
    ordersEnabled: () => false,
    allowRequest: () => true,
  });
  const res = new TestResponse();

  await handlers.orders(request(undefined, { authorization: 'Bearer access-token' }), res);

  assert.equal(res.statusCode, 503);
  assert.equal(databaseReads, 0);
});
