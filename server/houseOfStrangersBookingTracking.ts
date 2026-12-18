import { getHouseOfStrangersPurchase } from './houseOfStrangersBookingEmail.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export async function readHouseOfStrangersBookingPassId(
  order: {
    id: string;
    line_items: unknown;
    total_amount_paise: unknown;
    payment_status: unknown;
  },
  databaseRequest: (path: string, init?: RequestInit) => Promise<Response>,
): Promise<string | undefined> {
  if (order.payment_status !== 'paid' ||
    !getHouseOfStrangersPurchase(order.line_items, Number(order.total_amount_paise))) return undefined;
  const query = new URLSearchParams({
    select: 'id',
    service_order_id: `eq.${order.id}`,
    booking_status: 'eq.paid',
    limit: '1',
  });
  const response = await databaseRequest(`rest/v1/house_of_strangers_bookings?${query}`);
  if (!response.ok) throw new Error('The paid House of Strangers booking pass could not be loaded.');
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || rows.length !== 1 || !isRecord(rows[0]) ||
    typeof rows[0].id !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(rows[0].id)) {
    throw new Error('The paid House of Strangers booking pass is unavailable.');
  }
  return rows[0].id;
}
