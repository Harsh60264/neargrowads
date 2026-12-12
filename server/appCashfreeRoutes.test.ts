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
      id: 'customer-1',
      email: 'buyer@example.com',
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
    assert.deepEqual(req.body, { customerEmail: 'buyer@example.com', customerName: 'Buyer' });
    res.status(201).json({ created: true });
  });
  const result = mockResponse();

  await handler(mockRequest('Bearer valid-token', {
    customerEmail: 'buyer@example.com',
    customerName: 'Buyer',
  }), result.response);

  assert.equal(forwarded, true);
  assert.equal(result.statusCode, 201);
  assert.deepEqual(result.body, { created: true });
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
  let requestedPath = '';
  const deps = dependencies({
    databaseRequest: async (path) => {
      requestedPath = path;
      return new Response(JSON.stringify([{
        order_reference: 'NGO-AAAAAAAAAAAAAAAAAAAAAAAA',
        created_at: '2026-12-12T10:00:00.000Z',
        total_amount_paise: 125000,
        currency: 'INR',
        payment_status: 'paid',
        fulfillment_status: 'pending',
        customer_email: 'private@example.com',
        line_items: [{ title: 'Local SEO', quantity: 1 }],
      }]), { status: 200 });
    },
  });
  const handler = createAppCustomerOrdersHandler(deps);
  const result = mockResponse();

  await handler(mockRequest('Bearer valid-token'), result.response);

  assert.equal(result.statusCode, 200);
  assert.match(requestedPath, /customer_email=eq\.buyer%40example\.com/);
  assert.deepEqual(result.body, {
    orders: [{
      orderReference: 'NGO-AAAAAAAAAAAAAAAAAAAAAAAA',
      createdAt: '2026-12-12T10:00:00.000Z',
      amountPaise: 125000,
      currency: 'INR',
      paymentStatus: 'paid',
      fulfillmentStatus: 'pending',
      items: [{ title: 'Local SEO', quantity: 1 }],
    }],
  });
});
