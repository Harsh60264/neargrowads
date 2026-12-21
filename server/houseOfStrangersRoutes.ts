import {
  HOUSE_OF_STRANGERS_PASSES,
  getHouseOfStrangersPass,
  type HouseOfStrangersPassId,
} from '../src/data/houseOfStrangers.ts';
import {
  createCashfreeOrderHandler,
  type CashfreeHttpHandler,
  type CashfreeHttpRequest,
  type CashfreeHttpResponse,
  type CashfreeServerConfig,
} from './cashfreePaymentRoutes.ts';
import {
  isCashfreeProductionCheckoutReady,
  isCashfreeSandboxCheckoutReady,
  type CashfreeGatewayReadiness,
} from './cashfreeAdmin.ts';
import { InvalidServiceEnquiryError, type ServiceOrderInput, type ServiceOrderLine } from './serviceOrders.ts';

export interface HouseOfStrangersPassInventory {
  passId: HouseOfStrangersPassId;
  pricePaise: number;
  capacity: number | null;
  unlimitedInventory: boolean;
  reservedPasses: number;
  remainingPasses: number | null;
  salesOpen: boolean;
  paidBookingCount: number;
  paidGuestCount: number;
  paidRevenuePaise: number;
}

export interface HouseOfStrangersPurchase {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  passId: HouseOfStrangersPassId;
  quantity: number;
  ageConfirmed: true;
  duoConfirmed: boolean;
  duoWomenCount: number;
  duoMenCount: number;
  privacyAccepted: true;
}

export interface HouseOfStrangersRouteDependencies {
  getCashfreeConfig(): CashfreeServerConfig | undefined;
  getReadiness(): Promise<CashfreeGatewayReadiness>;
  readPassInventory(): Promise<HouseOfStrangersPassInventory[]>;
  databaseRequest(path: string, init?: RequestInit): Promise<Response>;
  getReturnUrl(orderReference: string): string;
  allowOrder(req: CashfreeHttpRequest, res: CashfreeHttpResponse): boolean;
  fetcher?: typeof fetch;
  createId?: () => string;
  now?: () => number;
}

export interface HouseOfStrangersAvailabilityDependencies {
  getCashfreeConfig(): CashfreeServerConfig | undefined;
  getReadiness(): Promise<CashfreeGatewayReadiness>;
  readPassInventory(): Promise<HouseOfStrangersPassInventory[]>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function parseHouseOfStrangersPurchase(value: unknown): HouseOfStrangersPurchase | undefined {
  if (!isRecord(value)) return undefined;
  const passId = typeof value.passId === 'string' ? value.passId : '';
  const pass = getHouseOfStrangersPass(passId);
  const customerName = typeof value.customerName === 'string' ? value.customerName.trim() : '';
  const customerEmail = typeof value.customerEmail === 'string'
    ? value.customerEmail.trim().toLowerCase()
    : '';
  const customerPhone = typeof value.customerPhone === 'string' ? value.customerPhone.trim() : '';
  const quantity = value.quantity;
  const duoWomenCount = value.duoWomenCount;
  const duoMenCount = value.duoMenCount;
  const duo = passId === 'duo';

  if (!pass || pass.soldOut || customerName.length < 2 || customerName.length > 120 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(customerEmail) || customerEmail.length > 255 ||
    !/^[+0-9().\s-]{7,25}$/.test(customerPhone) ||
    !Number.isInteger(quantity) || Number(quantity) < 1 || Number(quantity) > 99 ||
    value.ageConfirmed !== true || value.privacyAccepted !== true ||
    !Number.isInteger(duoWomenCount) || !Number.isInteger(duoMenCount) ||
    Number(duoWomenCount) < 0 || Number(duoMenCount) < 0) return undefined;

  if (duo) {
    if (value.duoConfirmed !== true ||
      duoWomenCount !== quantity || duoMenCount !== quantity) return undefined;
  } else if (value.duoConfirmed === true || duoWomenCount !== 0 || duoMenCount !== 0) {
    return undefined;
  }

  return {
    customerName,
    customerEmail,
    customerPhone,
    passId: pass.id,
    quantity: Number(quantity),
    ageConfirmed: true,
    duoConfirmed: duo,
    duoWomenCount: Number(duoWomenCount),
    duoMenCount: Number(duoMenCount),
    privacyAccepted: true,
  };
}

function cashfreeReady(
  config: CashfreeServerConfig | undefined,
  readiness: CashfreeGatewayReadiness,
): boolean {
  if (!config) return false;
  const mode = config.mode || 'sandbox';
  if (readiness.mode !== mode) return false;
  return mode === 'production'
    ? isCashfreeProductionCheckoutReady(readiness)
    : isCashfreeSandboxCheckoutReady(readiness);
}

function isAvailable(
  pass: HouseOfStrangersPassInventory | undefined,
  passId: HouseOfStrangersPassId,
  quantity: number,
): boolean {
  const cataloguePass = getHouseOfStrangersPass(passId);
  return Boolean(pass && cataloguePass && !cataloguePass.soldOut &&
    pass.pricePaise === cataloguePass.pricePaise &&
    pass.salesOpen &&
    (pass.unlimitedInventory ||
      (pass.capacity !== null &&
        pass.remainingPasses !== null &&
        pass.remainingPasses >= quantity)));
}

export function createHouseOfStrangersAvailabilityHandler(
  deps: HouseOfStrangersAvailabilityDependencies,
): CashfreeHttpHandler {
  return async (_req, res): Promise<void> => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const [inventory, readiness] = await Promise.all([
        deps.readPassInventory(),
        deps.getReadiness(),
      ]);
      const config = deps.getCashfreeConfig();
      const paymentAvailable = cashfreeReady(config, readiness);
      const passes = HOUSE_OF_STRANGERS_PASSES.map((pass) => {
        const row = inventory.find((entry) => entry.passId === pass.id);
        const configured = Boolean(row && row.pricePaise === pass.pricePaise);
        return {
          passId: pass.id,
          pricePaise: pass.pricePaise,
          unlimitedInventory: configured ? row?.unlimitedInventory === true : false,
          remainingPasses: configured ? row?.remainingPasses ?? null : null,
          available: paymentAvailable && isAvailable(row, pass.id, 1),
        };
      });
      res.status(200).json({
        available: passes.some((pass) => pass.available),
        mode: paymentAvailable ? config?.mode || 'sandbox' : null,
        realPaymentsEnabled: paymentAvailable && config?.mode === 'production',
        passes,
        message: passes.some((pass) => pass.available)
          ? 'Cashfree checkout is available.'
          : 'Bookings are not open yet.',
      });
    } catch (error) {
      console.error('[NearGrow Ads] House of Strangers availability lookup failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      res.status(503).json({ message: 'Booking availability is temporarily unavailable.' });
    }
  };
}

