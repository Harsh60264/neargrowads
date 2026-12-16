import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAppCashfreeOrderHandler,
  createAppCustomerOrdersHandler,
  type AppCustomerRouteDependencies,
} from './appCashfreeRoutes.ts';
import type {
  CashfreeHttpRequest,
  CashfreeHttpResponse,
} from './cashfreePaymentRoutes.ts';

function mockResponse() {
  let statusCode = 200;
  let body: unknown;
  const headers = new Map<string, string>();
  const response: CashfreeHttpResponse = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(value) {
      body = value;
      return this;
    },
    setHeader(name, value) {
      headers.set(name.toLowerCase(), value);
      return this;
    },
  };
  return {
    response,
    get statusCode() { return statusCode; },
    get body() { return body; },
    headers,
  };
}

function mockRequest(authorization?: string, body?: unknown): CashfreeHttpRequest {
  return {
    body,
    header(name) {
      return name.toLowerCase() === 'authorization' ? authorization : undefined;
    },
  };
}

function dependencies(overrides: Partial<AppCustomerRouteDependencies> = {}): AppCustomerRouteDependencies {
  return {
    authRequest: async () => new Response(JSON.stringify({
      id: '00000000-0000-4000-8000-000000000001',
      email: 'buyer@example.com',
      email_confirmed_at: '2026-12-12T10:00:00.000Z',
    }), { status: 200 }),
    databaseRequest: async () => new Response(JSON.stringify([]), { status: 200 }),
    allowRequest: () => true,
    ...overrides,
  };
}

test('Android Cashfree order creation requires a valid signed-in identity', async () => {
  let forwarded = false;
  const handler = createAppCashfreeOrderHandler(dependencies(), async () => {
    forwarded = true;
  });
  const result = mockResponse();

  await handler(mockRequest(), result.response);

  assert.equal(result.statusCode, 401);
  assert.equal(forwarded, false);
  assert.equal(result.headers.get('cache-control'), 'no-store');
});

test('Android Cashfree orders are bound to the authenticated email', async () => {
  let forwarded = false;
  const handler = createAppCashfreeOrderHandler(dependencies(), async (req, res) => {
    forwarded = true;
    assert.deepEqual(req.body, {
      customerEmail: 'buyer@example.com',
      customerName: 'Buyer',
      customerBusinessName: 'Buyer Studio',
    });
    res.status(201).json({ created: true });
  });
  const result = mockResponse();

  await handler(mockRequest('Bearer valid-token', {
    customerEmail: 'buyer@example.com',
    customerName: 'Buyer',
    customerBusinessName: 'Buyer Studio',
  }), result.response);

  assert.equal(forwarded, true);
  assert.equal(result.statusCode, 201);
  assert.deepEqual(result.body, { created: true });
});

test('Android Cashfree checkout requires a confirmed account email', async () => {
  const deps = dependencies({
    authRequest: async () => new Response(JSON.stringify({
      id: '00000000-0000-4000-8000-000000000001',
      email: 'buyer@example.com',
      email_confirmed_at: '',
    }), { status: 200 }),
    databaseRequest: async () => {
      throw new Error('Unconfirmed accounts must not look up businesses.');
    },
  });
  let forwarded = false;
  const result = mockResponse();

  await createAppCashfreeOrderHandler(deps, async () => { forwarded = true; })(
    mockRequest('Bearer valid-token', { customerBusinessName: 'Buyer Studio' }),
    result.response,
  );

  assert.equal(result.statusCode, 403);
  assert.deepEqual(result.body, { message: 'Verify your email address before checkout.' });
  assert.equal(forwarded, false);
});

test('Android checkout automatically selects a single active business from the authenticated account', async () => {
  const businessId = '00000000-0000-4000-8000-000000000010';
  let membershipPath = '';
  const deps = dependencies({
    databaseRequest: async (path) => {
      membershipPath = path;
      return new Response(JSON.stringify([{
        business_id: businessId,
        business: { id: businessId, name: 'Verified Studio', status: 'active' },
      }]), { status: 200 });
    },
  });
  const result = mockResponse();
  await createAppCashfreeOrderHandler(deps, async (req, res) => {
    assert.equal(req.verifiedClientWorkspaceBusinessId, businessId);
    assert.deepEqual(req.body, {
      customerEmail: 'buyer@example.com',
      customerBusinessName: 'Verified Studio',
    });
    res.status(201).json({ created: true });
  })(mockRequest('Bearer valid-token', {
    customerBusinessName: 'Untrusted Name',
  }), result.response);

  assert.equal(new URL(membershipPath, 'https://supabase.example').searchParams.get('user_id'),
    'eq.00000000-0000-4000-8000-000000000001');
  assert.equal(new URL(membershipPath, 'https://supabase.example').searchParams.get('status'), 'eq.active');
  assert.equal(result.statusCode, 201);
});

