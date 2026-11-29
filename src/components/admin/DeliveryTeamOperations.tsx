import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, LoaderCircle, MapPin, PackageCheck, RefreshCw, Search, X } from 'lucide-react';
import { requestDeliveryTeamJson } from './deliveryTeamApi';

type PartnerOption = { id: string; name: string; status?: string };
type CardPartner = PartnerOption & {
  status: string;
  available: number | null;
  reserved: number | null;
  delivered: number | null;
  returned: number | null;
  damaged: number | null;
  legacyHandoverUnknown: number | null;
};
type Allocation = {
  id: string;
  partnerProfileId: string;
  partnerName: string;
  allocated: number;
  handedOver: number;
  remaining: number;
  createdAt: string;
};
type Handover = {
  id: string;
  partner_profile_id: string;
  partner_name: string;
  quantity: number;
  handed_over_at: string;
  note: string;
  recorded_by: string;
  acknowledged_at: string | null;
};
type CentralMovement = {
  id: string;
  movement_type: string;
  quantity: number;
  notes: string;
  related_movement_id: string | null;
  created_at: string;
};
type CardData = {
  centralAvailable: number | null;
  centralStockRecorded?: boolean;
  allocatedPendingHandover: number;
  pendingAcknowledgements: number;
  total: number;
  partners: CardPartner[];
  partnerOptions: PartnerOption[];
  allocations: Allocation[];
  handovers: Handover[];
  centralMovements?: CentralMovement[];
};

const numberText = (value: number | null | undefined) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? new Intl.NumberFormat('en-IN').format(value)
    : 'Unavailable';

const dateText = (value: string | null) => value
  ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(value))
  : 'Not recorded';

function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const inFlight = useRef(false);
  const run = useCallback(async (path: string, payload: Record<string, unknown>, afterSave: () => Promise<void>): Promise<boolean> => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await requestDeliveryTeamJson(path, { method: 'POST', body: JSON.stringify(payload) });
      setNotice('Saved and confirmed by the server.');
      try {
        await afterSave();
      } catch {
        setError('The change was saved, but refreshed data could not be loaded. Use Refresh to verify it.');
      }
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The requested change could not be saved.');
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, error, notice, setError, run };
}