export function createHouseOfStrangersCashfreeOrderHandler(
  deps: HouseOfStrangersRouteDependencies,
): CashfreeHttpHandler {
  const createOrder = createCashfreeOrderHandler({
    getConfig: deps.getCashfreeConfig,
    getReadiness: deps.getReadiness,
    getReturnUrl: deps.getReturnUrl,
    returnUrlPath: '/houseofstrangers',
    returnUrlQueryParameter: 'cashfree_order_id',
    providerOrderNote: 'House of Strangers NYE 2027 pass booking',
    databaseRequest: deps.databaseRequest,
    allowOrder: () => true,
    fetcher: deps.fetcher,
    createId: deps.createId,
    now: deps.now,
    prepareOrder: (value) => {
      const purchase = parseHouseOfStrangersPurchase(value);
      if (!purchase) return undefined;
      const pass = getHouseOfStrangersPass(purchase.passId);
      if (!pass) return undefined;
      const amountPaise = pass.pricePaise * purchase.quantity;
      const amountInr = amountPaise / 100;
      const providerMode = deps.getCashfreeConfig()?.mode === 'production' ? 'live' : 'test';
      const input: ServiceOrderInput = {
        customerName: purchase.customerName,
        customerEmail: purchase.customerEmail,
        customerPhone: purchase.customerPhone,
        customerBusinessName: 'House of Strangers',
        onboardingNotes: 'House of Strangers pass booking',
        consent: true,
        packages: [],
      };
      const lineItems: ServiceOrderLine[] = [{
        packageId: pass.code,
        packageCode: pass.code,
        title: pass.name,
        billingType: 'one_time',
        billingArrangement: 'one_time',
        quantity: purchase.quantity,
        originalPriceInr: amountInr,
        unitPriceInr: pass.pricePaise / 100,
        lineSubtotalInr: amountInr,
      }];
      return {
        input,
        lineItems,
        amountPaise,
        fingerprint: {
          event: 'house-of-strangers-nye-2027',
          customerName: purchase.customerName,
          customerEmail: purchase.customerEmail,
          customerPhone: purchase.customerPhone,
          passId: purchase.passId,
          quantity: purchase.quantity,
          amountPaise,
          ageConfirmed: purchase.ageConfirmed,
          duoConfirmed: purchase.duoConfirmed,
          duoWomenCount: purchase.duoWomenCount,
          duoMenCount: purchase.duoMenCount,
          privacyAccepted: purchase.privacyAccepted,
        },
        persistDetails: async (serviceOrderId) => {
          const response = await deps.databaseRequest('rest/v1/rpc/reserve_house_of_strangers_pass_booking', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              p_service_order_id: serviceOrderId,
              p_pass_id: purchase.passId,
              p_quantity: purchase.quantity,
              p_age_confirmed: purchase.ageConfirmed,
              p_duo_confirmed: purchase.duoConfirmed,
              p_duo_women_count: purchase.duoWomenCount,
              p_duo_men_count: purchase.duoMenCount,
              p_amount_paise: amountPaise,
              p_provider_mode: providerMode,
            }),
          });
          if (!response.ok) throw new Error('The pass reservation could not be saved securely.');
          if (await response.json() !== true) {
            throw new InvalidServiceEnquiryError('This pass is no longer available. Refresh availability and try again.');
          }
        },
      };
    },
  });

  return async (req, res): Promise<void> => {
    res.setHeader('Cache-Control', 'no-store');
    if (!deps.allowOrder(req, res)) return;
    const purchase = parseHouseOfStrangersPurchase(req.body);
    if (!purchase) {
      res.status(400).json({
        message: 'Enter valid guest details, confirm the age and privacy requirements, and match the Duo Pass guest counts.',
      });
      return;
    }
    let inventory: HouseOfStrangersPassInventory[];
    try {
      inventory = await deps.readPassInventory();
    } catch (error) {
      console.error('[NearGrow Ads] House of Strangers pass stock lookup failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      res.status(503).json({ message: 'Pass availability could not be checked. No payment was started.' });
      return;
    }
    if (!isAvailable(
      inventory.find((entry) => entry.passId === purchase.passId),
      purchase.passId,
      purchase.quantity,
    )) {
      res.status(409).json({ message: 'This pass is not available for booking right now.' });
      return;
    }
    await createOrder(req, res);
  };
}

