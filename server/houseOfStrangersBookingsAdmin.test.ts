import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  createHouseOfStrangersBookingsReadHandler,
  createHouseOfStrangersCheckInHandler,
  type HouseOfStrangersBookingAdminDependencies,
} from './houseOfStrangersBookingsAdmin.ts';
import type { CashfreeHttpRequest, CashfreeHttpResponse } from './cashfreePaymentRoutes.ts';

const bookingId = '123e4567-e89b-42d3-a456-426614174000';
const serviceOrderId = '123e4567-e89b-42d3-a456-426614174001';

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
}

function request(options: {
  body?: unknown;
  query?: Record<string, unknown>;
  origin?: string;
} = {}): CashfreeHttpRequest {
  return {
    body: options.body,
    query: options.query,
    header: (name) => name.toLowerCase() === 'origin' ? options.origin ?? 'https://www.neargrowads.com' : undefined,
  };
}

function invoke(
  handler: (req: CashfreeHttpRequest, res: CashfreeHttpResponse) => void | Promise<void>,
  req: CashfreeHttpRequest,
) {
  let statusCode = 200;
  let body: unknown;
  const headers: Record<string, string> = {};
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
      headers[name] = value;
      return this;
    },
  };
  return Promise.resolve(handler(req, response)).then(() => ({ statusCode, body, headers }));
}

function bookingRow() {
  return {
    id: bookingId,
    service_order_id: serviceOrderId,
    pass_id: 'duo',
    quantity: 1,
    amount_paise: 119900,
    booking_status: 'paid',
    created_at: '2026-12-18T11:00:00.000Z',
    checked_in_at: null,
    confirmation_email_sent_at: '2026-12-18T11:30:00.000Z',
  };
}

function orderRow() {
  return {
    id: serviceOrderId,
    order_reference: 'NGO-000000000000400080000000',
    customer_name: 'Guest Name',
    customer_email: 'guest@example.com',
    provider: 'cashfree',
    provider_mode: 'live',
    provider_payment_id: 'cashfree-payment-123',
    payment_status: 'paid',
    total_amount_paise: 119900,
    currency: 'INR',
  };
}

function dependencies(
  overrides: Partial<HouseOfStrangersBookingAdminDependencies> = {},
): HouseOfStrangersBookingAdminDependencies {
  return {
    requirePermission: () => true,
    isSameOrigin: () => true,
    currentAdmin: () => ({ id: '123e4567-e89b-42d3-a456-426614174002' }),
    databaseRequest: async (path) => path.includes('house_of_strangers_bookings?')
      ? jsonResponse([bookingRow()])
      : path.includes('service_orders?')
        ? jsonResponse([orderRow()])
        : jsonResponse('checked_in'),
    writeAudit: async () => undefined,
    ...overrides,
  };
}

test('booking list joins payment details and reports guest, pass, quantity and proof fields', async () => {
  const handler = createHouseOfStrangersBookingsReadHandler(dependencies());
  const result = await invoke(handler, request());
  const body = result.body as { bookings: Array<Record<string, unknown>> };

  assert.equal(result.statusCode, 200);
  assert.equal(result.headers['Cache-Control'], 'no-store');
  assert.equal(body.bookings.length, 1);
  assert.equal(body.bookings[0]?.guestName, 'Guest Name');
  assert.equal(body.bookings[0]?.passName, 'Duo Pass');
  assert.equal(body.bookings[0]?.guestCount, 2);
  assert.equal(body.bookings[0]?.amountPaise, 119900);
  assert.equal(body.bookings[0]?.paymentStatus, 'paid');
  assert.equal(body.bookings[0]?.paymentId, 'cashfree-payment-123');
  assert.equal(body.bookings[0]?.id, bookingId);
});

test('booking list reports existing reservations as pending payments', async () => {
  const handler = createHouseOfStrangersBookingsReadHandler(dependencies({
    databaseRequest: async (path) => path.includes('house_of_strangers_bookings?')
      ? jsonResponse([{ ...bookingRow(), booking_status: 'reserved', confirmation_email_sent_at: null }])
      : jsonResponse([{ ...orderRow(), payment_status: 'pending', provider_payment_id: null }]),
  }));
  const result = await invoke(handler, request());
  const body = result.body as { bookings: Array<Record<string, unknown>> };

  assert.equal(result.statusCode, 200);
  assert.equal(body.bookings[0]?.paymentStatus, 'pending');
  assert.equal(body.bookings[0]?.paymentId, null);
});

