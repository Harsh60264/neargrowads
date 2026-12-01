import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Activity, ArrowDown, ArrowLeft, ArrowRight, BadgeCheck, Bell, Boxes, BriefcaseBusiness, CalendarDays,
  Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Clock3, Coins, ExternalLink,
  HelpCircle, Info, LoaderCircle, Mail, MapPin, Minus, PackageCheck, Phone, Plus, RefreshCw, Search, ShoppingBag,
  Settings2, ShieldCheck, Truck, UsersRound, X, FileCheck2, Upload,
} from 'lucide-react';
import './adminDeliveryTeam.css';
import { INDIAN_STATES_AND_UNION_TERRITORIES } from '../../../shared/indianStates';
import {
  cancelDeliveryTeamRequests,
  requestDeliveryTeamJson as requestJson,
  subscribeDeliveryTeamRequestFailures,
} from './deliveryTeamApi';
import { calculateDeliveryTeamStockMetrics } from './deliveryTeamAccounting';
import { CardsAndHandover, DeliveryHistory } from './DeliveryTeamOperations';

export interface DeliveryTeamActivity {
  id: string;
  partnerName: string;
  activityType: string;
  details: string;
  status: string;
  createdAt: string;
}

export interface DeliveryTeamOverview {
  totalPartners: number;
  activePartners: number;
  totalAvailableCoins: number;
  totalIssuedStock: number;
  pendingRequests: number;
  pendingProofs: number;
  todaysActivity: number;
  lowStockThreshold: number;
  recentActivity: DeliveryTeamActivity[];
}

interface DeliveryTeamPartner {
  [key: string]: unknown;
  id: string;
  full_name: string;
  email: string;
  mobile_number: string;
  state: string | null;
  preferred_delivery_areas: string[];
  registration_location_address: string | null;
  registration_location_address_source: string | null;
  status: 'pending' | 'active' | 'disabled';
  created_at: string;
  last_login_at: string | null;
  available_coins: number;
  remaining_stock: number;
  reserved_stock: number;
  total_received_stock: number;
  delivered_stock: number;
  damaged_stock: number;
  returned_stock: number;
  pending_requests: number;
  last_activity: string | null;
  assignment_id: string | null;
  campaign_id: string | null;
  campaign_name: string | null;
  campaign_area: string | null;
  campaign_status: string | null;
}

interface DeliveryTeamPartnerDetail {
  partner: DeliveryTeamPartner;
  coinSummary: {
    balance: number;
    totalEarned: number;
    totalWithdrawn: number;
    pendingApproval: number;
  };
  coinHistory: Array<{
    id: string;
    entry_type: 'earning' | 'withdrawal' | 'adjustment';
    amount: number;
    status: string;
    reference: string;
    notes: string;
    created_at: string;
    administrator_id?: string | null;
    admin_previous_balance?: number | null;
    admin_resulting_balance?: number | null;
  }>;
  stockSummary: {
    available: number;
    issued: number;
    restocked: number;
    totalReceived: number;
    distributed: number;
    delivered: number;
    reserved: number;
    damaged: number;
    returned: number;
    progressPercent: number;
  };
  stockHistory: Array<{
    id: string;
    proof_id?: string | null;
    handover_id?: string | null;
    related_movement_id?: string | null;
    assignment_id: string | null;
    movement_type: string;
    quantity: number;
    notes: string;
    created_at: string;
    campaign_name?: string;
    previous_balance?: number | null;
    resulting_balance?: number | null;
    campaign_request_id?: string | null;
    confirmed_handover_id?: string | null;
    handover_correction_id?: string | null;
  }>;
  allocationHistory: Array<{
    id: string;
    movement_type: string;
    quantity: number;
    notes: string;
    created_at: string;
    administrator_id: string | null;
    administrator_name: string;
    previous_balance: number | null;
    resulting_balance: number | null;
  }>;
  handovers?: Array<{
    id: string;
    allocation_movement_id: string;
    quantity: number;
    effective_quantity: number;
    handed_over_at: string;
    note: string;
    recorded_by: string;
    administrator_name: string;
    handover_source: 'allocation' | 'manual_offline';
    proof_path: string | null;
    proofUrl?: string;
    acknowledged_at: string | null;
    acknowledged_by?: string | null;
    admin_confirmed_at?: string | null;
    admin_confirmed_by?: string | null;
    admin_confirmation_note?: string | null;
    partner_received_quantity?: number | null;
    partner_discrepancy_note?: string | null;
    partner_discrepancy_reported_at?: string | null;
    reversed_at?: string | null;
    reversal_note?: string | null;
    acknowledgement_status: 'awaiting_partner' | 'partner_confirmed' | 'admin_confirmed_offline' | 'discrepancy_reported' | 'reversed';
    stock_before: number | null;
    stock_after: number | null;
    corrections: Array<{
      id: string;
      previous_quantity: number;
      corrected_quantity: number;
      quantity_delta: number;
      reason: string;
      administrator_name: string;
      created_at: string;
    }>;
  }>;
  assignments: Array<{
    id: string;
    campaign_id: string;
    campaign_name: string;
    campaign_status: string;
    area: string;
  }>;
  proofHistory: Array<{
    id: string;
    business_name: string;
    business_category: string;
    delivery_address: string;
    address_detail: string;
    photoUrl: string;
    latitude: number | null;
    longitude: number | null;
    location_accuracy_meters: number | null;
    location_captured_at: string | null;
    location_address_source: string;
    coins: number;
    status: string;
    review_note: string;
    submitted_at: string;
    reviewed_at: string | null;
    revisions: Array<{
      revision: number;
      photoUrl: string;
      note: string;
      business_name: string;
      business_category: string;
      delivery_address: string;
      address_detail: string;
      latitude: number | null;
      longitude: number | null;
      location_accuracy_meters: number | null;
      location_captured_at: string | null;
      submitted_at: string;
      operation_type: 'initial' | 'resubmission';
    }>;
    reviewHistory: Array<{
      action: string;
      actorId: string | null;
      reason: string;
      revision: number | null;
      details: Record<string, unknown>;
      occurredAt: string;
    }>;
  }>;
}

interface DeliveryTeamCardsSnapshot {
  centralAvailable: number | null;
  centralStockRecorded?: boolean;
  allocatedPendingHandover: number;
  pendingAcknowledgements: number;
  partners: Array<{
    id: string;
    available: number | null;
    reserved: number | null;
    delivered: number | null;
    legacyHandoverUnknown: number | null;
  }>;
  allocations: Array<{
    id: string;
    partnerProfileId: string;
    allocated: number;
    handedOver: number;
    remaining: number;
  }>;
  handovers: Array<{
    id: string;
    partner_profile_id: string;
    quantity: number;
    acknowledged_at: string | null;
  }>;
}

function localDateTimeInput(value = new Date()): string {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function readImageDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string'
      ? resolve(reader.result)
      : reject(new Error('The selected handover proof could not be read.'));
    reader.onerror = () => reject(new Error('The selected handover proof could not be read.'));
    reader.readAsDataURL(file);
  });
}

interface DeliveryTeamStockAccounting {
  cards: DeliveryTeamCardsSnapshot;
  partners: DeliveryTeamPartner[];
}

type PartnerProfileTab = 'history' | 'allocation' | 'handovers' | 'proofs' | 'activity';

interface DeliveryTeamCampaign {
  id: string;
  name: string;
  area: string;
  start_date: string;
  end_date: string;
  daily_target: number;
  coins_per_proof: number;
  status: 'active' | 'paused' | 'completed';
  assigned_partners: number;
}

interface WildcardBusinessOrder {
  id: string;
  orderReference: string;
  customerName: string;
  businessName: string;
  email: string;
  mobileNumber: string;
  businessAddress: string;
  location: {
    latitude: number;
    longitude: number;
    accuracyMeters: number;
    capturedAt: string;
    consent: true;
    locality?: string;
  } | null;
  preferredPromotionAreas: string;
  quantity: number;
  amountPaise: number;
  providerOrderReference: string;
  cashfreeOrderId: string | null;
  cashfreePaymentReference: string | null;
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  providerMode: string;
  fulfillmentStatus: 'pending' | 'processing' | 'in_distribution' | 'completed';
  purchaseTermsVersion: string;
  purchaseTermsAcceptedAt: string;
  confirmationEmailSentAt: string | null;
  createdAt: string;
  paidAt: string | null;
  additionalNote: string;
}

interface DeliveryTeamQueues {
  proofs: Array<{
    id: string;
    status: 'pending' | 'correction_requested';
    revision: number;
    partnerName: string;
    campaignName: string;
    siteName: string;
    businessName: string;
    businessCategory: string;
    deliveryAddress: string;
    addressDetail: string;
    locationAddressSource: string;
    locationAccuracyMeters: number | null;
    locationCapturedAt: string | null;
    photoUrl: string;
    note: string;
    latitude: number | null;
    longitude: number | null;
    coins: number;
    submittedAt: string;
    correctionRequestReason: string;
  }>;
  campaignRequests: Array<{
    id: string;
    partnerName: string;
    assignmentId: string;
    campaignName: string;
    requestType: string;
    details: string;
    createdAt: string;
  }>;
  restockRequests: Array<{
    id: string;
    partnerName: string;
    quantity: number | null;
    status: 'pending' | 'approved';
    details: string;
    ownerResponse: string;
    createdAt: string;
  }>;
  damageReports: Array<{
    id: string;
    partnerName: string;
    assignmentId: string | null;
    campaignName: string;
    cardId: string;
    issueType: string;
    details: string;
    createdAt: string;
  }>;
  withdrawals: Array<{
    id: string;
    partnerName: string;
    amount: number;
    status: string;
    createdAt: string;
  }>;
}

type TeamTab = 'deliveryBoys' | 'activity' | 'requests' | 'campaigns' | 'businessOrders' | 'settings' | 'cards' | 'history';

function formatNumber(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'Unavailable';
  return new Intl.NumberFormat('en-IN').format(value);
}

function formatInrPaise(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value / 100);
}

function formatDate(value: string | null | undefined): string {
  if (!value) return 'No activity yet';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unknown' : new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function getPartnerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'NG';
  return (parts.length > 1
    ? `${parts[0][0]}${parts[1][0]}`
    : parts[0].slice(0, 2)).toUpperCase();
}

function ActivityRows({ items, compact = false }: { items: DeliveryTeamActivity[]; compact?: boolean }) {
  if (!items.length) return <p className="dt-empty">No WildCard activity has been recorded yet.</p>;
  return <div className="dt-activity-list">
    {items.map((item) => <article className="dt-activity-row" key={item.id}>
      <span className="dt-activity-icon"><Activity size={16} aria-hidden="true" /></span>
      <div className="dt-activity-copy">
        <p><strong>{item.partnerName}</strong> · {item.activityType}</p>
        <span>{item.details}</span>
      </div>
      <div className="dt-activity-meta">
        {item.status && <span className={`dt-status dt-status--${item.status.toLowerCase().replace(/[^a-z]+/g, '-')}`}>{item.status}</span>}
        {!compact && <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>}
      </div>
    </article>)}
  </div>;
}

export function DeliveryTeamOverviewWidget({
  overview,
  error,
  theme,
  onRefresh,
  onOpen,
}: {
  overview: DeliveryTeamOverview | null;
  error?: string;
  theme: 'light' | 'dark';
  onRefresh: () => void;
  onOpen: () => void;
}) {
  return <section className="dt-overview-widget" data-theme={theme} aria-labelledby="dt-overview-title">
    <div className="dt-widget-header">
      <div>
        <p className="dt-eyebrow">WildCard operations</p>
        <h2 id="dt-overview-title">Delivery Team activity</h2>
      </div>
      <div className="dt-widget-actions">
        <button type="button" className="dt-button dt-button--quiet" onClick={onRefresh} aria-label="Refresh Delivery Team activity">
          <RefreshCw size={15} aria-hidden="true" /> Refresh
        </button>
        <button type="button" className="dt-button dt-button--primary" onClick={onOpen}>View all activity</button>
      </div>
    </div>
    {error ? <p className="dt-error" role="alert">{error}</p> : overview ? <>
      <div className="dt-widget-stats">
        <span><strong>{overview.pendingProofs}</strong> proofs awaiting review</span>
        <span><strong>{overview.pendingRequests}</strong> requests awaiting review</span>
        <span><strong>{formatNumber(overview.todaysActivity)}</strong> actions today</span>
      </div>
      <ActivityRows items={overview.recentActivity.slice(0, 3)} compact />
    </> : <p className="dt-loading"><LoaderCircle size={16} className="dt-spin" /> Loading WildCard activity…</p>}
  </section>;
}

function MetricCard({
  label,
  value,
  detail,
  icon,
  tone = 'green',
  helpText,
}: {
  label: string;
  value: string;
  detail: string;
  icon: ReactNode;
  tone?: 'green' | 'navy' | 'amber';
  helpText?: string;
}) {
  return <article className={`dt-metric dt-metric--${tone}`} title={helpText} aria-label={helpText ? `${label}: ${helpText}` : undefined}>
    <span className="dt-metric-icon">{icon}</span>
    <div className="dt-metric-copy">
      <p>{label}{helpText && <HelpCircle size={13} aria-hidden="true" />}</p>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  </article>;
}

