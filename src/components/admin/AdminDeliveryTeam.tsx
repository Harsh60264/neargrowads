import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Activity, ArrowDown, BadgeCheck, Bell, Boxes, BriefcaseBusiness, Check, ChevronLeft,
  ChevronRight, CircleAlert, Coins, ExternalLink, LoaderCircle, MapPin, Minus, PackageCheck, Plus, RefreshCw, Search, ShoppingBag,
  Settings2, ShieldCheck, UsersRound, X,
} from 'lucide-react';
import './adminDeliveryTeam.css';
import { INDIAN_STATES_AND_UNION_TERRITORIES } from '../../../shared/indianStates';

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
    assignment_id: string | null;
    movement_type: string;
    quantity: number;
    notes: string;
    created_at: string;
    campaign_name?: string;
    previous_balance?: number | null;
    resulting_balance?: number | null;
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

type TeamTab = 'deliveryBoys' | 'activity' | 'requests' | 'campaigns' | 'businessOrders' | 'settings';

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    let message = `Delivery Team request failed (${response.status}).`;
    try {
      const body = await response.json() as { message?: unknown };
      if (typeof body.message === 'string') message = body.message;
    } catch {
      // The server can return an empty response for infrastructure errors.
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

function formatNumber(value: number): string {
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

function formatActivityTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unknown' : new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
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

function ActivityTable({ items }: { items: DeliveryTeamActivity[] }) {
  if (!items.length) {
    return <div className="dt-activity-empty">
      <Activity size={20} aria-hidden="true" />
      <strong>No recent activity yet</strong>
      <span>Partner submissions, requests and ledger activity will appear here.</span>
    </div>;
  }

  return <>
    <div className="dt-activity-table-wrap">
      <table className="dt-activity-table">
        <thead><tr><th>Time</th><th>Delivery partner</th><th>Activity</th><th>Details</th><th>Status</th></tr></thead>
        <tbody>{items.map((item) => <tr key={item.id}>
          <td><time dateTime={item.createdAt}>{formatActivityTime(item.createdAt)}</time></td>
          <td><strong>{item.partnerName}</strong></td>
          <td>{item.activityType}</td>
          <td>{item.details || '—'}</td>
          <td>{item.status
            ? <span className={`dt-status dt-status--${item.status.toLowerCase().replace(/[^a-z]+/g, '-')}`}>{item.status}</span>
            : <span className="dt-muted">—</span>}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <div className="dt-activity-card-list" aria-label="Recent activity">
      {items.map((item) => <article className="dt-activity-card" key={item.id}>
        <div className="dt-activity-card-header">
          <div className="dt-activity-partner">
            <span className="dt-avatar" aria-hidden="true">{getPartnerInitials(item.partnerName)}</span>
            <div><strong>{item.partnerName}</strong><time dateTime={item.createdAt}>{formatActivityTime(item.createdAt)}</time></div>
          </div>
          {item.status
            ? <span className={`dt-status dt-status--${item.status.toLowerCase().replace(/[^a-z]+/g, '-')}`}>{item.status}</span>
            : <span className="dt-muted">—</span>}
        </div>
        <div className="dt-activity-card-type"><Activity size={14} aria-hidden="true" /><strong>{item.activityType}</strong></div>
        <p>{item.details || '—'}</p>
      </article>)}
    </div>
  </>;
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
}: {
  label: string;
  value: string;
  detail: string;
  icon: ReactNode;
  tone?: 'green' | 'navy' | 'amber';
}) {
  return <article className={`dt-metric dt-metric--${tone}`}>
    <span className="dt-metric-icon">{icon}</span>
    <div className="dt-metric-copy">
      <p>{label}</p>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  </article>;
}

export function AdminDeliveryTeam({
  canCreate,
  canEdit,
  theme,
  refreshRef,
}: {
  canCreate: boolean;
  canEdit: boolean;
  theme: 'light' | 'dark';
  refreshRef: { current: () => void };
}) {
  const [tab, setTab] = useState<TeamTab>(() => {
    const requestedTab = new URLSearchParams(window.location.search).get('tab');
    return requestedTab === 'activity' ? 'activity' : 'deliveryBoys';
  });
  const [activityFilter, setActivityFilter] = useState<'all' | 'proofs' | 'stock' | 'coins' | 'requests' | 'campaigns'>('all');
  const [overview, setOverview] = useState<DeliveryTeamOverview | null>(null);
  const [partners, setPartners] = useState<DeliveryTeamPartner[]>([]);
  const [campaignPartners, setCampaignPartners] = useState<DeliveryTeamPartner[]>([]);
  const [campaignPartnerSearch, setCampaignPartnerSearch] = useState('');
  const [totalPartners, setTotalPartners] = useState(0);
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending' | 'disabled'>('all');
  const [page, setPage] = useState(1);
  const [selectedPartner, setSelectedPartner] = useState<DeliveryTeamPartnerDetail | null>(null);
  const [campaigns, setCampaigns] = useState<DeliveryTeamCampaign[]>([]);
  const [queues, setQueues] = useState<DeliveryTeamQueues | null>(null);
  const [activity, setActivity] = useState<DeliveryTeamActivity[]>([]);
  const [businessOrders, setBusinessOrders] = useState<WildcardBusinessOrder[]>([]);
  const [businessOrderSearch, setBusinessOrderSearch] = useState('');
  const [businessOrderPaymentFilter, setBusinessOrderPaymentFilter] = useState('all');
  const [businessOrdersLoading, setBusinessOrdersLoading] = useState(false);
  const [businessOrderError, setBusinessOrderError] = useState('');
  const [businessOrderBusyId, setBusinessOrderBusyId] = useState('');
  const businessOrdersRequest = useRef(0);
  const campaignPartnersRequest = useRef(0);
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const thresholdInitialized = useRef(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const refreshRequested = useRef(0);
  const refreshCompleted = useRef(0);
  const refreshInFlight = useRef<Promise<void> | null>(null);
  const partnerDetailRequest = useRef(0);
  const coinIdempotency = useRef<{ fingerprint: string; key: string } | null>(null);
  const stockIdempotency = useRef<{ fingerprint: string; key: string } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [coinAmount, setCoinAmount] = useState('');
  const [coinReason, setCoinReason] = useState('');
  const [stockAssignmentId, setStockAssignmentId] = useState('');
  const [stockMovement, setStockMovement] = useState<'issued' | 'restocked' | 'returned' | 'adjusted' | 'damaged'>('issued');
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

  const fetchCampaigns = useCallback(async () => {
    const response = await requestJson<{ campaigns: DeliveryTeamCampaign[] }>('/api/admin/delivery-team/campaigns');
    setCampaigns(response.campaigns);
  }, []);

  const fetchQueues = useCallback(async () => {
    const response = await requestJson<DeliveryTeamQueues>('/api/admin/delivery-team/requests');
    setQueues(response);
  }, []);

  const fetchBusinessOrders = useCallback(async () => {
    const requestId = ++businessOrdersRequest.current;
    setBusinessOrdersLoading(true);
    setBusinessOrderError('');
    try {
      const params = new URLSearchParams({
        search: businessOrderSearch.trim(),
        paymentStatus: businessOrderPaymentFilter,
      });
      const response = await requestJson<{ orders: WildcardBusinessOrder[] }>(
        `/api/admin/delivery-team/business-orders?${params.toString()}`,
      );
      if (requestId === businessOrdersRequest.current) setBusinessOrders(response.orders);
    } catch (requestError) {
      if (requestId === businessOrdersRequest.current) {
        setBusinessOrderError(requestError instanceof Error
          ? requestError.message
          : 'WildCard Business Orders could not be loaded.');
      }
    } finally {
      if (requestId === businessOrdersRequest.current) setBusinessOrdersLoading(false);
    }
  }, [businessOrderPaymentFilter, businessOrderSearch]);

  const requestCampaignPartners = useCallback(async () => {
    const requestId = ++campaignPartnersRequest.current;
    const params = new URLSearchParams({
      search: campaignPartnerSearch,
      status: 'active',
      page: '1',
      pageSize: '100',
    });
    try {
      const response = await requestJson<{ partners: DeliveryTeamPartner[] }>(
        `/api/admin/delivery-team/partners?${params.toString()}`,
      );
      if (requestId === campaignPartnersRequest.current) setCampaignPartners(response.partners);
    } catch (requestError) {
      if (requestId === campaignPartnersRequest.current) {
        setError(requestError instanceof Error ? requestError.message : 'Active delivery partners could not be loaded.');
      }
    }
  }, [campaignPartnerSearch]);

  const refresh = useCallback(async () => {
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
            fetchCampaigns(),
            fetchQueues(),
            ...(tab === 'campaigns' ? [requestCampaignPartners()] : []),
          ]);
        } catch (requestError) {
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
  }, [fetchCampaigns, fetchOverview, fetchPartners, fetchQueues, requestCampaignPartners, tab]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    refreshRef.current = refresh;
    return () => { refreshRef.current = async () => undefined; };
  }, [refresh, refreshRef]);

  useEffect(() => {
    if (tab === 'campaigns') void requestCampaignPartners();
  }, [requestCampaignPartners, tab]);

  useEffect(() => {
    if (tab !== 'businessOrders') return;
    void fetchBusinessOrders();
    const timer = window.setInterval(() => void fetchBusinessOrders(), 30_000);
    return () => window.clearInterval(timer);
  }, [fetchBusinessOrders, tab]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  const openPartner = useCallback(async (partner: DeliveryTeamPartner) => {
    const requestId = ++partnerDetailRequest.current;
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
  const visibleActivity = activity.filter((item) => {
    const type = item.activityType.toLowerCase();
    if (activityFilter === 'proofs') return type.includes('proof');
    if (activityFilter === 'stock') return type.includes('stock') || type.includes('wildcard') || type.includes('damage');
    if (activityFilter === 'coins') return type.includes('coin');
    if (activityFilter === 'requests') return type.includes('request') || type.includes('withdrawal');
    if (activityFilter === 'campaigns') return type.includes('campaign');
    return true;
  });

  const tabs: Array<{ key: TeamTab; label: string; icon: ReactNode }> = [
    { key: 'deliveryBoys', label: 'Delivery Boys', icon: <UsersRound size={16} /> },
    { key: 'activity', label: 'Activity Feed', icon: <Activity size={16} /> },
    { key: 'requests', label: 'Requests & Proofs', icon: <Bell size={16} /> },
    { key: 'campaigns', label: 'Campaigns & Stock', icon: <Boxes size={16} /> },
    { key: 'businessOrders', label: 'Business Orders', icon: <ShoppingBag size={16} /> },
    { key: 'settings', label: 'Settings', icon: <Settings2 size={16} /> },
  ];

  return <div className="delivery-team" data-theme={theme} aria-busy={loading || refreshing}>
    {error && <div className="dt-error" role="alert"><CircleAlert size={17} /><span>{error}</span><button type="button" className="dt-error-retry" onClick={() => void refresh()}>Retry</button><button type="button" onClick={() => setError('')} aria-label="Dismiss error"><X size={15} /></button></div>}
    {notice && <div className="dt-notice" role="status"><Check size={17} />{notice}<button type="button" onClick={() => setNotice('')} aria-label="Dismiss notice"><X size={15} /></button></div>}

    {!overview && loading && <p className="dt-loading"><LoaderCircle size={16} className="dt-spin" /> Loading Delivery Team summary…</p>}
    {overview && <div className="dt-metrics">
      <MetricCard label="Delivery partners" value={formatNumber(overview.totalPartners)} detail={`${formatNumber(overview.activePartners)} active`} icon={<UsersRound size={19} />} />
      <MetricCard label="Total NGA Coins" value={formatNumber(overview.totalAvailableCoins)} detail="Across delivery partners" icon={<Coins size={19} />} tone="navy" />
      <MetricCard label="WildCards issued" value={formatNumber(overview.totalIssuedStock)} detail="Issued + restocked to partners" icon={<PackageCheck size={19} />} />
      <MetricCard label="Pending requests" value={formatNumber(overview.pendingRequests)} detail={`${overview.pendingProofs} proofs to review`} icon={<Bell size={19} />} tone="amber" />
      <MetricCard label="Today's activity" value={formatNumber(overview.todaysActivity)} detail="Recorded partner actions" icon={<Activity size={19} />} tone="navy" />
    </div>}

    <nav className="dt-tabs" aria-label="Delivery Team sections">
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
    </nav>

    {tab === 'deliveryBoys' && <>
      <div className="dt-dashboard-layout">
        <section className="dt-panel dt-partners-panel" aria-labelledby="dt-partners-title">
          <div className="dt-panel-heading">
            <div><h3 id="dt-partners-title">Delivery partners <span className="dt-heading-count">{formatNumber(totalPartners)}</span></h3><p>Manage partner accounts and ledger balances.</p></div>
            <div className="dt-filters">
              <label className="dt-search"><Search size={15} /><span className="dt-sr-only">Search partners</span>
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, ID, email, mobile, state or area" />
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
          <div className="dt-table-wrap">
            <table className="dt-table">
              <thead><tr><th>#</th><th>Delivery partner</th><th>Status</th><th>NGA Coins</th><th>WildCard stock</th><th><span className="dt-sr-only">Actions</span></th></tr></thead>
              <tbody>
                {partners.map((partner, index) => {
                  const isOutOfStock = partner.remaining_stock <= 0;
                  const isLowStock = !isOutOfStock && partner.remaining_stock <= (overview?.lowStockThreshold || 5);
                  return <tr key={partner.id} className={selectedPartner?.partner.id === partner.id ? 'is-selected' : undefined}>
                    <td className="dt-row-number">{(page - 1) * pageSize + index + 1}</td>
                    <td>
                      <div className="dt-partner-cell">
                        <span className="dt-avatar" aria-hidden="true">{getPartnerInitials(partner.full_name)}</span>
                        <div className="dt-partner-copy">
                          <button type="button" className="dt-partner-select" disabled={actionBusy} onClick={() => void openPartner(partner)}>{partner.full_name}</button>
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
                    </td>
                    <td><span className={`dt-status dt-status--${partner.status}`}>{partner.status}</span></td>
                    <td><span className="dt-coin-value"><Coins size={14} aria-hidden="true" />{formatNumber(partner.available_coins)}</span></td>
                    <td><span className={`dt-stock-badge ${isOutOfStock ? 'is-empty' : isLowStock ? 'is-low' : ''}`}>
                      {isOutOfStock ? 'Out of stock' : `${isLowStock ? 'Low · ' : 'In stock · '}${formatNumber(partner.remaining_stock)}`}
                    </span></td>
                    <td><button type="button" className="dt-button dt-button--small" disabled={actionBusy} aria-pressed={selectedPartner?.partner.id === partner.id} onClick={() => void openPartner(partner)}>Manage</button></td>
                  </tr>;
                })}
                {!partners.length && <tr><td colSpan={6}><p className="dt-empty">{loading ? 'Loading partners…' : 'No registered partners match this search.'}</p></td></tr>}
              </tbody>
            </table>
          </div>
          <div className="dt-partner-card-list" aria-label="Delivery partners">
            {partners.map((partner, index) => {
              const isOutOfStock = partner.remaining_stock <= 0;
              const isLowStock = !isOutOfStock && partner.remaining_stock <= (overview?.lowStockThreshold || 5);
              const isSelected = selectedPartner?.partner.id === partner.id;
              return <article className={`dt-partner-card${isSelected ? ' is-selected' : ''}`} key={partner.id}>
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
                    aria-pressed={isSelected}
                    onClick={() => void openPartner(partner)}
                  >Manage</button>
                </div>
                <div className="dt-partner-card-meta">
                  <span className={`dt-status dt-status--${partner.status}`}>{partner.status}</span>
                  <span className="dt-coin-value"><Coins size={14} aria-hidden="true" />{formatNumber(partner.available_coins)}</span>
                  <span className={`dt-stock-badge ${isOutOfStock ? 'is-empty' : isLowStock ? 'is-low' : ''}`}>
                    {isOutOfStock ? 'Out of stock' : `${isLowStock ? 'Low · ' : 'In stock · '}${formatNumber(partner.remaining_stock)}`}
                  </span>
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
        </section>

        <aside className="dt-panel dt-quick-actions" aria-labelledby="dt-quick-actions-title">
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
                    <option value="issued">Issue new stock</option><option value="restocked">Restock cards</option>
                    <option value="adjusted">Increase or decrease stock</option><option value="returned">Record returned cards</option>
                    <option value="damaged">Mark damaged or lost</option>
                  </select></label>
                  <label className="dt-field"><span>Quantity {['issued', 'restocked'].includes(stockMovement) ? '(max 100)' : ''}</span>
                    <input type="number" required min="1" max={['issued', 'restocked'].includes(stockMovement) ? '100' : '1000000'}
                      step="1" value={stockQuantity} onChange={(event) => setStockQuantity(event.target.value)} />
                  </label>
                </div>
                {stockMovement === 'adjusted' && <label className="dt-field"><span>Adjustment direction</span>
                  <select value={stockDirection} onChange={(event) => setStockDirection(event.target.value as typeof stockDirection)}>
                    <option value="increase">Increase stock</option><option value="decrease">Decrease stock</option>
                  </select>
                </label>}
                <div className="dt-stock-quick-quantities" aria-label="Quick stock quantity">
                  {[10, 25, 50, 100].map((amount) => <button key={amount} type="button" disabled={actionBusy}
                    onClick={() => setStockQuantity(String(amount))}>{amount}</button>)}
                </div>
                <label className="dt-field"><span>Reason (required)</span><input required minLength={3} maxLength={500} value={stockReason} onChange={(event) => setStockReason(event.target.value)} /></label>
                <p className="dt-stock-safety">Issue and restock transactions are capped at 100 cards. Decreases cannot consume cards reserved for pending proofs.</p>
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
        </aside>
      </div>

      <section className="dt-panel dt-recent-activity" aria-labelledby="dt-recent-activity-title">
        <div className="dt-panel-heading dt-recent-heading">
          <div><h3 id="dt-recent-activity-title"><Activity size={18} /> Recent Activity</h3><p>Latest real submissions, requests and ledger activity.</p></div>
          <button type="button" className="dt-link-button" onClick={() => setTab('activity')}>View All Activity <ChevronRight size={15} /></button>
        </div>
        <ActivityTable items={activity.slice(0, 5)} />
      </section>
    </>}

    {tab === 'activity' && <section className="dt-panel">
      <div className="dt-panel-heading"><div><h3>Recent activity</h3><p>Latest 100 real proof, stock, request, coin and campaign events.</p></div>
        <label className="dt-select-wrap"><span className="dt-sr-only">Filter activity type</span><select value={activityFilter} onChange={(event) => setActivityFilter(event.target.value as typeof activityFilter)}>
          <option value="all">All activity</option><option value="proofs">Proofs</option><option value="stock">Stock &amp; damage</option><option value="coins">NGA Coins</option><option value="requests">Requests &amp; withdrawals</option><option value="campaigns">Campaigns</option>
        </select></label>
      </div>
      <ActivityRows items={visibleActivity} />
    </section>}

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
