import assert from 'node:assert/strict';
import test from 'node:test';
import { readHouseOfStrangersBookingPassId } from './houseOfStrangersBookingTracking.ts';

const hosOrder = {
  id: '123e4567-e89b-42d3-a456-426614174001',
  line_items: [{
    packageCode: 'HOS-EARLY',
    quantity: 1,
    unitPriceInr: 499,
    lineSubtotalInr: 499,
  }],
  total_amount_paise: 49_900,
  payment_status: 'paid',
};

test('paid House of Strangers tracking returns the unique booking ID as the entry pass', async () => {
  let requestPath = '';
  const bookingId = '123e4567-e89b-42d3-a456-426614174000';
  const result = await readHouseOfStrangersBookingPassId(hosOrder, async (path) => {
    requestPath = path;
    return new Response(JSON.stringify([{ id: bookingId }]), { status: 200 });
  });

  assert.equal(result, bookingId);
  assert.match(requestPath, /service_order_id=eq\.123e4567-e89b-42d3-a456-426614174001/);
  assert.match(requestPath, /booking_status=eq\.paid/);
});

test('tracking does not expose a pass for unpaid or refunded orders and rejects missing paid bookings', async () => {
  let requestCount = 0;
  const databaseRequest = async () => {
    requestCount += 1;
    return new Response(JSON.stringify([]), { status: 200 });
  };

  assert.equal(await readHouseOfStrangersBookingPassId({ ...hosOrder, payment_status: 'pending' }, databaseRequest), undefined);
  assert.equal(await readHouseOfStrangersBookingPassId({ ...hosOrder, payment_status: 'refunded' }, databaseRequest), undefined);
  assert.equal(requestCount, 0);
  await assert.rejects(readHouseOfStrangersBookingPassId(hosOrder, databaseRequest), /pass is unavailable/);
});

test('tracking does not query House of Strangers bookings for other Cashfree purchases', async () => {
  let requestCount = 0;
  const result = await readHouseOfStrangersBookingPassId({
    ...hosOrder,
    line_items: [{ packageCode: 'LOCAL-SEO', quantity: 1 }],
  }, async () => {
    requestCount += 1;
    return new Response('[]', { status: 200 });
  });
  assert.equal(result, undefined);
  assert.equal(requestCount, 0);
});