export async function readHouseOfStrangersPassInventory(
  databaseRequest: (path: string, init?: RequestInit) => Promise<Response>,
): Promise<HouseOfStrangersPassInventory[]> {
  const response = await databaseRequest('rest/v1/rpc/read_house_of_strangers_pass_availability', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  if (!response.ok) throw new Error(`Pass inventory lookup failed (${response.status}).`);
  const value: unknown = await response.json();
  if (!Array.isArray(value) || value.length !== HOUSE_OF_STRANGERS_PASSES.length) {
    throw new Error('Pass inventory response is incomplete.');
  }
  const rows: HouseOfStrangersPassInventory[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.pass_id !== 'string' ||
      !HOUSE_OF_STRANGERS_PASSES.some((pass) => pass.id === entry.pass_id) ||
      typeof entry.price_paise !== 'number' || !Number.isSafeInteger(entry.price_paise) ||
      (entry.capacity !== null && (!Number.isSafeInteger(entry.capacity) || Number(entry.capacity) < 0)) ||
      typeof entry.unlimited_inventory !== 'boolean' ||
      (entry.unlimited_inventory && entry.capacity !== null) ||
      !Number.isSafeInteger(entry.reserved_passes) || Number(entry.reserved_passes) < 0 ||
      (entry.remaining_passes !== null &&
        (!Number.isSafeInteger(entry.remaining_passes) || Number(entry.remaining_passes) < 0 ||
          (entry.capacity !== null && Number(entry.remaining_passes) > Number(entry.capacity)))) ||
      (entry.capacity === null && entry.remaining_passes !== null) ||
      (entry.capacity !== null && entry.remaining_passes === null) ||
      typeof entry.sales_open !== 'boolean' ||
      typeof entry.paid_booking_count !== 'number' || !Number.isSafeInteger(entry.paid_booking_count) ||
      entry.paid_booking_count < 0 ||
      typeof entry.paid_guest_count !== 'number' || !Number.isSafeInteger(entry.paid_guest_count) ||
      entry.paid_guest_count < 0 ||
      typeof entry.paid_revenue_paise !== 'number' || !Number.isSafeInteger(entry.paid_revenue_paise) ||
      entry.paid_revenue_paise < 0) {
      throw new Error('Pass inventory response is invalid.');
    }
    rows.push({
      passId: entry.pass_id as HouseOfStrangersPassId,
      pricePaise: entry.price_paise,
      capacity: entry.capacity as number | null,
      unlimitedInventory: entry.unlimited_inventory,
      reservedPasses: entry.reserved_passes as number,
      remainingPasses: entry.remaining_passes as number | null,
      salesOpen: entry.sales_open,
      paidBookingCount: entry.paid_booking_count,
      paidGuestCount: entry.paid_guest_count,
      paidRevenuePaise: entry.paid_revenue_paise,
    });
  }
  if (new Set(rows.map((row) => row.passId)).size !== HOUSE_OF_STRANGERS_PASSES.length) {
    throw new Error('Pass inventory response contains duplicate passes.');
  }
  return rows;
}