test('Android checkout requires an authorized selection when multiple active businesses exist', async () => {
  const firstId = '00000000-0000-4000-8000-000000000010';
  const secondId = '00000000-0000-4000-8000-000000000011';
  const deps = dependencies({
    databaseRequest: async () => new Response(JSON.stringify([
      { business_id: firstId, business: { id: firstId, name: 'First Studio', status: 'active' } },
      { business_id: secondId, business: { id: secondId, name: 'Second Studio', status: 'active' } },
    ]), { status: 200 }),
  });

  let forwarded = false;
  const missingSelection = mockResponse();
  await createAppCashfreeOrderHandler(deps, async () => { forwarded = true; })(
    mockRequest('Bearer valid-token', {}),
    missingSelection.response,
  );
  assert.equal(missingSelection.statusCode, 409);
  assert.equal(forwarded, false);

  const unauthorizedSelection = mockResponse();
  await createAppCashfreeOrderHandler(deps, async () => { forwarded = true; })(
    mockRequest('Bearer valid-token', {
      clientWorkspaceBusinessId: '00000000-0000-4000-8000-000000000012',
    }),
    unauthorizedSelection.response,
  );
  assert.equal(unauthorizedSelection.statusCode, 403);
  assert.equal(forwarded, false);

  const validSelection = mockResponse();
  await createAppCashfreeOrderHandler(deps, async (req, res) => {
    assert.equal(req.verifiedClientWorkspaceBusinessId, secondId);
    assert.deepEqual(req.body, {
      customerEmail: 'buyer@example.com',
      customerBusinessName: 'Second Studio',
    });
    res.status(201).json({ created: true });
  })(mockRequest('Bearer valid-token', { clientWorkspaceBusinessId: secondId }), validSelection.response);
  assert.equal(validSelection.statusCode, 201);
});

test('new-business checkout needs a name and cannot target a client-supplied business ID', async () => {
  const deps = dependencies();
  let forwarded = false;
  const missingName = mockResponse();
  await createAppCashfreeOrderHandler(deps, async () => { forwarded = true; })(
    mockRequest('Bearer valid-token', {}),
    missingName.response,
  );
  assert.equal(missingName.statusCode, 400);
  assert.equal(forwarded, false);

  const forgedBusiness = mockResponse();
  await createAppCashfreeOrderHandler(deps, async () => { forwarded = true; })(
    mockRequest('Bearer valid-token', {
      customerBusinessName: 'New Studio',
      clientWorkspaceBusinessId: '00000000-0000-4000-8000-000000000010',
    }),
    forgedBusiness.response,
  );
  assert.equal(forgedBusiness.statusCode, 403);
  assert.equal(forwarded, false);

  const validNewBusiness = mockResponse();
  await createAppCashfreeOrderHandler(deps, async (req, res) => {
    assert.equal(req.verifiedClientWorkspaceBusinessId, undefined);
    assert.deepEqual(req.body, {
      customerBusinessName: 'New Studio',
      customerEmail: 'buyer@example.com',
    });
    res.status(201).json({ created: true });
  })(mockRequest('Bearer valid-token', { customerBusinessName: '  New Studio  ' }), validNewBusiness.response);
  assert.equal(validNewBusiness.statusCode, 201);
});

test('Android Cashfree order creation rejects a different email before creating an order', async () => {
  let forwarded = false;
  const handler = createAppCashfreeOrderHandler(dependencies(), async () => {
    forwarded = true;
  });
  const result = mockResponse();

  await handler(mockRequest('Bearer valid-token', {
    customerEmail: 'other@example.com',
  }), result.response);

  assert.equal(result.statusCode, 403);
  assert.equal(forwarded, false);
});

test('customer orders are queried only for the authenticated account and return safe fields', async () => {
  const requestedPaths: string[] = [];
  const deps = dependencies({
    databaseRequest: async (path) => {
      requestedPaths.push(path);
      if (path.includes('cashfree_payment_attempts')) {
        return new Response(JSON.stringify([{
          service_order_id: '00000000-0000-4000-8000-000000000001',
          payment_status: 'FAILED',
          last_seen_at: '2026-12-12T10:05:00.000Z',
        }]), { status: 200 });
      }
      return new Response(JSON.stringify([{
        id: '00000000-0000-4000-8000-000000000001',
        order_reference: 'NGO-AAAAAAAAAAAAAAAAAAAAAAAA',
        created_at: '2026-12-12T10:00:00.000Z',
        total_amount_paise: 125000,
        currency: 'INR',
        payment_status: 'pending',
        fulfillment_status: 'awaiting_payment',
        customer_email: 'private@example.com',
        line_items: [{ title: 'Local SEO', quantity: 1 }],
      }]), { status: 200 });
    },
  });
  const handler = createAppCustomerOrdersHandler(deps);
  const result = mockResponse();

  await handler(mockRequest('Bearer valid-token'), result.response);

  assert.equal(result.statusCode, 200);
  assert.match(requestedPaths[0], /customer_email=eq\.buyer%40example\.com/);
  assert.equal(
    new URL(requestedPaths[1], 'https://supabase.example').searchParams.get('service_order_id'),
    'in.(00000000-0000-4000-8000-000000000001)',
  );
  assert.deepEqual(result.body, {
    orders: [{
      orderReference: 'NGO-AAAAAAAAAAAAAAAAAAAAAAAA',
      createdAt: '2026-12-12T10:00:00.000Z',
      amountPaise: 125000,
      currency: 'INR',
      paymentStatus: 'pending',
      fulfillmentStatus: 'awaiting_payment',
      items: [{ title: 'Local SEO', quantity: 1 }],
      paymentAttemptStatus: 'FAILED',
      paymentAttemptUpdatedAt: '2026-12-12T10:05:00.000Z',
    }],
  });
});

test('customer order history requires a confirmed email identity', async () => {
  const deps = dependencies({
    authRequest: async () => new Response(JSON.stringify({
      id: '00000000-0000-4000-8000-000000000001',
      email: 'buyer@example.com',
    }), { status: 200 }),
    databaseRequest: async () => {
      throw new Error('Unconfirmed accounts must not query orders.');
    },
  });
  const result = mockResponse();

  await createAppCustomerOrdersHandler(deps)(mockRequest('Bearer valid-token'), result.response);

  assert.equal(result.statusCode, 403);
  assert.deepEqual(result.body, {
    message: 'Verify your email address before viewing order history.',
  });
});