test('booking list reports a refunded order even when its booking row remains paid', async () => {
  const handler = createHouseOfStrangersBookingsReadHandler(dependencies({
    databaseRequest: async (path) => path.includes('house_of_strangers_bookings?')
      ? jsonResponse([bookingRow()])
      : jsonResponse([{ ...orderRow(), payment_status: 'refunded' }]),
  }));
  const result = await invoke(handler, request());
  const body = result.body as { bookings: Array<Record<string, unknown>> };

  assert.equal(result.statusCode, 200);
  assert.equal(body.bookings[0]?.paymentStatus, 'refunded');
});

test('booking list rejects inconsistent reservation and payment states', async () => {
  const handler = createHouseOfStrangersBookingsReadHandler(dependencies({
    databaseRequest: async (path) => path.includes('house_of_strangers_bookings?')
      ? jsonResponse([bookingRow()])
      : jsonResponse([{ ...orderRow(), payment_status: 'pending' }]),
  }));
  const result = await invoke(handler, request());

  assert.equal(result.statusCode, 503);
  assert.deepEqual(result.body, { message: 'House of Strangers bookings could not be loaded.' });
});

test('booking lookup rejects malformed IDs before querying payment data', async () => {
  let databaseCalls = 0;
  const handler = createHouseOfStrangersBookingsReadHandler(dependencies({
    databaseRequest: async () => {
      databaseCalls += 1;
      return jsonResponse([]);
    },
  }));
  const result = await invoke(handler, request({ query: { bookingId: 'not-a-uuid' } }));

  assert.equal(result.statusCode, 400);
  assert.equal(databaseCalls, 0);
});

test('check-in records only after the database confirms a paid live booking and audits the actor', async () => {
  const audits: unknown[] = [];
  const handler = createHouseOfStrangersCheckInHandler(dependencies({
    databaseRequest: async (path, init) => {
      assert.equal(path, 'rest/v1/rpc/check_in_house_of_strangers_booking');
      assert.equal(init?.method, 'POST');
      assert.deepEqual(JSON.parse(String(init?.body)), {
        p_booking_id: bookingId,
        p_actor_id: '123e4567-e89b-42d3-a456-426614174002',
      });
      return jsonResponse('checked_in');
    },
    writeAudit: async (...args) => { audits.push(args); },
  }));
  const result = await invoke(handler, request({ body: { bookingId } }));

  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body, { status: 'checked_in', bookingId });
  assert.equal(audits.length, 1);
});

test('unpaid, refunded, sandbox, and previously checked-in bookings are rejected', async (t) => {
  for (const status of ['not_paid', 'refunded', 'not_live', 'already_checked_in']) {
    await t.test(status, async () => {
      const handler = createHouseOfStrangersCheckInHandler(dependencies({
        databaseRequest: async () => jsonResponse(status),
      }));
      const result = await invoke(handler, request({ body: { bookingId } }));
      assert.equal(result.statusCode, 409);
      assert.equal((result.body as { message: string }).message.length > 0, true);
    });
  }
});

test('check-in enforces explicit permission and same-origin requests', async (t) => {
  await t.test('permission', async () => {
    const handler = createHouseOfStrangersCheckInHandler(dependencies({
      requirePermission: (_req, res) => {
        res.status(403).json({ message: 'No permission.' });
        return false;
      },
      databaseRequest: async () => { throw new Error('must not query'); },
    }));
    const result = await invoke(handler, request({ body: { bookingId } }));
    assert.equal(result.statusCode, 403);
  });
  await t.test('origin', async () => {
    const handler = createHouseOfStrangersCheckInHandler(dependencies({
      isSameOrigin: () => false,
      databaseRequest: async () => { throw new Error('must not query'); },
    }));
    const result = await invoke(handler, request({ body: { bookingId } }));
    assert.equal(result.statusCode, 403);
  });
});

test('fulfillment migration restricts refunds and check-in to canonical paid Cashfree Production orders', () => {
  const migration = readFileSync(
    new URL('../supabase/migrations/20261218193000_house_of_strangers_booking_fulfillment.sql', import.meta.url),
    'utf8',
  );
  assert.match(migration, /provider_payment_id IS DISTINCT FROM p_provider_payment_id/i);
  assert.match(migration, /provider_mode <> 'live'/i);
  assert.match(migration, /payment_status = 'refunded'/i);
  assert.match(migration, /booking_status = 'refunded'/i);
  assert.match(migration, /ON CONFLICT \(service_order_id, provider_refund_id\) DO NOTHING/i);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.check_in_house_of_strangers_booking/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.check_in_house_of_strangers_booking[\s\S]*?TO service_role/i);
});
