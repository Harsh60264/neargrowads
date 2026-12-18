import type {
  CashfreeHttpHandler,
  CashfreeHttpRequest,
  CashfreeHttpResponse,
} from './cashfreePaymentRoutes.ts';

type AdminAction = 'view' | 'edit';
type BookingStatus = 'reserved' | 'paid' | 'failed' | 'refunded';
type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

interface HouseOfStrangersBooking {
  id: string;
  guestName: string;
  guestEmail: string;
  passId: string;
  passName: string;
  quantity: number;
  guestCount: number;
  amountPaise: number;
  paymentStatus: PaymentStatus;
  providerMode: 'live' | 'test';
  orderReference: string;
  paymentId: string | null;
  createdAt: string;
  checkedInAt: string | null;
  confirmationEmailSentAt: string | null;
}

export interface HouseOfStrangersBookingAdminDependencies {
  requirePermission(req: CashfreeHttpRequest, res: CashfreeHttpResponse, action: AdminAction): boolean;
  isSameOrigin(req: CashfreeHttpRequest): boolean;
  currentAdmin(req: CashfreeHttpRequest, res: CashfreeHttpResponse): { id: string } | undefined;
  databaseRequest(path: string, init?: RequestInit): Promise<Response>;
  writeAudit(actorId: string, bookingId: string, details: Record<string, unknown>): Promise<void>;
}

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function records(value: unknown): Record<string, unknown>[] | undefined {
  return Array.isArray(value) && value.every(isRecord) ? value : undefined;
}

function readBookingRows(value: unknown): Record<string, unknown>[] {
  const result = records(value);
  if (!result) throw new Error('House of Strangers bookings returned an invalid response.');
  return result;
}

function readBookingStatus(value: unknown): BookingStatus | undefined {
  return value === 'reserved' || value === 'paid' || value === 'failed' || value === 'refunded'
    ? value
    : undefined;
}

function readPaymentStatus(value: unknown): PaymentStatus | undefined {
  return value === 'pending' || value === 'paid' || value === 'failed' || value === 'refunded'
    ? value
    : undefined;
}

async function loadBookings(
  deps: HouseOfStrangersBookingAdminDependencies,
  bookingId?: string,
): Promise<HouseOfStrangersBooking[]> {
  const bookingQuery = new URLSearchParams({
    select: 'id,service_order_id,pass_id,quantity,amount_paise,booking_status,created_at,checked_in_at,confirmation_email_sent_at',
    order: 'created_at.desc',
    limit: bookingId ? '1' : '100',
    ...(bookingId ? { id: `eq.${bookingId}` } : {}),
  });
  const bookingResponse = await deps.databaseRequest(
    `rest/v1/house_of_strangers_bookings?${bookingQuery}`,
  );
  if (!bookingResponse.ok) throw new Error('House of Strangers bookings could not be loaded.');
  const bookingRows = readBookingRows(await bookingResponse.json());
  if (!bookingRows.length) return [];

  const orderIds = bookingRows.map((booking) => booking.service_order_id);
  if (orderIds.some((id) => typeof id !== 'string' || !uuidPattern.test(id))) {
    throw new Error('A House of Strangers booking has an invalid payment-order reference.');
  }
  const orderQuery = new URLSearchParams({
    select: 'id,order_reference,customer_name,customer_email,provider,provider_mode,provider_payment_id,payment_status,total_amount_paise,currency',
    id: `in.(${orderIds.join(',')})`,
  });
  const orderResponse = await deps.databaseRequest(`rest/v1/service_orders?${orderQuery}`);
  if (!orderResponse.ok) throw new Error('House of Strangers payment details could not be loaded.');
  const orderRows = readBookingRows(await orderResponse.json());
  const ordersById = new Map(orderRows.map((order) => [String(order.id), order]));

  return bookingRows.map((booking): HouseOfStrangersBooking => {
    const order = ordersById.get(String(booking.service_order_id));
    const bookingStatus = readBookingStatus(booking.booking_status);
    const paymentStatus = readPaymentStatus(order?.payment_status);
    const quantity = Number(booking.quantity);
    const amountPaise = Number(booking.amount_paise);
    const passId = booking.pass_id;
    const guestsPerPass = passId === 'early' || passId === 'regular' ? 1 :
      passId === 'duo' ? 2 : passId === 'squad' ? 4 : undefined;
    const statusMatches = (bookingStatus === 'reserved' && paymentStatus === 'pending') ||
      (bookingStatus === 'paid' && paymentStatus === 'refunded') ||
      bookingStatus === paymentStatus;
    if (!order || !bookingStatus || !paymentStatus || !statusMatches ||
      order.provider !== 'cashfree' ||
      (order.provider_mode !== 'live' && order.provider_mode !== 'test') ||
      order.currency !== 'INR' ||
      typeof order.order_reference !== 'string' ||
      typeof order.customer_name !== 'string' ||
      typeof order.customer_email !== 'string' ||
      typeof booking.id !== 'string' ||
      typeof booking.created_at !== 'string' ||
      typeof passId !== 'string' ||
      !Number.isSafeInteger(quantity) || quantity < 1 ||
      !Number.isSafeInteger(amountPaise) || amountPaise <= 0 ||
      Number(order.total_amount_paise) !== amountPaise ||
      guestsPerPass === undefined ||
      (booking.checked_in_at !== null && typeof booking.checked_in_at !== 'string') ||
      (booking.confirmation_email_sent_at !== null && typeof booking.confirmation_email_sent_at !== 'string')) {
      throw new Error('A House of Strangers booking does not match its verified payment record.');
    }
    return {
      id: booking.id,
      guestName: order.customer_name,
      guestEmail: order.customer_email,
      passId,
      passName: passId === 'early' ? 'Early Bird Entry' :
        passId === 'regular' ? 'Regular Entry' :
          passId === 'duo' ? 'Duo Pass' : 'Squad of 4',
      quantity,
      guestCount: quantity * guestsPerPass,
      amountPaise,
      paymentStatus,
      providerMode: order.provider_mode,
      orderReference: order.order_reference,
      paymentId: typeof order.provider_payment_id === 'string' ? order.provider_payment_id : null,
      createdAt: booking.created_at,
      checkedInAt: typeof booking.checked_in_at === 'string' ? booking.checked_in_at : null,
      confirmationEmailSentAt: typeof booking.confirmation_email_sent_at === 'string'
        ? booking.confirmation_email_sent_at
        : null,
    };
  });
}

