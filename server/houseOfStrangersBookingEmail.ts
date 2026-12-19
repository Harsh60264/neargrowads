import {
  formatHouseOfStrangersPrice,
  HOUSE_OF_STRANGERS_EVENT_CONDITIONS,
  getHouseOfStrangersPass,
} from '../src/data/houseOfStrangers.ts';

export interface VerifiedHouseOfStrangersOrder {
  id: string;
  orderReference: string;
  providerPaymentId: string;
  amountPaise: number;
  providerMode: string;
  lineItems: unknown;
}

export interface HouseOfStrangersConfirmationEmail {
  bookingId: string;
  customerName: string;
  customerEmail: string;
  passName: string;
  quantity: number;
  guestCount: number;
  amountPaise: number;
  orderReference: string;
  paymentId: string;
  paymentDate: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function records(value: unknown): Record<string, unknown>[] | undefined {
  return Array.isArray(value) && value.every(isRecord) ? value : undefined;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] || character);
}

export function getHouseOfStrangersPurchase(lineItems: unknown, amountPaise: number) {
  if (!Array.isArray(lineItems) || lineItems.length !== 1 || !isRecord(lineItems[0])) return undefined;
  const item = lineItems[0];
  if (typeof item.packageCode !== 'string' || !Number.isSafeInteger(item.quantity)) return undefined;
  const pass = [
    'early',
    'regular',
    'duo',
    'squad',
  ].map(getHouseOfStrangersPass).find((candidate) => candidate?.code === item.packageCode);
  const quantity = Number(item.quantity);
  if (!pass || quantity < 1 || quantity > 99 ||
    item.unitPriceInr !== pass.pricePaise / 100 ||
    item.lineSubtotalInr !== amountPaise / 100 ||
    amountPaise !== pass.pricePaise * quantity) return undefined;
  return { pass, quantity };
}

export function buildHouseOfStrangersConfirmationEmail(email: HouseOfStrangersConfirmationEmail): {
  subject: string;
  html: string;
  text: string;
} {
  const amount = formatHouseOfStrangersPrice(email.amountPaise);
  const paymentDate = new Date(email.paymentDate).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });
  const escaped = {
    name: escapeHtml(email.customerName),
    pass: escapeHtml(email.passName),
    bookingId: escapeHtml(email.bookingId),
    orderReference: escapeHtml(email.orderReference),
    paymentId: escapeHtml(email.paymentId),
    paymentDate: escapeHtml(paymentDate),
  };
  const subject = `House of Strangers payment receipt and booking — ${email.bookingId}`;
  const text = [
    'House of Strangers booking confirmed',
    `Hello ${email.customerName},`,
    'Payment receipt (not a tax invoice)',
    `Receipt reference: ${email.bookingId}`,
    `Payment date: ${paymentDate} IST`,
    `Pass: ${email.passName}`,
    `Quantity: ${email.quantity}`,
    `Guests: ${email.guestCount}`,
    `Amount paid: ${amount}`,
    `Cashfree order reference: ${email.orderReference}`,
    `Cashfree payment ID: ${email.paymentId}`,
    `Booking ID / entry pass: ${email.bookingId}`,
    ...HOUSE_OF_STRANGERS_EVENT_CONDITIONS,
    'Show your booking ID to event staff at entry. Staff will verify the paid booking and mark it checked in.',
  ].join('\n');

  return {
    subject,
    html: `<!doctype html><html lang="en"><body style="font-family:Arial,Helvetica,sans-serif;color:#14251A"><h1>House of Strangers booking confirmed</h1><p>Hello ${escaped.name},</p><p>Your payment has been verified by Cashfree and your entry booking is confirmed.</p><h2>Payment receipt <small>(not a tax invoice)</small></h2><p><strong>Receipt reference:</strong> ${escaped.bookingId}<br><strong>Payment date:</strong> ${escaped.paymentDate} IST<br><strong>Amount paid:</strong> ${escapeHtml(amount)} INR</p><p><strong>Pass:</strong> ${escaped.pass}<br><strong>Quantity:</strong> ${email.quantity}<br><strong>Guests:</strong> ${email.guestCount}</p><p><strong>Cashfree order reference:</strong> ${escaped.orderReference}<br><strong>Cashfree payment ID:</strong> ${escaped.paymentId}</p><p><strong>Booking ID / entry pass:</strong> ${escaped.bookingId}</p><h2>Event conditions</h2><ul>${HOUSE_OF_STRANGERS_EVENT_CONDITIONS.map((condition) => `<li>${escapeHtml(condition)}</li>`).join('')}</ul><p>Show your booking ID to event staff at entry. Staff will verify the paid booking and mark it checked in.</p></body></html>`,
    text,
  };
}

