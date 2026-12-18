import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createHouseOfStrangersInventoryReadHandler,
  createHouseOfStrangersInventoryUpdateHandler,
  type HouseOfStrangersAdminDependencies,
} from './houseOfStrangersAdmin.ts';
import type {
  CashfreeHttpHandler,
  CashfreeHttpRequest,
  CashfreeHttpResponse,
} from './cashfreePaymentRoutes.ts';
import type { HouseOfStrangersPassInventory } from './houseOfStrangersRoutes.ts';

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

function request(body?: unknown): CashfreeHttpRequest {
  return {
    body,
    header: () => undefined,
    ip: '127.0.0.1',
    socket: { remoteAddress: '127.0.0.1' },
  };
}

async function invoke(handler: CashfreeHttpHandler, req: CashfreeHttpRequest) {
  const res = new MockResponse();
  await handler(req, res);
  return res;
}

const inventory: HouseOfStrangersPassInventory[] = [
  { passId: 'early', pricePaise: 49_900, capacity: null, unlimitedInventory: false, reservedPasses: 0, remainingPasses: null, salesOpen: false, paidBookingCount: 0, paidGuestCount: 0, paidRevenuePaise: 0 },
  { passId: 'regular', pricePaise: 69_900, capacity: null, unlimitedInventory: false, reservedPasses: 0, remainingPasses: null, salesOpen: false, paidBookingCount: 0, paidGuestCount: 0, paidRevenuePaise: 0 },
  { passId: 'duo', pricePaise: 119_900, capacity: null, unlimitedInventory: false, reservedPasses: 0, remainingPasses: null, salesOpen: false, paidBookingCount: 0, paidGuestCount: 0, paidRevenuePaise: 0 },
  { passId: 'squad', pricePaise: 199_900, capacity: null, unlimitedInventory: false, reservedPasses: 0, remainingPasses: null, salesOpen: false, paidBookingCount: 0, paidGuestCount: 0, paidRevenuePaise: 0 },
];

function dependencies(overrides: Partial<HouseOfStrangersAdminDependencies> = {}) {
  const databaseCalls: Array<{ path: string; init?: RequestInit }> = [];
  const audits: Array<{ actorId: string; details: Record<string, unknown> }> = [];
  let reauthenticated = false;
  const deps: HouseOfStrangersAdminDependencies = {
    requireOwner: () => true,
    isSameOrigin: () => true,
    currentAdmin: () => ({ id: 'primary-owner-id' }),
    reauthenticate: async () => {
      reauthenticated = true;
      return true;
    },
    readPassInventory: async () => inventory,
    databaseRequest: async (path, init) => {
      databaseCalls.push({ path, init });
      return new Response('true', { status: 200 });
    },
    writeAudit: async (actorId, details) => {
      audits.push({ actorId, details });
    },
    ...overrides,
  };
  return { deps, databaseCalls, audits, wasReauthenticated: () => reauthenticated };
}

test('inventory read requires an owner session and exposes only pass inventory', async () => {
  const owner = dependencies();
  const result = await invoke(createHouseOfStrangersInventoryReadHandler(owner.deps), request());
  assert.equal(result.statusCode, 200);
  assert.equal((result.body as { inventory: unknown[] }).inventory.length, 4);
  assert.equal(result.headers.get('cache-control'), 'no-store');

  const denied = dependencies({ requireOwner: (_req, res) => {
    res.status(403).json({ message: 'forbidden' });
    return false;
  } });
  const deniedResult = await invoke(createHouseOfStrangersInventoryReadHandler(denied.deps), request());
  assert.equal(deniedResult.statusCode, 403);
});

test('inventory update requires same-origin owner reauthentication and writes an audited RPC change', async () => {
  const setup = dependencies();
  const result = await invoke(createHouseOfStrangersInventoryUpdateHandler(setup.deps), request({
    passId: 'duo',
    capacity: 120,
    unlimitedInventory: false,
    salesOpen: true,
    currentPassword: 'owner-password',
  }));
  const body = JSON.parse(String(setup.databaseCalls[0]?.init?.body)) as Record<string, unknown>;

  assert.equal(result.statusCode, 200);
  assert.equal(setup.wasReauthenticated(), true);
  assert.equal(setup.databaseCalls[0]?.path, 'rest/v1/rpc/update_house_of_strangers_pass_inventory');
  assert.deepEqual(body, {
    p_pass_id: 'duo',
    p_capacity: 120,
    p_unlimited_inventory: false,
    p_sales_open: true,
  });
  assert.deepEqual(setup.audits, [{
    actorId: 'primary-owner-id',
    details: { passId: 'duo', capacity: 120, unlimitedInventory: false, salesOpen: true },
  }]);
});

test('inventory cannot be opened unless a capacity or explicit unlimited mode is set', async () => {
  const noCapacity = dependencies();
  const noCapacityResult = await invoke(createHouseOfStrangersInventoryUpdateHandler(noCapacity.deps), request({
    passId: 'early',
    capacity: null,
    unlimitedInventory: false,
    salesOpen: true,
    currentPassword: 'owner-password',
  }));
  assert.equal(noCapacityResult.statusCode, 409);
  assert.equal(noCapacity.databaseCalls.length, 0);
  assert.equal(noCapacity.wasReauthenticated(), false);

  const unlimited = dependencies();
  const unlimitedResult = await invoke(createHouseOfStrangersInventoryUpdateHandler(unlimited.deps), request({
    passId: 'early',
    capacity: null,
    unlimitedInventory: true,
    salesOpen: true,
    currentPassword: 'owner-password',
  }));
  assert.equal(unlimitedResult.statusCode, 200);
  const unlimitedBody = JSON.parse(String(unlimited.databaseCalls[0]?.init?.body)) as Record<string, unknown>;
  assert.deepEqual(unlimitedBody, {
    p_pass_id: 'early',
    p_capacity: null,
    p_unlimited_inventory: true,
    p_sales_open: true,
  });

  const inconsistent = dependencies();
  const inconsistentResult = await invoke(createHouseOfStrangersInventoryUpdateHandler(inconsistent.deps), request({
    passId: 'early',
    capacity: 10,
    unlimitedInventory: true,
    salesOpen: true,
    currentPassword: 'owner-password',
  }));
  assert.equal(inconsistentResult.statusCode, 400);
  assert.equal(inconsistent.databaseCalls.length, 0);

  const belowReserved = dependencies({
    databaseRequest: async () => new Response('false', { status: 200 }),
  });
  const belowReservedResult = await invoke(createHouseOfStrangersInventoryUpdateHandler(belowReserved.deps), request({
    passId: 'early',
    capacity: 0,
    unlimitedInventory: false,
    salesOpen: false,
    currentPassword: 'owner-password',
  }));
  assert.equal(belowReservedResult.statusCode, 409);
  assert.equal(belowReserved.audits.length, 0);
});
