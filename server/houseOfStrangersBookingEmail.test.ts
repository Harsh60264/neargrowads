import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildHouseOfStrangersConfirmationEmail,
  createHouseOfStrangersPaymentConfirmationHandler,
  sendHouseOfStrangersConfirmationEmail,
  type HouseOfStrangersConfirmationEmail,
} from './houseOfStrangersBookingEmail.ts';

const confirmation: HouseOfStrangersConfirmationEmail = {
  bookingId: '123e4567-e89b-42d3-a456-426614174000',
  customerName: 'Alex <Guest>',
  customerEmail: 'alex@example.com',
  passName: 'Duo Pass',
  quantity: 1,
  guestCount: 2,
  amountPaise: 119_900,
  orderReference: 'NGO-000000000000400080000000',
  paymentId: 'cashfree-payment-123',
  paymentDate: '2026-12-18T12:00:00.000Z',
};

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
}

function paidOrder() {
  return {
    id: 'database-order-id',
    order_reference: confirmation.orderReference,
    customer_name: confirmation.customerName,
    customer_email: confirmation.customerEmail,
    provider: 'cashfree',
    provider_mode: 'live',
    provider_payment_id: confirmation.paymentId,
    payment_status: 'paid',
    total_amount_paise: confirmation.amountPaise,
    currency: 'INR',
    paid_at: confirmation.paymentDate,
  };
}

function paidBooking(confirmationEmailSentAt: string | null = null) {
  return {
    id: confirmation.bookingId,
    pass_id: 'duo',
    quantity: 1,
    amount_paise: confirmation.amountPaise,
    booking_status: 'paid',
    confirmation_email_sent_at: confirmationEmailSentAt,
  };
}

function verifiedOrder() {
  return {
    id: 'database-order-id',
    orderReference: confirmation.orderReference,
    providerPaymentId: confirmation.paymentId,
    amountPaise: confirmation.amountPaise,
    providerMode: 'live',
    lineItems: [{
      packageCode: 'HOS-DUO',
      quantity: 1,
      unitPriceInr: 1199,
      lineSubtotalInr: 1199,
    }],
  };
}

test('confirmation email contains payment proof and a safe booking-ID entry pass', () => {
  const email = buildHouseOfStrangersConfirmationEmail(confirmation);

  assert.match(email.subject, new RegExp(confirmation.bookingId));
  assert.match(email.html, /Alex &lt;Guest&gt;/);
  assert.doesNotMatch(email.html, /Alex <Guest>/);
  assert.match(email.text, /Amount paid: ₹1,199/);
  assert.match(email.text, new RegExp(`Cashfree payment ID: ${confirmation.paymentId}`));
  assert.match(email.text, new RegExp(`Booking ID \\/ entry pass: ${confirmation.bookingId}`));
  assert.match(email.text, /Age group: 18–35 years only\./);
  assert.match(email.text, /Alcohol, if available, is charged separately\. It is not included in the pass price\./);
  assert.match(email.html, /Age group: 18–35 years only\./);
  assert.match(email.html, /Alcohol, if available, is charged separately\. It is not included in the pass price\./);
});

test('Resend request uses the booking ID as an idempotency key without sending a real email', async () => {
  let requestUrl = '';
  let requestInit: RequestInit | undefined;
  await sendHouseOfStrangersConfirmationEmail(
    confirmation,
    'test-api-key',
    'NearGrow Ads <events@example.com>',
    async (input, init) => {
      requestUrl = String(input);
      requestInit = init;
      return new Response(null, { status: 202 });
    },
  );

  assert.equal(requestUrl, 'https://api.resend.com/emails');
  const headers = new Headers(requestInit?.headers);
  assert.equal(headers.get('Idempotency-Key'), `house-of-strangers-booking-${confirmation.bookingId}`);
  const body = JSON.parse(String(requestInit?.body)) as Record<string, unknown>;
  assert.deepEqual(body.to, [confirmation.customerEmail]);
  assert.match(String(body.text), new RegExp(confirmation.paymentId));
});

test('verified mocked Cashfree order sends a confirmation once and records provider acceptance', async () => {
  let booking = paidBooking();
  const requests: string[] = [];
  const sentEmails: HouseOfStrangersConfirmationEmail[] = [];
  const handler = createHouseOfStrangersPaymentConfirmationHandler({
    databaseRequest: async (path, init) => {
      requests.push(`${init?.method || 'GET'} ${path}`);
      if (path.includes('service_orders?')) return jsonResponse([paidOrder()]);
      if (path.includes('house_of_strangers_bookings?') && init?.method === 'PATCH') {
        booking = { ...booking, confirmation_email_sent_at: '2026-12-18T12:00:00.000Z' };
        return jsonResponse([booking]);
      }
      if (path.includes('house_of_strangers_bookings?')) return jsonResponse([booking]);
      throw new Error(`Unexpected request: ${path}`);
    },
    sendEmail: async (email) => { sentEmails.push(email); },
    now: () => '2026-12-18T12:00:00.000Z',
  });

  await handler(verifiedOrder());
  await handler(verifiedOrder());

  assert.equal(sentEmails.length, 1);
  assert.equal(sentEmails[0]?.bookingId, confirmation.bookingId);
  assert.equal(sentEmails[0]?.guestCount, 2);
  assert.equal(sentEmails[0]?.paymentId, confirmation.paymentId);
  assert.equal(requests.filter((request) => request.startsWith('PATCH ')).length, 1);
});

test('sandbox, noncanonical payment attempts, and refunded bookings cannot issue confirmations', async () => {
  let sentCount = 0;
  let booking = paidBooking();
  const handler = createHouseOfStrangersPaymentConfirmationHandler({
    databaseRequest: async (path) => {
      if (path.includes('service_orders?')) return jsonResponse([paidOrder()]);
      return jsonResponse([booking]);
    },
    sendEmail: async () => { sentCount += 1; },
  });

  await handler({ ...verifiedOrder(), providerMode: 'test' });
  await handler({ ...verifiedOrder(), providerPaymentId: 'another-payment-id' });
  booking = { ...paidBooking(), booking_status: 'refunded' };
  await assert.rejects(handler(verifiedOrder()), /does not match the verified payment/);
  assert.equal(sentCount, 0);
});