export function CardsAndHandover({
  canEdit,
  onRefresh,
  onOpenPartner,
}: {
  canEdit: boolean;
  onRefresh: () => Promise<void>;
  onOpenPartner: (partnerId: string) => Promise<void>;
}) {
  const [data, setData] = useState<CardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [receiveQuantity, setReceiveQuantity] = useState('');
  const [receiveReason, setReceiveReason] = useState('');
  const [centralCorrectionId, setCentralCorrectionId] = useState('');
  const [centralCorrectionReason, setCentralCorrectionReason] = useState('');
  const [selectedPartner, setSelectedPartner] = useState('');
  const [allocateQuantity, setAllocateQuantity] = useState('');
  const [allocateReason, setAllocateReason] = useState('');
  const [partnerMovementPartner, setPartnerMovementPartner] = useState('');
  const [partnerMovementType, setPartnerMovementType] = useState<'returned' | 'damaged'>('returned');
  const [partnerMovementQuantity, setPartnerMovementQuantity] = useState('');
  const [partnerMovementReason, setPartnerMovementReason] = useState('');
  const [activeAllocation, setActiveAllocation] = useState<Allocation | null>(null);
  const [handoverQuantity, setHandoverQuantity] = useState('');
  const [handoverDate, setHandoverDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [handoverNote, setHandoverNote] = useState('');
  const [allocationToReverse, setAllocationToReverse] = useState<Allocation | null>(null);
  const [allocationReverseReason, setAllocationReverseReason] = useState('');
  const [adjustPartner, setAdjustPartner] = useState('');
  const [adjustReference, setAdjustReference] = useState('');
  const [adjustQuantity, setAdjustQuantity] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [returnCorrectionId, setReturnCorrectionId] = useState('');
  const [returnCorrectionReason, setReturnCorrectionReason] = useState('');
  const [partnerLedger, setPartnerLedger] = useState<Record<string, unknown> | null>(null);
  const [partnerLedgerLoading, setPartnerLedgerLoading] = useState(false);
  const [partnerLedgerError, setPartnerLedgerError] = useState('');
  const [searchRequest, setSearchRequest] = useState(0);
  const requestId = useRef(0);
  const receiveKey = useRef<string | null>(null);
  const allocateKey = useRef<string | null>(null);
  const handoverKey = useRef<string | null>(null);
  const adjustmentKey = useRef<string | null>(null);
  const centralAdjustmentKey = useRef<string | null>(null);
  const allocationReverseKey = useRef<string | null>(null);
  const partnerMovementKey = useRef<string | null>(null);
  const returnReversalKey = useRef<string | null>(null);
  const pageSize = 25;
  const action = useAction();
  const centralMovements = data?.centralMovements ?? [];

  const fetchData = useCallback(async () => {
    const request = ++requestId.current;
    setLoading(true);
    try {
      const params = new URLSearchParams({ search: query.trim(), page: String(page), pageSize: String(pageSize) });
      const result = await requestDeliveryTeamJson<CardData>(`/api/admin/delivery-team/cards?${params}`);
      if (request === requestId.current) setData(result);
    } catch (reason) {
      if (request === requestId.current) action.setError(reason instanceof Error ? reason.message : 'Cards and handovers could not be loaded.');
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, [action.setError, page, query]);

  useEffect(() => { void fetchData(); }, [fetchData, searchRequest]);

  const afterSave = async () => {
    await Promise.all([fetchData(), onRefresh()]);
  };
  const post = (path: string, payload: Record<string, unknown>) => action.run(path, payload, afterSave);

  const receive = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const quantity = Number(receiveQuantity);
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10000 || receiveReason.trim().length < 3) {
      action.setError('Enter an incoming quantity from 1 to 10,000 and a reason.');
      return;
    }
    const saved = await post('/api/admin/delivery-team/cards/receive', {
      quantity, reason: receiveReason.trim(), idempotencyKey: receiveKey.current ?? (receiveKey.current = crypto.randomUUID()),
    });
    if (saved) {
      receiveKey.current = null;
      setReceiveQuantity('');
      setReceiveReason('');
    }
  };
  const allocate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const quantity = Number(allocateQuantity);
    if (!selectedPartner || !Number.isSafeInteger(quantity) || quantity < 1 ||
      quantity > 1000 || allocateReason.trim().length < 3) {
      action.setError('Select a partner and enter a quantity from 1 to 1,000 with a reason.');
      return;
    }
    const saved = await post('/api/admin/delivery-team/cards/allocate', {
      partnerProfileId: selectedPartner, quantity, reason: allocateReason.trim(),
      idempotencyKey: allocateKey.current ?? (allocateKey.current = crypto.randomUUID()),
    });
    if (saved) {
      allocateKey.current = null;
      setAllocateQuantity('');
      setAllocateReason('');
    }
  };
  const recordHandover = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeAllocation) return;
    const quantity = Number(handoverQuantity);
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > activeAllocation.remaining ||
      handoverNote.trim().length < 3 || !Number.isFinite(Date.parse(handoverDate))) {
      action.setError('Enter a valid quantity up to the unhanded allocation, date, and note.');
      return;
    }
    const saved = await post('/api/admin/delivery-team/cards/handover', {
      allocationMovementId: activeAllocation.id, quantity,
      handedOverAt: new Date(handoverDate).toISOString(), note: handoverNote.trim(),
      idempotencyKey: handoverKey.current ?? (handoverKey.current = crypto.randomUUID()),
    });
    if (saved) {
      handoverKey.current = null;
      setActiveAllocation(null);
      setHandoverQuantity('');
      setHandoverNote('');
    }
  };
  const reverseAllocation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!allocationToReverse || allocationReverseReason.trim().length < 3) {
      action.setError('Choose an allocation and provide a correction reason.');
      return;
    }
    const saved = await post(`/api/admin/delivery-team/cards/allocations/${encodeURIComponent(allocationToReverse.id)}/reverse`, {
      reason: allocationReverseReason.trim(),
      idempotencyKey: allocationReverseKey.current ?? (allocationReverseKey.current = crypto.randomUUID()),
    });
    if (saved) {
      allocationReverseKey.current = null;
      setAllocationToReverse(null);
      setAllocationReverseReason('');
    }
  };
  const correct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const quantity = Number(adjustQuantity);
    if (!adjustPartner || !adjustReference || !Number.isSafeInteger(quantity) || quantity === 0 ||
      Math.abs(quantity) > 10000 || adjustReason.trim().length < 3) {
      action.setError('Select a partner, enter a signed adjustment, link a stock ledger movement, and provide a reason.');
      return;
    }
    const saved = await post('/api/admin/delivery-team/cards/adjust', {
      partnerProfileId: adjustPartner, relatedMovementId: adjustReference,
      quantity, reason: adjustReason.trim(), idempotencyKey: adjustmentKey.current ?? (adjustmentKey.current = crypto.randomUUID()),
    });
    if (saved) {
      adjustmentKey.current = null;
      setAdjustQuantity('');
      setAdjustReason('');
    }
  };
  const correctCentral = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const movement = centralMovements.find((item) => item.id === centralCorrectionId);
    if (!movement || !['central_received', 'central_adjusted'].includes(movement.movement_type) ||
      (movement.movement_type === 'central_received' && movement.related_movement_id !== null) ||
      centralCorrectionReason.trim().length < 3) {
      action.setError('Choose a correctable central stock movement and provide a reason.');
      return;
    }
    const saved = await post('/api/admin/delivery-team/cards/central-adjust', {
      relatedMovementId: movement.id, quantity: -movement.quantity,
      reason: centralCorrectionReason.trim(),
      idempotencyKey: centralAdjustmentKey.current ?? (centralAdjustmentKey.current = crypto.randomUUID()),
    });
    if (saved) {
      centralAdjustmentKey.current = null;
      setCentralCorrectionId('');
      setCentralCorrectionReason('');
    }
  };
  const openPartnerLedger = async (partnerId: string) => {
    setPartnerLedger(null); setPartnerLedgerError(''); setPartnerLedgerLoading(true);
    try {
      await onOpenPartner(partnerId);
      const result = await requestDeliveryTeamJson<{ detail: Record<string, unknown> }>(
        `/api/admin/delivery-team/partners/${encodeURIComponent(partnerId)}`,
      );
      setPartnerLedger(result.detail);
    } catch (reason) {
      setPartnerLedgerError(reason instanceof Error ? reason.message : 'Partner stock history could not be loaded.');
    } finally {
      setPartnerLedgerLoading(false);
    }
  };
  const recordPartnerStockMovement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const quantity = Number(partnerMovementQuantity);
    if (!partnerMovementPartner || !Number.isSafeInteger(quantity) || quantity < 1 ||
      quantity > 10000 || partnerMovementReason.trim().length < 3) {
      action.setError('Select a partner and enter a quantity from 1 to 10,000 with a reason.');
      return;
    }
    const saved = await post('/api/admin/delivery-team/stock', {
      partnerProfileId: partnerMovementPartner,
      assignmentId: null,
      movementType: partnerMovementType,
      quantity: -quantity,
      notes: partnerMovementReason.trim(),
      idempotencyKey: partnerMovementKey.current ?? (partnerMovementKey.current = crypto.randomUUID()),
    });
    if (saved) {
      partnerMovementKey.current = null;
      setPartnerMovementQuantity('');
      setPartnerMovementReason('');
      if (partnerLedger) {
        const partner = partnerLedger.partner as Record<string, unknown> | undefined;
        if (typeof partner?.id === 'string') void openPartnerLedger(partner.id);
      }
    }
  };
  const reversePartnerReturn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!returnCorrectionId || returnCorrectionReason.trim().length < 3) {
      action.setError('Select a recorded return and provide a correction reason.');
      return;
    }
    const saved = await post(`/api/admin/delivery-team/cards/returns/${encodeURIComponent(returnCorrectionId)}/reverse`, {
      reason: returnCorrectionReason.trim(),
      idempotencyKey: returnReversalKey.current ?? (returnReversalKey.current = crypto.randomUUID()),
    });
    if (saved) {
      returnReversalKey.current = null;
      setReturnCorrectionId('');
      setReturnCorrectionReason('');
      const partner = partnerLedger?.partner as Record<string, unknown> | undefined;
      if (typeof partner?.id === 'string') void openPartnerLedger(partner.id);
    }
  };

  const currentPageCount = Math.max(1, Math.ceil((data?.total || 0) / pageSize));
  const partnerActivity = partnerLedger ? [
    ...(Array.isArray(partnerLedger.proofHistory) ? partnerLedger.proofHistory : []).map((item) => ({
      at: String(item.submitted_at || ''),
      kind: 'Delivery',
      description: `${String(item.business_name || 'Delivery')} · ${String(item.status || 'status unavailable')} · ${String(item.delivery_address || 'Address not recorded')}`,
      location: typeof item.latitude === 'number' && typeof item.longitude === 'number'
        ? `${item.latitude.toFixed(6)}, ${item.longitude.toFixed(6)}`
        : 'GPS: Not recorded',
    })),
    ...(Array.isArray(partnerLedger.stockHistory) ? partnerLedger.stockHistory : []).map((item) => ({
      at: String(item.created_at || ''),
      kind: 'Stock',
      description: `${String(item.movement_type || 'Movement')} · ${String(item.quantity ?? 'Unavailable')} cards · ${String(item.notes || '')}`,
      location: '',
    })),
    ...(Array.isArray(partnerLedger.handovers) ? partnerLedger.handovers : []).map((item) => ({
      at: String(item.handed_over_at || ''),
      kind: 'Handover',
      description: `${String(item.quantity ?? 'Unavailable')} cards · ${item.acknowledged_at ? 'Acknowledged by partner' : 'Awaiting acknowledgement'} · ${String(item.note || '')}`,
      location: '',
    })),
    ...(Array.isArray(partnerLedger.coinHistory) ? partnerLedger.coinHistory : []).map((item) => ({
      at: String(item.created_at || ''),
      kind: 'NGA Coins',
      description: `${String(item.entry_type || 'Ledger entry')} · ${String(item.amount ?? 'Unavailable')} · ${String(item.notes || item.reference || '')}`,
      location: '',
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)) : [];

  return <section className="dt-panel dt-operations" aria-labelledby="dt-cards-title">
    <div className="dt-panel-heading">
      <div><h3 id="dt-cards-title">Cards &amp; Handover</h3><p>Central stock, allocations, physical handover and partner receipt are separate ledger events.</p></div>
      <button type="button" className="dt-button dt-button--quiet" onClick={() => { setSearchRequest((value) => value + 1); void onRefresh(); }} disabled={loading}>
        <RefreshCw size={14} /> Refresh
      </button>
    </div>
    {action.error && <p className="dt-error" role="alert">{action.error}</p>}
    {action.notice && <p className="dt-notice" role="status">{action.notice}</p>}
    {loading && !data ? <p className="dt-loading"><LoaderCircle size={16} className="dt-spin" /> Loading persisted stock records…</p> : data && <>
      <div className="dt-stock-overview">
        <article><span>Central available</span><strong>{data.centralStockRecorded === true ? numberText(data.centralAvailable) : data.centralStockRecorded === false ? 'Not recorded' : 'Unavailable'}</strong><small>Based on recorded central ledger entries</small></article>
        <article><span>Allocated, not handed over</span><strong>{numberText(data.allocatedPendingHandover)}</strong><small>Unavailable for new allocation</small></article>
        <article><span>Awaiting partner acknowledgement</span><strong>{numberText(data.pendingAcknowledgements)}</strong><small>Admin-recorded handover, not yet usable by partner</small></article>
      </div>
      {canEdit && <div className="dt-stock-forms">
        <form className="dt-form" onSubmit={receive}>
          <h4>Record incoming stock</h4>
          <label className="dt-field"><span>Quantity received</span><input type="number" min="1" max="10000" required value={receiveQuantity} onChange={(event) => setReceiveQuantity(event.target.value)} /></label>
          <label className="dt-field"><span>Source / note</span><input minLength={3} maxLength={500} required value={receiveReason} onChange={(event) => setReceiveReason(event.target.value)} /></label>
          <button className="dt-button dt-button--primary" disabled={action.busy}>Record receipt</button>
        </form>
        <form className="dt-form" onSubmit={correctCentral}>
          <h4>Correct central stock</h4>
          <label className="dt-field"><span>Central movement to reverse</span><select required value={centralCorrectionId} onChange={(event) => setCentralCorrectionId(event.target.value)}>
            <option value="">Select movement</option>{centralMovements.filter((movement) =>
              movement.movement_type === 'central_adjusted' ||
              movement.movement_type === 'central_received' && movement.related_movement_id === null).map((movement) =>
              <option key={movement.id} value={movement.id}>{movement.movement_type.replaceAll('_', ' ')} · {movement.quantity > 0 ? '+' : ''}{movement.quantity} · {dateText(movement.created_at)} · {movement.id.slice(0, 8)}</option>)}
          </select></label>
          <label className="dt-field"><span>Correction reason</span><input minLength={3} maxLength={500} required value={centralCorrectionReason} onChange={(event) => setCentralCorrectionReason(event.target.value)} /></label>
          <button className="dt-button dt-button--quiet" disabled={action.busy || !centralCorrectionId || !data.centralMovements}>Record linked reversal</button>
        </form>
        <form className="dt-form" onSubmit={allocate}>
          <h4>Allocate to partner</h4>
          <label className="dt-field"><span>Partner</span><select required value={selectedPartner} onChange={(event) => setSelectedPartner(event.target.value)}>
            <option value="">Select partner</option>{data.partnerOptions.filter((partner) => partner.status === 'active').map((partner) => <option key={partner.id} value={partner.id}>{partner.name}</option>)}
          </select></label>
          <label className="dt-field"><span>Quantity</span><input type="number" min="1" max="1000" required value={allocateQuantity} onChange={(event) => setAllocateQuantity(event.target.value)} /></label>
          <label className="dt-field"><span>Reason</span><input minLength={3} maxLength={500} required value={allocateReason} onChange={(event) => setAllocateReason(event.target.value)} /></label>
          <button className="dt-button dt-button--primary" disabled={action.busy || !data.centralStockRecorded || data.centralAvailable === null || data.centralAvailable <= 0}>Allocate stock</button>
        </form>
        <form className="dt-form" onSubmit={recordPartnerStockMovement}>
          <h4>Record partner return or damage</h4>
          <label className="dt-field"><span>Partner</span><select required value={partnerMovementPartner} onChange={(event) => setPartnerMovementPartner(event.target.value)}>
            <option value="">Select partner</option>{data.partnerOptions.map((partner) =>
              <option key={partner.id} value={partner.id}>{partner.name}{partner.status === 'active' ? '' : ` · ${partner.status || 'status unavailable'}`}</option>)}
          </select></label>
          <label className="dt-field"><span>Physical stock event</span><select value={partnerMovementType} onChange={(event) => setPartnerMovementType(event.target.value as 'returned' | 'damaged')}>
            <option value="returned">Returned to central stock</option><option value="damaged">Damaged or lost</option>
          </select></label>
          <label className="dt-field"><span>Quantity</span><input type="number" min="1" max="10000" required value={partnerMovementQuantity} onChange={(event) => setPartnerMovementQuantity(event.target.value)} /></label>
          <label className="dt-field"><span>Reason / note</span><input minLength={3} maxLength={500} required value={partnerMovementReason} onChange={(event) => setPartnerMovementReason(event.target.value)} /></label>
          <button className="dt-button dt-button--primary" disabled={action.busy}>Record {partnerMovementType === 'returned' ? 'return' : 'damage'}</button>
        </form>
        <form className="dt-form" onSubmit={correct}>
          <h4>Correct partner stock</h4>
          <label className="dt-field"><span>Partner</span><select required value={adjustPartner} onChange={(event) => setAdjustPartner(event.target.value)}>
            <option value="">Select partner</option>{data.partnerOptions.map((partner) => <option key={partner.id} value={partner.id}>{partner.name}</option>)}
          </select></label>
          <label className="dt-field"><span>Signed quantity (+ / −)</span><input type="number" required value={adjustQuantity} onChange={(event) => setAdjustQuantity(event.target.value)} /></label>
          <label className="dt-field"><span>Related ledger movement ID</span><input required value={adjustReference} onChange={(event) => setAdjustReference(event.target.value)} /></label>
          <label className="dt-field"><span>Correction reason</span><input minLength={3} maxLength={500} required value={adjustReason} onChange={(event) => setAdjustReason(event.target.value)} /></label>
          <button className="dt-button dt-button--quiet" disabled={action.busy}>Record linked adjustment</button>
        </form>
      </div>}
      <div className="dt-queue-section">
        <h4>Recent central stock movements <span>{data.centralMovements?.length ?? '—'}</span></h4>
        {data.centralMovements === undefined ? <p className="dt-error">Central stock history is unavailable from the current API.</p>
          : data.centralMovements.length ? <div className="dt-operation-list">{centralMovements.map((movement) => <article key={movement.id}>
          <div><strong>{movement.movement_type.replaceAll('_', ' ')} · {movement.quantity > 0 ? '+' : ''}{movement.quantity} cards</strong><span>{movement.notes || 'No note recorded'} · {dateText(movement.created_at)}</span><span className="dt-id">Movement {movement.id}</span></div>
        </article>)}</div> : <p className="dt-empty">No central stock history is recorded.</p>}
      </div>
      <div className="dt-queue-section">
        <h4>Allocated stock awaiting physical handover <span>{data.allocations.length}</span></h4>
        {data.allocations.length ? <div className="dt-operation-list">{data.allocations.map((allocation) => <article key={allocation.id}>
          <div><strong>{allocation.partnerName}</strong><span>Allocation {allocation.id}</span><span>{numberText(allocation.remaining)} cards not yet handed over</span><time>{dateText(allocation.createdAt)}</time></div>
          {canEdit && <div className="dt-operation-actions">
            <button className="dt-button dt-button--quiet" type="button" disabled={action.busy} onClick={() => {
              setActiveAllocation(allocation); setHandoverQuantity(String(allocation.remaining));
            }}>Record handover</button>
            <button className="dt-button dt-button--quiet" type="button" disabled={action.busy || allocation.remaining <= 0}
              onClick={() => setAllocationToReverse(allocation)}>Reverse unhanded</button>
          </div>}
        </article>)}</div> : <p className="dt-empty">No allocated stock is waiting for handover.</p>}
      </div>
      <div className="dt-queue-section">
        <h4>Handed over; awaiting partner receipt acknowledgement <span>{data.handovers.length}</span></h4>
        {data.handovers.length ? <div className="dt-operation-list">{data.handovers.map((handover) => <article key={handover.id}>
          <div><strong>{handover.partner_name} · {numberText(handover.quantity)} cards</strong><span>Recorded {dateText(handover.handed_over_at)} by admin {handover.recorded_by} · {handover.note}</span><span>Receipt: Not acknowledged</span></div>
          <button className="dt-button dt-button--small" type="button" onClick={() => void openPartnerLedger(handover.partner_profile_id)}>Partner ledger</button>
        </article>)}</div> : <p className="dt-empty">No handovers are awaiting partner acknowledgement.</p>}
      </div>
      <div className="dt-panel-heading dt-cards-table-heading">
        <div><h4>Partner stock ledger summary</h4><p>Historical issuance without handover evidence is shown as unknown, not as acknowledged.</p></div>
        <label className="dt-search"><Search size={15} /><span className="dt-sr-only">Search stock partners</span>
          <input value={query} onChange={(event) => { setPage(1); setQuery(event.target.value); }} placeholder="Search partner name or ID" />
        </label>
      </div>
      <div className="dt-table-wrap"><table className="dt-table dt-cards-table">
        <thead><tr><th>Partner</th><th>Available</th><th>Reserved</th><th>Delivered</th><th>Returned</th><th>Damaged</th><th>Legacy handover evidence</th></tr></thead>
        <tbody>{data.partners.map((partner) => <tr key={partner.id}>
          <td><button className="dt-partner-select" type="button" onClick={() => void openPartnerLedger(partner.id)}>{partner.name}</button><span className="dt-id">{partner.id}</span></td>
          <td>{numberText(partner.available)}</td><td>{numberText(partner.reserved)}</td><td>{numberText(partner.delivered)}</td>
          <td>{numberText(partner.returned)}</td><td>{numberText(partner.damaged)}</td>
          <td>{partner.legacyHandoverUnknown ? `Unknown / legacy record (${numberText(partner.legacyHandoverUnknown)} cards)` : 'No unverified legacy issuance'}</td>
        </tr>)}
        {!data.partners.length && <tr><td colSpan={7}><p className="dt-empty">No delivery partners match this search.</p></td></tr>}
        </tbody>
      </table></div>
      <footer className="dt-pagination"><span>{numberText(data.total)} partners</span><div>
        <button className="dt-icon-button" type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft size={17} /></button>
        <span>Page {page} of {currentPageCount}</span>
        <button className="dt-icon-button" type="button" aria-label="Next page" disabled={page >= currentPageCount} onClick={() => setPage((value) => value + 1)}><ChevronRight size={17} /></button>
      </div></footer>
      {activeAllocation && <div className="dt-modal-backdrop" role="presentation" onClick={() => setActiveAllocation(null)}>
        <section className="dt-modal" role="dialog" aria-modal="true" aria-labelledby="dt-handover-title" onClick={(event) => event.stopPropagation()}>
          <button className="dt-icon-button" type="button" aria-label="Close handover form" onClick={() => setActiveAllocation(null)}><X size={17} /></button>
          <h3 id="dt-handover-title">Record physical handover</h3><p>{activeAllocation.partnerName}; maximum {numberText(activeAllocation.remaining)} cards.</p>
          <form className="dt-form" onSubmit={recordHandover}>
            <label className="dt-field"><span>Handover quantity</span><input type="number" min="1" max={activeAllocation.remaining} required value={handoverQuantity} onChange={(event) => setHandoverQuantity(event.target.value)} /></label>
            <label className="dt-field"><span>Date and time</span><input type="datetime-local" required value={handoverDate} onChange={(event) => setHandoverDate(event.target.value)} /></label>
            <label className="dt-field"><span>Handover note</span><textarea minLength={3} maxLength={500} required value={handoverNote} onChange={(event) => setHandoverNote(event.target.value)} /></label>
            <button className="dt-button dt-button--primary" disabled={action.busy}>Save handover record</button>
          </form>
        </section>
      </div>}
      {allocationToReverse && <div className="dt-modal-backdrop" role="presentation" onClick={() => setAllocationToReverse(null)}>
        <section className="dt-modal" role="dialog" aria-modal="true" aria-labelledby="dt-reverse-allocation-title" onClick={(event) => event.stopPropagation()}>
          <button className="dt-icon-button" type="button" aria-label="Close allocation correction" onClick={() => setAllocationToReverse(null)}><X size={17} /></button>
          <h3 id="dt-reverse-allocation-title">Reverse unhanded allocation</h3>
          <p>{allocationToReverse.partnerName} · {numberText(allocationToReverse.remaining)} cards will return to central available stock. Previously handed-over cards are not affected.</p>
          <form className="dt-form" onSubmit={reverseAllocation}>
            <label className="dt-field"><span>Correction reason</span><textarea minLength={3} maxLength={500} required value={allocationReverseReason} onChange={(event) => setAllocationReverseReason(event.target.value)} /></label>
            <button className="dt-button dt-button--primary" disabled={action.busy}>Record linked reversal</button>
          </form>
        </section>
      </div>}
      {(partnerLedgerLoading || partnerLedgerError || partnerLedger) && <div className="dt-modal-backdrop" role="presentation" onClick={() => { setPartnerLedger(null); setPartnerLedgerError(''); }}>
        <section className="dt-modal" role="dialog" aria-modal="true" aria-labelledby="dt-partner-stock-history-title" onClick={(event) => event.stopPropagation()}>
          <button className="dt-icon-button" type="button" aria-label="Close partner ledger" onClick={() => { setPartnerLedger(null); setPartnerLedgerError(''); }}><X size={17} /></button>
          <h3 id="dt-partner-stock-history-title">Partner stock ledger &amp; handover history</h3>
          {partnerLedgerLoading ? <p className="dt-loading"><LoaderCircle size={16} className="dt-spin" /> Loading persisted ledger…</p>
            : partnerLedgerError ? <p className="dt-error" role="alert">{partnerLedgerError}</p> : partnerLedger && <>
              <p>{String((partnerLedger.partner as Record<string, unknown> | undefined)?.full_name || 'Delivery partner')} · {String((partnerLedger.partner as Record<string, unknown> | undefined)?.id || '')}</p>
              <p>Registration location: {String((partnerLedger.partner as Record<string, unknown> | undefined)?.registration_location_address || 'Not recorded')}</p>
              <p>Current location: {String((partnerLedger.partner as Record<string, unknown> | undefined)?.current_location_address || 'Not recorded')}</p>
              <h4>Stock totals</h4>
              {partnerLedger.stockSummary && typeof partnerLedger.stockSummary === 'object' && Object.entries(partnerLedger.stockSummary as Record<string, unknown>)
                .filter(([key]) => ['available', 'reserved', 'delivered', 'returned', 'damaged'].includes(key))
                .map(([key, value]) => <p key={key}>{key}: {numberText(typeof value === 'number' ? value : null)}</p>)}
              <h4>Delivery history and location</h4>
              {Array.isArray(partnerLedger.proofHistory) && partnerLedger.proofHistory.length
                ? (partnerLedger.proofHistory as Array<Record<string, unknown>>).map((proof) => <p key={String(proof.id)}>
                  {dateText(String(proof.submitted_at || ''))} · {String(proof.business_name || 'Delivery')} · {String(proof.status || 'Unavailable')} · {String(proof.delivery_address || 'Address not recorded')}
                  {typeof proof.latitude === 'number' && typeof proof.longitude === 'number'
                    ? <> · GPS {proof.latitude.toFixed(6)}, {proof.longitude.toFixed(6)} <a href={`https://www.google.com/maps?q=${proof.latitude},${proof.longitude}`} target="_blank" rel="noreferrer">Map</a></>
                    : ' · GPS: Not recorded'}
                </p>) : <p>No deliveries recorded.</p>}
              <h4>Stock ledger</h4>
              {Array.isArray(partnerLedger.stockHistory) && partnerLedger.stockHistory.length
                ? (partnerLedger.stockHistory as Array<Record<string, unknown>>).map((movement) => <p key={String(movement.id)}>
                  {dateText(String(movement.created_at || ''))} · {String(movement.movement_type)} · {String(movement.quantity)} cards · {String(movement.notes || '')}
                </p>) : <p>No partner stock ledger movements recorded.</p>}
              {canEdit && Array.isArray(partnerLedger.stockHistory) &&
                (partnerLedger.stockHistory as Array<Record<string, unknown>>).some((movement) => movement.movement_type === 'returned') &&
                <form className="dt-form" onSubmit={reversePartnerReturn}>
                  <h4>Correct a recorded return</h4>
                  <label className="dt-field"><span>Return movement</span><select required value={returnCorrectionId} onChange={(event) => setReturnCorrectionId(event.target.value)}>
                    <option value="">Select return</option>{(partnerLedger.stockHistory as Array<Record<string, unknown>>)
                      .filter((movement) => movement.movement_type === 'returned')
                      .map((movement) => <option key={String(movement.id)} value={String(movement.id)}>
                        {String(movement.quantity)} cards · {dateText(String(movement.created_at || ''))} · {String(movement.id).slice(0, 8)}
                      </option>)}
                  </select></label>
                  <label className="dt-field"><span>Correction reason</span><textarea minLength={3} maxLength={500} required value={returnCorrectionReason} onChange={(event) => setReturnCorrectionReason(event.target.value)} /></label>
                  <button className="dt-button dt-button--quiet" disabled={action.busy}>Reverse paired return</button>
                </form>}
              <h4>Physical handovers</h4>
              {Array.isArray(partnerLedger.handovers) && partnerLedger.handovers.length
                ? (partnerLedger.handovers as Array<Record<string, unknown>>).map((handover) => <p key={String(handover.id)}>
                  {dateText(String(handover.handed_over_at || ''))} · {String(handover.quantity)} cards · {handover.acknowledged_at ? `Acknowledged ${dateText(String(handover.acknowledged_at))}` : 'Awaiting acknowledgement'} · {String(handover.note || '')}
                </p>) : <p>Unknown / legacy record: no historical physical handover acknowledgement is available.</p>}
              <h4>Chronological activity</h4>
              {partnerActivity.length ? partnerActivity.map((item, index) => <p key={`${item.kind}-${item.at}-${index}`}>
                {dateText(item.at)} · {item.kind} · {item.description}{item.location ? ` · ${item.location}` : ''}
              </p>) : <p>No chronological activity is recorded.</p>}
            </>}
        </section>
      </div>}
    </>}
  </section>;
}

type HistoryStatus = 'approved' | 'pending' | 'rejected' | 'correction_requested' | 'all';
type HistoryRow = {
  id: string; partner_profile_id: string; partner_name: string; campaign_id: string | null;
  campaign_name: string; status: string; submitted_at: string; reviewed_at: string | null;
  coins: number; delivery_address: string; approved_reward: number; reward_reversed: boolean; photoUrl: string;
};
type HistoryDetail = {
  proof: Record<string, unknown> & { id: string; status: string; partner_name: string; campaign_name: string | null; submission_ip: string | null };
  revisions: Array<Record<string, unknown> & { id: string; revision_number: number; photoUrl: string }>;
  events: Array<Record<string, unknown> & { event_type: string; reason: string; created_at: string; actor_id: string | null }>;
  coinLedger: Array<Record<string, unknown>>;
  stockLedger: Array<Record<string, unknown>>;
};

export function DeliveryHistory({ initialPartnerId = '' }: { initialPartnerId?: string } = {}) {
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [partners, setPartners] = useState<PartnerOption[]>([]);
  const [campaigns, setCampaigns] = useState<Array<{ id: string; name: string }>>([]);
  const [status, setStatus] = useState<HistoryStatus>('approved');
  const [search, setSearch] = useState('');
  const [partnerId, setPartnerId] = useState(initialPartnerId);
  const [campaignId, setCampaignId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<HistoryDetail | null>(null);
  const [detailError, setDetailError] = useState('');
  const [detailLoading, setDetailLoading] = useState(false);
  const [partnerDetail, setPartnerDetail] = useState<Record<string, unknown> | null>(null);
  const [partnerDetailError, setPartnerDetailError] = useState('');
  const [partnerDetailLoading, setPartnerDetailLoading] = useState(false);
  const requestId = useRef(0);
  const partnerRequestId = useRef(0);
  const pageSize = 25;

  const loadOptions = useCallback(async () => {
    const result = await requestDeliveryTeamJson<{ partners: PartnerOption[]; campaigns: Array<{ id: string; name: string }> }>('/api/admin/delivery-team/history/options');
    setPartners(result.partners);
    setCampaigns(result.campaigns);
  }, []);
  const load = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        status, search: search.trim(), partnerId, campaignId, fromDate, toDate,
        page: String(page), pageSize: String(pageSize),
      });
      const result = await requestDeliveryTeamJson<{ proofs: HistoryRow[]; total: number; totals: Record<string, number> }>(
        `/api/admin/delivery-team/history?${params}`,
      );
      if (currentRequest === requestId.current) {
        setRows(result.proofs); setTotal(result.total); setTotals(result.totals);
      }
    } catch (reason) {
      if (currentRequest === requestId.current) setError(reason instanceof Error ? reason.message : 'Delivery history could not be loaded.');
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [campaignId, fromDate, page, partnerId, search, status, toDate]);
  useEffect(() => { void loadOptions().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'History filters could not be loaded.')); }, [loadOptions]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setPage(1); }, [status, search, partnerId, campaignId, fromDate, toDate]);

  const openDetail = async (proofId: string) => {
    setDetail(null); setDetailError(''); setDetailLoading(true);
    try {
      const result = await requestDeliveryTeamJson<{ detail: HistoryDetail }>(`/api/admin/delivery-team/history/${encodeURIComponent(proofId)}`);
      setDetail(result.detail);
    } catch (reason) {
      setDetailError(reason instanceof Error ? reason.message : 'Delivery evidence could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  };
  const openPartner = async (id: string) => {
    setPartnerId(id);
    setPartnerDetail(null);
    setPartnerDetailError('');
    setPartnerDetailLoading(true);
    const request = ++partnerRequestId.current;
    try {
      const result = await requestDeliveryTeamJson<{ detail: Record<string, unknown> }>(
        `/api/admin/delivery-team/partners/${encodeURIComponent(id)}`,
      );
      if (request === partnerRequestId.current) setPartnerDetail(result.detail);
    } catch (reason) {
      if (request === partnerRequestId.current) {
        setPartnerDetailError(reason instanceof Error ? reason.message : 'Partner delivery history could not be loaded.');
      }
    } finally {
      if (request === partnerRequestId.current) setPartnerDetailLoading(false);
    }
  };
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const partnerProofs = Array.isArray(partnerDetail?.proofHistory)
    ? partnerDetail.proofHistory as Array<Record<string, unknown>>
    : [];
  const partner = partnerDetail?.partner && typeof partnerDetail.partner === 'object'
    ? partnerDetail.partner as Record<string, unknown>
    : null;
  const partnerCoins = partnerDetail?.coinSummary && typeof partnerDetail.coinSummary === 'object'
    ? partnerDetail.coinSummary as Record<string, unknown>
    : {};
  const partnerStock = partnerDetail?.stockSummary && typeof partnerDetail.stockSummary === 'object'
    ? partnerDetail.stockSummary as Record<string, unknown>
    : {};
  const partnerActivity = [
    ...partnerProofs.map((proof) => ({
      at: String(proof.submitted_at || ''),
      label: `Delivery · ${String(proof.status || 'status unavailable')} · ${String(proof.delivery_address || 'Address not recorded')}${
        typeof proof.latitude === 'number' && typeof proof.longitude === 'number'
          ? ` · GPS ${proof.latitude.toFixed(6)}, ${proof.longitude.toFixed(6)}`
          : ' · GPS: Not recorded'
      }`,
      proofId: String(proof.id || ''),
    })),
    ...(Array.isArray(partnerDetail?.coinHistory) ? partnerDetail.coinHistory as Array<Record<string, unknown>> : [])
      .map((item) => ({
        at: String(item.created_at || ''),
        label: `NGA Coins · ${String(item.entry_type || 'ledger entry')} · ${String(item.amount ?? 'Unavailable')} · ${String(item.notes || item.reference || '')}`,
        proofId: '',
      })),
    ...(Array.isArray(partnerDetail?.stockHistory) ? partnerDetail.stockHistory as Array<Record<string, unknown>> : [])
      .map((item) => ({
        at: String(item.created_at || ''),
        label: `Stock · ${String(item.movement_type || 'movement')} · ${String(item.quantity ?? 'Unavailable')} cards · ${String(item.notes || '')}`,
        proofId: '',
      })),
    ...(Array.isArray(partnerDetail?.handovers) ? partnerDetail.handovers as Array<Record<string, unknown>> : [])
      .map((item) => ({
        at: String(item.handed_over_at || ''),
        label: `Handover · ${String(item.quantity ?? 'Unavailable')} cards · ${item.acknowledged_at ? 'Acknowledged' : 'Awaiting acknowledgement'} · ${String(item.note || '')}`,
        proofId: '',
      })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  return <section className="dt-panel dt-history" aria-labelledby="dt-history-title">
    <div className="dt-panel-heading"><div><h3 id="dt-history-title">Delivery History</h3><p>One row per delivery, regardless of evidence revision. Times use Asia/Kolkata.</p></div>
      <button type="button" className="dt-button dt-button--quiet" onClick={() => void load()} disabled={loading}><RefreshCw size={14} /> Refresh</button>
    </div>
    <div className="dt-history-filters">
      <label className="dt-select-wrap"><span>Status</span><select value={status} onChange={(event) => setStatus(event.target.value as HistoryStatus)}>
        <option value="approved">Approved</option><option value="pending">Pending</option><option value="rejected">Rejected</option>
        <option value="correction_requested">Correction requested</option><option value="all">All</option>
      </select></label>
      <label className="dt-search"><Search size={15} /><span className="dt-sr-only">Search deliveries</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search ID, partner, campaign, address" /></label>
      <label className="dt-select-wrap"><span>Partner</span><select value={partnerId} onChange={(event) => setPartnerId(event.target.value)}><option value="">All partners</option>{partners.map((partner) => <option key={partner.id} value={partner.id}>{partner.name}</option>)}</select></label>
      <label className="dt-select-wrap"><span>Campaign</span><select value={campaignId} onChange={(event) => setCampaignId(event.target.value)}><option value="">All campaigns</option>{campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}</select></label>
      <label className="dt-field"><span>From (IST)</span><input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label>
      <label className="dt-field"><span>To (IST)</span><input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label>
    </div>
    {partnerId && <div className="dt-history-partner-summary" role="status">
      <strong>{partners.find((item) => item.id === partnerId)?.name || 'Selected partner'}</strong>
      <span>{numberText(total)} matching deliveries · {numberText(totals.approved || 0)} approved · {numberText(totals.approvedReward || 0)} approved NGA Coins</span>
      <button type="button" className="dt-link-button" onClick={() => setPartnerId('')}>Clear partner filter</button>
    </div>}
    {error && <p className="dt-error" role="alert">{error}<button className="dt-error-retry" type="button" onClick={() => void load()}>Retry</button></p>}
    {loading && !rows.length ? <p className="dt-loading"><LoaderCircle size={16} className="dt-spin" /> Loading delivery history…</p>
      : rows.length ? <div className="dt-table-wrap"><table className="dt-table dt-history-table">
        <thead><tr><th>Delivery / proof</th><th>Partner</th><th>Campaign</th><th>Submitted</th><th>Reviewed</th><th>Address</th><th>Status / reward</th><th>Evidence</th></tr></thead>
        <tbody>{rows.map((row) => <tr key={row.id}>
          <td><button type="button" className="dt-link-button" onClick={() => void openDetail(row.id)}>{row.id.slice(0, 8).toUpperCase()}</button></td>
          <td><button type="button" className="dt-partner-select" onClick={() => void openPartner(row.partner_profile_id)}>{row.partner_name}</button><span className="dt-id">{row.partner_profile_id}</span></td>
          <td>{row.campaign_name || 'Independent distribution'}</td><td>{dateText(row.submitted_at)}</td><td>{dateText(row.reviewed_at)}</td>
          <td>{row.delivery_address || 'Not recorded'}</td><td><span className={`dt-status dt-status--${row.status.replaceAll('_', '-')}`}>{row.status.replaceAll('_', ' ')}</span>
            <span className="dt-muted">{numberText(row.approved_reward)} NGA Coins{row.reward_reversed ? ' · reversed' : ''}</span></td>
          <td><button type="button" className="dt-history-photo-button" onClick={() => void openDetail(row.id)} aria-label={`Open authorized proof photo for ${row.id}`}><img src={row.photoUrl} alt="" loading="lazy" /></button></td>
        </tr>)}</tbody>
      </table></div> : !error && <p className="dt-empty">No deliveries match these filters.</p>}
    <footer className="dt-pagination"><span>{numberText(total)} deliveries</span><div>
      <button className="dt-icon-button" type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft size={17} /></button>
      <span>Page {page} of {pages}</span>
      <button className="dt-icon-button" type="button" aria-label="Next page" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}><ChevronRight size={17} /></button>
    </div></footer>
    {(partnerDetailLoading || partnerDetailError || partnerDetail) && <div className="dt-modal-backdrop" role="presentation" onClick={() => { setPartnerDetail(null); setPartnerDetailError(''); }}>
      <section className="dt-modal dt-history-modal" role="dialog" aria-modal="true" aria-labelledby="dt-history-partner-title" onClick={(event) => event.stopPropagation()}>
        <button className="dt-icon-button" type="button" aria-label="Close partner delivery history" onClick={() => { setPartnerDetail(null); setPartnerDetailError(''); }}><X size={17} /></button>
        {partnerDetailLoading ? <p className="dt-loading"><LoaderCircle size={16} className="dt-spin" /> Loading partner history…</p>
          : partnerDetailError ? <p className="dt-error" role="alert">{partnerDetailError}</p> : partnerDetail && <>
            <h3 id="dt-history-partner-title">{String(partner?.full_name || 'Delivery partner')}</h3>
            <p>{String(partner?.id || '')} · {String(partner?.status || 'status unavailable')}</p>
            <h4>Recorded totals</h4>
            <p>NGA Coins: {numberText(typeof partnerCoins.balance === 'number' ? partnerCoins.balance : undefined)} available · {numberText(typeof partnerCoins.totalEarned === 'number' ? partnerCoins.totalEarned : undefined)} earned</p>
            <p>WildCards: {numberText(typeof partnerStock.available === 'number' ? partnerStock.available : undefined)} available · {numberText(typeof partnerStock.reserved === 'number' ? partnerStock.reserved : undefined)} reserved · {numberText(typeof partnerStock.delivered === 'number' ? partnerStock.delivered : undefined)} delivered · {numberText(typeof partnerStock.returned === 'number' ? partnerStock.returned : undefined)} returned · {numberText(typeof partnerStock.damaged === 'number' ? partnerStock.damaged : undefined)} damaged</p>
            <h4>Deliveries and captured locations</h4>
            {partnerProofs.length ? partnerProofs.map((proof) => <p key={String(proof.id)}>
              <button type="button" className="dt-link-button" onClick={() => void openDetail(String(proof.id))}>Delivery {String(proof.id).slice(0, 8).toUpperCase()}</button>
              {' · '}{dateText(String(proof.submitted_at || ''))} · {String(proof.status || 'status unavailable')} · {String(proof.delivery_address || 'Address not recorded')}
              {typeof proof.latitude === 'number' && typeof proof.longitude === 'number'
                ? <> · GPS {proof.latitude.toFixed(6)}, {proof.longitude.toFixed(6)} <a href={`https://www.google.com/maps?q=${proof.latitude},${proof.longitude}`} target="_blank" rel="noreferrer">Map</a></>
                : ' · GPS: Not recorded'}
            </p>) : <p>No deliveries recorded.</p>}
            <h4>Chronological activity</h4>
            {partnerActivity.length ? partnerActivity.map((item, index) => <p key={`${item.at}-${index}`}>
              {dateText(item.at)} · {item.label}{item.proofId ? <> · <button type="button" className="dt-link-button" onClick={() => void openDetail(item.proofId)}>Evidence</button></> : null}
            </p>) : <p>No chronological activity is recorded.</p>}
          </>}
      </section>
    </div>}
    {(detailLoading || detailError || detail) && <div className="dt-modal-backdrop" role="presentation" onClick={() => { setDetail(null); setDetailError(''); }}>
      <section className="dt-modal dt-history-modal" role="dialog" aria-modal="true" aria-labelledby="dt-delivery-detail-title" onClick={(event) => event.stopPropagation()}>
        <button className="dt-icon-button" type="button" aria-label="Close delivery details" onClick={() => { setDetail(null); setDetailError(''); }}><X size={17} /></button>
        {detailLoading ? <p className="dt-loading"><LoaderCircle size={16} className="dt-spin" /> Loading authorized evidence…</p>
          : detailError ? <p className="dt-error" role="alert">{detailError}</p> : detail && <>
            <h3 id="dt-delivery-detail-title">{detail.proof.partner_name} · Delivery {detail.proof.id.slice(0, 8).toUpperCase()}</h3>
            <p>{String(detail.proof.status).replaceAll('_', ' ')} · {String(detail.proof.campaign_name || 'Independent distribution')}</p>
            {detail.revisions.map((revision) => <article className="dt-history-revision" key={revision.id}>
              <img src={revision.photoUrl} alt={`Proof evidence revision ${revision.revision_number}`} />
              <div><strong>Revision {revision.revision_number}</strong><span>Submitted {dateText(String(revision.submitted_at || ''))}</span>
                <span>Address: {String(revision.delivery_address || 'Not recorded')}</span>
                {typeof revision.latitude === 'number' && typeof revision.longitude === 'number' ? <span><MapPin size={14} /> GPS {revision.latitude.toFixed(6)}, {revision.longitude.toFixed(6)} · accuracy {String(revision.location_accuracy_meters ?? 'Not recorded')} m · {dateText(String(revision.location_captured_at || ''))}
                  <a href={`https://www.google.com/maps?q=${revision.latitude},${revision.longitude}`} target="_blank" rel="noreferrer">Map</a></span> : <span>GPS: Not recorded</span>}
                <span>Address source: {String(revision.location_address_source || 'Not recorded')}</span>
              </div>
            </article>)}
            <p><strong>Submission IP (admin only):</strong> {detail.proof.submission_ip || 'Not recorded'} · IP-derived location unavailable and not used as delivery proof.</p>
            <h4>Review and correction history</h4>
            {detail.events.map((event, index) => <p key={`${event.created_at}-${index}`}>{dateText(event.created_at)} · {event.event_type} · {event.reason || 'No reason recorded'} · Reviewer {event.actor_id || 'Not recorded'}</p>)}
            <h4>Linked coin/card ledger events</h4>
            {[...detail.coinLedger, ...detail.stockLedger].map((entry, index) => <pre key={index}>{JSON.stringify(entry)}</pre>)}
          </>}
      </section>
    </div>}
  </section>;
}
