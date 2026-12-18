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
  reservedPasses: number;
  remainingPasses: number | null;
  salesOpen: boolean;
}

interface InventoryResponse {
  inventory: InventoryRow[];
}

interface InventoryDraft {
  capacity: string;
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
      !Number.isSafeInteger(item.reservedPasses) || Number(item.reservedPasses) < 0 ||
      (item.remainingPasses !== null &&
        (!Number.isSafeInteger(item.remainingPasses) || Number(item.remainingPasses) < 0)) ||
      typeof item.salesOpen !== 'boolean') {
      throw new Error('The inventory response contained invalid pass details.');
    }
    inventory.push({
      passId: pass.id,
      pricePaise: Number(item.pricePaise),
      capacity: item.capacity === null ? null : Number(item.capacity),
      reservedPasses: Number(item.reservedPasses),
      remainingPasses: item.remainingPasses === null ? null : Number(item.remainingPasses),
      salesOpen: item.salesOpen,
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
    early: { capacity: '', salesOpen: false },
    regular: { capacity: '', salesOpen: false },
    duo: { capacity: '', salesOpen: false },
    squad: { capacity: '', salesOpen: false },
  });
  const [loading, setLoading] = useState(true);
  const [savingPass, setSavingPass] = useState<HouseOfStrangersPassId>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const applyInventory = useCallback((rows: InventoryRow[]) => {
    setInventory(rows);
    const nextDrafts: Record<HouseOfStrangersPassId, InventoryDraft> = {
      early: { capacity: '', salesOpen: false },
      regular: { capacity: '', salesOpen: false },
      duo: { capacity: '', salesOpen: false },
      squad: { capacity: '', salesOpen: false },
    };
    for (const row of rows) {
      nextDrafts[row.passId] = {
        capacity: row.capacity === null ? '' : String(row.capacity),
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
    if (draft.salesOpen && capacity === null) {
      setError('Set an approved capacity before opening sales.');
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

  return <section className="rounded-2xl border border-[#33453A] bg-[#0F1A13] p-5 text-[#EAF1EB]">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-sm font-semibold">House of Strangers inventory</h2>
        <p className="mt-1 max-w-3xl text-xs leading-5 text-[#A9B8AD]">
          Pass capacity is counted in passes; Duo capacity counts Duo Passes, not individual guests.
          Sales stay closed until an approved capacity is set. Prices remain the approved event prices.
        </p>
      </div>
      <button type="button" onClick={() => void loadInventory()} disabled={loading || Boolean(savingPass)}
        className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#47594C] px-3 text-xs text-[#C8D8CA] hover:bg-white/5 disabled:opacity-50">
        <RefreshCw className="h-3.5 w-3.5" />Refresh
      </button>
    </div>

    {error && <p role="alert" className="mt-4 rounded-lg border border-rose-300/20 bg-rose-950/20 px-3 py-2 text-xs text-rose-200">{error}</p>}
    {notice && <p role="status" className="mt-4 rounded-lg border border-emerald-300/20 bg-emerald-950/20 px-3 py-2 text-xs text-emerald-200">{notice}</p>}
    {loading
      ? <p role="status" className="mt-4 flex items-center gap-2 text-xs text-[#A9B8AD]"><LoaderCircle className="h-4 w-4 animate-spin" />Loading inventory…</p>
      : <div className="mt-4 space-y-3">
        {HOUSE_OF_STRANGERS_PASSES.map((pass) => {
          const row = inventory.find((item) => item.passId === pass.id);
          const draft = drafts[pass.id];
          if (!row) return <p key={pass.id} role="alert" className="text-xs text-rose-200">Inventory for {pass.name} is missing.</p>;
          return <form key={pass.id} className="grid gap-3 rounded-xl border border-[#304135] bg-[#131D16] p-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(9rem,0.8fr)_minmax(8rem,0.7fr)_auto] sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              void saveInventory(pass.id);
            }}>
            <div>
              <p className="text-xs font-semibold">{pass.name}</p>
              <p className="mt-1 text-[10px] text-[#91A195]">
                {formatHouseOfStrangersPrice(row.pricePaise)} · {row.reservedPasses} reserved · {row.remainingPasses === null ? 'capacity unset' : `${row.remainingPasses} remaining`}
              </p>
            </div>
            <label className="text-[10px] text-[#A9B8AD]">Pass capacity
              <input aria-label={`Capacity for ${pass.name}`} type="number" min="0" max="2147483647" step="1"
                value={draft.capacity} onChange={(event) => updateDraft(pass.id, { capacity: event.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-[#33453A] bg-[#101913] px-3 text-xs text-[#EAF1EB] outline-none focus:border-[#67D8B7]" />
            </label>
            <label className="flex min-h-10 items-center gap-2 text-xs text-[#C8D8CA]">
              <input aria-label={`Sales open for ${pass.name}`} type="checkbox" checked={draft.salesOpen}
                onChange={(event) => updateDraft(pass.id, { salesOpen: event.target.checked })} />
              Sales open
            </label>
            <button type="submit" disabled={Boolean(savingPass) || !currentPassword}
              title={!currentPassword ? 'Enter the Primary Owner re-authentication password above first.' : undefined}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#286D3B] px-3 text-xs font-semibold text-white hover:bg-[#347E49] disabled:cursor-not-allowed disabled:opacity-50">
              {savingPass === pass.id ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save
            </button>
          </form>;
        })}
      </div>}
  </section>;
}