export async function sendHouseOfStrangersConfirmationEmail(
  email: HouseOfStrangersConfirmationEmail,
  apiKey: string,
  from: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  if (!apiKey || !from || /[\r\n]/.test(from)) {
    throw new Error('House of Strangers booking confirmation email is not configured.');
  }
  let response: Response;
  try {
    response = await fetcher('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `house-of-strangers-booking-${email.bookingId}`,
      },
      body: JSON.stringify({
        from,
        to: [email.customerEmail],
        ...buildHouseOfStrangersConfirmationEmail(email),
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new Error('House of Strangers booking confirmation email delivery could not be confirmed.');
  }
  if (!response.ok) {
    throw new Error('House of Strangers booking confirmation email delivery was rejected.');
  }
}

export function createHouseOfStrangersPaymentConfirmationHandler(deps: {
  databaseRequest(path: string, init?: RequestInit): Promise<Response>;
  sendEmail(email: HouseOfStrangersConfirmationEmail): Promise<void>;
  now?: () => string;
}): (verified: VerifiedHouseOfStrangersOrder) => Promise<void> {
  return async (verified): Promise<void> => {
    if (verified.providerMode !== 'live') return;
    const purchase = getHouseOfStrangersPurchase(verified.lineItems, verified.amountPaise);
    if (!purchase) return;

    const orderQuery = new URLSearchParams({
      select: 'id,order_reference,customer_name,customer_email,provider,provider_mode,provider_payment_id,payment_status,total_amount_paise,currency,paid_at',
      id: `eq.${verified.id}`,
      limit: '1',
    });
    const orderResponse = await deps.databaseRequest(`rest/v1/service_orders?${orderQuery}`);
    if (!orderResponse.ok) throw new Error('Verified House of Strangers payment could not be loaded.');
    const orders = records(await orderResponse.json());
    const order = orders?.[0];
    if (!order || order.id !== verified.id ||
      order.order_reference !== verified.orderReference ||
      order.provider !== 'cashfree' ||
      order.provider_mode !== 'live' ||
      order.currency !== 'INR' ||
      order.payment_status !== 'paid' ||
      order.provider_payment_id !== verified.providerPaymentId ||
      Number(order.total_amount_paise) !== verified.amountPaise ||
      typeof order.customer_name !== 'string' ||
      typeof order.customer_email !== 'string' ||
      typeof order.paid_at !== 'string' || !Number.isFinite(Date.parse(order.paid_at))) {
      return;
    }

    const bookingQuery = new URLSearchParams({
      select: 'id,pass_id,quantity,amount_paise,booking_status,confirmation_email_sent_at',
      service_order_id: `eq.${verified.id}`,
      limit: '1',
    });
    const bookingResponse = await deps.databaseRequest(`rest/v1/house_of_strangers_bookings?${bookingQuery}`);
    if (!bookingResponse.ok) throw new Error('The confirmed House of Strangers booking could not be loaded.');
    const bookings = records(await bookingResponse.json());
    const booking = bookings?.[0];
    if (!booking || typeof booking.id !== 'string' ||
      booking.pass_id !== purchase.pass.id ||
      Number(booking.quantity) !== purchase.quantity ||
      Number(booking.amount_paise) !== verified.amountPaise ||
      booking.booking_status !== 'paid' ||
      (booking.confirmation_email_sent_at !== null && typeof booking.confirmation_email_sent_at !== 'string')) {
      throw new Error('The confirmed House of Strangers booking does not match the verified payment.');
    }
    if (typeof booking.confirmation_email_sent_at === 'string') return;

    await deps.sendEmail({
      bookingId: booking.id,
      customerName: order.customer_name,
      customerEmail: order.customer_email,
      passName: purchase.pass.name,
      quantity: purchase.quantity,
      guestCount: purchase.quantity * purchase.pass.guestsPerPass,
      amountPaise: verified.amountPaise,
      orderReference: verified.orderReference,
      paymentId: verified.providerPaymentId,
      paymentDate: order.paid_at,
    });

    const sentAt = (deps.now || (() => new Date().toISOString()))();
    const sentQuery = new URLSearchParams({
      id: `eq.${booking.id}`,
      booking_status: 'eq.paid',
      confirmation_email_sent_at: 'is.null',
    });
    const sentResponse = await deps.databaseRequest(
      `rest/v1/house_of_strangers_bookings?${sentQuery}`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ confirmation_email_sent_at: sentAt, updated_at: sentAt }),
      },
    );
    if (!sentResponse.ok) throw new Error('Booking confirmation email status could not be saved.');
    const updatedBookings = records(await sentResponse.json());
    if (!updatedBookings) throw new Error('Booking confirmation email status returned an invalid response.');
    if (updatedBookings.length === 0) {
      const currentQuery = new URLSearchParams({
        select: 'confirmation_email_sent_at',
        id: `eq.${booking.id}`,
        limit: '1',
      });
      const currentResponse = await deps.databaseRequest(`rest/v1/house_of_strangers_bookings?${currentQuery}`);
      if (!currentResponse.ok) throw new Error('Booking confirmation email status could not be verified.');
      const currentBookings = records(await currentResponse.json());
      if (typeof currentBookings?.[0]?.confirmation_email_sent_at !== 'string') {
        throw new Error('Booking confirmation email status could not be verified.');
      }
    } else if (updatedBookings.length !== 1) {
      throw new Error('Booking confirmation email status updated an unexpected number of bookings.');
    }
  };
}