function storedPartnerValue(partner: DeliveryTeamPartner, keys: string[]): string {
  for (const key of keys) {
    const value = partner[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return 'Not recorded';
}

function DeliveryPartnerProfile({
  detail,
  cards,
  canEdit,
  onBack,
  onOpenCompleteHistory,
  onRefresh,
  refreshing,
  onOpenManagement,
  onOpenCardManagement,
  tab,
  onTabChange,
  search,
  onSearchChange,
  range,
  onRangeChange,
}: {
  detail: DeliveryTeamPartnerDetail;
  cards: DeliveryTeamCardsSnapshot | null;
  canEdit: boolean;
  onBack: () => void;
  onOpenCompleteHistory: () => void;
  onRefresh: () => Promise<void>;
  refreshing: boolean;
  onOpenManagement: () => void;
  onOpenCardManagement: () => void;
  tab: PartnerProfileTab;
  onTabChange: (tab: PartnerProfileTab) => void;
  search: string;
  onSearchChange: (value: string) => void;
  range: '7' | '30' | 'all';
  onRangeChange: (value: '7' | '30' | 'all') => void;
}) {
  const { partner } = detail;
  const stock = detail.stockSummary;
  const [manualHandoverOpen, setManualHandoverOpen] = useState(false);
  const [manualQuantity, setManualQuantity] = useState('');
  const [manualDate, setManualDate] = useState(() => localDateTimeInput());
  const [manualNote, setManualNote] = useState('');
  const [manualAcknowledgement, setManualAcknowledgement] = useState<'awaiting_partner' | 'confirmed_offline'>('awaiting_partner');
  const [manualAdminNote, setManualAdminNote] = useState('');
  const [manualAllocationId, setManualAllocationId] = useState('');
  const [manualProof, setManualProof] = useState<File | null>(null);
  const [manualBusy, setManualBusy] = useState(false);
  const [manualError, setManualError] = useState('');
  const manualHandoverKey = useRef<{ fingerprint: string; key: string } | null>(null);
  const [correctionTarget, setCorrectionTarget] = useState<NonNullable<DeliveryTeamPartnerDetail['handovers']>[number] | null>(null);
  const [correctedQuantity, setCorrectedQuantity] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctionBusy, setCorrectionBusy] = useState(false);
  const [correctionError, setCorrectionError] = useState('');
  const correctionKey = useRef<{ fingerprint: string; key: string } | null>(null);
  const cardPartner = cards?.partners.find((item) => item.id === partner.id);
  const legacyUnknown = cardPartner?.legacyHandoverUnknown;
  const outstandingAllocations = cards?.allocations
    .filter((allocation) => allocation.partnerProfileId === partner.id)
    .reduce((sum, allocation) => sum + allocation.remaining, 0);
  const pendingHandovers = detail.handovers?.filter((handover) =>
    handover.acknowledgement_status === 'awaiting_partner' ||
    handover.acknowledgement_status === 'discrepancy_reported');
  const awaitingAcknowledgement = pendingHandovers?.reduce((sum, handover) => sum + handover.effective_quantity, 0);
  const assigned = typeof outstandingAllocations === 'number' && typeof awaitingAcknowledgement === 'number'
    ? stock.totalReceived + awaitingAcknowledgement + outstandingAllocations
    : null;
  const handedOver = detail.handovers
    ? detail.handovers.reduce((sum, handover) => sum + handover.effective_quantity, 0)
    : null;
  const progress = assigned && assigned > 0
    ? Math.min(100, Math.round((stock.delivered / assigned) * 100))
    : 0;
  const [historyStatus, setHistoryStatus] = useState('all');
  const [historyPage, setHistoryPage] = useState(1);
  const [stockEventType, setStockEventType] = useState('all');
  const [stockFromDate, setStockFromDate] = useState('');
  const [stockToDate, setStockToDate] = useState('');
  const now = Date.now();
  const query = search.trim().toLowerCase();
  const proofs = [...detail.proofHistory]
    .filter((proof) => {
      if (range !== 'all') {
        const submitted = Date.parse(proof.submitted_at);
        const days = Number(range);
        if (!Number.isFinite(submitted) || submitted < now - days * 24 * 60 * 60 * 1000) return false;
      }
      if (!query) return true;
      return [
        proof.id,
        proof.business_name,
        proof.business_category,
        proof.delivery_address,
        proof.address_detail,
        proof.status,
      ].some((value) => value?.toLowerCase().includes(query));
    })
    .filter((proof) => historyStatus === 'all' || proof.status === historyStatus)
    .sort((a, b) => Date.parse(b.submitted_at) - Date.parse(a.submitted_at));
  const [selectedProofId, setSelectedProofId] = useState('');
  const geoProofs = proofs.filter((proof): proof is DeliveryTeamPartnerDetail['proofHistory'][number] & {
    latitude: number;
    longitude: number;
  } => proof.latitude !== null && proof.longitude !== null);
  const selectedProof = geoProofs.find((proof) => proof.id === selectedProofId) || geoProofs[0];
  const pageSize = 5;
  const pageCount = Math.max(1, Math.ceil(proofs.length / pageSize));
  const visibleProofs = proofs.slice((historyPage - 1) * pageSize, historyPage * pageSize);
  const updateHistorySearch = (value: string) => {
    setHistoryPage(1);
    onSearchChange(value);
  };
  const updateHistoryRange = (value: '7' | '30' | 'all') => {
    setHistoryPage(1);
    onRangeChange(value);
  };
  const updateHistoryStatus = (value: string) => {
    setHistoryPage(1);
    setHistoryStatus(value);
  };
  const partnerAllocations = cards?.allocations.filter((allocation) => allocation.partnerProfileId === partner.id) || [];
  const manualQuantityNumber = Number(manualQuantity);
  const manualPreviewQuantity = Number.isSafeInteger(manualQuantityNumber) && manualQuantityNumber > 0
    ? manualQuantityNumber
    : 0;
  const selectedAllocation = partnerAllocations.find((allocation) => allocation.id === manualAllocationId);
  const autoAllocationAvailable = manualPreviewQuantity > 0 &&
    partnerAllocations.some((allocation) => allocation.remaining >= manualPreviewQuantity);
  const unhandedAllocationQuantity = partnerAllocations.reduce(
    (total, allocation) => total + Math.max(0, allocation.remaining),
    0,
  );
  const allocationSplitRequired = manualPreviewQuantity > 0 && !manualAllocationId &&
    !autoAllocationAvailable && unhandedAllocationQuantity > 0;
  const createsAllocation = manualPreviewQuantity > 0 && !manualAllocationId &&
    !autoAllocationAvailable && unhandedAllocationQuantity === 0;
  const movements = detail.stockHistory;
  const stockEventRows = [
    ...(detail.handovers || []).map((handover) => ({
      id: handover.id,
      eventType: handover.handover_source === 'manual_offline' ? 'Manual offline handover' : 'Allocated physical handover',
      quantity: handover.effective_quantity,
      at: handover.handed_over_at,
      acknowledgement: handover.acknowledgement_status.replaceAll('_', ' '),
      administrator: handover.administrator_name,
      note: handover.reversal_note
        ? `${handover.note} · Correction: ${handover.reversal_note}`
        : handover.note,
      reference: handover.id,
      stockBefore: handover.stock_before,
      stockAfter: handover.stock_after,
      proofUrl: handover.proofUrl,
    })),
    ...detail.allocationHistory.map((movement) => ({
      id: movement.id,
      eventType: movement.movement_type === 'allocated'
        ? 'Card allocation'
        : movement.movement_type === 'allocation_reversal' ? 'Allocation reversal' : 'Stock correction',
      quantity: movement.quantity,
      at: movement.created_at,
      acknowledgement: 'Not applicable',
      administrator: movement.administrator_name,
      note: movement.notes || 'No administrator note recorded',
      reference: movement.id,
      stockBefore: movement.previous_balance,
      stockAfter: movement.resulting_balance,
      proofUrl: undefined,
    })),
    ...movements
      .filter((movement) => !movement.handover_id && !movement.confirmed_handover_id)
      .map((movement) => ({
        id: movement.id,
        eventType: movement.campaign_request_id && movement.movement_type === 'restocked'
          ? 'Partner-requested handover'
          : movement.movement_type === 'distributed' ? 'Verified delivery'
            : movement.movement_type === 'returned' ? 'Card return'
              : movement.movement_type === 'damaged' ? 'Damaged or lost cards'
                : movement.movement_type === 'adjusted' ? 'Stock correction'
                  : movement.movement_type === 'restocked' ? 'Partner stock restock' : 'Card allocation / legacy issue',
        quantity: movement.quantity,
        at: movement.created_at,
        acknowledgement: movement.handover_correction_id ? 'Correction recorded'
          : movement.handover_id ? 'Partner confirmed' : 'Not applicable',
        administrator: 'Not recorded',
        note: movement.notes || 'No administrator note recorded',
        reference: movement.id,
        stockBefore: movement.previous_balance ?? null,
        stockAfter: movement.resulting_balance ?? null,
        proofUrl: undefined,
      })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const filteredStockEventRows = stockEventRows.filter((event) => {
    if (stockEventType !== 'all' && event.eventType !== stockEventType) return false;
    const eventDate = event.at.slice(0, 10);
    if (stockFromDate && eventDate < stockFromDate) return false;
    if (stockToDate && eventDate > stockToDate) return false;
    return true;
  });
  const openManualHandover = () => {
    setManualError('');
    setManualHandoverOpen(true);
  };
  const submitManualHandover = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const quantity = Number(manualQuantity);
    const handedOverAt = new Date(manualDate);
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100 ||
      Number.isNaN(handedOverAt.getTime()) || handedOverAt.getTime() > Date.now() + 5 * 60_000 ||
      manualNote.trim().length < 3 || manualNote.trim().length > 500 ||
      (manualAcknowledgement === 'confirmed_offline' && manualAdminNote.trim().length < 3)) {
      setManualError('Enter a valid quantity, handover date, administrator note, and acknowledgement details.');
      return;
    }
    setManualBusy(true);
    setManualError('');
    try {
      const proofDataUrl = manualProof ? await readImageDataUrl(manualProof) : null;
      const fingerprint = JSON.stringify({
        partnerId: partner.id,
        quantity,
        handedOverAt: handedOverAt.toISOString(),
        note: manualNote.trim(),
        acknowledgement: manualAcknowledgement,
        adminNote: manualAdminNote.trim(),
        allocationId: manualAllocationId || null,
        proofName: manualProof?.name || null,
        proofSize: manualProof?.size || null,
        proofModifiedAt: manualProof?.lastModified || null,
      });
      if (manualHandoverKey.current?.fingerprint !== fingerprint) {
        manualHandoverKey.current = { fingerprint, key: crypto.randomUUID() };
      }
      await requestJson('/api/admin/delivery-team/cards/manual-handover', {
        method: 'POST',
        body: JSON.stringify({
          partnerProfileId: partner.id,
          quantity,
          handedOverAt: handedOverAt.toISOString(),
          note: manualNote.trim(),
          acknowledgement: manualAcknowledgement,
          adminConfirmationNote: manualAcknowledgement === 'confirmed_offline' ? manualAdminNote.trim() : '',
          allocationMovementId: manualAllocationId || null,
          proofDataUrl,
          idempotencyKey: manualHandoverKey.current.key,
        }),
      });
      manualHandoverKey.current = null;
      setManualQuantity('');
      setManualNote('');
      setManualAdminNote('');
      setManualAllocationId('');
      setManualProof(null);
      setManualDate(localDateTimeInput());
      setManualAcknowledgement('awaiting_partner');
      setManualHandoverOpen(false);
      await onRefresh();
    } catch (requestError) {
      setManualError(requestError instanceof Error ? requestError.message : 'The manual handover could not be recorded.');
    } finally {
      setManualBusy(false);
    }
  };
  const submitHandoverCorrection = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!correctionTarget) return;
    const quantity = Number(correctedQuantity);
    if (!Number.isSafeInteger(quantity) || quantity < 0 ||
      quantity >= correctionTarget.effective_quantity || correctionReason.trim().length < 3 ||
      correctionReason.trim().length > 500) {
      setCorrectionError('Enter a lower whole-card quantity and provide a correction reason.');
      return;
    }
    setCorrectionBusy(true);
    setCorrectionError('');
    try {
      const fingerprint = JSON.stringify({
        handoverId: correctionTarget.id,
        quantity,
        reason: correctionReason.trim(),
      });
      if (correctionKey.current?.fingerprint !== fingerprint) {
        correctionKey.current = { fingerprint, key: crypto.randomUUID() };
      }
      await requestJson(`/api/admin/delivery-team/cards/handovers/${encodeURIComponent(correctionTarget.id)}/correct`, {
        method: 'POST',
        body: JSON.stringify({
          correctedQuantity: quantity,
          reason: correctionReason.trim(),
          idempotencyKey: correctionKey.current.key,
        }),
      });
      correctionKey.current = null;
      setCorrectionTarget(null);
      setCorrectedQuantity('');
      setCorrectionReason('');
      await onRefresh();
    } catch (requestError) {
      setCorrectionError(requestError instanceof Error ? requestError.message : 'The handover correction could not be recorded.');
    } finally {
      setCorrectionBusy(false);
    }
  };
  const profileTabs: Array<{ key: PartnerProfileTab; label: string }> = [
    { key: 'history', label: 'Delivery History' },
    { key: 'allocation', label: 'Card Allocation' },
    { key: 'handovers', label: 'Stock & Handovers' },
    { key: 'proofs', label: 'Proofs & Revisions' },
    { key: 'activity', label: 'Activity Logs' },
  ];
  const profilePhoto = storedPartnerValue(partner, ['avatar_url', 'profile_photo_url', 'photo_url']);
  const longitudeValues = geoProofs.map((proof) => proof.longitude);
  const latitudeValues = geoProofs.map((proof) => proof.latitude);
  const minLongitude = Math.min(...longitudeValues);
  const maxLongitude = Math.max(...longitudeValues);
  const minLatitude = Math.min(...latitudeValues);
  const maxLatitude = Math.max(...latitudeValues);
  const longitudePadding = Math.max((maxLongitude - minLongitude) * 0.12, 0.002);
  const latitudePadding = Math.max((maxLatitude - minLatitude) * 0.12, 0.002);
  const mapBounds = geoProofs.length
    ? {
      west: minLongitude - longitudePadding,
      east: maxLongitude + longitudePadding,
      south: minLatitude - latitudePadding,
      north: maxLatitude + latitudePadding,
    }
    : null;
  const locationUrl = mapBounds
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${mapBounds.west}%2C${mapBounds.south}%2C${mapBounds.east}%2C${mapBounds.north}&layer=mapnik`
    : '';
  const markerPosition = (proof: DeliveryTeamPartnerDetail['proofHistory'][number]) => {
    if (!mapBounds || proof.latitude === null || proof.longitude === null) return { left: '50%', top: '50%' };
    const x = (proof.longitude - mapBounds.west) / (mapBounds.east - mapBounds.west);
    const y = (mapBounds.north - proof.latitude) / (mapBounds.north - mapBounds.south);
    return { left: `${8 + Math.max(0, Math.min(1, x)) * 84}%`, top: `${8 + Math.max(0, Math.min(1, y)) * 84}%` };
  };
  return <section className="dt-profile-screen" aria-label={`${partner.full_name} partner profile`}>
    <header className="dt-profile-page-header">
      <nav className="dt-profile-breadcrumbs" aria-label="Breadcrumb">
        <span>NEARGROW ADS</span><ChevronRight size={13} aria-hidden="true" />
        <span>CMS</span><ChevronRight size={13} aria-hidden="true" />
        <button type="button" onClick={onBack}>Delivery Team</button><ChevronRight size={13} aria-hidden="true" />
        <span>Partner Profile</span>
      </nav>
      <div className="dt-profile-title-row">
        <div className="dt-profile-title-group">
          <button type="button" className="dt-profile-back" onClick={onBack} aria-label="Back to Delivery Team">
            <ArrowLeft size={17} />
          </button>
          <div><h1>Delivery Partner Profile</h1><p>View partner details, card allocation, stock, deliveries and history.</p></div>
        </div>
        <div className="dt-profile-controls">
          <button type="button" className="dt-button dt-button--quiet" onClick={onRefresh} disabled={refreshing}>
            <RefreshCw size={15} className={refreshing ? 'dt-spin' : undefined} /> Refresh
          </button>
          <details className="dt-profile-actions-menu">
            <summary><Settings2 size={15} /> Actions <ChevronDown size={14} /></summary>
            <div role="menu">
              <button type="button" role="menuitem" onClick={(event) => {
                event.currentTarget.closest('details')?.removeAttribute('open');
                onOpenManagement();
              }}>Manage coins and returns</button>
              <button type="button" role="menuitem" onClick={(event) => {
                event.currentTarget.closest('details')?.removeAttribute('open');
                onOpenCardManagement();
              }}>Open Cards &amp; Handover</button>
              {canEdit && <button type="button" role="menuitem" onClick={(event) => {
                event.currentTarget.closest('details')?.removeAttribute('open');
                openManualHandover();
              }}>+ Manual Handover</button>}
            </div>
          </details>
        </div>
      </div>
    </header>

    <section className="dt-profile-summary-card" aria-label="Partner information">
      <div className="dt-profile-summary-identity">
        {profilePhoto !== 'Not recorded'
          ? <img className="dt-profile-avatar" src={profilePhoto} alt="" />
          : <span className="dt-profile-avatar dt-avatar-fallback" aria-hidden="true">{getPartnerInitials(partner.full_name)}</span>}
        <div className="dt-profile-identity">
          <div className="dt-profile-title">
            <h2>{partner.full_name}</h2>
            <span className={`dt-status dt-status--${partner.status}`}>{partner.status}</span>
          </div>
          <span className="dt-profile-id">Partner ID: {partner.id}</span>
          <span className="dt-profile-contact"><Phone size={14} aria-hidden="true" />{partner.mobile_number || 'Not recorded'}</span>
          <span className="dt-profile-contact"><Mail size={14} aria-hidden="true" />{partner.email || 'Not recorded'}</span>
        </div>
      </div>
      <div className="dt-profile-facts">
        <article className="dt-profile-fact dt-profile-fact--registration">
          <MapPin size={19} aria-hidden="true" />
          <div><span>Registration Location</span><strong>{partner.registration_location_address || 'Not recorded'}</strong>
            <small>State / Union Territory: {partner.state || 'Not recorded'}</small>
            <small>{partner.registration_location_address_source === 'gps_reverse_geocoded' ? 'GPS detected' :
              partner.registration_location_address_source === 'gps_manual' ? 'GPS captured; address entered' :
                partner.registration_location_address_source === 'manual_no_gps' ? 'Manually entered; no GPS recorded' : 'Not recorded'}</small></div>
        </article>
        <article className="dt-profile-fact">
          <MapPin size={18} aria-hidden="true" />
          <div><span>Service Area</span><strong>{storedPartnerValue(partner, ['service_area'])}</strong>
            <small>Preferred Delivery Areas: {partner.preferred_delivery_areas?.length ? partner.preferred_delivery_areas.join(', ') : 'Not recorded'}</small></div>
        </article>
        <article className="dt-profile-fact">
          <Truck size={18} aria-hidden="true" />
          <div><span>Vehicle</span><strong>{storedPartnerValue(partner, ['vehicle_information', 'vehicle_type', 'vehicle_details'])}</strong></div>
        </article>
        <article className="dt-profile-fact">
          <CalendarDays size={18} aria-hidden="true" />
          <div><span>Joined On</span><strong>{partner.created_at ? formatDate(partner.created_at) : 'Not recorded'}</strong></div>
        </article>
      </div>
    </section>

    <div className="dt-profile-stats">
      <article className="dt-profile-stat dt-profile-stat--mint"><span className="dt-profile-stat-icon"><Boxes size={18} /></span>
        <div><span>Online Stock</span><strong>{formatNumber(stock.available)}</strong><small>Cards with partner</small></div></article>
      <article className="dt-profile-stat dt-profile-stat--blue"><span className="dt-profile-stat-icon"><PackageCheck size={18} /></span>
        <div><span>Total Assigned</span><strong>{assigned === null ? 'Unavailable' : formatNumber(assigned)}</strong><small>Recorded allocation basis</small></div></article>
      <article className="dt-profile-stat dt-profile-stat--green"><span className="dt-profile-stat-icon"><Truck size={18} /></span>
        <div><span>Cards Handed Over</span><strong>{handedOver === null ? 'Unavailable' : formatNumber(handedOver)}</strong><small>Documented physical handovers</small></div></article>
      <article className="dt-profile-stat dt-profile-stat--blue"><span className="dt-profile-stat-icon"><BadgeCheck size={18} /></span>
        <div><span>Cards Delivered</span><strong>{formatNumber(stock.delivered)}</strong><small>Verified deliveries</small></div></article>
      <article className="dt-profile-stat dt-profile-stat--amber"><span className="dt-profile-stat-icon"><Clock3 size={18} /></span>
        <div><span>Remaining Cards</span><strong>{formatNumber(stock.available + stock.reserved)}</strong><small>Available or reserved</small></div></article>
      <article className="dt-profile-stat dt-profile-stat--mint"><span className="dt-profile-stat-icon"><Activity size={18} /></span>
        <div><span>Delivery Progress</span><strong>{assigned === null ? 'Unavailable' : `${progress}%`}</strong>
          <small>{assigned ? `${formatNumber(stock.delivered)} of ${formatNumber(assigned)} delivered` : 'No card assignment recorded'}</small></div></article>
    </div>

    <section className="dt-progress-breakdown" aria-label="Progress breakdown">
      <div className="dt-progress-breakdown-header">
        <div><h2>Progress Breakdown</h2><p>Overall delivery progress for this partner’s card assignment.</p></div>
        <div className="dt-progress-bar-copy">
          <strong>{assigned === null ? 'Unavailable' : `${formatNumber(stock.delivered)} / ${formatNumber(assigned)} Cards Delivered`}</strong>
          <div className="dt-profile-progress" role="progressbar" aria-label="Verified delivery progress"
            aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${progress}%` }} />
          </div>
          <b>{assigned === null ? '—' : `${progress}%`}</b>
        </div>
      </div>
      <div className="dt-progress-stages">
        <span><b><Check size={16} /></b><strong>{assigned === null ? 'Unavailable' : formatNumber(assigned)}</strong><small>Assigned</small></span>
        <ArrowRight size={16} aria-hidden="true" />
        <span><b><Check size={16} /></b><strong>{handedOver === null ? 'Unavailable' : formatNumber(handedOver)}</strong><small>Handed Over</small></span>
        <ArrowRight size={16} aria-hidden="true" />
        <span><b><Check size={16} /></b><strong>{formatNumber(stock.delivered)}</strong><small>Delivered (Verified)</small></span>
        <ArrowRight size={16} aria-hidden="true" />
        <span><b className="is-remaining"><Clock3 size={16} /></b><strong>{formatNumber(stock.available + stock.reserved)}</strong><small>Remaining</small></span>
      </div>
      {typeof legacyUnknown === 'number' && legacyUnknown > 0 && <p className="dt-legacy-note">
        {formatNumber(legacyUnknown)} legacy received cards have unknown handover evidence and are excluded from known handovers.
      </p>}
    </section>

    <nav className="dt-profile-tabs" aria-label="Partner profile sections">
      {profileTabs.map((item) => <button key={item.key} type="button" className={tab === item.key ? 'is-active' : ''}
        aria-current={tab === item.key ? 'page' : undefined} onClick={() => onTabChange(item.key)}>{item.label}</button>)}
    </nav>

    {tab === 'history' && <>
      <div className="dt-profile-history-layout">
        <section className="dt-profile-history-panel" aria-labelledby="dt-profile-history-title">
          <div className="dt-profile-section-heading">
            <div><h2 id="dt-profile-history-title">Delivery History</h2><p>All recorded deliveries for this partner.</p></div>
            <button type="button" className="dt-link-button" onClick={onOpenCompleteHistory}>Open complete history <ArrowRight size={14} /></button>
          </div>
          <div className="dt-history-controls">
            <label className="dt-search"><Search size={15} /><span className="dt-sr-only">Search delivery history</span>
              <input value={search} onChange={(event) => updateHistorySearch(event.target.value)} placeholder="Search address, area or customer..." /></label>
            <label className="dt-history-select"><CalendarDays size={14} /><span className="dt-sr-only">Filter by date</span>
              <select value={range} onChange={(event) => updateHistoryRange(event.target.value as typeof range)}>
                <option value="7">Last 7 Days</option><option value="30">Last 30 Days</option><option value="all">All Time</option>
              </select></label>
            <label className="dt-history-select"><span className="dt-sr-only">Filter by delivery status</span>
              <select value={historyStatus} onChange={(event) => updateHistoryStatus(event.target.value)}>
                <option value="all">All statuses</option><option value="approved">Approved</option>
                <option value="pending">Pending</option><option value="rejected">Rejected</option>
                <option value="needs_correction">Correction requested</option>
                <option value="correction_requested">Partner correction request</option>
              </select></label>
          </div>
          <div className="dt-profile-table-wrap dt-profile-history-table-wrap">
            <table className="dt-profile-table dt-profile-history-table">
              <thead><tr><th>#</th><th>Customer / Location (Address)</th><th>Quantity</th><th>Submitted</th><th>Status</th><th>Proof / Details</th><th>Location</th></tr></thead>
              <tbody>{visibleProofs.map((proof, index) => <tr key={proof.id}>
                <td>{(historyPage - 1) * pageSize + index + 1}</td>
                <td><strong>{proof.business_name || 'Not recorded'}</strong>
                  <small>{proof.delivery_address || 'Address not recorded'}{proof.address_detail ? ` · ${proof.address_detail}` : ''}</small>
                </td>
                <td>{detail.stockHistory
                  .filter((movement) => movement.proof_id === proof.id && movement.movement_type === 'distributed' && movement.quantity < 0)
                  .reduce((sum, movement) => sum - movement.quantity, 0) || 'Not recorded'}</td>
                <td>{formatDate(proof.submitted_at)}</td>
                <td><span className={`dt-status dt-status--${proof.status}`}>{proof.status.replaceAll('_', ' ')}</span></td>
                <td>{proof.photoUrl
                  ? <a className="dt-proof-thumb-link" href={proof.photoUrl} target="_blank" rel="noreferrer"
                    aria-label={`Open proof ${proof.id}`}><img src={proof.photoUrl} alt={`Proof for ${proof.business_name || proof.id}`} loading="lazy" /></a>
                  : <span className="dt-muted">Not recorded</span>}
                </td>
                <td>{proof.latitude !== null && proof.longitude !== null
                  ? <button type="button" className="dt-button dt-button--small" onClick={() => setSelectedProofId(proof.id)}>
                    <MapPin size={13} /> Open</button>
                  : <span className="dt-muted">Not recorded</span>}</td>
              </tr>)}
              {!visibleProofs.length && <tr><td colSpan={7}><p className="dt-empty">No delivery history matches these filters.</p></td></tr>}</tbody>
            </table>
          </div>
          <footer className="dt-history-pagination">
            <span>Showing {proofs.length ? (historyPage - 1) * pageSize + 1 : 0}–{Math.min(historyPage * pageSize, proofs.length)} of {formatNumber(proofs.length)} recent records</span>
            <div><button type="button" aria-label="Previous deliveries" disabled={historyPage <= 1} onClick={() => setHistoryPage((current) => Math.max(1, current - 1))}><ChevronLeft size={16} /></button>
              <span>Page {historyPage} of {pageCount}</span>
              <button type="button" aria-label="Next deliveries" disabled={historyPage >= pageCount} onClick={() => setHistoryPage((current) => Math.min(pageCount, current + 1))}><ChevronRight size={16} /></button></div>
          </footer>
        </section>
        <section className="dt-route-panel" aria-label="Delivery locations map">
          <div className="dt-route-heading">
            <div><h2><MapPin size={16} /> Delivery Route ({range === 'all' ? 'All Time' : `Last ${range} Days`})</h2>
              <p>Markers show recorded delivery GPS only.</p></div>
            <span>{formatNumber(geoProofs.length)} locations</span>
          </div>
          {selectedProof && locationUrl ? <div className="dt-route-map-layout">
            <div className="dt-route-canvas">
              <iframe title={`Recorded delivery GPS locations for ${partner.full_name}`} src={locationUrl} loading="lazy" referrerPolicy="no-referrer" />
              {geoProofs.map((proof, index) => <button key={proof.id} type="button" className={`dt-route-marker${selectedProof.id === proof.id ? ' is-selected' : ''}`}
                style={markerPosition(proof)} aria-label={`Show ${proof.business_name || 'delivery proof'} from ${formatDate(proof.submitted_at)}`}
                onClick={() => setSelectedProofId(proof.id)}>{index + 1}</button>)}
            </div>
            <div className="dt-route-list">{geoProofs.map((proof) => <button type="button" key={proof.id}
              className={selectedProof.id === proof.id ? 'is-selected' : ''} onClick={() => setSelectedProofId(proof.id)}>
              <MapPin size={14} /><span><b>{proof.business_name || 'Delivery proof'}</b>
                <small>{proof.delivery_address || 'Address not recorded'}</small>
                <small>Submitted {formatDate(proof.submitted_at)} · GPS captured {proof.location_captured_at ? formatDate(proof.location_captured_at) : 'Not recorded'}</small>
                <small>{proof.latitude?.toFixed(5)}, {proof.longitude?.toFixed(5)} · {proof.location_accuracy_meters !== null ? `±${Math.round(proof.location_accuracy_meters)} m` : 'Accuracy not recorded'}</small>
              </span>
            </button>)}</div>
            <div className="dt-route-stats">
              <span><MapPin size={14} /> {formatNumber(geoProofs.length)} Locations</span>
              <span><BadgeCheck size={14} /> {formatNumber(geoProofs.filter((proof) => proof.status === 'approved').length)} Verified</span>
            </div>
          </div> : <p className="dt-empty dt-route-empty">No delivery locations recorded for this filter. No locations have been inferred.</p>}
        </section>
      </div>
    </>}

    {tab === 'allocation' && <section className="dt-profile-ledger">
      <h3>Card Allocation</h3><p>Central stock allocations do not become partner-usable until acknowledged.</p>
      {cards?.allocations.filter((allocation) => allocation.partnerProfileId === partner.id).length
        ? <div className="dt-profile-table-wrap"><table className="dt-profile-table"><thead><tr><th>Allocation ID</th><th>Allocated</th><th>Handed over</th><th>Unhanded</th></tr></thead>
          <tbody>{cards.allocations.filter((allocation) => allocation.partnerProfileId === partner.id).map((allocation) =>
            <tr key={allocation.id}><td><code>{allocation.id}</code></td><td>{formatNumber(allocation.allocated)}</td><td>{formatNumber(allocation.handedOver)}</td><td>{formatNumber(allocation.remaining)}</td></tr>)}</tbody></table></div>
        : <p className="dt-empty">No pending central allocations recorded.</p>}
      {typeof legacyUnknown === 'number' && legacyUnknown > 0 && <p className="dt-legacy-note">Unknown / legacy record: {formatNumber(legacyUnknown)} received cards have no recorded handover acknowledgement.</p>}
    </section>}

    {tab === 'handovers' && <section className="dt-profile-ledger">
      <div className="dt-profile-section-heading">
        <div><h3>Stock &amp; Handovers</h3><p>Allocation, physical handover, acknowledgement, delivery, returns and corrections remain separate ledger events.</p></div>
        {canEdit && <button type="button" className="dt-button dt-button--primary" onClick={openManualHandover}>
          <Plus size={15} /> Manual Handover
        </button>}
      </div>
      <div className="dt-profile-stock-strip">
        <span>Available <b>{formatNumber(stock.available)}</b></span>
        <span>Reserved <b>{formatNumber(stock.reserved)}</b></span>
        <span>Delivered <b>{formatNumber(stock.delivered)}</b></span>
        <span>Returned <b>{formatNumber(stock.returned)}</b></span>
        <span>Damaged / lost <b>{formatNumber(stock.damaged)}</b></span>
      </div>
      <div className="dt-history-filters dt-stock-history-filters">
        <label className="dt-field"><span>Event type</span><select value={stockEventType} onChange={(event) => setStockEventType(event.target.value)}>
          <option value="all">All stock events</option>
          {[...new Set(stockEventRows.map((event) => event.eventType))].sort().map((eventType) =>
            <option key={eventType} value={eventType}>{eventType}</option>)}
        </select></label>
        <label className="dt-field"><span>From date</span><input type="date" value={stockFromDate} onChange={(event) => setStockFromDate(event.target.value)} /></label>
        <label className="dt-field"><span>To date</span><input type="date" value={stockToDate} onChange={(event) => setStockToDate(event.target.value)} /></label>
      </div>
      <div className="dt-profile-table-wrap"><table className="dt-profile-table"><thead><tr>
        <th>Unique transaction / event</th><th>Source and quantity</th><th>Date &amp; time</th><th>Acknowledgement</th>
        <th>Administrator</th><th>Stock before / after</th><th>Notes / proof</th><th>Correction</th>
      </tr></thead>
        <tbody>{filteredStockEventRows.map((event) => {
          const handover = detail.handovers?.find((item) => item.id === event.id);
          return <tr key={`${event.eventType}-${event.id}`}>
            <td><strong>{event.eventType}</strong><small>{event.reference}</small></td>
            <td>{event.quantity > 0 ? '+' : ''}{formatNumber(event.quantity)} cards</td>
            <td>{formatDate(event.at)}</td><td>{event.acknowledgement}</td><td>{event.administrator}</td>
            <td>{event.stockBefore === null ? '—' : formatNumber(event.stockBefore)} / {event.stockAfter === null ? '—' : formatNumber(event.stockAfter)}</td>
            <td>{event.note}{event.proofUrl && <a className="dt-link-button" href={event.proofUrl} target="_blank" rel="noreferrer">View private proof</a>}
              {handover?.corrections.map((correction) => <small key={correction.id}>
                Correction {formatNumber(correction.previous_quantity)} → {formatNumber(correction.corrected_quantity)} · {correction.administrator_name} · {correction.reason}
              </small>)}
            </td>
            <td>{canEdit && handover && handover.acknowledgement_status !== 'reversed' &&
              <button type="button" className="dt-button dt-button--quiet" onClick={() => {
                setCorrectionTarget(handover);
                setCorrectedQuantity(String(handover.effective_quantity));
                setCorrectionReason('');
                setCorrectionError('');
              }}>Correct / reverse</button>}</td>
          </tr>;
        })}
          {!filteredStockEventRows.length && <tr><td colSpan={8}><p className="dt-empty">No stock or handover events match these filters.</p></td></tr>}</tbody>
      </table></div>
    </section>}

    {tab === 'proofs' && <section className="dt-profile-ledger">
      <h3>Proofs &amp; Revisions</h3>
      {proofs.length ? <div className="dt-profile-proof-list">{proofs.map((proof) => <article key={proof.id}>
        <a href={proof.photoUrl} target="_blank" rel="noreferrer"><img src={proof.photoUrl} alt={`Private evidence for ${proof.business_name || proof.id}`} loading="lazy" /></a>
        <div><h4>{proof.business_name || 'Delivery proof'} <span className={`dt-status dt-status--${proof.status}`}>{proof.status.replaceAll('_', ' ')}</span></h4>
          <p>{proof.delivery_address || 'Address not recorded'}{proof.address_detail ? ` · ${proof.address_detail}` : ''}</p>
          <small>Submitted {formatDate(proof.submitted_at)} · Reviewed {proof.reviewed_at ? formatDate(proof.reviewed_at) : 'Not recorded'} · {proof.status === 'approved' ? `${formatNumber(proof.coins)} NGA Coins awarded` : 'No reward recorded'}</small>
          <p>{proof.latitude !== null && proof.longitude !== null
            ? `Captured GPS ${proof.latitude.toFixed(6)}, ${proof.longitude.toFixed(6)} · ${proof.location_captured_at ? formatDate(proof.location_captured_at) : 'Capture time not recorded'} · ${proof.location_accuracy_meters !== null ? `±${Math.round(proof.location_accuracy_meters)} m` : 'Accuracy not recorded'}`
            : 'Captured GPS: Not recorded'}</p>
          <small>{proof.location_address_source === 'gps_reverse_geocoded' ? 'Address resolved from captured GPS' :
            proof.location_address_source === 'gps_manual' ? 'GPS captured; address manually entered' :
              proof.location_address_source === 'manual_no_gps' ? 'Address manually entered; GPS not recorded' : 'Address source not recorded'}</small>
          {proof.review_note && <p>Review reason: {proof.review_note}</p>}
          {proof.revisions.map((revision) => <div className="dt-profile-revision" key={revision.revision}>
            <strong>Revision {revision.revision} · {formatDate(revision.submitted_at)}</strong><span>{revision.operation_type.replaceAll('_', ' ')}</span>
            <a href={revision.photoUrl} target="_blank" rel="noreferrer">
              <img src={revision.photoUrl} alt={`Evidence revision ${revision.revision}`} loading="lazy" />
            </a>
            <p>{revision.delivery_address || 'Address not recorded'} · {revision.note || 'No note recorded'}</p>
          </div>)}
          {proof.reviewHistory.map((event, index) => <div className="dt-profile-revision" key={`${event.action}-${event.occurredAt}-${index}`}>
            <strong>{event.action.replaceAll('_', ' ')} · {formatDate(event.occurredAt)}</strong><p>{event.reason || 'No review reason recorded'}</p>
          </div>)}
        </div>
      </article>)}</div> : <p className="dt-empty">No delivery proof or revision records.</p>}
    </section>}

    {tab === 'activity' && <section className="dt-profile-ledger">
      <h3>Activity Logs</h3><div className="dt-profile-table-wrap"><table className="dt-profile-table">
        <thead><tr><th>Time</th><th>Activity</th><th>Details</th><th>Reference</th></tr></thead>
        <tbody>{[
          ...detail.stockHistory.map((movement) => ({ id: movement.id, time: movement.created_at, type: `Stock ${movement.movement_type.replaceAll('_', ' ')}`, details: movement.notes || 'Not recorded', reference: movement.proof_id || movement.assignment_id || 'Not recorded' })),
          ...detail.coinHistory.map((entry) => ({ id: entry.id, time: entry.created_at, type: `NGA Coin ${entry.entry_type}`, details: entry.notes || entry.status, reference: entry.reference || 'Not recorded' })),
          ...detail.proofHistory.map((proof) => ({ id: proof.id, time: proof.submitted_at, type: `Proof ${proof.status.replaceAll('_', ' ')}`, details: proof.business_name || proof.delivery_address || 'Not recorded', reference: proof.id })),
          ...(detail.handovers || []).map((handover) => ({
            id: handover.id, time: handover.handed_over_at,
            type: handover.handover_source === 'manual_offline' ? 'Manual offline handover' : 'Physical handover',
            details: `${formatNumber(handover.effective_quantity)} cards · ${handover.acknowledgement_status.replaceAll('_', ' ')} · ${handover.administrator_name} · ${handover.note || 'Not recorded'}`,
            reference: handover.id,
          })),
          ...detail.allocationHistory.map((movement) => ({
            id: movement.id, time: movement.created_at, type: `Stock ${movement.movement_type.replaceAll('_', ' ')}`,
            details: `${movement.quantity > 0 ? '+' : ''}${formatNumber(movement.quantity)} cards · ${movement.notes}`,
            reference: movement.id,
          })),
        ].sort((a, b) => Date.parse(b.time) - Date.parse(a.time)).map((event) => <tr key={event.id}>
          <td>{formatDate(event.time)}</td><td>{event.type}</td><td>{event.details}</td><td><code>{event.reference}</code></td></tr>)}
          {!detail.stockHistory.length && !detail.coinHistory.length && !detail.proofHistory.length &&
            !detail.handovers?.length && !detail.allocationHistory.length &&
            <tr><td colSpan={4}><p className="dt-empty">No activity records for this partner.</p></td></tr>}</tbody>
      </table></div>
    </section>}

    {manualHandoverOpen && <div className="dt-modal-backdrop" role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !manualBusy) setManualHandoverOpen(false); }}>
      <section className="dt-modal dt-manual-handover-modal" role="dialog" aria-modal="true"
        aria-labelledby="dt-manual-handover-title">
        <button className="dt-icon-button" type="button" aria-label="Close manual handover form"
          disabled={manualBusy} onClick={() => setManualHandoverOpen(false)}><X size={17} /></button>
        <h3 id="dt-manual-handover-title">Manual Offline Handover</h3>
        <p>Record cards physically handed to this partner. No partner request is required.</p>
        <form className="dt-form" onSubmit={(event) => void submitManualHandover(event)}>
          <div className="dt-manual-handover-readonly">
            <span>Selected partner<strong>{partner.full_name}</strong></span>
            <span>Partner ID<strong>{partner.id}</strong></span>
            <span>Handover method<strong>Physical / Offline</strong></span>
          </div>
          <div className="dt-manual-handover-fields">
            <label className="dt-field"><span>Cards handed over</span><input type="number" min="1" max="100" step="1"
              required value={manualQuantity} onChange={(event) => setManualQuantity(event.target.value)} /></label>
            <label className="dt-field"><span>Handover date and time</span><input type="datetime-local" required
              value={manualDate} onChange={(event) => setManualDate(event.target.value)} /></label>
            <label className="dt-field dt-manual-handover-allocation"><span>Use an existing allocation</span>
              <select value={manualAllocationId} onChange={(event) => setManualAllocationId(event.target.value)}>
                <option value="">Automatic: reuse a matching allocation or create one</option>
                {partnerAllocations.map((allocation) => <option key={allocation.id} value={allocation.id}>
                  {formatNumber(allocation.remaining)} unhanded · {allocation.id}
                </option>)}
              </select>
            </label>
            <label className="dt-field dt-manual-handover-notes"><span>Administrator notes</span>
              <textarea required minLength={3} maxLength={500} value={manualNote}
                onChange={(event) => setManualNote(event.target.value)}
                placeholder="Record the physical handover context." /></label>
            <label className="dt-field dt-manual-handover-proof"><span>Optional receipt or proof (JPEG, PNG or WebP, up to 2 MB)</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
                const file = event.target.files?.[0] || null;
                if (file && (file.size > 2 * 1024 * 1024 ||
                  !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
                  setManualError('Choose a JPEG, PNG or WebP proof image no larger than 2 MB.');
                  event.target.value = '';
                  setManualProof(null);
                  return;
                }
                setManualError('');
                setManualProof(file);
                manualHandoverKey.current = null;
              }} />
              {manualProof && <small><Upload size={13} /> {manualProof.name}</small>}
            </label>
            <label className="dt-field"><span>Partner acknowledgement status</span>
              <select value={manualAcknowledgement} onChange={(event) => {
                setManualAcknowledgement(event.target.value as typeof manualAcknowledgement);
                setManualError('');
              }}>
                <option value="awaiting_partner">Awaiting partner confirmation</option>
                <option value="confirmed_offline">Confirmed offline by administrator</option>
              </select>
            </label>
            {manualAcknowledgement === 'confirmed_offline' && <label className="dt-field dt-manual-handover-notes">
              <span>Required administrator confirmation note</span>
              <textarea required minLength={3} maxLength={500} value={manualAdminNote}
                onChange={(event) => setManualAdminNote(event.target.value)}
                placeholder="Explain how receipt was independently confirmed." />
              <small>This records an administrator confirmation, not a partner acknowledgement.</small>
            </label>}
          </div>
          <div className="dt-manual-handover-preview" aria-live="polite">
            <h4>Inventory summary</h4>
            <div>
              <span>Online stock<b>{formatNumber(stock.available)} → {formatNumber(stock.available +
                (manualAcknowledgement === 'confirmed_offline' ? manualPreviewQuantity : 0))}</b></span>
              <span>Total assigned<b>{assigned === null ? 'Unavailable' : `${formatNumber(assigned)} → ${formatNumber(assigned +
                (createsAllocation ? manualPreviewQuantity : 0))}`}</b></span>
              <span>Cards handed over<b>{handedOver === null ? 'Unavailable' : `${formatNumber(handedOver)} → ${formatNumber(handedOver + manualPreviewQuantity)}`}</b></span>
              <span>Delivered<b>{formatNumber(stock.delivered)} (unchanged)</b></span>
              <span>Remaining cards<b>{formatNumber(stock.available + stock.reserved)} → {formatNumber(
                stock.available + stock.reserved +
                (manualAcknowledgement === 'confirmed_offline' ? manualPreviewQuantity : 0),
              )}</b></span>
            </div>
            {createsAllocation && <small>This handover will create a new allocation from central stock in the same database transaction.
              {cards?.centralAvailable !== null && cards?.centralAvailable !== undefined
                ? ` Central stock available: ${formatNumber(cards.centralAvailable)}.`
                : ' Central stock availability will be validated by the server.'}</small>}
            {(autoAllocationAvailable || manualAllocationId !== '') &&
              <small>Existing allocated cards are reused; total assigned stock will not be increased.</small>}
            {allocationSplitRequired && <small>Existing unhanded cards are split across allocations. Select one matching allocation or record separate handovers; additional stock will not be allocated.</small>}
            {manualAcknowledgement === 'awaiting_partner' &&
              <small>Cards remain unavailable online until the partner acknowledges receipt.</small>}
          </div>
          {manualError && <p className="dt-error" role="alert">{manualError}</p>}
          <div className="dt-manual-handover-actions">
            <button type="button" className="dt-button dt-button--quiet" disabled={manualBusy}
              onClick={() => setManualHandoverOpen(false)}>Cancel</button>
            <button type="submit" className="dt-button dt-button--primary" disabled={manualBusy ||
              (manualAllocationId !== '' && (!selectedAllocation || selectedAllocation.remaining < manualPreviewQuantity)) ||
              allocationSplitRequired ||
              (createsAllocation && typeof cards?.centralAvailable === 'number' && cards.centralAvailable < manualPreviewQuantity)}>
              {manualBusy ? 'Recording…' : 'Confirm Manual Handover'}
            </button>
          </div>
        </form>
      </section>
    </div>}

    {correctionTarget && <div className="dt-modal-backdrop" role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !correctionBusy) setCorrectionTarget(null); }}>
      <section className="dt-modal dt-manual-handover-modal" role="dialog" aria-modal="true"
        aria-labelledby="dt-handover-correction-title">
        <button className="dt-icon-button" type="button" aria-label="Close handover correction"
          disabled={correctionBusy} onClick={() => setCorrectionTarget(null)}><X size={17} /></button>
        <h3 id="dt-handover-correction-title">Correct or reverse handover</h3>
        <p>Original handover {correctionTarget.id} remains in the audit history. Corrections can only reduce its quantity; additional cards require a new handover.</p>
        <form className="dt-form" onSubmit={(event) => void submitHandoverCorrection(event)}>
          <label className="dt-field"><span>Corrected quantity (0 to {correctionTarget.effective_quantity - 1})</span>
            <input type="number" min="0" max={correctionTarget.effective_quantity - 1} step="1" required
              value={correctedQuantity} onChange={(event) => setCorrectedQuantity(event.target.value)} /></label>
          <label className="dt-field"><span>Required correction reason</span>
            <textarea minLength={3} maxLength={500} required value={correctionReason}
              onChange={(event) => setCorrectionReason(event.target.value)} /></label>
          {correctionError && <p className="dt-error" role="alert">{correctionError}</p>}
          <div className="dt-manual-handover-actions">
            <button type="button" className="dt-button dt-button--quiet" disabled={correctionBusy}
              onClick={() => setCorrectionTarget(null)}>Cancel</button>
            <button type="submit" className="dt-button dt-button--primary" disabled={correctionBusy}>
              {correctionBusy ? 'Saving…' : 'Record correction'}
            </button>
          </div>
        </form>
      </section>
    </div>}
  </section>;
}

