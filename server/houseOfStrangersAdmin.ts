import { getHouseOfStrangersPass } from '../src/data/houseOfStrangers.ts';
import {
  type CashfreeHttpHandler,
  type CashfreeHttpRequest,
  type CashfreeHttpResponse,
} from './cashfreePaymentRoutes.ts';
import type { HouseOfStrangersPassInventory } from './houseOfStrangersRoutes.ts';

interface HouseOfStrangersAdminIdentity {
  id: string;
}

export interface HouseOfStrangersAdminDependencies {
  requireOwner(req: CashfreeHttpRequest, res: CashfreeHttpResponse): boolean;
  isSameOrigin(req: CashfreeHttpRequest): boolean;
  currentAdmin(req: CashfreeHttpRequest, res: CashfreeHttpResponse): HouseOfStrangersAdminIdentity | undefined;
  reauthenticate(
    req: CashfreeHttpRequest,
    res: CashfreeHttpResponse,
    identity: HouseOfStrangersAdminIdentity,
    password: unknown,
    message: string,
  ): Promise<boolean>;
  readPassInventory(): Promise<HouseOfStrangersPassInventory[]>;
  databaseRequest(path: string, init?: RequestInit): Promise<Response>;
  writeAudit(actorId: string, details: Record<string, unknown>): Promise<void>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function createHouseOfStrangersInventoryReadHandler(
  deps: HouseOfStrangersAdminDependencies,
): CashfreeHttpHandler {
  return async (req, res): Promise<void> => {
    res.setHeader('Cache-Control', 'no-store');
    if (!deps.requireOwner(req, res)) return;
    try {
      res.json({ inventory: await deps.readPassInventory() });
    } catch (error) {
      console.error('[NearGrow Ads] House of Strangers inventory read failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      res.status(503).json({ message: 'House of Strangers inventory could not be loaded.' });
    }
  };
}

export function createHouseOfStrangersInventoryUpdateHandler(
  deps: HouseOfStrangersAdminDependencies,
): CashfreeHttpHandler {
  return async (req, res): Promise<void> => {
    res.setHeader('Cache-Control', 'no-store');
    if (!deps.requireOwner(req, res)) return;
    if (!deps.isSameOrigin(req)) {
      res.status(403).json({ message: 'House of Strangers inventory can only be changed from this website.' });
      return;
    }

    const identity = deps.currentAdmin(req, res);
    const body = req.body;
    const passId = isRecord(body) && typeof body.passId === 'string' ? body.passId : '';
    const pass = getHouseOfStrangersPass(passId);
    const capacity = isRecord(body) ? body.capacity : undefined;
    const unlimitedInventory = isRecord(body) ? body.unlimitedInventory : undefined;
    const salesOpen = isRecord(body) ? body.salesOpen : undefined;
    if (!identity || !pass ||
      (capacity !== null && (!Number.isSafeInteger(capacity) || Number(capacity) < 0 || Number(capacity) > 2_147_483_647)) ||
      typeof unlimitedInventory !== 'boolean' ||
      (unlimitedInventory && capacity !== null) ||
      typeof salesOpen !== 'boolean') {
      res.status(400).json({ message: 'Enter a valid pass, inventory mode, capacity and sales status.' });
      return;
    }
    if (salesOpen && capacity === null && !unlimitedInventory) {
      res.status(409).json({ message: 'Set an approved capacity or explicitly select unlimited inventory before opening sales.' });
      return;
    }
    if (!await deps.reauthenticate(
      req,
      res,
      identity,
      isRecord(body) ? body.currentPassword : undefined,
      'Re-enter the Primary Owner password to change House of Strangers inventory.',
    )) return;

    let updated = false;
    try {
      const response = await deps.databaseRequest('rest/v1/rpc/update_house_of_strangers_pass_inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          p_pass_id: pass.id,
          p_capacity: capacity,
          p_unlimited_inventory: unlimitedInventory,
          p_sales_open: salesOpen,
        }),
      });
      if (!response.ok) throw new Error(`Inventory update failed (${response.status}).`);
      if (await response.json() !== true) {
        res.status(409).json({ message: 'The capacity cannot be lower than reserved passes. Reload inventory and try again.' });
        return;
      }
      updated = true;
      await deps.writeAudit(identity.id, {
        passId: pass.id,
        capacity,
        unlimitedInventory,
        salesOpen,
      });
      res.json({ inventory: await deps.readPassInventory() });
    } catch (error) {
      console.error('[NearGrow Ads] House of Strangers inventory update failed.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      res.status(503).json({
        message: updated
          ? 'Inventory was updated, but the audit or refreshed state could not be confirmed. Reload before retrying.'
          : 'House of Strangers inventory could not be updated.',
      });
    }
  };
}