export function createHouseOfStrangersBookingsReadHandler(
  deps: HouseOfStrangersBookingAdminDependencies,
): CashfreeHttpHandler {
  return async (req, res): Promise<void> => {
    res.setHeader('Cache-Control', 'no-store');
    if (!deps.requirePermission(req, res, 'view')) return;

    const rawBookingId = req.query?.bookingId;
    if (rawBookingId !== undefined &&
      (typeof rawBookingId !== 'string' || !uuidPattern.test(rawBookingId.trim()))) {
      res.status(400).json({ message: 'Enter a valid House of Strangers booking ID.' });
      return;
    }
    const bookingId = typeof rawBookingId === 'string' ? rawBookingId.trim() : undefined;
    try {
      res.json({ bookings: await loadBookings(deps, bookingId) });
    } catch (error) {
      console.error('[NearGrow Ads] House of Strangers booking list failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      res.status(503).json({ message: 'House of Strangers bookings could not be loaded.' });
    }
  };
}

export function createHouseOfStrangersCheckInHandler(
  deps: HouseOfStrangersBookingAdminDependencies,
): CashfreeHttpHandler {
  return async (req, res): Promise<void> => {
    res.setHeader('Cache-Control', 'no-store');
    if (!deps.requirePermission(req, res, 'edit')) return;
    if (!deps.isSameOrigin(req)) {
      res.status(403).json({ message: 'House of Strangers check-in can only be updated from this website.' });
      return;
    }

    const body = req.body;
    const bookingId = isRecord(body) && typeof body.bookingId === 'string'
      ? body.bookingId.trim()
      : '';
    const identity = deps.currentAdmin(req, res);
    if (!identity || !uuidPattern.test(bookingId)) {
      res.status(400).json({ message: 'Enter a valid House of Strangers booking ID.' });
      return;
    }

    let checkInRecorded = false;
    try {
      const response = await deps.databaseRequest('rest/v1/rpc/check_in_house_of_strangers_booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_booking_id: bookingId, p_actor_id: identity.id }),
      });
      if (!response.ok) throw new Error(`Booking check-in failed (${response.status}).`);
      const result: unknown = await response.json();
      if (result === 'not_found') {
        res.status(404).json({ message: 'No House of Strangers booking was found with that ID.' });
        return;
      }
      if (result === 'not_paid' || result === 'refunded' || result === 'not_live') {
        res.status(409).json({
          message: result === 'refunded'
            ? 'This booking was refunded and cannot be used for entry.'
            : result === 'not_live'
              ? 'Sandbox or non-Cashfree bookings cannot be used for event entry.'
              : 'This booking does not have a verified paid status.',
        });
        return;
      }
      if (result === 'already_checked_in') {
        res.status(409).json({ message: 'This booking has already been checked in.' });
        return;
      }
      if (result !== 'checked_in') {
        throw new Error('Booking check-in returned an invalid status.');
      }
      checkInRecorded = true;
      await deps.writeAudit(identity.id, bookingId, { bookingId });
      res.json({ status: 'checked_in', bookingId });
    } catch (error) {
      console.error('[NearGrow Ads] House of Strangers booking check-in failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      res.status(503).json({
        message: checkInRecorded
          ? 'Check-in was recorded, but the audit could not be confirmed. Refresh the booking before retrying.'
          : 'House of Strangers booking could not be checked in.',
      });
    }
  };
}