export function AdminDeliveryTeam({
  canCreate,
  canEdit,
  theme,
  refreshRef,
  onProfileViewChange,
  sessionExpired = false,
  onSessionExpired,
  protectionRateLimited = false,
  onProtectionRateLimited,
}: {
  canCreate: boolean;
  canEdit: boolean;
  theme: 'light' | 'dark';
  refreshRef: { current: () => void };
  onProfileViewChange?: (active: boolean) => void;
  sessionExpired?: boolean;
  onSessionExpired?: () => void;
  protectionRateLimited?: boolean;
  onProtectionRateLimited?: (retryAfterSeconds?: number) => void;
}) {
  const [tab, setTab] = useState<TeamTab>(() => {
    const requestedTab = new URLSearchParams(window.location.search).get('tab');
    return requestedTab === 'activity' ? 'activity' : 'deliveryBoys';
  });
  const [activityFilter, setActivityFilter] = useState<'all' | 'proofs' | 'stock' | 'coins' | 'requests' | 'campaigns'>('all');
  const [overview, setOverview] = useState<DeliveryTeamOverview | null>(null);
  const [partners, setPartners] = useState<DeliveryTeamPartner[]>([]);
  const [stockAccounting, setStockAccounting] = useState<DeliveryTeamStockAccounting | null>(null);
  const [stockAccountingError, setStockAccountingError] = useState('');
  const [profileTab, setProfileTab] = useState<PartnerProfileTab>('history');
  const [profileHistorySearch, setProfileHistorySearch] = useState('');
  const [profileHistoryRange, setProfileHistoryRange] = useState<'7' | '30' | 'all'>('30');
  const [historyPartnerFilter, setHistoryPartnerFilter] = useState('');
  const [campaignPartners, setCampaignPartners] = useState<DeliveryTeamPartner[]>([]);
  const [campaignPartnerSearch, setCampaignPartnerSearch] = useState('');
  const [totalPartners, setTotalPartners] = useState(0);
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending' | 'disabled'>('all');
  const [page, setPage] = useState(1);
  const [selectedPartner, setSelectedPartner] = useState<DeliveryTeamPartnerDetail | null>(null);
  const [partnerManagementOpen, setPartnerManagementOpen] = useState(false);
  const [campaigns, setCampaigns] = useState<DeliveryTeamCampaign[]>([]);
  const [queues, setQueues] = useState<DeliveryTeamQueues | null>(null);
  const [activity, setActivity] = useState<DeliveryTeamActivity[]>([]);
  const [businessOrders, setBusinessOrders] = useState<WildcardBusinessOrder[]>([]);
  const [businessOrderSearch, setBusinessOrderSearch] = useState('');
  const [businessOrderPaymentFilter, setBusinessOrderPaymentFilter] = useState('all');
  const [businessOrdersLoading, setBusinessOrdersLoading] = useState(false);
  const [businessOrderError, setBusinessOrderError] = useState('');
  const [deliveryTeamAccessDenied, setDeliveryTeamAccessDenied] = useState(false);
  const [businessOrderBusyId, setBusinessOrderBusyId] = useState('');
  const businessOrdersRequest = useRef(0);
  const campaignPartnersRequest = useRef(0);
  const businessOrdersAbort = useRef<AbortController | null>(null);
  const campaignPartnersAbort = useRef<AbortController | null>(null);
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const thresholdInitialized = useRef(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const refreshRequested = useRef(0);
  const refreshCompleted = useRef(0);
  const refreshInFlight = useRef<Promise<void> | null>(null);
  const partnerDetailRequest = useRef(0);
  const coinIdempotency = useRef<{ fingerprint: string; key: string } | null>(null);

  useEffect(() => subscribeDeliveryTeamRequestFailures(({ status, code, retryAfterSeconds }) => {
    if (status === 401) onSessionExpired?.();
    else if (status === 403 || code === 'SECURITY_PROTECTION_UNAVAILABLE') {
      setDeliveryTeamAccessDenied(true);
      setError(status === 403
        ? 'Your account does not have permission to access Delivery Team data.'
        : 'Persistent security protection is unavailable. Delivery Team requests have been stopped.');
    } else if (status === 429) onProtectionRateLimited?.(retryAfterSeconds);
  }), [onProtectionRateLimited, onSessionExpired]);

  useEffect(() => {
    if (sessionExpired || protectionRateLimited || deliveryTeamAccessDenied) {
      cancelDeliveryTeamRequests();
    }
    return () => cancelDeliveryTeamRequests();
  }, [deliveryTeamAccessDenied, protectionRateLimited, sessionExpired]);
  const stockIdempotency = useRef<{ fingerprint: string; key: string } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [coinAmount, setCoinAmount] = useState('');
  const [coinReason, setCoinReason] = useState('');
  const [stockAssignmentId, setStockAssignmentId] = useState('');
  const [stockMovement, setStockMovement] = useState<'issued' | 'restocked' | 'returned' | 'adjusted' | 'damaged'>('damaged');
  const [stockDirection, setStockDirection] = useState<'increase' | 'decrease'>('increase');
  const [stockQuantity, setStockQuantity] = useState('');
  const [stockReason, setStockReason] = useState('');
  const [proofNotes, setProofNotes] = useState<Record<string, string>>({});
  const [requestNotes, setRequestNotes] = useState<Record<string, string>>({});
  const [withdrawalReference, setWithdrawalReference] = useState<Record<string, string>>({});
  const [confirmedSettlements, setConfirmedSettlements] = useState<Record<string, boolean>>({});
  const [campaignForm, setCampaignForm] = useState({
    partnerProfileId: '',
    name: '',
    description: '',
    area: '',
    startDate: '',
    endDate: '',
    dailyTarget: '',
    coinsPerProof: '1000',
    initialStock: '0',
    sites: [{ name: '', address: '' }],
  });
  const pageSize = 20;

  const fetchOverview = useCallback(async () => {
    const response = await requestJson<{ overview: DeliveryTeamOverview }>('/api/admin/delivery-team/overview');
    setOverview(response.overview);
    if (!thresholdInitialized.current) {
      setLowStockThreshold(String(response.overview.lowStockThreshold));
      thresholdInitialized.current = true;
    }
    setActivity(response.overview.recentActivity);
  }, []);

  const fetchPartners = useCallback(async () => {
    const params = new URLSearchParams({
      search,
      state: stateFilter,
      status: statusFilter,
      page: String(page),
      pageSize: String(pageSize),
    });
    const response = await requestJson<{ partners: DeliveryTeamPartner[]; total: number }>(
      `/api/admin/delivery-team/partners?${params.toString()}`,
    );
    setPartners(response.partners);
    setTotalPartners(response.total);
  }, [page, search, stateFilter, statusFilter]);

  const fetchStockAccounting = useCallback(async () => {
    try {
      const [firstCards, firstPartners] = await Promise.all([
        requestJson<DeliveryTeamCardsSnapshot & { total: number }>('/api/admin/delivery-team/cards?page=1&pageSize=100'),
        requestJson<{ partners: DeliveryTeamPartner[]; total: number }>(
          '/api/admin/delivery-team/partners?search=&state=all&status=all&page=1&pageSize=100',
        ),
      ]);
      const cards: DeliveryTeamCardsSnapshot = { ...firstCards };
      const cardPages = Math.ceil(firstCards.total / 100);
      if (cardPages > 1) {
        const additionalCardPages = await Promise.all(Array.from({ length: cardPages - 1 }, (_, index) =>
          requestJson<DeliveryTeamCardsSnapshot>(
            `/api/admin/delivery-team/cards?page=${index + 2}&pageSize=100`,
          )));
        cards.partners = [...(firstCards.partners || []), ...additionalCardPages.flatMap((pageData) => pageData.partners || [])];
      }

      const partnerPages = Math.ceil(firstPartners.total / 100);
      const additionalPartners = partnerPages > 1
        ? await Promise.all(Array.from({ length: partnerPages - 1 }, (_, index) =>
          requestJson<{ partners: DeliveryTeamPartner[] }>(
            `/api/admin/delivery-team/partners?search=&state=all&status=all&page=${index + 2}&pageSize=100`,
          )))
        : [];
      setStockAccounting({ cards, partners: [...firstPartners.partners, ...additionalPartners.flatMap((pageData) => pageData.partners)] });
      setStockAccountingError('');
    } catch (requestError) {
      if (requestError instanceof Error && 'status' in requestError &&
        [401, 403, 429].includes(Number(requestError.status))) throw requestError;
      if (requestError instanceof DOMException && requestError.name === 'AbortError') throw requestError;
      setStockAccounting(null);
      setStockAccountingError(requestError instanceof Error ? requestError.message : 'Stock accounting could not be loaded.');
    }
  }, []);

  const fetchCampaigns = useCallback(async () => {
    const response = await requestJson<{ campaigns: DeliveryTeamCampaign[] }>('/api/admin/delivery-team/campaigns');
    setCampaigns(response.campaigns);
  }, []);

  const fetchQueues = useCallback(async () => {
    const response = await requestJson<DeliveryTeamQueues>('/api/admin/delivery-team/requests');
    setQueues(response);
  }, []);

  const fetchBusinessOrders = useCallback(async () => {
    if (sessionExpired || protectionRateLimited || deliveryTeamAccessDenied) return;
    const requestId = ++businessOrdersRequest.current;
    businessOrdersAbort.current?.abort();
    const controller = new AbortController();
    businessOrdersAbort.current = controller;
    setBusinessOrdersLoading(true);
    setBusinessOrderError('');
    try {
      const params = new URLSearchParams({
        search: businessOrderSearch.trim(),
        paymentStatus: businessOrderPaymentFilter,
      });
      const response = await requestJson<{ orders: WildcardBusinessOrder[] }>(
        `/api/admin/delivery-team/business-orders?${params.toString()}`,
        { signal: controller.signal },
      );
      if (requestId === businessOrdersRequest.current) setBusinessOrders(response.orders);
    } catch (requestError) {
      if (requestId === businessOrdersRequest.current &&
        !(requestError instanceof DOMException && requestError.name === 'AbortError')) {
        setBusinessOrderError(requestError instanceof Error
          ? requestError.message
          : 'WildCard Business Orders could not be loaded.');
      }
    } finally {
      if (requestId === businessOrdersRequest.current) {
        businessOrdersAbort.current = null;
        setBusinessOrdersLoading(false);
      }
    }
  }, [businessOrderPaymentFilter, businessOrderSearch, deliveryTeamAccessDenied, protectionRateLimited, sessionExpired]);

  const requestCampaignPartners = useCallback(async () => {
    if (sessionExpired || protectionRateLimited || deliveryTeamAccessDenied) return;
    const requestId = ++campaignPartnersRequest.current;
    campaignPartnersAbort.current?.abort();
    const controller = new AbortController();
    campaignPartnersAbort.current = controller;
    const params = new URLSearchParams({
      search: campaignPartnerSearch,
      status: 'active',
      page: '1',
      pageSize: '100',
    });
    try {
      const response = await requestJson<{ partners: DeliveryTeamPartner[] }>(
        `/api/admin/delivery-team/partners?${params.toString()}`,
        { signal: controller.signal },
      );
      if (requestId === campaignPartnersRequest.current) setCampaignPartners(response.partners);
    } catch (requestError) {
      if (requestId === campaignPartnersRequest.current &&
        !(requestError instanceof DOMException && requestError.name === 'AbortError')) {
        setError(requestError instanceof Error ? requestError.message : 'Active delivery partners could not be loaded.');
      }
    } finally {
      if (requestId === campaignPartnersRequest.current) campaignPartnersAbort.current = null;
    }
  }, [campaignPartnerSearch, deliveryTeamAccessDenied, protectionRateLimited, sessionExpired]);

  const refresh = useCallback(async () => {
    if (sessionExpired || protectionRateLimited || deliveryTeamAccessDenied) return;
    const requestedGeneration = ++refreshRequested.current;
    while (refreshCompleted.current < requestedGeneration) {
      if (refreshInFlight.current) {
        await refreshInFlight.current;
        continue;
      }

      const generation = refreshRequested.current;
      setError('');
      setRefreshing(true);
      const refreshPass = (async () => {
        try {
          await Promise.all([
            fetchOverview(),
            fetchPartners(),
            fetchStockAccounting(),
            fetchCampaigns(),
            fetchQueues(),
            ...(tab === 'campaigns' ? [requestCampaignPartners()] : []),
          ]);
        } catch (requestError) {
          if (requestError instanceof Error && 'status' in requestError && requestError.status === 401) {
            onSessionExpired?.();
            setError('');
            refreshCompleted.current = generation;
            refreshInFlight.current = null;
            return;
          }
          if (requestError instanceof Error && 'status' in requestError && requestError.status === 429) {
            onProtectionRateLimited?.('retryAfterSeconds' in requestError
              ? Number(requestError.retryAfterSeconds) || undefined
              : undefined);
            setError('Temporary unauthorized-request protection is active. Wait before retrying.');
            refreshCompleted.current = generation;
            refreshInFlight.current = null;
            return;
          }
          setError(requestError instanceof Error ? requestError.message : 'Delivery Team data could not be loaded.');
        } finally {
          setLoading(false);
          setRefreshing(false);
          refreshCompleted.current = generation;
          refreshInFlight.current = null;
        }
      })();
      refreshInFlight.current = refreshPass;
      await refreshPass;
    }
  }, [deliveryTeamAccessDenied, fetchCampaigns, fetchOverview, fetchPartners, fetchQueues, fetchStockAccounting, requestCampaignPartners, sessionExpired, protectionRateLimited, onSessionExpired, onProtectionRateLimited, tab]);

  useEffect(() => {
    if (sessionExpired || protectionRateLimited) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    refreshRef.current = refresh;
    return () => { refreshRef.current = async () => undefined; };
  }, [refresh, refreshRef]);

  useEffect(() => {
    if (sessionExpired || protectionRateLimited || deliveryTeamAccessDenied || tab !== 'businessOrders') return;
    void fetchBusinessOrders();
    const timer = window.setInterval(() => void fetchBusinessOrders(), 30_000);
    return () => {
      window.clearInterval(timer);
      businessOrdersAbort.current?.abort();
      businessOrdersAbort.current = null;
    };
  }, [deliveryTeamAccessDenied, fetchBusinessOrders, protectionRateLimited, sessionExpired, tab]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  const openPartner = useCallback(async (partner: Pick<DeliveryTeamPartner, 'id'>) => {
    const requestId = ++partnerDetailRequest.current;
    setPartnerManagementOpen(false);
    setProfileTab('history');
    setProfileHistorySearch('');
    setProfileHistoryRange('30');
    setError('');
    setNotice('');
    setCoinAmount('');
    setCoinReason('');
    setStockAssignmentId('');
    setStockQuantity('');
    setStockReason('');
    try {
      const response = await requestJson<{ detail: DeliveryTeamPartnerDetail }>(
        `/api/admin/delivery-team/partners/${encodeURIComponent(partner.id)}`,
      );
      if (requestId === partnerDetailRequest.current) setSelectedPartner(response.detail);
    } catch (requestError) {
      if (requestId === partnerDetailRequest.current) {
        setError(requestError instanceof Error ? requestError.message : 'Partner details could not be loaded.');
      }
    }
  }, []);

  const runAction = useCallback(async (path: string, body: Record<string, unknown>, successMessage: string) => {
    setActionBusy(true);
    setError('');
    setNotice('');
    try {
      await requestJson(path, { method: 'POST', body: JSON.stringify(body) });
      setNotice(successMessage);
      await refresh();
      if (selectedPartner) {
        const requestId = ++partnerDetailRequest.current;
        try {
          const response = await requestJson<{ detail: DeliveryTeamPartnerDetail }>(
            `/api/admin/delivery-team/partners/${encodeURIComponent(selectedPartner.partner.id)}`,
          );
          if (requestId === partnerDetailRequest.current) setSelectedPartner(response.detail);
        } catch (detailError) {
          if (requestId === partnerDetailRequest.current) {
            setError(detailError instanceof Error ? detailError.message : 'The action was recorded, but partner details did not refresh.');
          }
        }
      }
      return true;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'The requested action could not be completed.');
      return false;
    } finally {
      setActionBusy(false);
    }
  }, [refresh, selectedPartner]);

  const refreshPartnerProfile = useCallback(async () => {
    await refresh();
    const partnerId = selectedPartner?.partner.id;
    if (!partnerId) return;
    const requestId = ++partnerDetailRequest.current;
    try {
      const response = await requestJson<{ detail: DeliveryTeamPartnerDetail }>(
        `/api/admin/delivery-team/partners/${encodeURIComponent(partnerId)}`,
      );
      if (requestId === partnerDetailRequest.current) setSelectedPartner(response.detail);
    } catch (detailError) {
      if (requestId === partnerDetailRequest.current) {
        setError(detailError instanceof Error
          ? `The action was saved, but partner details did not refresh: ${detailError.message}`
          : 'The action was saved, but partner details did not refresh.');
      }
    }
  }, [refresh, selectedPartner]);

  const updateBusinessOrderFulfillment = useCallback(async (
    order: WildcardBusinessOrder,
    fulfillmentStatus: WildcardBusinessOrder['fulfillmentStatus'],
  ) => {
    setBusinessOrderBusyId(order.id);
    setBusinessOrderError('');
    setNotice('');
    try {
      await requestJson(`/api/admin/delivery-team/business-orders/${encodeURIComponent(order.id)}/fulfillment`, {
        method: 'PATCH',
        body: JSON.stringify({ fulfillmentStatus }),
      });
      setNotice(`Order ${order.orderReference} fulfilment updated.`);
      await fetchBusinessOrders();
    } catch (requestError) {
      setBusinessOrderError(requestError instanceof Error
        ? requestError.message
        : 'Business order fulfilment status could not be updated.');
    } finally {
      setBusinessOrderBusyId('');
    }
  }, [fetchBusinessOrders]);

  const adjustCoins = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedPartner) return;
    const amount = Number(coinAmount);
    if (!Number.isSafeInteger(amount) || amount === 0 || !coinReason.trim()) {
      setError('Enter a non-zero whole number of NGA Coins and a reason.');
      return;
    }
    const currentBalance = selectedPartner.coinSummary.balance;
    const nextBalance = currentBalance + amount;
    const verb = amount > 0 ? 'increase' : 'decrease';
    if (amount < 0 && nextBalance < 0) {
      setError('This adjustment would make the available coin balance negative.');
      return;
    }
    if (!window.confirm(`Confirm ${verb} by ${formatNumber(Math.abs(amount))} NGA Coins?\n\nCurrent balance: ${formatNumber(currentBalance)}\nResulting balance: ${formatNumber(nextBalance)}\nReason: ${coinReason.trim()}`)) return;
    const fingerprint = JSON.stringify({ amount, reason: coinReason.trim(), isReset: false });
    if (coinIdempotency.current?.fingerprint !== fingerprint) {
      coinIdempotency.current = { fingerprint, key: crypto.randomUUID() };
    }
    const saved = await runAction(
      `/api/admin/delivery-team/partners/${encodeURIComponent(selectedPartner.partner.id)}/coins`,
      { amount, reason: coinReason.trim(), idempotencyKey: coinIdempotency.current.key, isReset: false },
      'NGA Coins adjustment recorded in the ledger.',
    );
    if (saved) {
      coinIdempotency.current = null;
      setCoinAmount('');
      setCoinReason('');
    }
  }, [coinAmount, coinReason, runAction, selectedPartner]);

  const resetCoins = useCallback(async () => {
    if (!selectedPartner) return;
    const currentBalance = selectedPartner.coinSummary.balance;
    if (currentBalance <= 0) {
      setError('This partner has no available balance to reset.');
      return;
    }
    const reason = window.prompt(`Enter the required reason for resetting ${selectedPartner.partner.full_name}'s available balance to zero.`);
    if (!reason?.trim()) return;
    if (!window.confirm(`Reset available NGA Coins from ${formatNumber(currentBalance)} to 0?\n\nThis records a ledger adjustment and preserves earnings, withdrawals and history.\nReason: ${reason.trim()}`)) return;
    const fingerprint = JSON.stringify({ amount: -currentBalance, reason: reason.trim(), isReset: true });
    if (coinIdempotency.current?.fingerprint !== fingerprint) {
      coinIdempotency.current = { fingerprint, key: crypto.randomUUID() };
    }
    const saved = await runAction(
      `/api/admin/delivery-team/partners/${encodeURIComponent(selectedPartner.partner.id)}/coins`,
      { amount: -currentBalance, reason: reason.trim(), idempotencyKey: coinIdempotency.current.key, isReset: true },
      'Available balance reset recorded. Historical entries were preserved.',
    );
    if (saved) coinIdempotency.current = null;
  }, [runAction, selectedPartner]);

  const manageStock = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedPartner) {
      setError('Select a delivery partner before recording stock.');
      return;
    }
    const inputQuantity = Number(stockQuantity);
    if (!Number.isSafeInteger(inputQuantity) || inputQuantity === 0 ||
      Math.abs(inputQuantity) > 1_000_000 ||
      (['issued', 'restocked'].includes(stockMovement) && inputQuantity > 100) ||
      inputQuantity < 1 || !stockReason.trim()) {
      setError('Enter a valid whole-card quantity and a reason.');
      return;
    }
    const quantity = ['returned', 'damaged'].includes(stockMovement) ||
      (stockMovement === 'adjusted' && stockDirection === 'decrease')
      ? -inputQuantity
      : inputQuantity;
    if (quantity < 0 && Math.abs(quantity) > selectedPartner.stockSummary.available) {
      setError('A decrease cannot exceed the partner’s unreserved available stock.');
      return;
    }
    const nextBalance = selectedPartner.stockSummary.available + quantity;
    const movementLabel = stockMovement === 'adjusted'
      ? `${stockDirection} stock adjustment`
      : stockMovement === 'issued' ? 'issue new stock'
        : stockMovement === 'restocked' ? 'restock cards'
          : stockMovement === 'returned' ? 'record returned cards' : 'record damaged or lost cards';
    if (!window.confirm(`Confirm ${movementLabel} of ${formatNumber(Math.abs(quantity))} WildCards?\n\nAvailable now: ${formatNumber(selectedPartner.stockSummary.available)}\nAvailable after this transaction: ${formatNumber(nextBalance)}\n${stockAssignmentId ? 'Linked campaign assignment: selected' : 'Campaign assignment: none'}\nReason: ${stockReason.trim()}`)) return;
    const fingerprint = JSON.stringify({
      partnerProfileId: selectedPartner.partner.id,
      assignmentId: stockAssignmentId || null,
      movementType: stockMovement,
      quantity,
      notes: stockReason.trim(),
    });
    if (stockIdempotency.current?.fingerprint !== fingerprint) {
      stockIdempotency.current = { fingerprint, key: crypto.randomUUID() };
    }
    const saved = await runAction('/api/admin/delivery-team/stock', {
      partnerProfileId: selectedPartner.partner.id,
      assignmentId: stockAssignmentId || null,
      movementType: stockMovement,
      quantity,
      notes: stockReason.trim(),
      idempotencyKey: stockIdempotency.current.key,
    }, 'Stock movement recorded in the partner ledger.');
    if (saved) {
      stockIdempotency.current = null;
      setStockQuantity('');
      setStockReason('');
    }
  }, [runAction, selectedPartner, stockAssignmentId, stockMovement, stockQuantity, stockReason, stockDirection]);

  const reviewProof = useCallback(async (
    proofId: string,
    decision: 'approved' | 'rejected' | 'needs_correction' | 'reopen_for_correction' | 'deny_correction_request',
  ) => {
    const note = proofNotes[proofId]?.trim() || '';
    if (decision !== 'approved' && !note) {
      setError('Enter a review reason before changing this proof.');
      return;
    }
    const confirmation = decision === 'reopen_for_correction'
      ? 'This will reopen the approved proof and add a linked compensating ledger entry for its reward. If available coins are insufficient, nothing will change.'
      : `Confirm ${decision.replaceAll('_', ' ')} for this proof?`;
    if (!window.confirm(confirmation)) return;
    await runAction(`/api/admin/delivery-team/proofs/${encodeURIComponent(proofId)}/review`, {
      decision,
      reviewNote: note,
      ...(decision === 'reopen_for_correction' ? { confirmed: true } : {}),
    }, decision === 'reopen_for_correction'
      ? 'Proof reopened; the previous reward was reversed through the coin ledger.'
      : decision === 'deny_correction_request'
        ? 'Proof correction request declined.'
        : `Proof ${decision.replaceAll('_', ' ')}.`);
  }, [proofNotes, runAction]);

  const reviewRequest = useCallback(async (
    type: 'campaign' | 'damage' | 'withdrawal',
    id: string,
    decision: string,
    extra: Record<string, unknown> = {},
  ) => {
    const reviewNote = requestNotes[id]?.trim() || '';
    if (reviewNote.length < 3 || reviewNote.length > 500) {
      setError('Enter a review reason between 3 and 500 characters before reviewing this request.');
      return;
    }
    const message = type === 'withdrawal' && decision === 'settled'
      ? 'Record this withdrawal as paid only after confirming the external payout is complete.'
      : `Confirm ${decision} for this ${type} request?`;
    if (!window.confirm(message)) return;
    await runAction(`/api/admin/delivery-team/requests/${type}/${encodeURIComponent(id)}/review`, {
      decision,
      reviewNote,
      reference: withdrawalReference[id] || '',
      payoutConfirmed: confirmedSettlements[id] === true,
      ...extra,
    }, `${type === 'withdrawal' && decision === 'settled' ? 'Withdrawal payout recorded' : 'Request reviewed'}.`);
  }, [confirmedSettlements, requestNotes, runAction, withdrawalReference]);

  const handoverRestock = useCallback(async (requestId: string) => {
    const reviewNote = requestNotes[requestId]?.trim() || '';
    if (reviewNote.length < 3 || reviewNote.length > 500) {
      setError('Enter a handover confirmation note between 3 and 500 characters.');
      return;
    }
    if (!window.confirm('Confirm that the approved physical WildCard quantity has been handed over to the partner?')) return;
    await runAction(
      `/api/admin/delivery-team/restock-requests/${encodeURIComponent(requestId)}/handover`,
      { reviewNote },
      'Physical WildCard handover confirmed and stock recorded.',
    );
  }, [requestNotes, runAction]);

  const createCampaign = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const sites = campaignForm.sites.map((site) => ({
      name: site.name.trim(),
      address: site.address.trim(),
    }));
    const initialStock = Number(campaignForm.initialStock);
    const dailyTarget = Number(campaignForm.dailyTarget);
    const coinsPerProof = Number(campaignForm.coinsPerProof);
    if (!campaignForm.partnerProfileId || sites.some((site) => !site.name || !site.address) ||
      initialStock !== 0 ||
      !Number.isSafeInteger(dailyTarget) || dailyTarget < 1 ||
      coinsPerProof !== 1000) {
      setError('Complete the campaign, partner, fixed 1,000 NGA Coin reward, target and every shop location. Issue physical stock separately.');
      return;
    }
    if (!window.confirm(`Create and assign "${campaignForm.name.trim()}" to the selected partner? No other partners will be assigned automatically.`)) return;
    const saved = await runAction('/api/admin/delivery-team/campaigns', {
      ...campaignForm,
      name: campaignForm.name.trim(),
      description: campaignForm.description.trim(),
      area: campaignForm.area.trim(),
      dailyTarget,
      coinsPerProof,
      initialStock,
      sites,
    }, 'Campaign created and assigned.');
    if (saved) {
      setCampaignForm((current) => ({
        ...current,
        partnerProfileId: '',
        name: '',
        description: '',
        area: '',
        dailyTarget: '',
        coinsPerProof: '1000',
        initialStock: '0',
        sites: [{ name: '', address: '' }],
      }));
    }
  }, [campaignForm, runAction]);

  const saveThreshold = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const threshold = Number(lowStockThreshold);
    if (!Number.isSafeInteger(threshold) || threshold < 1 || threshold > 100_000) {
      setError('The low-stock threshold must be a whole number between 1 and 100,000.');
      return;
    }
    await runAction('/api/admin/delivery-team/settings', { lowStockThreshold: threshold }, 'Low-stock threshold saved.');
  }, [lowStockThreshold, runAction]);

  const maxPages = Math.max(1, Math.ceil(totalPartners / pageSize));
  const allStockPartners = stockAccounting?.partners || null;
  const stockMetrics = calculateDeliveryTeamStockMetrics(allStockPartners, stockAccounting?.cards || null, overview?.totalIssuedStock ?? null);
  const currentOnlineStock = stockMetrics.currentOnlineStock;
  const currentReservedStock = stockMetrics.reserved;
  const verifiedDeliveredStock = stockMetrics.verifiedDelivered;
  const cardsHandedOver = stockMetrics.cardsHandedOver;
  const remainingPartnerStock = stockMetrics.remaining;
  const visibleActivity = activity.filter((item) => {
    const type = item.activityType.toLowerCase();
    if (activityFilter === 'proofs') return type.includes('proof');
    if (activityFilter === 'stock') return type.includes('stock') || type.includes('wildcard') || type.includes('damage');
    if (activityFilter === 'coins') return type.includes('coin');
    if (activityFilter === 'requests') return type.includes('request') || type.includes('withdrawal');
    if (activityFilter === 'campaigns') return type.includes('campaign');
    return true;
  });

  useEffect(() => {
    onProfileViewChange?.(Boolean(selectedPartner) && tab === 'deliveryBoys');
  }, [onProfileViewChange, selectedPartner, tab]);

  const tabs: Array<{ key: TeamTab; label: string; icon: ReactNode }> = [
    { key: 'deliveryBoys', label: 'Delivery Partners', icon: <UsersRound size={16} /> },
    { key: 'activity', label: 'Activity Feed', icon: <Activity size={16} /> },
    { key: 'requests', label: 'Requests & Proofs', icon: <Bell size={16} /> },
    { key: 'cards', label: 'Cards & Handover', icon: <PackageCheck size={16} /> },
    { key: 'history', label: 'Delivery History', icon: <FileCheck2 size={16} /> },
    { key: 'campaigns', label: 'Campaigns & Stock', icon: <Boxes size={16} /> },
    { key: 'businessOrders', label: 'Business Orders', icon: <ShoppingBag size={16} /> },
    { key: 'settings', label: 'Settings', icon: <Settings2 size={16} /> },
  ];

  return <div className="delivery-team" data-theme={theme} aria-busy={loading || refreshing}>
    {error && <div className="dt-error" role="alert"><CircleAlert size={17} /><span>{error}</span><button type="button" className="dt-error-retry" onClick={() => void refresh()}>Retry</button><button type="button" onClick={() => setError('')} aria-label="Dismiss error"><X size={15} /></button></div>}
    {notice && <div className="dt-notice" role="status"><Check size={17} />{notice}<button type="button" onClick={() => setNotice('')} aria-label="Dismiss notice"><X size={15} /></button></div>}

    {!overview && loading && <p className="dt-loading"><LoaderCircle size={16} className="dt-spin" /> Loading Delivery Team summary…</p>}
    {tab === 'deliveryBoys' && !selectedPartner && <section className="dt-stock-dashboard">
      <div className="dt-wildcard-banner">
        <div className="dt-wildcard-banner-copy">
          <p className="dt-eyebrow">NearGrow Ads · Partner Operations</p>
          <h1>WildCard Cards Management</h1>
          <p>Track stock, allocations, physical handovers and verified deliveries across your partner network.</p>
        </div>
        <img src="/images/wildcard/partner-card.webp" alt="NearGrow WildCard" />
      </div>
      <div className="dt-metrics dt-stock-metrics-grid">
        <MetricCard label="Total Cards / Lifetime Issued" value={stockMetrics.lifetimeIssued === null ? 'Unavailable' : formatNumber(stockMetrics.lifetimeIssued)}
          detail="Historical total; not current stock" icon={<PackageCheck size={19} />}
          helpText="Lifetime issued is a historical movement total. It is not the current stock balance." />
        <MetricCard label="Current Online Stock" value={currentOnlineStock === null ? 'Unavailable' : formatNumber(currentOnlineStock)}
          detail="Available partner balances" icon={<Boxes size={19} />} tone="navy"
          helpText="Sum of partner available balances, excluding pending proof reservations. Central stock is shown separately." />
        <MetricCard label="Cards Handed Over" value={cardsHandedOver === null ? 'Unavailable' : formatNumber(cardsHandedOver)}
          detail="Documented physical handovers" icon={<Truck size={19} />}
          helpText="Counts documented physical handovers, including those awaiting partner acknowledgement. Legacy records without evidence are excluded." />
        <MetricCard label="Cards Delivered & Verified" value={verifiedDeliveredStock === null ? 'Unavailable' : formatNumber(verifiedDeliveredStock)}
          detail="Approved delivery proofs" icon={<BadgeCheck size={19} />}
          helpText="Sum of partner inventory delivered counters, which advance on approved proof records." />
        <MetricCard label="Remaining Cards" value={remainingPartnerStock === null ? 'Unavailable' : formatNumber(remainingPartnerStock)}
          detail="Available or reserved with partners" icon={<ArrowRight size={19} />} tone="amber"
          helpText="Current partner physical balance: available stock plus stock reserved by pending proofs. Central inventory is not included." />
      </div>
      {stockAccountingError && <p className="dt-error dt-stock-accounting-error" role="alert">Stock metrics unavailable: {stockAccountingError}</p>}
    </section>}
    {overview && tab !== 'deliveryBoys' && <div className="dt-metrics">
      <MetricCard label="Delivery partners" value={formatNumber(overview.totalPartners)} detail={`${formatNumber(overview.activePartners)} active`} icon={<UsersRound size={19} />} />
      <MetricCard label="Total NGA Coins" value={formatNumber(overview.totalAvailableCoins)} detail="Across delivery partners" icon={<Coins size={19} />} tone="navy" />
      <MetricCard label="WildCards lifetime issued" value={formatNumber(overview.totalIssuedStock)} detail="Cumulative issue history; not current stock" icon={<PackageCheck size={19} />} />
      <MetricCard label="Pending requests" value={formatNumber(overview.pendingRequests)} detail={`${overview.pendingProofs} proofs to review`} icon={<Bell size={19} />} tone="amber" />
      <MetricCard label="Today's activity" value={formatNumber(overview.todaysActivity)} detail="Recorded partner actions" icon={<Activity size={19} />} tone="navy" />
    </div>}

    {(!selectedPartner || tab !== 'deliveryBoys') && <nav className="dt-tabs" aria-label="Delivery Team sections">
      {tabs.map((item) => <button
        key={item.key}
        type="button"
        className={`dt-tab ${tab === item.key ? 'is-active' : ''}`}
        aria-current={tab === item.key ? 'page' : undefined}
        onClick={() => setTab(item.key)}
      >{item.icon}<span>{item.label}</span>
        {item.key === 'requests' && overview && (overview.pendingProofs + overview.pendingRequests) > 0 &&
          <b className="dt-tab-count">{overview.pendingProofs + overview.pendingRequests}</b>}
      </button>)}
    </nav>}

    {tab === 'deliveryBoys' && <>
      <div className={`dt-dashboard-layout${selectedPartner ? ' is-profile-view' : ''}`}>
        {selectedPartner
          ? <DeliveryPartnerProfile detail={selectedPartner} cards={stockAccounting?.cards || null}
            canEdit={canEdit}
            tab={profileTab} onTabChange={setProfileTab}
            search={profileHistorySearch} onSearchChange={setProfileHistorySearch}
            range={profileHistoryRange} onRangeChange={setProfileHistoryRange}
            onBack={() => { setSelectedPartner(null); setPartnerManagementOpen(false); }}
            onRefresh={refreshPartnerProfile}
            refreshing={refreshing}
            onOpenManagement={() => setPartnerManagementOpen(true)}
            onOpenCardManagement={() => { setPartnerManagementOpen(false); setTab('cards'); }}
            onOpenCompleteHistory={() => {
              setHistoryPartnerFilter(selectedPartner.partner.id);
              setPartnerManagementOpen(false);
              setTab('history');
            }} />
          : <section className="dt-panel dt-partners-panel" aria-labelledby="dt-partners-title">
          <div className="dt-panel-heading">
            <div><h3 id="dt-partners-title">Delivery partners <span className="dt-heading-count">{formatNumber(totalPartners)}</span></h3><p>Manage partner accounts and ledger balances.</p></div>
            <div className="dt-filters">
              <label className="dt-search"><Search size={15} /><span className="dt-sr-only">Search partners</span>
                <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search name, email, phone or partner ID" />
              </label>
              <label className="dt-select-wrap"><span className="dt-sr-only">Filter partner status</span>
                <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}>
                  <option value="all">All statuses</option><option value="active">Active</option><option value="pending">Pending</option><option value="disabled">Disabled</option>
                </select>
              </label>
              <label className="dt-select-wrap"><span className="dt-sr-only">Filter delivery partners by state</span>
                <select value={stateFilter} onChange={(event) => { setStateFilter(event.target.value); setPage(1); }}>
                  <option value="all">All states / UTs</option>
                  <option value="unselected">State not set</option>
                  {INDIAN_STATES_AND_UNION_TERRITORIES.map((state) => <option key={state} value={state}>{state}</option>)}
                </select>
              </label>
            </div>
          </div>
          <div className="dt-table-wrap dt-partners-table-wrap">
            <table className="dt-table">
              <thead><tr><th>#</th><th>Partner</th><th>Current online stock</th><th>Cards allocated</th><th>Handed over</th><th>Pending handover</th><th>Verified delivered</th><th>Remaining cards</th><th>Status</th><th><span className="dt-sr-only">Actions</span></th></tr></thead>
              <tbody>
                {partners.map((partner, index) => {
                  const hasStockValue = typeof partner.remaining_stock === 'number' && Number.isFinite(partner.remaining_stock);
                  const isOutOfStock = hasStockValue && partner.remaining_stock <= 0;
                  const isLowStock = hasStockValue && !isOutOfStock && partner.remaining_stock <= (overview?.lowStockThreshold || 5);
                  const partnerStockMetrics = stockMetrics.partnerMetrics.get(partner.id);
                  const waitingHandover = partnerStockMetrics?.pendingHandover ?? null;
                  const allocated = partnerStockMetrics?.allocated ?? null;
                  const handedOver = partnerStockMetrics?.handedOver ?? null;
                  const remaining = hasStockValue && typeof partner.reserved_stock === 'number'
                    ? partner.remaining_stock + partner.reserved_stock : null;
                  return <tr key={partner.id} tabIndex={0} aria-label={`View ${partner.full_name} partner profile`}
                    onClick={() => void openPartner(partner)}
                    onKeyDown={(event) => {
                      if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                        event.preventDefault();
                        void openPartner(partner);
                      }
                    }}
                    className="dt-clickable-row">
                    <td className="dt-row-number">{(page - 1) * pageSize + index + 1}</td>
                    <td>
                      <div className="dt-partner-cell">
                        <span className="dt-avatar" aria-hidden="true">{getPartnerInitials(partner.full_name)}</span>
                        <div className="dt-partner-copy"><button type="button" className="dt-partner-select"
                          disabled={actionBusy} onClick={(event) => { event.stopPropagation(); void openPartner(partner); }}>{partner.full_name}</button>
                          <span>Partner ID: {partner.id}</span></div>
                      </div>
                    </td>
                    <td title="Current unreserved online stock"><span className={`dt-stock-badge ${isOutOfStock ? 'is-empty' : isLowStock ? 'is-low' : ''}`}>
                      {!hasStockValue ? 'Unavailable' : `${formatNumber(partner.remaining_stock)}${isOutOfStock ? ' · Out of stock' : isLowStock ? ' · Low' : ''}`}
                    </span></td>
                    <td>{allocated === null ? 'Unavailable' : formatNumber(allocated)}</td>
                    <td>{handedOver === null ? 'Unavailable' : formatNumber(handedOver)}</td>
                    <td>{waitingHandover === null ? 'Unavailable' : formatNumber(waitingHandover)}</td>
                    <td>{formatNumber(partner.delivered_stock)}</td>
                    <td title="Current available stock plus stock reserved by pending proofs">{remaining === null ? 'Unavailable' : formatNumber(remaining)}</td>
                    <td><span className={`dt-status dt-status--${partner.status}`}>{partner.status}</span></td>
                    <td><button type="button" className="dt-button dt-button--small" disabled={actionBusy}
                      onClick={(event) => { event.stopPropagation(); void openPartner(partner); }}>View Details</button></td>
                  </tr>;
                })}
                {!partners.length && <tr><td colSpan={10}><p className="dt-empty">{loading ? 'Loading partners…' : 'No registered partners match this search.'}</p></td></tr>}
              </tbody>
            </table>
          </div>
          <div className="dt-partner-card-list" aria-label="Delivery partners">
            {partners.map((partner, index) => {
              const hasStockValue = typeof partner.remaining_stock === 'number' && Number.isFinite(partner.remaining_stock);
              const isOutOfStock = hasStockValue && partner.remaining_stock <= 0;
              const isLowStock = hasStockValue && !isOutOfStock && partner.remaining_stock <= (overview?.lowStockThreshold || 5);
              const partnerStockMetrics = stockMetrics.partnerMetrics.get(partner.id);
              const waitingHandover = partnerStockMetrics?.pendingHandover ?? null;
              const allocated = partnerStockMetrics?.allocated ?? null;
              const handedOver = partnerStockMetrics?.handedOver ?? null;
              return <article className="dt-partner-card" key={partner.id}>
                <div className="dt-partner-card-header">
                  <div className="dt-partner-cell">
                    <span className="dt-avatar" aria-hidden="true">{getPartnerInitials(partner.full_name)}</span>
                    <div className="dt-partner-copy">
                      <strong>{partner.full_name}</strong>
                      <span className="dt-partner-detail-line">Partner ID: {partner.id}</span>
                      <span className="dt-partner-detail-line">Email: {partner.email || 'Not available'}</span>
                      <span className="dt-partner-detail-line">Mobile: {partner.mobile_number || 'Not set'}</span>
                      <span className="dt-partner-detail-line">
                        {partner.registration_location_address_source === 'gps_reverse_geocoded' ? 'Detected registration location' : 'Registration location'}: {partner.registration_location_address || 'Location not set'}
                      </span>
                      <span className="dt-partner-detail-line">State / Union Territory: {partner.state || 'Not set'}</span>
                      {partner.preferred_delivery_areas.length > 0 && (
                        <span className="dt-partner-detail-line">Preferred delivery areas: {partner.preferred_delivery_areas.join(', ')}</span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="dt-button dt-button--small"
                    disabled={actionBusy}
                    onClick={() => void openPartner(partner)}
                  >View Details</button>
                </div>
                <div className="dt-partner-card-meta">
                  <span className={`dt-status dt-status--${partner.status}`}>{partner.status}</span>
                  <span className={`dt-stock-badge ${isOutOfStock ? 'is-empty' : isLowStock ? 'is-low' : ''}`}>
                    {!hasStockValue ? 'Unavailable' : `${formatNumber(partner.remaining_stock)}${isOutOfStock ? ' · Out of stock' : isLowStock ? ' · Low' : ''}`}
                  </span>
                  <span>Allocated {allocated === null ? 'Unavailable' : formatNumber(allocated)}</span>
                  <span>Reserved {formatNumber(partner.reserved_stock)}</span>
                  <span>Handed over {handedOver === null ? 'Unavailable' : formatNumber(handedOver)}</span>
                  <span>Pending {waitingHandover === null ? 'Unavailable' : formatNumber(waitingHandover)}</span>
                  <span>Verified delivered {formatNumber(partner.delivered_stock)}</span>
                  <span>Returned {formatNumber(partner.returned_stock)} · Damaged {formatNumber(partner.damaged_stock)}</span>
                  <span>Remaining {typeof partner.remaining_stock === 'number' && Number.isFinite(partner.remaining_stock) && typeof partner.reserved_stock === 'number'
                    ? formatNumber(partner.remaining_stock + partner.reserved_stock) : 'Unavailable'}</span>
                </div>
              </article>;
            })}
            {!partners.length && <p className="dt-empty">{loading ? 'Loading partners…' : 'No registered partners match this search.'}</p>}
          </div>
          <footer className="dt-pagination">
            <span>Showing {totalPartners ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, totalPartners)} of {formatNumber(totalPartners)}</span>
            <div><button type="button" className="dt-icon-button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}><ChevronLeft size={17} /></button>
              <span>Page {page} of {maxPages}</span>
              <button type="button" className="dt-icon-button" aria-label="Next page" disabled={page >= maxPages} onClick={() => setPage((current) => Math.min(maxPages, current + 1))}><ChevronRight size={17} /></button></div>
          </footer>
          <div className="dt-partners-footer"><Info size={16} /><p><strong>Stock definitions:</strong> Current online stock is partner-available stock; remaining includes available stock plus pending-proof reservations. Central available stock, unhanded allocations, lifetime issuance and handover history are tracked in Cards &amp; Handover.</p></div>
          </section>}

        {Boolean(!selectedPartner) && <aside className="dt-panel dt-quick-actions" aria-labelledby="dt-quick-actions-title">
          <div className="dt-quick-heading">
            <span className="dt-quick-icon"><Boxes size={20} aria-hidden="true" /></span>
            <div><h3 id="dt-quick-actions-title">Quick Actions</h3><p>Manage the selected delivery partner.</p></div>
          </div>
          {selectedPartner ? <>
            <div className="dt-selected-partner">
              <span className="dt-avatar dt-avatar--large" aria-hidden="true">{getPartnerInitials(selectedPartner.partner.full_name)}</span>
              <div className="dt-selected-partner-copy">
                <strong>{selectedPartner.partner.full_name}</strong>
                <span>Partner ID: {selectedPartner.partner.id}</span>
                <span>Email: {selectedPartner.partner.email || 'Not available'}</span>
                <span>Mobile: {selectedPartner.partner.mobile_number || 'Not set'}</span>
                <span>
                  {selectedPartner.partner.registration_location_address_source === 'gps_reverse_geocoded' ? 'Detected registration location' : 'Registration location'}: {selectedPartner.partner.registration_location_address || 'Location not set'}
                </span>
                <span>State / Union Territory: {selectedPartner.partner.state || 'Not set'}</span>
                {selectedPartner.partner.preferred_delivery_areas.length > 0 && (
                  <span>Preferred delivery areas: {selectedPartner.partner.preferred_delivery_areas.join(', ')}</span>
                )}
              </div>
              <span className={`dt-status dt-status--${selectedPartner.partner.status}`}>{selectedPartner.partner.status}</span>
            </div>

            <section className="dt-quick-section dt-coin-section" aria-labelledby="dt-coins-title">
              <div className="dt-quick-section-heading"><h4 id="dt-coins-title"><Coins size={16} /> NGA Coins</h4></div>
              <div className="dt-coin-balance">
                <span>Current balance</span>
                <strong><Coins size={17} aria-hidden="true" />{formatNumber(selectedPartner.coinSummary.balance)}</strong>
                <small>Earned {formatNumber(selectedPartner.coinSummary.totalEarned)} · Withdrawn {formatNumber(selectedPartner.coinSummary.totalWithdrawn)}</small>
              </div>
              {canEdit ? <form className="dt-coin-adjust-form" onSubmit={(event) => void adjustCoins(event)}>
                <label className="dt-field"><span>Adjust coins</span>
                  <div className="dt-coin-stepper">
                    <button type="button" aria-label="Decrease coin adjustment" disabled={actionBusy} onClick={() => setCoinAmount((current) => String((Number(current) || 0) - 1))}><Minus size={14} /></button>
                    <input type="number" step="1" required disabled={actionBusy} value={coinAmount} onChange={(event) => setCoinAmount(event.target.value)} placeholder="0" />
                    <button type="button" aria-label="Increase coin adjustment" disabled={actionBusy} onClick={() => setCoinAmount((current) => String((Number(current) || 0) + 1))}><Plus size={14} /></button>
                  </div>
                </label>
                <label className="dt-field"><span>Reason (required)</span><input required minLength={3} maxLength={500} value={coinReason} onChange={(event) => setCoinReason(event.target.value)} /></label>
                {coinAmount && Number.isSafeInteger(Number(coinAmount)) && <p className="dt-resulting-balance">Resulting balance: {formatNumber(selectedPartner.coinSummary.balance + Number(coinAmount))}</p>}
                <div className="dt-quick-actions-row">
                  <button className="dt-button dt-button--quiet" type="button" disabled={actionBusy || selectedPartner.coinSummary.balance <= 0} onClick={() => void resetCoins()}><ArrowDown size={14} /> Reset to 0</button>
                  <button className="dt-button dt-button--primary" type="submit" disabled={actionBusy}><Check size={14} /> Update Coins</button>
                </div>
              </form> : <p className="dt-view-only"><ShieldCheck size={15} /> Your role has view-only access to coin management.</p>}
            </section>

            <section className="dt-quick-section dt-stock-section" aria-labelledby="dt-stock-title">
              <div className="dt-quick-section-heading"><h4 id="dt-stock-title"><PackageCheck size={16} /> Physical WildCard stock</h4></div>
              <div className="dt-stock-summary">
                <span>Available stock</span><strong>{formatNumber(selectedPartner.stockSummary.available)}</strong>
                <small>Received {formatNumber(selectedPartner.stockSummary.totalReceived)} · Reserved {formatNumber(selectedPartner.stockSummary.reserved)}</small>
              </div>
              <div className="dt-stock-metrics">
                <span>Delivered<strong>{formatNumber(selectedPartner.stockSummary.delivered)}</strong></span>
                <span>Damaged / lost<strong>{formatNumber(selectedPartner.stockSummary.damaged)}</strong></span>
                <span>Returned<strong>{formatNumber(selectedPartner.stockSummary.returned)}</strong></span>
              </div>
              <div className="dt-stock-progress" role="progressbar" aria-label="Partner WildCard delivery progress"
                aria-valuenow={selectedPartner.stockSummary.progressPercent} aria-valuemin={0} aria-valuemax={100}>
                <span style={{ width: `${selectedPartner.stockSummary.progressPercent}%` }} />
              </div>
              {canEdit ? <form className="dt-stock-form" onSubmit={(event) => void manageStock(event)}>
                <label className="dt-field"><span>Campaign assignment (optional)</span>
                  <select value={stockAssignmentId} onChange={(event) => setStockAssignmentId(event.target.value)}>
                    <option value="">Partner-wide stock</option>
                    {selectedPartner.assignments.map((assignment) => <option key={assignment.id} value={assignment.id}>{assignment.campaign_name} · {assignment.campaign_status}</option>)}
                  </select>
                </label>
                <div className="dt-two-fields">
                  <label className="dt-field"><span>Stock action</span><select value={stockMovement} onChange={(event) => setStockMovement(event.target.value as typeof stockMovement)}>
                    <option value="returned">Record returned cards</option><option value="damaged">Mark damaged or lost</option>
                  </select></label>
                  <label className="dt-field"><span>Quantity {['issued', 'restocked'].includes(stockMovement) ? '(max 100)' : ''}</span>
                    <input type="number" required min="1" max={['issued', 'restocked'].includes(stockMovement) ? '100' : '1000000'}
                      step="1" value={stockQuantity} onChange={(event) => setStockQuantity(event.target.value)} />
                  </label>
                </div>
                <div className="dt-stock-quick-quantities" aria-label="Quick stock quantity">
                  {[10, 25, 50, 100].map((amount) => <button key={amount} type="button" disabled={actionBusy}
                    onClick={() => setStockQuantity(String(amount))}>{amount}</button>)}
                </div>
                <label className="dt-field"><span>Reason (required)</span><input required minLength={3} maxLength={500} value={stockReason} onChange={(event) => setStockReason(event.target.value)} /></label>
                <p className="dt-stock-safety">Use Cards &amp; Handover for issuance and linked corrections. Decreases cannot consume cards reserved for pending proofs.</p>
                <button className="dt-button dt-button--primary dt-stock-submit" type="submit" disabled={actionBusy}><Boxes size={14} /> Record stock transaction</button>
              </form> : <p className="dt-view-only"><ShieldCheck size={15} /> Your role has view-only access to stock management.</p>}
            </section>

            <details className="dt-history-details">
              <summary>Coin transaction history <ChevronRight size={14} /></summary>
              {selectedPartner.coinHistory.length
                ? <div className="dt-history-list">{selectedPartner.coinHistory.map((entry) => <article key={entry.id}><div><strong>{entry.entry_type.replace('_', ' ')}</strong><span>{entry.notes || entry.reference || entry.status} · {formatDate(entry.created_at)}</span>{entry.administrator_id && <small>Admin {entry.administrator_id} · balance {formatNumber(entry.admin_previous_balance || 0)} → {formatNumber(entry.admin_resulting_balance || 0)}</small>}</div><b className={entry.amount < 0 ? 'is-negative' : ''}>{entry.amount > 0 ? '+' : ''}{formatNumber(entry.amount)}</b></article>)}</div>
                : <p className="dt-empty">No coin transactions recorded.</p>}
            </details>
            <details className="dt-history-details">
              <summary>Stock transaction history <ChevronRight size={14} /></summary>
              {selectedPartner.stockHistory.length
                ? <div className="dt-history-list">{selectedPartner.stockHistory.map((entry) => <article key={entry.id}><div><strong>{entry.movement_type.replace('_', ' ')} · {entry.campaign_name || 'Partner-wide inventory'}</strong><span>{entry.notes} · {formatDate(entry.created_at)}</span>{entry.previous_balance !== null && entry.previous_balance !== undefined && <small>Stock {entry.previous_balance} → {entry.resulting_balance}</small>}</div><b className={entry.quantity < 0 ? 'is-negative' : ''}>{entry.quantity > 0 ? '+' : ''}{formatNumber(entry.quantity)}</b></article>)}</div>
                : <p className="dt-empty">No stock transactions recorded.</p>}
            </details>
            <details className="dt-history-details">
              <summary>Delivery proof history <ChevronRight size={14} /></summary>
              {selectedPartner.proofHistory.length
                ? <div className="dt-delivery-history">{selectedPartner.proofHistory.map((proof) => <article key={proof.id}>
                  <a href={proof.photoUrl} target="_blank" rel="noreferrer">
                    <img src={proof.photoUrl} alt={`Delivery proof for ${proof.business_name || 'historical delivery'}`} loading="lazy" />
                  </a>
                  <div><strong>{proof.business_name || 'Historical delivery'}</strong>
                    <span>{[proof.business_category, formatDate(proof.submitted_at), proof.status].filter(Boolean).join(' · ')}</span>
                    <p>{proof.delivery_address || 'Address not provided in legacy record'}</p>
                    {proof.address_detail && <small>{proof.address_detail}</small>}
                    {proof.review_note && <small>Owner note: {proof.review_note}</small>}
                    <b>{proof.status === 'approved' ? `${formatNumber(proof.coins)} NGA Coins awarded` : 'No coins awarded'}</b>
                    {proof.revisions.length > 1 && <details className="dt-proof-audit-details">
                      <summary>Evidence revisions ({proof.revisions.length})</summary>
                      {proof.revisions.map((revision) => <div key={revision.revision}>
                        <strong>Revision {revision.revision} · {formatDate(revision.submitted_at)}</strong>
                        <a href={revision.photoUrl} target="_blank" rel="noreferrer">
                          <img src={revision.photoUrl} alt={`Proof evidence revision ${revision.revision}`} loading="lazy" />
                        </a>
                        <p>{revision.delivery_address}</p>
                        {revision.address_detail && <small>{revision.address_detail}</small>}
                        {revision.note && <small>{revision.note}</small>}
                      </div>)}
                    </details>}
                    {proof.reviewHistory.length > 0 && <details className="dt-proof-audit-details">
                      <summary>Complete review history ({proof.reviewHistory.length})</summary>
                      <ol>{proof.reviewHistory.map((event, index) => <li key={`${event.action}-${event.occurredAt}-${index}`}>
                        <strong>{event.action.replaceAll('_', ' ')}{event.revision ? ` · revision ${event.revision}` : ''}</strong>
                        <time>{formatDate(event.occurredAt)}</time>
                        {event.reason && <p>{event.reason}</p>}
                        {typeof event.details.compensatedAmount === 'number' &&
                          <small>Reversed {formatNumber(event.details.compensatedAmount)} NGA Coins through a linked ledger entry.</small>}
                      </li>)}</ol>
                    </details>}
                    {canEdit && proof.status === 'approved' && <>
                      <label className="dt-field"><span>Reason to reopen this approved proof</span>
                        <textarea rows={2} maxLength={500} value={proofNotes[proof.id] || ''}
                          onChange={(event) => setProofNotes((current) => ({ ...current, [proof.id]: event.target.value }))}
                          placeholder="Required; the reward will be reversed through the coin ledger." />
                      </label>
                      <button type="button" className="dt-button dt-button--danger" disabled={actionBusy}
                        onClick={() => void reviewProof(proof.id, 'reopen_for_correction')}>
                        Reopen for correction
                      </button>
                    </>}
                    {proof.latitude !== null && proof.longitude !== null && <>
                      <small>GPS {proof.latitude.toFixed(6)}, {proof.longitude.toFixed(6)}
                        {proof.location_accuracy_meters !== null && ` · ±${Math.round(proof.location_accuracy_meters)} m`}
                        {proof.location_captured_at && ` · ${formatDate(proof.location_captured_at)}`}
                      </small>
                      <a className="dt-link-button" href={`https://www.google.com/maps?q=${proof.latitude},${proof.longitude}`}
                        target="_blank" rel="noreferrer">Open location</a>
                    </>}
                  </div>
                </article>)}</div>
                : <p className="dt-empty">No delivery proofs recorded.</p>}
            </details>
          </> : <div className="dt-quick-empty">
            <UsersRound size={24} aria-hidden="true" />
            <strong>Select a delivery partner</strong>
            <span>Choose Manage in the table to view current balances and supported actions.</span>
          </div>}
        </aside>}
        {selectedPartner && partnerManagementOpen ? <div className="dt-management-overlay"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setPartnerManagementOpen(false); }}>
          <aside className="dt-panel dt-quick-actions dt-profile-actions" role="dialog" aria-modal="true" aria-labelledby="dt-quick-actions-title">
          <button type="button" className="dt-management-close" aria-label="Close partner actions"
            onClick={() => setPartnerManagementOpen(false)}><X size={17} /></button>
          <div className="dt-quick-heading">
            <span className="dt-quick-icon"><Boxes size={20} aria-hidden="true" /></span>
            <div><h3 id="dt-quick-actions-title">Manage partner</h3><p>Coin controls and supported stock actions for {selectedPartner.partner.full_name}.</p></div>
          </div>
          <div className="dt-profile-action-summary">
            <span>Online stock <b>{formatNumber(selectedPartner.stockSummary.available)}</b></span>
            <span>Reserved <b>{formatNumber(selectedPartner.stockSummary.reserved)}</b></span>
            <span>Delivered <b>{formatNumber(selectedPartner.stockSummary.delivered)}</b></span>
          </div>
          <div className="dt-profile-quick-links">
            <button type="button" onClick={() => setProfileTab('allocation')}>Card Allocation <ArrowRight size={14} /></button>
            <button type="button" onClick={() => setProfileTab('handovers')}>Stock &amp; Handovers <ArrowRight size={14} /></button>
            <button type="button" onClick={() => setProfileTab('proofs')}>Proofs &amp; Revisions <ArrowRight size={14} /></button>
            <button type="button" onClick={() => setProfileTab('activity')}>Activity Logs <ArrowRight size={14} /></button>
          </div>
          <section className="dt-quick-section dt-coin-section" aria-labelledby="dt-profile-coins-title">
            <div className="dt-quick-section-heading"><h4 id="dt-profile-coins-title"><Coins size={16} /> NGA Coins</h4></div>
            <div className="dt-coin-balance"><span>Current balance</span>
              <strong><Coins size={17} aria-hidden="true" />{formatNumber(selectedPartner.coinSummary.balance)}</strong>
              <small>Earned {formatNumber(selectedPartner.coinSummary.totalEarned)} · Withdrawn {formatNumber(selectedPartner.coinSummary.totalWithdrawn)}</small>
            </div>
            {canEdit ? <form className="dt-coin-adjust-form" onSubmit={(event) => void adjustCoins(event)}>
              <label className="dt-field"><span>Adjust coins</span><div className="dt-coin-stepper">
                <button type="button" aria-label="Decrease coin adjustment" disabled={actionBusy}
                  onClick={() => setCoinAmount((current) => String((Number(current) || 0) - 1))}><Minus size={14} /></button>
                <input type="number" step="1" required disabled={actionBusy} value={coinAmount}
                  onChange={(event) => setCoinAmount(event.target.value)} placeholder="0" />
                <button type="button" aria-label="Increase coin adjustment" disabled={actionBusy}
                  onClick={() => setCoinAmount((current) => String((Number(current) || 0) + 1))}><Plus size={14} /></button>
              </div></label>
              <label className="dt-field"><span>Reason (required)</span><input required minLength={3} maxLength={500}
                value={coinReason} onChange={(event) => setCoinReason(event.target.value)} /></label>
              {coinAmount && Number.isSafeInteger(Number(coinAmount)) && <p className="dt-resulting-balance">
                Resulting balance: {formatNumber(selectedPartner.coinSummary.balance + Number(coinAmount))}</p>}
              <div className="dt-quick-actions-row">
                <button className="dt-button dt-button--quiet" type="button" disabled={actionBusy || selectedPartner.coinSummary.balance <= 0}
                  onClick={() => void resetCoins()}><ArrowDown size={14} /> Reset to 0</button>
                <button className="dt-button dt-button--primary" type="submit" disabled={actionBusy}><Check size={14} /> Update Coins</button>
              </div>
            </form> : <p className="dt-view-only"><ShieldCheck size={15} /> Your role has view-only access to coin management.</p>}
          </section>
          {canEdit && <section className="dt-quick-section dt-stock-section" aria-labelledby="dt-stock-title">
            <div className="dt-quick-section-heading"><h4 id="dt-stock-title"><PackageCheck size={16} /> Return / damage</h4></div>
            <p className="dt-stock-safety">Use Cards &amp; Handover for new issuance, allocation, handover, and linked corrections. Partner stock reductions cannot consume reservations.</p>
            <div className="dt-stock-quick-quantities" aria-label="Quick stock quantity">
              {[10, 25, 50, 100].map((amount) => <button key={amount} type="button" disabled={actionBusy}
                onClick={() => setStockQuantity(String(amount))}>{amount}</button>)}
            </div>
            <form className="dt-stock-form" onSubmit={(event) => void manageStock(event)}>
              <label className="dt-field"><span>Campaign assignment (optional)</span><select value={stockAssignmentId} onChange={(event) => setStockAssignmentId(event.target.value)}>
                <option value="">Partner-wide stock</option>
                {selectedPartner.assignments.map((assignment) => <option key={assignment.id} value={assignment.id}>{assignment.campaign_name} · {assignment.campaign_status}</option>)}
              </select></label>
              <div className="dt-two-fields"><label className="dt-field"><span>Stock action</span><select value={stockMovement} onChange={(event) => setStockMovement(event.target.value as typeof stockMovement)}>
                <option value="returned">Record returned cards</option><option value="damaged">Mark damaged or lost</option>
              </select></label><label className="dt-field"><span>Quantity</span><input type="number" min="1" max="1000000" step="1" required value={stockQuantity} onChange={(event) => setStockQuantity(event.target.value)} /></label></div>
              <label className="dt-field"><span>Reason (required)</span><input required minLength={3} maxLength={500} value={stockReason} onChange={(event) => setStockReason(event.target.value)} /></label>
              <button className="dt-button dt-button--primary dt-stock-submit" type="submit" disabled={actionBusy}><Boxes size={14} /> Record stock transaction</button>
            </form>
          </section>}
          {!canEdit && <p className="dt-view-only"><ShieldCheck size={15} /> Your role has view-only access to partner management.</p>}
          </aside>
        </div> : null}
      </div>

    </>}

    {tab === 'activity' && <section className="dt-panel">
      <div className="dt-panel-heading"><div><h3>Recent activity</h3><p>Latest 100 real proof, stock, request, coin and campaign events.</p></div>
        <label className="dt-select-wrap"><span className="dt-sr-only">Filter activity type</span><select value={activityFilter} onChange={(event) => setActivityFilter(event.target.value as typeof activityFilter)}>
          <option value="all">All activity</option><option value="proofs">Proofs</option><option value="stock">Stock &amp; damage</option><option value="coins">NGA Coins</option><option value="requests">Requests &amp; withdrawals</option><option value="campaigns">Campaigns</option>
        </select></label>
      </div>
      <ActivityRows items={visibleActivity} />
    </section>}

    {tab === 'cards' && <CardsAndHandover
      canEdit={canEdit}
      onRefresh={refresh}
      onOpenPartner={async (partnerId) => openPartner({ id: partnerId })}
    />}
    {tab === 'history' && <DeliveryHistory initialPartnerId={historyPartnerFilter} />}

    {tab === 'requests' && <section className="dt-panel dt-queues">
      <div className="dt-panel-heading"><div><h3>Requests & proof review</h3><p>Review partner submissions and outstanding requests. Proof photos use expiring private signed URLs.</p></div></div>
      {!queues ? <p className="dt-loading"><LoaderCircle size={16} className="dt-spin" /> Loading review queues…</p> : <>
        <div className="dt-queue-section"><h4>Proof submissions <span>{queues.proofs.length}</span></h4>
          {queues.proofs.length ? queues.proofs.map((proof) => <article className="dt-proof-card" key={proof.id}>
            <img src={proof.photoUrl} alt={`Private proof submitted by ${proof.partnerName}`} loading="lazy" />
            <div className="dt-proof-copy"><strong>{proof.partnerName} · {proof.businessName || proof.campaignName || 'Historical delivery'}</strong>
              <span>{[proof.businessCategory, proof.campaignName, proof.siteName].filter(Boolean).join(' · ') || 'Independent distribution'} · Revision {proof.revision} · {formatDate(proof.submittedAt)}</span>
              {proof.status === 'correction_requested' && <>
                <span className="dt-status dt-status--pending">Partner requested correction review</span>
                {proof.correctionRequestReason && <p>Partner’s reason: {proof.correctionRequestReason}</p>}
              </>}
              {proof.deliveryAddress && <p className="dt-delivery-address"><MapPin size={14} />{proof.deliveryAddress}</p>}
              {proof.addressDetail && <p className="dt-delivery-address-detail">Additional detail: {proof.addressDetail}</p>}
              <p>{proof.note || 'No partner note supplied.'}</p>
              {proof.latitude !== null && proof.longitude !== null && <div className="dt-proof-location">
                <span className="dt-location"><MapPin size={14} /> GPS {proof.latitude.toFixed(6)}, {proof.longitude.toFixed(6)}</span>
                <span className="dt-location-meta">
                  {proof.locationAccuracyMeters !== null && `Accuracy ±${Math.round(proof.locationAccuracyMeters)} m`}
                  {proof.locationCapturedAt && ` · Captured ${formatDate(proof.locationCapturedAt)}`}
                  {proof.locationAddressSource === 'gps_reverse_geocoded' ? ' · Address detected' :
                    proof.locationAddressSource === 'gps_manual' ? ' · Address entered manually' :
                      proof.locationAddressSource === 'manual_no_gps' ? ' · No GPS evidence captured' : ''}
                </span>
                <a className="dt-button dt-button--quiet dt-map-link" href={`https://www.google.com/maps?q=${proof.latitude},${proof.longitude}`}
                  target="_blank" rel="noreferrer">Open in Google Maps</a>
              </div>}
              <span className="dt-muted">Reward on approval: {formatNumber(proof.coins)} NGA Coins</span>
              <label className="dt-field"><span>{proof.status === 'correction_requested' ? 'Admin decision reason' : 'Review note'}</span><textarea rows={2} maxLength={500} value={proofNotes[proof.id] || ''} onChange={(event) => setProofNotes((current) => ({ ...current, [proof.id]: event.target.value }))} placeholder="Required for rejection or correction" /></label>
              {canEdit && <div className="dt-actions">
                {proof.status === 'pending' ? <>
                  <button type="button" className="dt-button dt-button--primary" disabled={actionBusy} onClick={() => void reviewProof(proof.id, 'approved')}><BadgeCheck size={15} /> Approve</button>
                  <button type="button" className="dt-button dt-button--quiet" disabled={actionBusy} onClick={() => void reviewProof(proof.id, 'needs_correction')}>Needs correction</button>
                  <button type="button" className="dt-button dt-button--danger" disabled={actionBusy} onClick={() => void reviewProof(proof.id, 'rejected')}>Reject</button>
                </> : <>
                  <button type="button" className="dt-button dt-button--primary" disabled={actionBusy} onClick={() => void reviewProof(proof.id, 'reopen_for_correction')}>Reopen for correction</button>
                  <button type="button" className="dt-button dt-button--quiet" disabled={actionBusy} onClick={() => void reviewProof(proof.id, 'deny_correction_request')}>Decline request</button>
                </>}
              </div>}
            </div>
          </article>) : <p className="dt-empty">No proofs are awaiting review.</p>}
        </div>
        <div className="dt-queue-section"><h4>WildCard restock requests <span>{queues.restockRequests.length}</span></h4>
          {queues.restockRequests.length ? queues.restockRequests.map((item) => <article className="dt-request-row" key={item.id}>
            <div><strong>{item.partnerName} · {item.quantity === null ? 'Quantity required' : `${formatNumber(item.quantity)} cards requested`}</strong>
              <p>{item.details}</p><time>{formatDate(item.createdAt)}</time>
              {item.ownerResponse && <p>Owner response: {item.ownerResponse}</p>}
              <span className={`dt-status dt-status--${item.status}`}>{item.status}</span>
              <label className="dt-field"><span>{item.status === 'approved' ? 'Physical handover confirmation' : 'Review reason'}</span>
                <input required minLength={3} maxLength={500} value={requestNotes[item.id] || ''}
                  onChange={(event) => setRequestNotes((current) => ({ ...current, [item.id]: event.target.value }))} />
              </label>
            </div>
            {canEdit && <div className="dt-actions">
              {item.status === 'pending' ? <>
                <button type="button" className="dt-button dt-button--primary" disabled={actionBusy} onClick={() => {
                  let quantity = item.quantity;
                  if (quantity === null) {
                    const input = window.prompt('Enter the approved restock quantity (1-100 cards).');
                    if (input === null) return;
                    quantity = Number(input);
                  }
                  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100) {
                    setError('Restock approval quantity must be a whole number between 1 and 100.');
                    return;
                  }
                  void reviewRequest('campaign', item.id, 'approved', { stockQuantity: quantity });
                }}>Approve request</button>
                <button type="button" className="dt-button dt-button--danger" disabled={actionBusy}
                  onClick={() => void reviewRequest('campaign', item.id, 'rejected')}>Reject</button>
              </> : <button type="button" className="dt-button dt-button--primary" disabled={actionBusy}
                onClick={() => void handoverRestock(item.id)}>Confirm Handover</button>}
            </div>}
          </article>) : <p className="dt-empty">No restock requests are awaiting approval or handover.</p>}
        </div>
        <div className="dt-queue-section"><h4>Campaign requests <span>{queues.campaignRequests.length}</span></h4>
          {queues.campaignRequests.length ? queues.campaignRequests.map((item) => <article className="dt-request-row" key={item.id}>
            <div><strong>{item.partnerName} · {item.campaignName}</strong><p>{item.requestType.replaceAll('_', ' ')} — {item.details}</p><time>{formatDate(item.createdAt)}</time>
              <label className="dt-field"><span>Review reason</span><input required minLength={3} maxLength={500} value={requestNotes[item.id] || ''} onChange={(event) => setRequestNotes((current) => ({ ...current, [item.id]: event.target.value }))} /></label>
            </div>
            {canEdit && <div className="dt-actions"><button type="button" className="dt-button dt-button--primary" disabled={actionBusy} onClick={() => void reviewRequest('campaign', item.id, 'approved')}>Approve</button><button type="button" className="dt-button dt-button--danger" disabled={actionBusy} onClick={() => void reviewRequest('campaign', item.id, 'rejected')}>Reject</button></div>}
          </article>) : <p className="dt-empty">No campaign requests are awaiting review.</p>}
        </div>
        <div className="dt-queue-section"><h4>Damage reports <span>{queues.damageReports.length}</span></h4>
          {queues.damageReports.length ? queues.damageReports.map((item) => <article className="dt-request-row" key={item.id}>
            <div><strong>{item.partnerName} · {item.campaignName}</strong><p>{item.issueType} {item.cardId ? `· Card ${item.cardId}` : ''} — {item.details || 'No additional details'}</p><time>{formatDate(item.createdAt)}</time>
              <label className="dt-field"><span>Resolution/rejection reason</span><input required minLength={3} maxLength={500} value={requestNotes[item.id] || ''} onChange={(event) => setRequestNotes((current) => ({ ...current, [item.id]: event.target.value }))} /></label>
            </div>
            {canEdit && <div className="dt-actions"><button type="button" className="dt-button dt-button--primary" disabled={actionBusy} onClick={() => void reviewRequest('damage', item.id, 'resolved')}>Resolve &amp; record</button><button type="button" className="dt-button dt-button--danger" disabled={actionBusy} onClick={() => void reviewRequest('damage', item.id, 'rejected')}>Reject</button></div>}
          </article>) : <p className="dt-empty">No damage reports are awaiting review.</p>}
        </div>
        <div className="dt-queue-section"><h4>Withdrawal requests <span>{queues.withdrawals.length}</span></h4>
          {queues.withdrawals.length ? queues.withdrawals.map((item) => <article className="dt-request-row" key={item.id}>
            <div><strong>{item.partnerName} · {formatNumber(item.amount)} NGA Coins</strong><p>Requested {formatDate(item.createdAt)}. Settling records an externally completed payout; no payment is initiated here.</p>
              <label className="dt-field"><span>Review reason</span><input required minLength={3} maxLength={500} value={requestNotes[item.id] || ''} onChange={(event) => setRequestNotes((current) => ({ ...current, [item.id]: event.target.value }))} /></label>
              <label className="dt-field"><span>External payout reference (required to settle)</span><input value={withdrawalReference[item.id] || ''} onChange={(event) => setWithdrawalReference((current) => ({ ...current, [item.id]: event.target.value }))} maxLength={120} /></label>
              <label className="dt-checkbox"><input type="checkbox" checked={confirmedSettlements[item.id] || false} onChange={(event) => setConfirmedSettlements((current) => ({ ...current, [item.id]: event.target.checked }))} /><span>I independently confirmed this payout was completed.</span></label>
            </div>
            {canEdit && <div className="dt-actions"><button type="button" className="dt-button dt-button--primary" disabled={actionBusy || !confirmedSettlements[item.id] || !(withdrawalReference[item.id] || '').trim()} onClick={() => void reviewRequest('withdrawal', item.id, 'settled')}>Record paid</button><button type="button" className="dt-button dt-button--danger" disabled={actionBusy} onClick={() => void reviewRequest('withdrawal', item.id, 'rejected')}>Reject</button></div>}
          </article>) : <p className="dt-empty">No withdrawal requests are awaiting review.</p>}
        </div>
      </>}
    </section>}

    {tab === 'businessOrders' && <section className="dt-panel dt-business-orders" aria-labelledby="dt-business-orders-title">
      <div className="dt-panel-heading dt-business-orders-heading">
        <div><h3 id="dt-business-orders-title">WildCard Business Orders</h3><p>Verified Cashfree purchases. Customer orders remain separate from partner stock and NGA Coin ledgers.</p></div>
        <button type="button" className="dt-button dt-button--quiet" onClick={() => void fetchBusinessOrders()} disabled={businessOrdersLoading}>
          <RefreshCw size={14} className={businessOrdersLoading ? 'dt-spin' : undefined} /> Refresh orders
        </button>
      </div>
      <div className="dt-business-order-filters">
        <label className="dt-search"><Search size={15} /><span className="dt-sr-only">Search WildCard business orders</span>
          <input value={businessOrderSearch} onChange={(event) => setBusinessOrderSearch(event.target.value)} placeholder="Search order, name, business, email, mobile or address" />
        </label>
        <label className="dt-select-wrap"><span className="dt-sr-only">Filter business orders by payment status</span>
          <select value={businessOrderPaymentFilter} onChange={(event) => setBusinessOrderPaymentFilter(event.target.value)}>
            <option value="all">All payment statuses</option>
            <option value="pending">Pending payment</option>
            <option value="paid">Paid</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
          </select>
        </label>
      </div>
      {businessOrderError && <p className="dt-error" role="alert"><span>{businessOrderError}</span><button type="button" className="dt-error-retry" onClick={() => void fetchBusinessOrders()}>Retry</button></p>}
      {businessOrdersLoading && !businessOrders.length
        ? <p className="dt-loading"><LoaderCircle size={16} className="dt-spin" /> Loading business orders…</p>
        : businessOrderError && !businessOrders.length ? null
        : businessOrders.length ? <div className="dt-business-order-list">{businessOrders.map((order) => {
          const canFulfill = order.paymentStatus === 'paid' && order.providerMode === 'live';
          const mapUrl = order.location
            ? `https://www.google.com/maps?q=${order.location.latitude},${order.location.longitude}`
            : '';
          return <article className="dt-business-order-card" key={order.id}>
            <div className="dt-business-order-card-heading">
              <div><strong>{order.orderReference}</strong><span>{formatDate(order.createdAt)}</span></div>
              <span className={`dt-status dt-status--${order.paymentStatus}`}>{order.paymentStatus}</span>
            </div>
            <div className="dt-business-order-grid">
              <div><span className="dt-business-order-label">Customer</span><strong>{order.customerName}</strong><span>{order.email || 'Email unavailable'}</span><span>{order.mobileNumber || 'Mobile unavailable'}</span></div>
              <div><span className="dt-business-order-label">Business</span><strong>{order.businessName}</strong><span>{order.quantity.toLocaleString('en-IN')} WildCards</span><span>Amount paid: {order.paymentStatus === 'paid' ? formatInrPaise(order.amountPaise) : 'Not paid'}</span></div>
              <div className="dt-business-order-location">
                <span className="dt-business-order-label">Business location</span>
                <strong>{order.businessAddress}</strong>
                {order.preferredPromotionAreas && <span>Preferred promotion areas: {order.preferredPromotionAreas}</span>}
                {order.location && <span>GPS {order.location.latitude.toFixed(6)}, {order.location.longitude.toFixed(6)} · Accuracy ±{Math.round(order.location.accuracyMeters)} m · {formatDate(order.location.capturedAt)}</span>}
                {mapUrl && <a className="dt-link-button" href={mapUrl} target="_blank" rel="noreferrer">Open location <ExternalLink size={13} /></a>}
              </div>
              <div><span className="dt-business-order-label">Cashfree references</span><span>Order: {order.cashfreeOrderId || order.providerOrderReference || 'Pending'}</span><span>Payment: {order.cashfreePaymentReference || 'Not paid'}</span><span>{order.paidAt ? `Paid ${formatDate(order.paidAt)}` : 'Payment not confirmed'}</span></div>
              <div className="dt-business-order-fulfillment">
                <label className="dt-field"><span>Fulfilment status</span>
                  <select
                    value={order.fulfillmentStatus}
                    disabled={!canEdit || !canFulfill || businessOrderBusyId === order.id}
                    onChange={(event) => void updateBusinessOrderFulfillment(order, event.target.value as WildcardBusinessOrder['fulfillmentStatus'])}
                    aria-label={`Fulfilment status for ${order.orderReference}`}
                  >
                    <option value="pending">Pending</option>
                    <option value="processing">Processing</option>
                    <option value="in_distribution">In Distribution</option>
                    <option value="completed">Completed</option>
                  </select>
                </label>
                {!canFulfill && <small>Fulfilment is enabled only after a verified Production payment.</small>}
                {!canEdit && <small>Your role has view-only access to fulfilment.</small>}
              </div>
              {order.additionalNote && <div className="dt-business-order-note"><span className="dt-business-order-label">Additional note</span><p>{order.additionalNote}</p></div>}
            </div>
          </article>;
        })}</div> : <p className="dt-empty">No WildCard Business Orders match these filters.</p>}
    </section>}

    {tab === 'campaigns' && <div className="dt-campaign-layout">
      <section className="dt-panel">
        <div className="dt-panel-heading"><div><h3>Campaigns & physical stock</h3><p>Existing campaign assignments and status; no partner is assigned automatically.</p></div></div>
        <div className="dt-campaign-list">{campaigns.map((campaign) => <article className="dt-campaign-card" key={campaign.id}>
          <div className="dt-campaign-card-top"><span className="dt-campaign-icon"><BriefcaseBusiness size={17} /></span><span className={`dt-status dt-status--${campaign.status}`}>{campaign.status}</span></div>
          <h4>{campaign.name}</h4><p>{campaign.area}</p>
          <dl><div><dt>Daily target</dt><dd>{formatNumber(campaign.daily_target)}</dd></div><div><dt>Reward per proof</dt><dd>1,000 NGA</dd></div><div><dt>Assigned partners</dt><dd>{formatNumber(campaign.assigned_partners)}</dd></div><div><dt>Campaign period</dt><dd>{campaign.start_date} – {campaign.end_date}</dd></div></dl>
          {canEdit && campaign.status !== 'completed' && <button type="button" className="dt-button dt-button--quiet" disabled={actionBusy} onClick={() => void runAction(`/api/admin/delivery-team/campaigns/${encodeURIComponent(campaign.id)}/status`, { status: campaign.status === 'active' ? 'paused' : 'active' }, `Campaign ${campaign.status === 'active' ? 'paused' : 'resumed'}.`)}>{campaign.status === 'active' ? 'Pause campaign' : 'Resume campaign'}</button>}
          {canEdit && campaign.status !== 'completed' && <button type="button" className="dt-button dt-button--quiet" disabled={actionBusy} onClick={() => void runAction(`/api/admin/delivery-team/campaigns/${encodeURIComponent(campaign.id)}/status`, { status: 'completed' }, 'Campaign marked complete.')}>Complete</button>}
        </article>)}
        {!campaigns.length && <p className="dt-empty">No WildCard campaigns have been created.</p>}</div>
        <div className="dt-partner-inventory">
          <div className="dt-panel-heading"><div><h4>Partner stock visibility</h4><p>Current available and reserved stock across active partners.</p></div></div>
          <div className="dt-table-wrap">
            <table className="dt-table">
              <thead><tr><th>Partner</th><th>Total received</th><th>Available</th><th>Reserved</th><th>Delivered</th><th>Damaged / returned</th></tr></thead>
              <tbody>{campaignPartners.map((partner) => <tr key={partner.id}>
                <td><button type="button" className="dt-partner-select" onClick={() => void openPartner(partner)}>{partner.full_name}</button></td>
                <td>{formatNumber(partner.total_received_stock)}</td>
                <td><strong>{formatNumber(partner.remaining_stock)}</strong></td>
                <td>{formatNumber(partner.reserved_stock)}</td>
                <td>{formatNumber(partner.delivered_stock)}</td>
                <td>{formatNumber(partner.damaged_stock + partner.returned_stock)}</td>
              </tr>)}
              {!campaignPartners.length && <tr><td colSpan={6}><p className="dt-empty">No active delivery partners are available.</p></td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </section>
      {canCreate && <section className="dt-panel">
        <div className="dt-panel-heading"><div><h3>Create & assign campaign</h3><p>Creates one campaign and explicitly assigns one existing partner.</p></div></div>
        {!campaignPartners.length && !campaignPartnerSearch ? <p className="dt-empty">No active delivery partners are available to assign.</p> : <form className="dt-form" onSubmit={(event) => void createCampaign(event)}>
          <label className="dt-field"><span>Find active delivery partner</span><input value={campaignPartnerSearch} onChange={(event) => setCampaignPartnerSearch(event.target.value)} placeholder="Search name, email or partner ID" /></label>
          <label className="dt-field"><span>Delivery partner</span><select required value={campaignForm.partnerProfileId} onChange={(event) => setCampaignForm((current) => ({ ...current, partnerProfileId: event.target.value }))}><option value="">Select a partner</option>{campaignPartners.map((partner) => <option key={partner.id} value={partner.id}>{partner.full_name} · {partner.email}</option>)}</select></label>
          <label className="dt-field"><span>Campaign name</span><input required minLength={2} maxLength={120} value={campaignForm.name} onChange={(event) => setCampaignForm((current) => ({ ...current, name: event.target.value }))} /></label>
          <label className="dt-field"><span>Description</span><textarea rows={2} maxLength={1000} value={campaignForm.description} onChange={(event) => setCampaignForm((current) => ({ ...current, description: event.target.value }))} /></label>
          <label className="dt-field"><span>Assigned area</span><input required minLength={2} maxLength={160} value={campaignForm.area} onChange={(event) => setCampaignForm((current) => ({ ...current, area: event.target.value }))} /></label>
          <div className="dt-two-fields"><label className="dt-field"><span>Start date</span><input type="date" required value={campaignForm.startDate} onChange={(event) => setCampaignForm((current) => ({ ...current, startDate: event.target.value }))} /></label><label className="dt-field"><span>End date</span><input type="date" required value={campaignForm.endDate} onChange={(event) => setCampaignForm((current) => ({ ...current, endDate: event.target.value }))} /></label></div>
          <div className="dt-two-fields"><label className="dt-field"><span>Daily delivery target</span><input type="number" min="1" max="1000" required value={campaignForm.dailyTarget} onChange={(event) => setCampaignForm((current) => ({ ...current, dailyTarget: event.target.value }))} /></label><label className="dt-field"><span>Reward per approved delivery</span><input type="number" min="1000" max="1000" required readOnly value="1000" /></label></div>
          <p className="dt-stock-safety">Physical stock is managed separately and can be issued without an active campaign.</p>
          <div className="dt-field"><span>Shop locations</span>{campaignForm.sites.map((site, index) => <div className="dt-site-fields" key={index}><input required minLength={2} maxLength={120} aria-label={`Shop ${index + 1} name`} placeholder="Shop name" value={site.name} onChange={(event) => setCampaignForm((current) => ({ ...current, sites: current.sites.map((entry, entryIndex) => entryIndex === index ? { ...entry, name: event.target.value } : entry) }))} /><input required minLength={2} maxLength={240} aria-label={`Shop ${index + 1} address`} placeholder="Shop address" value={site.address} onChange={(event) => setCampaignForm((current) => ({ ...current, sites: current.sites.map((entry, entryIndex) => entryIndex === index ? { ...entry, address: event.target.value } : entry) }))} />{campaignForm.sites.length > 1 && <button type="button" className="dt-icon-button" aria-label={`Remove shop ${index + 1}`} onClick={() => setCampaignForm((current) => ({ ...current, sites: current.sites.filter((_, entryIndex) => entryIndex !== index) }))}><X size={15} /></button>}</div>)}
            <button type="button" className="dt-link-button" disabled={campaignForm.sites.length >= 100} onClick={() => setCampaignForm((current) => ({ ...current, sites: [...current.sites, { name: '', address: '' }] }))}>Add shop location</button>
          </div>
          <button type="submit" className="dt-button dt-button--primary" disabled={actionBusy}><BriefcaseBusiness size={16} /> Create campaign &amp; assign</button>
        </form>}
      </section>}
    </div>}

    {tab === 'settings' && <section className="dt-panel dt-settings-panel">
      <div className="dt-panel-heading"><div><h3>Delivery Team settings</h3><p>Operational thresholds; this does not change stock, rewards or withdrawal rules.</p></div></div>
      <form className="dt-form dt-settings-form" onSubmit={(event) => void saveThreshold(event)}>
        <label className="dt-field"><span>Low-stock alert threshold (physical WildCards)</span><input type="number" min="1" max="100000" required value={lowStockThreshold} onChange={(event) => setLowStockThreshold(event.target.value)} /><small>Partners at or below this available quantity are shown as Low Stock. Zero stock is shown as Out of Stock.</small></label>
        {canEdit && <button type="submit" className="dt-button dt-button--primary" disabled={actionBusy}><Settings2 size={16} /> Save threshold</button>}
      </form>
      <div className="dt-security-note"><ShieldCheck size={18} /><p>Coin and stock changes are permission-checked on the server, written through atomic database functions and preserved in their respective ledgers. The 100,000 NGA Coins withdrawal threshold is unchanged.</p></div>
    </section>}

  </div>;
}
