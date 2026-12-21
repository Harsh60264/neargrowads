import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createHouseOfStrangersAvailabilityHandler,
  createHouseOfStrangersCashfreeOrderHandler,
  parseHouseOfStrangersPurchase,
  readHouseOfStrangersPassInventory,
  type HouseOfStrangersPassInventory,
} from './houseOfStrangersRoutes.ts';
import type {
  CashfreeHttpHandler,
  CashfreeHttpRequest,
  CashfreeHttpResponse,
} from './cashfreePaymentRoutes.ts';
import type { CashfreeGatewayReadiness } from './cashfreeAdmin.ts';

const readySandbox: CashfreeGatewayReadiness = {
  status: 'enabled',
  mode: 'sandbox',
  credentialsConfigured: true,
  environmentEnabled: true,
  providerConfigurationConfirmed: true,
  webhookConfigured: true,
  migrationReady: true,
  enabled: true,
};

const readyProduction: CashfreeGatewayReadiness = {
  ...readySandbox,
  mode: 'production',
};

const availablePasses: HouseOfStrangersPassInventory[] = [
  { passId: 'early', pricePaise: 49_900, capacity: null, unlimitedInventory: false, reservedPasses: 0, remainingPasses: null, salesOpen: false, paidBookingCount: 0, paidGuestCount: 0, paidRevenuePaise: 0 },
  { passId: 'regular', pricePaise: 99_900, capacity: 20, unlimitedInventory: false, reservedPasses: 0, remainingPasses: 20, salesOpen: true, paidBookingCount: 0, paidGuestCount: 0, paidRevenuePaise: 0 },
  { passId: 'duo', pricePaise: 169_900, capacity: 20, unlimitedInventory: false, reservedPasses: 0, remainingPasses: 20, salesOpen: true, paidBookingCount: 0, paidGuestCount: 0, paidRevenuePaise: 0 },
  { passId: 'squad', pricePaise: 249_900, capacity: 20, unlimitedInventory: false, reservedPasses: 0, remainingPasses: 20, salesOpen: true, paidBookingCount: 0, paidGuestCount: 0, paidRevenuePaise: 0 },
];

const unlimitedPasses = availablePasses.map((pass) => pass.passId === 'early'
  ? pass
  : {
    ...pass,
    capacity: null,
    unlimitedInventory: true,
    remainingPasses: null,
  });

const validDuoPurchase = {
  customerName: 'Ada Lovelace',
  customerEmail: 'ADA@example.com',
  customerPhone: '+91 98765 43210',
  passId: 'duo',
  quantity: 2,
  ageConfirmed: true,
  duoConfirmed: true,
  duoWomenCount: 2,
  duoMenCount: 2,
  privacyAccepted: true,
};

class MockResponse implements CashfreeHttpResponse {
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

  setHeader(name: string, value: string): this {
    this.headers.set(name.toLowerCase(), value);
    return this;
  }
}

function request(body: unknown, headers: Record<string, string> = {}): CashfreeHttpRequest {
  const normalized: Record<string, string> = { 'idempotency-key': 'hos_checkout_key_0123456789abcdef01234567', ...headers };
  return {
    body,
    header: (name) => normalized[name.toLowerCase()],
    ip: '127.0.0.1',
    socket: { remoteAddress: '127.0.0.1' },
  };
}

