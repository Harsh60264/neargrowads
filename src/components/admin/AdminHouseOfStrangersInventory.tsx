import { useCallback, useEffect, useState } from 'react';
import { LoaderCircle, RefreshCw, Save } from 'lucide-react';
import {
  getHouseOfStrangersPass,
  formatHouseOfStrangersPrice,
  HOUSE_OF_STRANGERS_PASSES,
  type HouseOfStrangersPassId,
} from '../../data/houseOfStrangers';

interface InventoryRow {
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

interface InventoryResponse {
  inventory: InventoryRow[];
}

interface InventoryDraft {
  capacity: string;
  unlimitedInventory: boolean;
  salesOpen: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseInventoryResponse(value: unknown): InventoryResponse {
  if (!isRecord(value) || !Array.isArray(value.inventory)) {
    throw new Error('The inventory response was invalid.');
  }
  const inventory: InventoryRow[] = [];
  for (const item of value.inventory) {
    if (!isRecord(item) || typeof item.passId !== 'string') {
      throw new Error('The inventory response contained an invalid pass.');
    }
    const pass = getHouseOfStrangersPass(item.passId);
    if (!pass ||
      !Number.isSafeInteger(item.pricePaise) || Number(item.pricePaise) <= 0 ||
      Number(item.pricePaise) !== pass.pricePaise ||
      (item.capacity !== null &&
        (!Number.isSafeInteger(item.capacity) || Number(item.capacity) < 0)) ||
      typeof item.unlimitedInventory !== 'boolean' ||
      (item.unlimitedInventory && item.capacity !== null) ||
      !Number.isSafeInteger(item.reservedPasses) || Number(item.reservedPasses) < 0 ||
      (item.remainingPasses !== null &&
        (!Number.isSafeInteger(item.remainingPasses) || Number(item.remainingPasses) < 0 ||
          (item.capacity !== null && Number(item.remainingPasses) > Number(item.capacity)))) ||
      (item.capacity === null && item.remainingPasses !== null) ||
      (item.capacity !== null && item.remainingPasses === null) ||
      typeof item.salesOpen !== 'boolean' ||
      typeof item.paidBookingCount !== 'number' || !Number.isSafeInteger(item.paidBookingCount) ||
      item.paidBookingCount < 0 ||
      typeof item.paidGuestCount !== 'number' || !Number.isSafeInteger(item.paidGuestCount) ||
      item.paidGuestCount < 0 ||
      typeof item.paidRevenuePaise !== 'number' || !Number.isSafeInteger(item.paidRevenuePaise) ||
      item.paidRevenuePaise < 0) {
      throw new Error('The inventory response contained invalid pass details.');
    }
    inventory.push({
      passId: pass.id,
      pricePaise: Number(item.pricePaise),
      capacity: item.capacity === null ? null : Number(item.capacity),
      unlimitedInventory: item.unlimitedInventory,
      reservedPasses: Number(item.reservedPasses),
      remainingPasses: item.remainingPasses === null ? null : Number(item.remainingPasses),
      salesOpen: item.salesOpen,
      paidBookingCount: item.paidBookingCount,
      paidGuestCount: item.paidGuestCount,
      paidRevenuePaise: item.paidRevenuePaise,
    });
  }
  if (inventory.length !== HOUSE_OF_STRANGERS_PASSES.length ||
    new Set(inventory.map((row) => row.passId)).size !== HOUSE_OF_STRANGERS_PASSES.length) {
    throw new Error('The inventory response was incomplete.');
  }
  return { inventory };
}

async function readInventoryResponse(response: Response): Promise<InventoryResponse> {
  const body: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = isRecord(body) && typeof body.message === 'string'
      ? body.message
      : `Request failed (${response.status}).`;
    throw new Error(message);
  }
  return parseInventoryResponse(body);
}

export function AdminHouseOfStrangersInventory({ currentPassword }: { currentPassword: string }) {
  const [inventory, setInventory] = useState<InventoryRow[]>([]);
  const [drafts, setDrafts] = useState<Record<HouseOfStrangersPassId, InventoryDraft>>({
    early: { capacity: '', unlimitedInventory: false, salesOpen: false },
    regular: { capacity: '', unlimitedInventory: false, salesOpen: false },
    duo: { capacity: '', unlimitedInventory: false, salesOpen: false },
    squad: { capacity: '', unlimitedInventory: false, salesOpen: false },
  });
  const [loading, setLoading] = useState(true);
  const [savingPass, setSavingPass] = useState<HouseOfStrangersPassId>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const applyInventory = useCallback((rows: InventoryRow[]) => {
    setInventory(rows);
    const nextDrafts: Record<HouseOfStrangersPassId, InventoryDraft> = {
      early: { capacity: '', unlimitedInventory: false, salesOpen: false },
      regular: { capacity: '', unlimitedInventory: false, salesOpen: false },
      duo: { capacity: '', unlimitedInventory: false, salesOpen: false },
      squad: { capacity: '', unlimitedInventory: false, salesOpen: false },
    };
    for (const row of rows) {
      nextDrafts[row.passId] = {
        capacity: row.capacity === null ? '' : String(row.capacity),
        unlimitedInventory: row.unlimitedInventory,
        salesOpen: row.salesOpen,
      };
    }
    setDrafts(nextDrafts);
  }, []);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/admin/houseofstrangers/inventory', {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      applyInventory((await readInventoryResponse(response)).inventory);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Inventory could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [applyInventory]);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  const saveInventory = async (passId: HouseOfStrangersPassId) => {
    const draft = drafts[passId];
    const capacity = draft.capacity.trim() === '' ? null : Number(draft.capacity);
    if (capacity !== null && (!Number.isSafeInteger(capacity) || capacity < 0 || capacity > 2_147_483_647)) {
      setError('Enter a whole-number pass capacity, or leave it blank while sales are closed.');
      return;
    }
    if (draft.unlimitedInventory && capacity !== null) {
      setError('Unlimited inventory cannot also have a finite capacity.');
      return;
    }
    if (draft.salesOpen && capacity === null && !draft.unlimitedInventory) {
      setError('Set an approved capacity or explicitly select unlimited inventory before opening sales.');
      return;
    }
    if (!currentPassword) {
      setError('Enter the Primary Owner re-authentication password in Settings before saving.');
      return;
    }

    setSavingPass(passId);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/admin/houseofstrangers/inventory', {
        method: 'PUT',
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          passId,
          capacity,
          unlimitedInventory: draft.unlimitedInventory,
          salesOpen: draft.salesOpen,
          currentPassword,
        }),
      });
      applyInventory((await readInventoryResponse(response)).inventory);
      setNotice(`${HOUSE_OF_STRANGERS_PASSES.find((pass) => pass.id === passId)?.name} inventory saved.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Inventory could not be saved.');
    } finally {
      setSavingPass(undefined);
    }
  };

  const updateDraft = (passId: HouseOfStrangersPassId, update: Partial<InventoryDraft>) => {
    setDrafts((current) => ({ ...current, [passId]: { ...current[passId], ...update } }));
    setError('');
    setNotice('');
  };
  const paidTotals = inventory.reduce((totals, row) => ({
    bookingCount: totals.bookingCount + row.paidBookingCount,
    guestCount: totals.guestCount + row.paidGuestCount,
    revenuePaise: totals.revenuePaise + row.paidRevenuePaise,
  }), { bookingCount: 0, guestCount: 0, revenuePaise: 0 });

  return <section className="hos-inventory-panel rounded-2xl border border-[#DCE5DC] bg-[#F7F9F5] p-5 text-[#183322]">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-sm font-semibold">House of Strangers inventory</h2>
        <p className="mt-1 max-w-3xl text-xs leading-5 text-[#526056]">
          A blank capacity is unset, not unlimited. Choose unlimited explicitly or set a finite pass capacity;
          sales can be opened or closed independently. Duo capacity counts Duo Passes, not individual guests.
        </p>
      </div>
      <button type="button" onClick={() => void loadInventory()} disabled={loading || Boolean(savingPass)}
        className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#AFC2AF] px-3 text-xs text-[#294B36] hover:bg-[#EAF2E8] disabled:cursor-not-allowed disabled:border-[#DCE5DC] disabled:bg-[#F0F4EF] disabled:text-[#526056]">
        <RefreshCw className="h-3.5 w-3.5" />Refresh
      </button>
    </div>

    {error && <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">{error}</p>}
    {notice && <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">{notice}</p>}
    {loading
      ? <p role="status" className="mt-4 flex items-center gap-2 text-xs text-[#526056]"><LoaderCircle className="h-4 w-4 animate-spin" />Loading inventory…</p>
      : <div className="mt-4 space-y-3">
        <p className="rounded-lg border border-[#DCE5DC] bg-[#EAF2E8] px-3 py-2 text-xs text-[#294B36]">
          Paid total: {paidTotals.bookingCount} bookings · {paidTotals.guestCount} guests · {formatHouseOfStrangersPrice(paidTotals.revenuePaise)} revenue
        </p>
        {HOUSE_OF_STRANGERS_PASSES.map((pass) => {
          const row = inventory.find((item) => item.passId === pass.id);
          const draft = drafts[pass.id];
          if (!row) return <p key={pass.id} role="alert" className="text-xs text-rose-800">Inventory for {pass.name} is missing.</p>;
          const inventoryLabel = row.unlimitedInventory
            ? 'unlimited inventory'
            : row.capacity === null
              ? 'capacity unset'
              : `${row.remainingPasses} remaining`;
          return <form key={pass.id} className="grid gap-3 rounded-xl border border-[#DCE5DC] bg-white p-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(9rem,0.8fr)_minmax(8rem,0.7fr)_minmax(8rem,0.7fr)_auto] sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              void saveInventory(pass.id);
            }}>
            <div>
              <p className="text-xs font-semibold">{pass.name}</p>
              <p className="mt-1 text-[10px] text-[#526056]">
                {formatHouseOfStrangersPrice(row.pricePaise)} · {inventoryLabel} · {row.reservedPasses} reserved
              </p>
              <p className="mt-1 text-[10px] text-[#526056]">
                {row.paidBookingCount} paid bookings · {row.paidGuestCount} guests · {formatHouseOfStrangersPrice(row.paidRevenuePaise)} revenue
              </p>
            </div>
            <label className="text-[10px] text-[#526056]">Pass capacity
              <input aria-label={`Capacity for ${pass.name}`} type="number" min="0" max="2147483647" step="1"
                value={draft.capacity} onChange={(event) => updateDraft(pass.id, { capacity: event.target.value })}
                disabled={draft.unlimitedInventory}
                className="hos-inventory-capacity mt-1 min-h-10 w-full rounded-lg border border-[#DCE5DC] bg-white px-3 text-xs text-[#183322] outline-none focus:border-[#286D3B] disabled:cursor-not-allowed disabled:border-[#B7C8B7] disabled:bg-[#EEF3EE] disabled:text-[#526056]" />
            </label>
            <label className="flex min-h-10 items-center gap-2 text-xs text-[#294B36]">
              <input aria-label={`Unlimited inventory for ${pass.name}`} type="checkbox" checked={draft.unlimitedInventory}
                onChange={(event) => updateDraft(pass.id, {
                  unlimitedInventory: event.target.checked,
                  ...(event.target.checked ? { capacity: '' } : {}),
                })} className="accent-[#286D3B]" />
              Unlimited inventory
            </label>
            <label className="flex min-h-10 items-center gap-2 text-xs text-[#294B36]">
              <input aria-label={`Sales open for ${pass.name}`} type="checkbox" checked={draft.salesOpen}
                disabled={pass.id === 'early'}
                onChange={(event) => updateDraft(pass.id, { salesOpen: pass.id === 'early' ? false : event.target.checked })}
                className="accent-[#286D3B]" />
              {pass.id === 'early' ? 'Sold out — sales closed' : 'Sales open'}
            </label>
            <button type="submit" disabled={Boolean(savingPass) || !currentPassword}
              title={!currentPassword ? 'Enter the Primary Owner re-authentication password above first.' : undefined}
              className="hos-inventory-save inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#286D3B] px-3 text-xs font-semibold text-white hover:bg-[#347E49] disabled:cursor-not-allowed disabled:bg-[#E7EFE7] disabled:text-[#405444]">
              {savingPass === pass.id ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save
            </button>
          </form>;
        })}
      </div>}
  </section>;
}