async function invoke(handler: CashfreeHttpHandler, req: CashfreeHttpRequest) {
  const res = new MockResponse();
  await handler(req, res);
  return res;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function makeOrderHandler(options: {
  inventory?: HouseOfStrangersPassInventory[];
  readiness?: CashfreeGatewayReadiness;
  reserve?: boolean;
  mode?: 'sandbox' | 'production';
} = {}) {
  const databaseCalls: { path: string; init?: RequestInit }[] = [];
  const providerCalls: { url: string; init?: RequestInit }[] = [];
  let claimCount = 0;
  let idCount = 0;
  const mode = options.mode || 'sandbox';
  const handler = createHouseOfStrangersCashfreeOrderHandler({
    getCashfreeConfig: () => ({
      mode,
      apiBaseUrl: mode === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg',
      clientId: mode === 'production' ? 'production-test-client' : 'sandbox-test-client',
      clientSecret: mode === 'production' ? 'production-test-secret' : 'sandbox-test-secret',
    }),
    getReadiness: async () => options.readiness ?? (mode === 'production' ? readyProduction : readySandbox),
    readPassInventory: async () => options.inventory ?? availablePasses,
    databaseRequest: async (path, init) => {
      databaseCalls.push({ path, init });
      if (path.includes('/claim_cashfree_checkout_intent')) {
        claimCount += 1;
        if (claimCount === 1) return jsonResponse({ status: 'missing' });
        const payload = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return jsonResponse({
          status: 'claimed',
          action: 'create',
          intent_id: 'intent-id',
          service_order_id: 'database-order-id',
          order_reference: payload.p_order_reference,
          provider_idempotency_key: payload.p_provider_idempotency_key,
          claim_token: 'claim-token',
          create_attempt_count: 0,
          expires_at: '2099-01-01T00:00:00.000Z',
          total_amount_paise: payload.p_total_amount_paise,
          currency: 'INR',
          customer_name: payload.p_customer_name,
          customer_email: payload.p_customer_email,
          customer_phone: payload.p_customer_phone,
        });
      }
      if (path.endsWith('/reserve_house_of_strangers_pass_booking')) {
        return jsonResponse(options.reserve ?? true);
      }
      if (path.endsWith('/prepare_cashfree_checkout_create')) return jsonResponse(true);
      if (path.includes('/complete_cashfree_checkout_intent')) {
        const payload = JSON.parse(String(init?.body)) as { p_payment_session_id?: string };
        return jsonResponse({ status: 'completed', payment_session_id: payload.p_payment_session_id });
      }
      if (path.endsWith('/mark_cashfree_checkout_intent_ambiguous')) return jsonResponse(true);
      return jsonResponse({ error: 'unexpected request' }, 500);
    },
    getReturnUrl: (reference) => `https://www.neargrowads.com/houseofstrangers?cashfree_order_id=${reference}`,
    allowOrder: () => true,
    fetcher: async (input, init) => {
      providerCalls.push({ url: String(input), init });
      const requestBody = JSON.parse(String(init?.body)) as { order_id: string; order_amount: number };
      return jsonResponse({
        cf_order_id: '123456789',
        order_id: requestBody.order_id,
        order_amount: requestBody.order_amount,
        order_currency: 'INR',
        order_status: 'ACTIVE',
        payment_session_id: 'sandbox-session-token',
      });
    },
    createId: () => {
      idCount += 1;
      return `00000000-0000-4000-8000-${String(idCount).padStart(12, '0')}`;
    },
    now: () => Date.parse('2026-12-18T10:00:00.000Z'),
  });
  return { handler, databaseCalls, providerCalls };
}

test('uses the exact approved ticket catalogue prices', () => {
  assert.deepEqual(
    availablePasses.map((pass) => [pass.passId, pass.pricePaise, pass.salesOpen]),
    [
      ['early', 49_900, false],
      ['regular', 99_900, true],
      ['duo', 169_900, true],
      ['squad', 249_900, true],
    ],
  );
});

test('validates age and exact Duo counts for each pass before checkout', () => {
  assert.ok(parseHouseOfStrangersPurchase(validDuoPurchase));
  assert.equal(parseHouseOfStrangersPurchase({
    ...validDuoPurchase,
    passId: 'early',
    duoConfirmed: false,
    duoWomenCount: 0,
    duoMenCount: 0,
  }), undefined);
  assert.equal(parseHouseOfStrangersPurchase({ ...validDuoPurchase, ageConfirmed: false }), undefined);
  assert.equal(parseHouseOfStrangersPurchase({ ...validDuoPurchase, duoWomenCount: 1 }), undefined);
  assert.equal(parseHouseOfStrangersPurchase({ ...validDuoPurchase, duoMenCount: 3 }), undefined);
  assert.equal(parseHouseOfStrangersPurchase({
    ...validDuoPurchase,
    passId: 'regular',
    duoConfirmed: false,
    duoWomenCount: 0,
    duoMenCount: 0,
  })?.passId, 'regular');
});

test('creates only a sandbox Cashfree order at the server-calculated Duo price', async () => {
  const { handler, databaseCalls, providerCalls } = makeOrderHandler();
  const result = await invoke(handler, request({ ...validDuoPurchase, amountPaise: 1 }));
  const providerBody = JSON.parse(String(providerCalls[0]?.init?.body)) as Record<string, unknown>;
  const reservation = databaseCalls.find((call) => call.path.endsWith('/reserve_house_of_strangers_pass_booking'));
  const reservationBody = JSON.parse(String(reservation?.init?.body)) as Record<string, unknown>;

  assert.equal(result.statusCode, 201);
  assert.equal(providerCalls.length, 1);
  assert.equal(providerCalls[0].url, 'https://sandbox.cashfree.com/pg/orders');
  assert.equal(providerBody.order_amount, 3398);
  assert.equal(providerBody.order_currency, 'INR');
  assert.equal(reservationBody.p_pass_id, 'duo');
  assert.equal(reservationBody.p_quantity, 2);
  assert.equal(reservationBody.p_duo_women_count, 2);
  assert.equal(reservationBody.p_duo_men_count, 2);
  assert.equal(reservationBody.p_provider_mode, 'test');
  assert.equal(reservationBody.p_amount_paise, 339_800);
  assert.equal((result.body as Record<string, unknown>).mode, 'sandbox');
  assert.equal((result.body as Record<string, unknown>).realPaymentsEnabled, false);
});

test('creates a production-mode order through the existing Cashfree path with live-mode reservation', async () => {
  const production = makeOrderHandler({ mode: 'production' });
  const result = await invoke(production.handler, request(validDuoPurchase));
  const providerBody = JSON.parse(String(production.providerCalls[0]?.init?.body)) as Record<string, unknown>;
  const reservation = production.databaseCalls.find((call) =>
    call.path.endsWith('/reserve_house_of_strangers_pass_booking'));
  const reservationBody = JSON.parse(String(reservation?.init?.body)) as Record<string, unknown>;

  assert.equal(result.statusCode, 201);
  assert.equal(production.providerCalls[0]?.url, 'https://api.cashfree.com/pg/orders');
  assert.equal(providerBody.order_amount, 3398);
  assert.equal(reservationBody.p_provider_mode, 'live');
  assert.equal((result.body as Record<string, unknown>).mode, 'production');
  assert.equal((result.body as Record<string, unknown>).realPaymentsEnabled, true);
});

test('unlimited inventory keeps Early Bird sold out and makes purchasable passes available', async () => {
  const availability = createHouseOfStrangersAvailabilityHandler({
    getCashfreeConfig: () => ({
      mode: 'production',
      apiBaseUrl: 'https://api.cashfree.com/pg',
      clientId: 'production-test-client',
      clientSecret: 'production-test-secret',
    }),
    getReadiness: async () => readyProduction,
    readPassInventory: async () => unlimitedPasses,
  });
  const availabilityResult = await invoke(availability, request(undefined));
  const availabilityBody = availabilityResult.body as {
    available: boolean;
    passes: Array<{ passId: string; unlimitedInventory: boolean; available: boolean; remainingPasses: number | null }>;
  };

  assert.equal(availabilityBody.available, true);
  assert.deepEqual(availabilityBody.passes.map((pass) => ({
    passId: pass.passId,
    unlimitedInventory: pass.unlimitedInventory,
    available: pass.available,
    remainingPasses: pass.remainingPasses,
  })), [
    { passId: 'early', unlimitedInventory: false, available: false, remainingPasses: null },
    { passId: 'regular', unlimitedInventory: true, available: true, remainingPasses: null },
    { passId: 'duo', unlimitedInventory: true, available: true, remainingPasses: null },
    { passId: 'squad', unlimitedInventory: true, available: true, remainingPasses: null },
  ]);

  const purchases = [
    { ...validDuoPurchase, passId: 'regular', quantity: 1, duoConfirmed: false, duoWomenCount: 0, duoMenCount: 0 },
    validDuoPurchase,
    { ...validDuoPurchase, passId: 'squad', quantity: 1, duoConfirmed: false, duoWomenCount: 0, duoMenCount: 0 },
  ];
  for (const purchase of purchases) {
    const checkout = makeOrderHandler({ inventory: unlimitedPasses, mode: 'production' });
    const result = await invoke(checkout.handler, request(purchase));
    assert.equal(result.statusCode, 201, purchase.passId);
    assert.equal(checkout.providerCalls.length, 1, purchase.passId);
    assert.equal(checkout.providerCalls[0]?.url, 'https://api.cashfree.com/pg/orders');
  }
});

test('pass inventory RPC rows parse the explicit unlimited flag and paid totals', async () => {
  const rpcRows = availablePasses.map((pass) => ({
    pass_id: pass.passId,
    price_paise: pass.pricePaise,
    capacity: pass.capacity,
    unlimited_inventory: pass.unlimitedInventory,
    reserved_passes: pass.reservedPasses,
    remaining_passes: pass.remainingPasses,
    sales_open: pass.salesOpen,
    paid_booking_count: pass.paidBookingCount,
    paid_guest_count: pass.paidGuestCount,
    paid_revenue_paise: pass.paidRevenuePaise,
  }));
  const inventory = await readHouseOfStrangersPassInventory(async () => jsonResponse(rpcRows));

  assert.deepEqual(inventory, availablePasses);
});

test('unset capacity is not unlimited and cannot start checkout', async () => {
  const unsetPasses = availablePasses.map((pass) => ({
    ...pass,
    capacity: null,
    unlimitedInventory: false,
    remainingPasses: null,
  }));
  const availability = createHouseOfStrangersAvailabilityHandler({
    getCashfreeConfig: () => ({
      mode: 'production',
      apiBaseUrl: 'https://api.cashfree.com/pg',
      clientId: 'production-test-client',
      clientSecret: 'production-test-secret',
    }),
    getReadiness: async () => readyProduction,
    readPassInventory: async () => unsetPasses,
  });
  const availabilityResult = await invoke(availability, request(undefined));
  const availabilityBody = availabilityResult.body as {
    available: boolean;
    passes: Array<{ unlimitedInventory: boolean; available: boolean }>;
  };
  assert.equal(availabilityBody.available, false);
  assert.ok(availabilityBody.passes.every((pass) => !pass.unlimitedInventory && !pass.available));

  const checkout = makeOrderHandler({ inventory: unsetPasses, mode: 'production' });
  const checkoutResult = await invoke(checkout.handler, request(validDuoPurchase));
  assert.equal(checkoutResult.statusCode, 409);
  assert.equal(checkout.providerCalls.length, 0);
  assert.equal(checkout.databaseCalls.length, 0);
});

test('rejects invalid confirmation and unavailable stock before creating a Cashfree order', async () => {
  const invalid = makeOrderHandler();
  const invalidResult = await invoke(invalid.handler, request({ ...validDuoPurchase, duoMenCount: 1 }));
  assert.equal(invalidResult.statusCode, 400);
  assert.equal(invalid.providerCalls.length, 0);

  const soldOut = availablePasses.map((pass) =>
    pass.passId === 'duo' ? { ...pass, remainingPasses: 1 } : pass);
  const unavailable = makeOrderHandler({ inventory: soldOut });
  const unavailableResult = await invoke(unavailable.handler, request(validDuoPurchase));
  assert.equal(unavailableResult.statusCode, 409);
  assert.equal(unavailable.providerCalls.length, 0);
  assert.equal(unavailable.databaseCalls.length, 0);

  const raced = makeOrderHandler({ reserve: false });
  const racedResult = await invoke(raced.handler, request(validDuoPurchase));
  assert.equal(racedResult.statusCode, 400);
  assert.equal(raced.providerCalls.length, 0);
  assert.ok(raced.databaseCalls.some((call) => call.path.endsWith('/reserve_house_of_strangers_pass_booking')));
});

test('availability does not enable checkout when only Production readiness is reported', async () => {
  const productionReadyOrder = makeOrderHandler({ readiness: { ...readySandbox, mode: 'production' } });
  const orderResult = await invoke(productionReadyOrder.handler, request(validDuoPurchase));
  assert.equal(orderResult.statusCode, 503);
  assert.equal(productionReadyOrder.providerCalls.length, 0);

  const handler = createHouseOfStrangersAvailabilityHandler({
    getCashfreeConfig: () => ({
      mode: 'sandbox',
      clientId: 'sandbox-test-client',
      clientSecret: 'sandbox-test-secret',
    }),
    getReadiness: async () => ({ ...readySandbox, mode: 'production' }),
    readPassInventory: async () => availablePasses,
  });
  const result = await invoke(handler, request(undefined));
  const body = result.body as { available: boolean; realPaymentsEnabled: boolean; passes: Array<{ available: boolean }> };
  assert.equal(result.statusCode, 200);
  assert.equal(body.available, false);
  assert.equal(body.realPaymentsEnabled, false);
  assert.equal(body.passes.some((pass) => pass.available), false);
});

test('availability reports Production mode only when the live Cashfree readiness checks pass', async () => {
  const handler = createHouseOfStrangersAvailabilityHandler({
    getCashfreeConfig: () => ({
      mode: 'production',
      apiBaseUrl: 'https://api.cashfree.com/pg',
      clientId: 'production-test-client',
      clientSecret: 'production-test-secret',
    }),
    getReadiness: async () => readyProduction,
    readPassInventory: async () => availablePasses,
  });
  const result = await invoke(handler, request(undefined));
  const body = result.body as { available: boolean; mode: string | null; realPaymentsEnabled: boolean };
  assert.equal(body.available, true);
  assert.equal(body.mode, 'production');
  assert.equal(body.realPaymentsEnabled, true);
});
