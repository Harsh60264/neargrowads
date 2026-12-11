import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  BookOpenText,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Clock3,
  Coins,
  Crosshair,
  FileCheck2,
  Gauge,
  HandCoins,
  House,
  LayoutDashboard,
  LifeBuoy,
  Layers,
  LocateFixed,
  LogOut,
  MailCheck,
  MapPin,
  Menu,
  MessageCircle,
  Megaphone,
  Package,
  Pencil,
  Phone,
  Search,
  Send,
  ShieldCheck,
  Store,
  Upload,
  UserRound,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { PartnerProfile } from './partnerTypes';
import { NearGrowLogo } from '../brand/NearGrowLogo';
import { PartnerLocationCapture } from './PartnerLocationCapture';
import { buildPartnerWorkspaceActivity } from './partnerWorkspaceActivity';
import { INDIAN_STATES_AND_UNION_TERRITORIES } from '../../../shared/indianStates';
import type { PartnerLocationSubmission } from '../../../shared/partnerLocation';
import './partnerPortalPreview.css';

const sections = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'inventory', label: 'WildCard Inventory', icon: Package },
  { id: 'proof', label: 'Delivery & Proofs', icon: Camera },
  { id: 'earnings', label: 'Earnings & Progress', icon: Wallet },
  { id: 'profile', label: 'Profile & Support', icon: UserRound },
] as const;

type SectionId = typeof sections[number]['id'];
type ProofStatus = 'pending' | 'approved' | 'needs_correction' | 'rejected' | 'correction_requested';

interface CampaignSite {
  id: string;
  name: string;
  address: string;
}

interface PartnerCampaign {
  assignmentId: string;
  dailyTarget: number;
  stockAvailable: number;
  deliveriesToday: number;
  submissionsToday: number;
  campaign: {
    id: string;
    name: string;
    description: string;
    area: string;
    start_date: string;
    end_date: string;
    daily_target: number;
    coins_per_proof: number;
    status: string;
    map_center_latitude?: number | null;
    map_center_longitude?: number | null;
  };
  sites: CampaignSite[];
}

interface PartnerProof {
  id: string;
  assignment_id: string | null;
  campaign_id: string | null;
  site_id: string | null;
  photoUrl: string;
  note: string;
  business_name: string;
  business_category: string;
  delivery_address: string;
  address_detail: string;
  location_address_source: string;
  location_accuracy_meters: number | null;
  location_captured_at: string | null;
  latitude: number | null;
  longitude: number | null;
  coins: number;
  status: ProofStatus;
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
    location_address_source: string;
    location_accuracy_meters: number | null;
    location_captured_at: string | null;
    latitude: number | null;
    longitude: number | null;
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
}

interface StockMovement {
  id: string;
  assignment_id: string | null;
  movement_type: string;
  quantity: number;
  notes: string;
  created_at: string;
}

interface StockHandover {
  id: string;
  quantity: number;
  effective_quantity: number;
  handed_over_at: string;
  note: string;
  handover_source: 'allocation' | 'manual_offline';
  proofUrl: string;
  acknowledged_at: string | null;
  admin_confirmed_at: string | null;
  admin_confirmation_note: string | null;
  partner_received_quantity: number | null;
  partner_discrepancy_note: string | null;
  partner_discrepancy_reported_at: string | null;
  reversed_at: string | null;
  acknowledgement_status: 'awaiting_partner' | 'partner_confirmed' | 'admin_confirmed_offline' | 'discrepancy_reported' | 'reversed';
}

interface CampaignRequest {
  id: string;
  assignment_id: string | null;
  request_type: string;
  details: string;
  status: string;
  stock_quantity: number | null;
  review_note: string;
  created_at: string;
}

interface PartnerInventory {
  totalReceived: number;
  available: number;
  delivered: number;
  reserved: number;
  damaged: number;
  returned: number;
  issued: number;
  restocked: number;
  progressPercent: number;
}

interface DamageReport {
  id: string;
  assignment_id: string | null;
  card_id: string;
  issue_type: string;
  details: string;
  status: string;
  created_at: string;
}

interface CoinLedgerEntry {
  id: string;
  campaign_id: string | null;
  entry_type: 'earning' | 'withdrawal' | 'adjustment';
  amount: number;
  status: 'pending' | 'approved' | 'rejected' | 'requested' | 'settled';
  reference: string;
  notes: string;
  created_at: string;
}

interface Withdrawal {
  id: string;
  amount: number;
  status: string;
  reference: string;
  review_note: string;
  created_at: string;
}

interface PartnerWorkspaceData {
  user: PartnerProfile;
  campaigns: PartnerCampaign[];
  proofs: PartnerProof[];
  stockHistory: StockMovement[];
  handovers: StockHandover[];
  requests: CampaignRequest[];
  damageReports: DamageReport[];
  ledger: CoinLedgerEntry[];
  withdrawals: Withdrawal[];
  inventory: PartnerInventory;
  coinSummary: {
    balance: number;
    totalEarned: number;
    totalWithdrawn: number;
    pendingApproval: number;
  };
  deliveriesToday: number;
}

interface PartnerApiResponse {
  message?: string;
  authenticated?: boolean;
  user?: PartnerProfile;
  proofId?: string;
  submitted?: boolean;
  requestId?: string;
  [key: string]: unknown;
}

async function partnerApi<T extends PartnerApiResponse>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  let data: T;
  try {
    data = await response.json() as T;
  } catch {
    throw new Error('The partner service returned an unreadable response.');
  }
  if (!response.ok) throw new Error(data.message || 'The request could not be completed.');
  return data;
}

function PageHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <header className="nwg-page-heading">
      <p className="nwg-eyebrow">{eyebrow}</p>
      <h1 id="partner-workspace-page-title">{title}</h1>
      <p>{description}</p>
    </header>
  );
}

function CardHeading({ icon: Icon, title, description, trailing }: {
  icon: LucideIcon;
  title: string;
  description?: string;
  trailing?: ReactNode;
}) {
  return (
    <div className="nwg-card-heading">
      <div className="nwg-card-heading-main">
        <Icon size={20} aria-hidden="true" />
        <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
      </div>
      {trailing}
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const labels: Record<string, string> = {
    pending: 'Pending',
    approved: 'Approved',
    needs_correction: 'Needs correction',
    correction_requested: 'Correction requested',
    rejected: 'Rejected',
    fulfilled: 'Fulfilled',
    requested: 'Requested',
    settled: 'Settled',
    active: 'Active',
    paused: 'Paused',
    completed: 'Completed',
    resolved: 'Resolved',
  };
  return <span className={`nwg-status nwg-status-${status}`}>{labels[status] || status.replaceAll('_', ' ')}</span>;
}

function EmptyState({ icon: Icon, title, detail }: { icon: LucideIcon; title: string; detail: string }) {
  return <div className="nwg-empty"><Icon size={25} aria-hidden="true" /><strong>{title}</strong><p>{detail}</p></div>;
}

function MetricCard({ icon: Icon, label, value, detail, tone }: {
  icon: LucideIcon;
  label: string;
  value: string;
  detail: string;
  tone?: 'soft';
}) {
  return (
    <article className={`nwg-metric${tone ? ` nwg-metric-${tone}` : ''}`}>
      <span className="nwg-metric-icon"><Icon size={21} aria-hidden="true" /></span>
      <span className="nwg-metric-label">{label}</span>
      <strong>{value}</strong>
      <span className="nwg-metric-detail">{detail}</span>
    </article>
  );
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-IN').format(value);
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function campaignName(data: PartnerWorkspaceData, campaignId: string | null): string {
  return data.campaigns.find((assignment) => assignment.campaign.id === campaignId)?.campaign.name || 'Independent delivery';
}

function getInitials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() || '').join('') || 'P';
}

function PartnerAvatar({ profile, className }: { profile: PartnerProfile; className: string }) {
  return profile.avatarUrl
    ? <img className={className} src={profile.avatarUrl} alt="" />
    : <span className={className} aria-hidden="true">{getInitials(profile.fullName)}</span>;
}

function DashboardSection({ data, onNavigate }: {
  data: PartnerWorkspaceData;
  onNavigate: (section: SectionId) => void;
}) {
  const recent = data.proofs.slice(0, 5);
  const activity = useMemo(() => buildPartnerWorkspaceActivity(data).slice(0, 6), [data]);
  const coinProgress = Math.min(100, Math.round((data.coinSummary.balance / 100000) * 100));
  return (
    <section className="nwg-screen nwg-dashboard-screen" aria-labelledby="partner-workspace-page-title">
      <PageHeading eyebrow="Dashboard" title={`Welcome, ${data.user.fullName.split(/\s+/)[0] || 'Partner'}`}
        description="Your WildCard inventory, independent deliveries, proof reviews, and NGA Coin activity." />
      <div className="nwg-dashboard-hero">
        <article className="nwg-active-campaign nwg-independent-overview">
          <div className="nwg-inline-heading"><Package size={21} /><strong>WildCard Inventory</strong>
            <StatusPill status={data.inventory.available === 0 ? 'out_of_stock' :
              data.inventory.available <= 10 ? 'low_stock' : 'active'} />
          </div>
          <div className="nwg-independent-stock">
            <span>Available WildCards</span><strong>{formatNumber(data.inventory.available)}</strong>
          </div>
          <div className="nwg-independent-overview-metrics">
            <span>Reserved<strong>{formatNumber(data.inventory.reserved)}</strong></span>
            <span>Total received<strong>{formatNumber(data.inventory.totalReceived)}</strong></span>
            <span>Approved deliveries<strong>{formatNumber(data.inventory.delivered)}</strong></span>
          </div>
          <div className="nwg-independent-actions">
            <button type="button" className="nwg-button nwg-button-light" onClick={() => onNavigate('proof')}>
              <Camera size={15} />Submit Delivery Proof
            </button>
            <button type="button" className="nwg-button nwg-button-secondary" onClick={() => onNavigate('inventory')}>
              <Package size={15} />Request Restock
            </button>
          </div>
        </article>
        <article className="nwg-card nwg-daily-progress">
          <div className="nwg-progress-heading"><div className="nwg-inline-heading"><CheckCircle2 size={21} /><strong>Delivery & earnings</strong></div>
            <div className="nwg-progress-numbers"><strong>{formatNumber(data.deliveriesToday)}</strong><span>Deliveries completed today</span></div>
          </div>
          <div className="nwg-summary-balance">
            <span>Available NGA Coins</span>
            <strong><Coins size={18} />{formatNumber(data.coinSummary.balance)}</strong>
            <small>{formatNumber(data.proofs.filter((proof) => proof.status === 'pending').length)} proof(s) awaiting owner review</small>
          </div>
          <div className="nwg-dashboard-restock-status">
            Restock status: <strong>{data.requests.find((request) => request.request_type === 'additional_stock')?.status || 'No request'}</strong>
          </div>
        </article>
      </div>

      <div className="nwg-dashboard-stats">
        <MetricCard icon={Package} label="Delivery stock" value={formatNumber(data.inventory.available)}
          detail="Available WildCards" tone="soft" />
        <MetricCard icon={CheckCircle2} label="Approved" value={formatNumber(data.inventory.delivered)} detail="Cards delivered" />
        <MetricCard icon={Clock3} label="Pending" value={formatNumber(data.inventory.reserved)} detail="Cards reserved for review" />
        <MetricCard icon={Coins} label="NGA Coins" value={formatNumber(data.coinSummary.balance)} detail="Available balance" />
      </div>
      <div className="nwg-dashboard-submit">
        <div><strong>Finished a WildCard delivery?</strong><span>Submit a clear proof photo for owner review and receive 1,000 NGA Coins after approval.</span></div>
        <button type="button" className="nwg-button nwg-button-primary" onClick={() => onNavigate('proof')}>
          <Camera size={16} />Submit proof<ArrowRight size={15} />
        </button>
      </div>

      <div className="nwg-dashboard-lower">
        <section className="nwg-card nwg-table-card nwg-recent-deliveries">
          <CardHeading icon={Layers} title="Recent deliveries"
            trailing={<button type="button" className="nwg-link-button" onClick={() => onNavigate('proof')}>View all <ArrowRight size={15} /></button>} />
          {recent.length ? <>
            <div className="nwg-table-scroll"><table className="nwg-table">
              <thead><tr><th>Business</th><th>Delivery address</th><th>Date submitted</th><th>Status</th><th>NGA Coins</th><th>Location</th><th>Photo</th></tr></thead>
              <tbody>{recent.map((proof) => {
                return <tr key={proof.id}>
                  <td><strong>{proof.business_name || campaignName(data, proof.campaign_id)}</strong></td>
                  <td>{proof.delivery_address || campaignName(data, proof.campaign_id)}</td>
                  <td>{formatDate(proof.submitted_at)}</td>
                  <td><StatusPill status={proof.status} /></td>
                  <td>{proof.status === 'approved' ? `${formatNumber(proof.coins)} NGA Coins` : '—'}</td>
                  <td>{proof.latitude !== null && proof.longitude !== null
                    ? <a className="nwg-photo-link" href={`https://www.google.com/maps?q=${proof.latitude},${proof.longitude}`}
                      target="_blank" rel="noreferrer">View Location</a> : '—'}</td>
                  <td><a className="nwg-photo-link" href={proof.photoUrl} target="_blank" rel="noreferrer">View photo</a></td>
                </tr>;
              })}</tbody>
            </table></div>
            <div className="nwg-delivery-cards">{recent.map((proof) => {
              return <article className="nwg-delivery-card" key={proof.id}>
                <strong className="nwg-delivery-business">{proof.business_name || campaignName(data, proof.campaign_id)}</strong>
                <address>{proof.delivery_address || 'Address not provided in legacy record'}</address>
                <small className="nwg-delivery-date">Submitted {formatDate(proof.submitted_at)}</small>
                <div className="nwg-delivery-meta">
                  <StatusPill status={proof.status} />
                  <b>{proof.status === 'approved' ? `${formatNumber(proof.coins)} NGA Coins earned` : proof.status === 'pending' ? 'Coins after approval' : 'No coins awarded'}</b>
                </div>
                {proof.latitude !== null && proof.longitude !== null && <a className="nwg-photo-link"
                  href={`https://www.google.com/maps?q=${proof.latitude},${proof.longitude}`} target="_blank" rel="noreferrer">View location</a>}
                <a className="nwg-photo-link" href={proof.photoUrl} target="_blank" rel="noreferrer">View private proof photo</a>
              </article>;
            })}</div>
          </> : <EmptyState icon={FileCheck2} title="No deliveries submitted yet"
            detail="Submit your delivery details and photo. The owner reviews each proof before the reward is credited." />}
        </section>
        <aside className="nwg-card nwg-quick-summary">
          <CardHeading icon={BarChart3} title="Quick summary"
            description="Your current partner workspace totals." />
          <div className="nwg-summary-balance">
            <span>Available NGA Coins</span>
            <strong><Coins size={18} />{formatNumber(data.coinSummary.balance)}</strong>
            <div className="nwg-summary-progress" role="progressbar" aria-label="Withdrawal threshold progress"
              aria-valuenow={coinProgress} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${coinProgress}%` }} />
            </div>
            <small>{coinProgress}% of the 100,000 coin minimum withdrawal threshold</small>
          </div>
          <dl className="nwg-summary-list">
            <div><dt>Total earned</dt><dd>{formatNumber(data.coinSummary.totalEarned)}</dd></div>
            <div><dt>Pending coin approval</dt><dd>{formatNumber(data.coinSummary.pendingApproval)}</dd></div>
            <div><dt>Pending proofs</dt><dd>{formatNumber(data.proofs.filter((proof) => proof.status === 'pending').length)}</dd></div>
          </dl>
          <button type="button" className="nwg-button nwg-button-primary nwg-summary-link" onClick={() => onNavigate('earnings')}>
            <Wallet size={16} />View earnings <ArrowRight size={15} />
          </button>
        </aside>
      </div>

      <section className="nwg-card nwg-activity-card">
        <CardHeading icon={Activity} title="Recent activity"
          description="Latest proof, stock, request, damage, and coin ledger updates." />
        {activity.length ? <div className="nwg-activity-list">{activity.map((item) => (
          <article className="nwg-activity-row" key={item.id}>
            <span className="nwg-activity-icon"><Activity size={16} /></span>
            <div className="nwg-activity-copy"><strong>{item.type}</strong><span>{item.details}</span></div>
            <time>{formatDate(item.createdAt)}</time><StatusPill status={item.status} />
          </article>
        ))}</div> : <EmptyState icon={Activity} title="No activity yet"
          detail="Your actual proof submissions, stock movements, requests, and coin activity will appear here." />}
      </section>
    </section>
  );
}

function PartnerInventorySection({
  data,
  onNavigate,
  onRefresh,
}: {
  data: PartnerWorkspaceData;
  onNavigate: (section: SectionId) => void;
  onRefresh: () => Promise<void>;
}) {
  const [requestOpen, setRequestOpen] = useState(false);
  const [quantity, setQuantity] = useState('10');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const requests = data.requests.filter((request) => request.request_type === 'additional_stock');
  const hasPendingRequest = requests.some((request) => request.status === 'pending');
  const canRequest = data.inventory.available <= 10;

  const submitRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const requestedQuantity = Number(quantity);
    if (!Number.isSafeInteger(requestedQuantity) || requestedQuantity < 1 || requestedQuantity > 100) {
      setError('Choose a whole-card quantity between 1 and 100.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await partnerApi('/api/partners/restock-requests', {
        method: 'POST',
        body: JSON.stringify({ quantity: requestedQuantity, reason: reason.trim() }),
      });
      setReason('');
      setRequestOpen(false);
      setMessage('Your WildCard restock request was sent to the owner.');
      await onRefresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'The restock request could not be submitted.');
    } finally {
      setBusy(false);
    }
  };

  return <section className="nwg-card nwg-inventory-panel" aria-labelledby="nwg-inventory-title">
    <CardHeading icon={Package} title="WildCard Inventory"
      description="Physical cards are separate from NGA Coins. Pending proof submissions reserve one card each."
      trailing={<button type="button" className="nwg-link-button" onClick={() => onNavigate('proof')}>
        <Camera size={15} /> Submit Delivery Proof
      </button>} />
    {data.inventory.available === 0
      ? <p className="nwg-inventory-alert is-empty" role="status"><AlertTriangle size={17} /> Out of stock. Request a restock before submitting another delivery proof.</p>
      : data.inventory.available <= 10
        ? <p className="nwg-inventory-alert is-low" role="status"><AlertTriangle size={17} /> Low stock: {formatNumber(data.inventory.available)} WildCards available.</p>
        : null}
    <div className="nwg-inventory-metrics">
      <MetricCard icon={Package} label="Total cards received" value={formatNumber(data.inventory.totalReceived)} detail="Lifetime physical stock" />
      <MetricCard icon={CheckCircle2} label="Available cards" value={formatNumber(data.inventory.available)} detail="Ready for delivery" tone="soft" />
      <MetricCard icon={CheckCircle2} label="Successfully delivered" value={formatNumber(data.inventory.delivered)} detail="Approved proof submissions" />
      <MetricCard icon={Clock3} label="Reserved" value={formatNumber(data.inventory.reserved)} detail="Pending proof submissions" />
      <MetricCard icon={AlertTriangle} label="Damaged or returned" value={formatNumber(data.inventory.damaged + data.inventory.returned)} detail={`${formatNumber(data.inventory.damaged)} damaged/lost · ${formatNumber(data.inventory.returned)} returned`} />
    </div>
    <div className="nwg-inventory-progress">
      <div><strong>Delivery progress</strong><span>{formatNumber(data.inventory.delivered)} of {formatNumber(data.inventory.totalReceived)} received cards</span></div>
      <div className="nwg-progress-track" role="progressbar" aria-label="WildCard delivery progress"
        aria-valuenow={data.inventory.progressPercent} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${data.inventory.progressPercent}%` }} />
      </div>
      <p>Reward per approved delivery: <strong>1,000 NGA Coins</strong>. Pending or rejected proofs earn no coins.</p>
    </div>
    <div className="nwg-inventory-actions">
      <button type="button" className="nwg-button nwg-button-secondary"
        disabled={!canRequest || hasPendingRequest}
        aria-expanded={requestOpen}
        onClick={() => setRequestOpen((open) => !open)}>
        <Package size={16} />{hasPendingRequest ? 'Restock request pending' : 'Request Restock'}
      </button>
      <button type="button" className="nwg-button nwg-button-primary" onClick={() => onNavigate('proof')}>
        <Camera size={16} />Submit Delivery Proof
      </button>
      {!canRequest && <span>Restock requests are available when 10 or fewer cards remain.</span>}
    </div>
    {requestOpen && <form className="nwg-inline-form nwg-restock-form" onSubmit={(event) => void submitRequest(event)}>
      <p>Available stock now: <strong>{formatNumber(data.inventory.available)}</strong></p>
      <label>Requested quantity
        <input type="number" min="1" max="100" step="1" required value={quantity}
          onChange={(event) => setQuantity(event.target.value)} />
      </label>
      <label>Reason (optional)
        <textarea maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)}
          placeholder="Add a note for the owner." />
      </label>
      <button type="submit" className="nwg-button nwg-button-primary" disabled={busy || hasPendingRequest}>
        <Send size={15} />{busy ? 'Submitting…' : 'Submit Request'}
      </button>
    </form>}
    {error && <p className="nwg-feedback is-error" role="alert">{error}</p>}
    {message && <p className="nwg-feedback" role="status">{message}</p>}
    <div className="nwg-restock-history">
      <strong>Restock request history</strong>
      {requests.length ? requests.slice(0, 5).map((request) => <article key={request.id} className="nwg-request-row">
        <span className="nwg-request-icon"><Package size={18} /></span>
        <div><strong>{request.stock_quantity === null ? 'Restock request' : `${formatNumber(request.stock_quantity)} cards requested`}</strong>
          <p>{request.details}</p>{request.review_note && <small>Owner response: {request.review_note}</small>}</div>
        <time>{formatDate(request.created_at)}</time><StatusPill status={request.status} />
      </article>) : <p className="nwg-muted nwg-no-records">No restock requests yet.</p>}
    </div>
  </section>;
}

function IndependentInventorySection({ data, onNavigate, onRefresh }: {
  data: PartnerWorkspaceData;
  onNavigate: (section: SectionId) => void;
  onRefresh: () => Promise<void>;
}) {
  const [damageCardId, setDamageCardId] = useState('');
  const [damageType, setDamageType] = useState('damaged');
  const [damageDetails, setDamageDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [handoverBusyId, setHandoverBusyId] = useState('');
  const [discrepancyHandoverId, setDiscrepancyHandoverId] = useState('');
  const [discrepancyQuantity, setDiscrepancyQuantity] = useState('');
  const [discrepancyNote, setDiscrepancyNote] = useState('');

  const submitDamage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await partnerApi('/api/partners/damage-reports', {
        method: 'POST',
        body: JSON.stringify({ cardId: damageCardId, issueType: damageType, details: damageDetails }),
      });
      setDamageCardId('');
      setDamageDetails('');
      setMessage('Your damage or loss report was sent to the owner.');
      await onRefresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The report could not be submitted.');
    } finally {
      setBusy(false);
    }
  };

  const stockRows = useMemo(() => {
    let balance = 0;
    return [...data.stockHistory].sort((left, right) =>
      Date.parse(left.created_at) - Date.parse(right.created_at) || left.id.localeCompare(right.id))
      .map((movement) => {
        balance += movement.quantity;
        return { ...movement, balance };
      }).reverse().slice(0, 100);
  }, [data.stockHistory]);
  const restockRequests = data.requests.filter((request) => request.request_type === 'additional_stock');
  const pendingHandovers = data.handovers.filter((handover) =>
    handover.acknowledgement_status === 'awaiting_partner' ||
    handover.acknowledgement_status === 'discrepancy_reported');

  const acknowledgeHandover = async (handoverId: string) => {
    setHandoverBusyId(handoverId);
    setError('');
    setMessage('');
    try {
      await partnerApi(`/api/partners/stock-handovers/${encodeURIComponent(handoverId)}/acknowledge`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setMessage('Card receipt acknowledged. The received quantity is now available in your inventory.');
      await onRefresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The card receipt could not be acknowledged.');
    } finally {
      setHandoverBusyId('');
    }
  };

  const reportHandoverDiscrepancy = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const quantity = Number(discrepancyQuantity);
    if (!discrepancyHandoverId || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100 ||
      discrepancyNote.trim().length < 3 || discrepancyNote.trim().length > 500) {
      setError('Enter the whole-card quantity you physically received and explain the difference.');
      return;
    }
    setHandoverBusyId(discrepancyHandoverId);
    setError('');
    setMessage('');
    try {
      await partnerApi(`/api/partners/stock-handovers/${encodeURIComponent(discrepancyHandoverId)}/discrepancy`, {
        method: 'POST',
        body: JSON.stringify({ receivedQuantity: quantity, note: discrepancyNote.trim() }),
      });
      setDiscrepancyHandoverId('');
      setDiscrepancyQuantity('');
      setDiscrepancyNote('');
      setMessage('Your reported quantity is saved. The handover is awaiting administrator review.');
      await onRefresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The quantity discrepancy could not be reported.');
    } finally {
      setHandoverBusyId('');
    }
  };

  return <section className="nwg-screen nwg-inventory-screen" aria-labelledby="partner-workspace-page-title">
    <PageHeading eyebrow="WildCard inventory" title="WildCard Inventory"
      description="Track your physical cards, request a restock, report damage, and review stock history." />
    <PartnerInventorySection data={data} onRefresh={onRefresh} onNavigate={onNavigate} />
    {pendingHandovers.length > 0 && <section className="nwg-card nwg-handover-card" aria-labelledby="partner-handover-title">
      <CardHeading icon={Package} title="Card handovers awaiting your receipt" />
      <p>Only confirm cards you have physically received. Cards are not usable until your receipt is confirmed or an administrator records an offline confirmation.</p>
      {pendingHandovers.map((handover) => <article key={handover.id} className="nwg-handover-row">
        <div><strong>{formatNumber(handover.effective_quantity)} WildCards</strong>
          <span>Handed over {formatDate(handover.handed_over_at)}</span>
          {handover.handover_source === 'manual_offline' && <small>Your NearGrow Ads administrator recorded a physical handover of {formatNumber(handover.effective_quantity)} WildCard cards to your account.</small>}
          <small>{handover.note}</small>
          {handover.acknowledgement_status === 'discrepancy_reported' &&
            <small>Reported receipt: {formatNumber(handover.partner_received_quantity || 0)} cards. Your discrepancy is awaiting administrator review.</small>}
        </div>
        {handover.acknowledgement_status === 'awaiting_partner'
          ? <div className="nwg-handover-actions">
            <button type="button" className="nwg-button nwg-button-primary" disabled={Boolean(handoverBusyId)}
              onClick={() => void acknowledgeHandover(handover.id)}>
              {handoverBusyId === handover.id ? 'Saving…' : 'Acknowledge receipt'}
            </button>
            <button type="button" className="nwg-button nwg-button-secondary"
              disabled={Boolean(handoverBusyId)} onClick={() => {
                setError('');
                setMessage('');
                setDiscrepancyHandoverId((current) => current === handover.id ? '' : handover.id);
                setDiscrepancyQuantity(String(handover.effective_quantity));
                setDiscrepancyNote('');
              }}>Report quantity discrepancy</button>
          </div>
          : <StatusPill status="discrepancy_reported" />}
        {handover.proofUrl && <a className="nwg-photo-link" href={handover.proofUrl} target="_blank" rel="noreferrer">View handover receipt</a>}
        {discrepancyHandoverId === handover.id && <form className="nwg-inline-form nwg-handover-discrepancy-form"
          onSubmit={(event) => void reportHandoverDiscrepancy(event)}>
          <label>Quantity physically received
            <input type="number" min="1" max="100" step="1" required value={discrepancyQuantity}
              onChange={(event) => setDiscrepancyQuantity(event.target.value)} />
          </label>
          <label>What differs?
            <textarea minLength={3} maxLength={500} required value={discrepancyNote}
              onChange={(event) => setDiscrepancyNote(event.target.value)} />
          </label>
          <button type="submit" className="nwg-button nwg-button-primary" disabled={Boolean(handoverBusyId)}>
            {handoverBusyId === handover.id ? 'Saving…' : 'Submit discrepancy'}
          </button>
        </form>}
      </article>)}
      {error && <p className="nwg-feedback is-error" role="alert">{error}</p>}
      {message && <p className="nwg-feedback" role="status">{message}</p>}
    </section>}
    {data.handovers.length > 0 && <section className="nwg-card nwg-restock-history" aria-labelledby="partner-handover-history-title">
      <CardHeading icon={Package} title="Handover History"
        description="Recorded physical handovers and their separate partner or administrator confirmation status." />
      {data.handovers.map((handover) => <article key={handover.id} className="nwg-request-row nwg-handover-history-row">
        <span className="nwg-request-icon"><Package size={18} /></span>
        <div><strong>{formatNumber(handover.effective_quantity)} cards · {handover.handover_source === 'manual_offline' ? 'Manual offline' : 'Allocated handover'}</strong>
          <p>{formatDate(handover.handed_over_at)} · {handover.note}</p>
          {handover.admin_confirmation_note && <small>Administrator confirmation: {handover.admin_confirmation_note}</small>}
          {handover.partner_discrepancy_note && <small>Your discrepancy: {handover.partner_discrepancy_note}</small>}
          {handover.proofUrl && <a className="nwg-photo-link" href={handover.proofUrl} target="_blank" rel="noreferrer">View handover receipt</a>}</div>
        <StatusPill status={handover.acknowledgement_status} />
      </article>)}
    </section>}
    <section className="nwg-card nwg-table-card nwg-stock-history">
      <CardHeading icon={Package} title="Stock Movement History"
        description="Audited issues, restocks, deliveries, returns, and adjustments." />
      {stockRows.length ? <>
        <div className="nwg-table-scroll"><table className="nwg-table">
          <thead><tr><th>Date & time</th><th>Activity</th><th>Quantity</th><th>Balance</th><th>Notes</th></tr></thead>
          <tbody>{stockRows.map((movement) => <tr key={movement.id}>
            <td>{formatDate(movement.created_at)}</td><td>{movement.movement_type.replaceAll('_', ' ')}</td>
            <td className={movement.quantity < 0 ? 'nwg-negative' : 'nwg-positive'}>
              {movement.quantity > 0 ? '+' : ''}{movement.quantity}</td>
            <td>{movement.balance}</td><td>{movement.notes || '—'}</td>
          </tr>)}</tbody>
        </table></div>
        <div className="nwg-stock-cards">{stockRows.slice(0, 20).map((movement) => <article className="nwg-stock-card" key={movement.id}>
          <div><strong>{movement.movement_type.replaceAll('_', ' ')}</strong><time>{formatDate(movement.created_at)}</time></div>
          <p>{movement.notes || 'Stock movement recorded'}</p>
          <span className={movement.quantity < 0 ? 'nwg-negative' : 'nwg-positive'}>
            {movement.quantity > 0 ? '+' : ''}{movement.quantity} cards · balance {movement.balance}
          </span>
        </article>)}</div>
      </> : <EmptyState icon={Package} title="No stock movements yet"
        detail="Real stock issues, delivery consumption, and adjustments will appear here." />}
    </section>
    <section className="nwg-card nwg-damage-card">
      <CardHeading icon={AlertTriangle} title="Report Damaged or Lost Cards"
        description="Submit a report without a campaign or assigned area. The owner will review it before stock is adjusted." />
      {data.damageReports.length > 0 && <div className="nwg-damage-history">
        {data.damageReports.slice(0, 5).map((report) => <div key={report.id}>
          <span>{report.card_id || report.issue_type.replaceAll('_', ' ')}</span><StatusPill status={report.status} />
        </div>)}
      </div>}
      <form className="nwg-form" onSubmit={(event) => void submitDamage(event)}>
        <div className="nwg-form-two">
          <label>Card ID (optional)<input value={damageCardId} maxLength={80}
            onChange={(event) => setDamageCardId(event.target.value)} placeholder="e.g., WC-04217" /></label>
          <label>Issue type<select value={damageType} onChange={(event) => setDamageType(event.target.value)}>
            <option value="damaged">Damaged</option><option value="lost">Lost</option>
            <option value="unusable">Unusable</option><option value="other">Other</option>
          </select></label>
        </div>
        <label>Details (optional)<textarea value={damageDetails} maxLength={1000}
          onChange={(event) => setDamageDetails(event.target.value)} placeholder="Share a brief note about the issue." /></label>
        <button type="submit" className="nwg-button nwg-button-primary" disabled={busy}>
          <Send size={15} />{busy ? 'Submitting…' : 'Submit report'}
        </button>
      </form>
      {(error || message) && <p className={`nwg-feedback${error ? ' is-error' : ''}`} role={error ? 'alert' : 'status'}>{error || message}</p>}
    </section>
    <details className="nwg-card nwg-historical-campaigns">
      <summary>Historical campaign activity</summary>
      <p>Existing campaign assignments and records are retained for reference. Independent deliveries, inventory, and restocks do not require campaign participation.</p>
      <CampaignsSection data={data} onRefresh={onRefresh} />
      <div className="nwg-restock-history">
        <strong>Restock request history</strong>
        {restockRequests.length ? restockRequests.map((request) => <article key={request.id} className="nwg-request-row">
          <span className="nwg-request-icon"><Package size={18} /></span>
          <div><strong>{request.stock_quantity === null ? 'Restock request' : `${formatNumber(request.stock_quantity)} cards requested`}</strong>
            <p>{request.details}</p>{request.review_note && <small>Owner response: {request.review_note}</small>}</div>
          <time>{formatDate(request.created_at)}</time><StatusPill status={request.status} />
        </article>) : <p className="nwg-muted nwg-no-records">No restock requests yet.</p>}
      </div>
    </details>
  </section>;
}

function MapPanel({ campaign }: { campaign?: PartnerCampaign }) {
  if (!campaign) {
    return <section className="nwg-card nwg-map-card">
      <EmptyState icon={MapPin} title="No assigned locations"
        detail="A campaign map and assigned shops will appear here after an assignment is made." />
    </section>;
  }
  const latitude = campaign?.campaign.map_center_latitude;
  const longitude = campaign?.campaign.map_center_longitude;
  const hasMapCenter = typeof latitude === 'number' && typeof longitude === 'number';
  const mapUrl = hasMapCenter
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${longitude - 0.025}%2C${latitude - 0.018}%2C${longitude + 0.025}%2C${latitude + 0.018}&layer=mapnik&marker=${latitude}%2C${longitude}`
    : undefined;
  const area = campaign?.campaign.area || 'Assigned campaign area';
  return (
    <section className="nwg-card nwg-map-card">
      {mapUrl ? <>
        <iframe title={`Assigned campaign area: ${area}`} src={mapUrl} loading="lazy"
          referrerPolicy="no-referrer" />
        <div className="nwg-map-caption"><MapPin size={15} /><span>Campaign area: <strong>{area}</strong></span>
          <a href={`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=14/${latitude}/${longitude}`}
            target="_blank" rel="noreferrer">View larger map <ArrowRight size={13} /></a></div>
        <small className="nwg-map-attribution">© OpenStreetMap contributors</small>
      </> : <div className="nwg-map-unavailable"><MapPin size={27} />
        <strong>{area}</strong>
        <span>Map coordinates will appear when provided for this campaign.</span></div>}
    </section>
  );
}

function CampaignsSection({ data, onRefresh }: { data: PartnerWorkspaceData; onRefresh: () => Promise<void> }) {
  const [selectedId, setSelectedId] = useState('');
  const [requestType, setRequestType] = useState('update_locality');
  const [requestDetails, setRequestDetails] = useState('');
  const [requestFormOpen, setRequestFormOpen] = useState(false);
  const [damageCardId, setDamageCardId] = useState('');
  const [damageType, setDamageType] = useState('damaged');
  const [damageDetails, setDamageDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const campaign = data.campaigns.find((item) => item.assignmentId === selectedId) || data.campaigns[0];
  const campaignRequests = campaign
    ? data.requests.filter((request) => request.assignment_id === campaign.assignmentId &&
      request.request_type !== 'additional_stock')
    : [];
  const campaignDamageReports = campaign
    ? data.damageReports.filter((report) => report.assignment_id === campaign.assignmentId)
    : [];
  const campaignStockHistory = data.stockHistory;
  const pendingCampaignProofs = campaign
    ? data.proofs.filter((proof) => proof.assignment_id === campaign.assignmentId && proof.status === 'pending').length
    : 0;
  const dailyProgress = campaign?.dailyTarget
    ? Math.min(100, Math.round(campaign.deliveriesToday / campaign.dailyTarget * 100))
    : 0;
  const targetMetricValue = campaign
    ? campaign.dailyTarget > 0 ? `${campaign.deliveriesToday} / ${campaign.dailyTarget}` : formatNumber(campaign.deliveriesToday)
    : '—';
  const targetMetricDetail = campaign
    ? campaign.dailyTarget > 0 ? 'Deliveries today' : 'No target configured'
    : 'No assigned campaign';
  const stockRows = useMemo(() => {
    let balance = 0;
    return [...campaignStockHistory]
      .sort((left, right) => {
        const timeDifference = Date.parse(left.created_at) - Date.parse(right.created_at);
        return (Number.isNaN(timeDifference) ? 0 : timeDifference) || left.id.localeCompare(right.id);
      })
      .map((movement) => {
        balance += movement.quantity;
        return { ...movement, balance };
      })
      .reverse()
      .slice(0, 30);
  }, [campaignStockHistory]);

  const submitRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!campaign) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await partnerApi('/api/partners/campaign-requests', {
        method: 'POST',
        body: JSON.stringify({ assignmentId: campaign.assignmentId, requestType, details: requestDetails }),
      });
      setRequestDetails('');
      setRequestFormOpen(false);
      setMessage('Your request was sent to the campaign owner.');
      await onRefresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The request could not be sent.'); }
    finally { setBusy(false); }
  };
  const submitDamage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!campaign) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await partnerApi('/api/partners/damage-reports', {
        method: 'POST',
        body: JSON.stringify({
          assignmentId: campaign.assignmentId, cardId: damageCardId,
          issueType: damageType, details: damageDetails,
        }),
      });
      setDamageCardId(''); setDamageDetails('');
      setMessage('Your damage report was sent to the campaign owner.');
      await onRefresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The report could not be sent.'); }
    finally { setBusy(false); }
  };

  return (
    <section className="nwg-screen nwg-campaign-screen" aria-labelledby="partner-workspace-page-title">
      <PageHeading eyebrow="Campaigns & daily targets" title="Campaigns & Daily Targets"
        description="Track active campaigns, meet your daily targets, manage stock, handle requests, and report damage." />
      {data.campaigns.length > 1 && <label className="nwg-campaign-select">Active assignment
        <select value={campaign?.assignmentId || ''} onChange={(event) => setSelectedId(event.target.value)}>
          {data.campaigns.map((item) => <option key={item.assignmentId} value={item.assignmentId}>{item.campaign.name}</option>)}
        </select><ChevronDown size={16} />
      </label>}
      <div className="nwg-campaign-metrics">
        <MetricCard icon={Gauge} label="Daily target" value={targetMetricValue} detail={targetMetricDetail} />
        <MetricCard icon={Package} label="Partner-wide stock" value={formatNumber(data.inventory.available)}
          detail="Available physical WildCards" tone="soft" />
        <MetricCard icon={Store} label="Assigned shops" value={campaign ? formatNumber(campaign.sites.length) : '—'}
          detail="Approved locations" />
        <MetricCard icon={Clock3} label="Pending proofs" value={formatNumber(pendingCampaignProofs)}
          detail="Awaiting review" />
      </div>
      <div className="nwg-campaign-overview">
        <section className="nwg-card nwg-assignment-card">
          {campaign ? <>
            <div className="nwg-assignment-title">
              <span className="nwg-icon-box"><Megaphone size={23} /></span>
              <StatusPill status={campaign.campaign.status} />
              <div><h2>{campaign.campaign.name}</h2><p>{campaign.campaign.description}</p></div>
            </div>
            <div className="nwg-assignment-details">
              <div><MapPin size={19} /><span>Locality<strong>{campaign.campaign.area}</strong></span></div>
              <div><CalendarDays size={19} /><span>Daily target<strong>{campaign.dailyTarget > 0
                ? `${campaign.deliveriesToday} / ${campaign.dailyTarget}` : 'Not configured'}</strong>
                {campaign.dailyTarget > 0 && <span className="nwg-progress-track" role="progressbar"
                  aria-label="Campaign daily target" aria-valuenow={campaign.deliveriesToday}
                  aria-valuemin={0} aria-valuemax={campaign.dailyTarget}>
                  <span style={{ width: `${dailyProgress}%` }} />
                </span>}</span></div>
              <div><Package size={19} /><span>Stock (WildCards)<strong>{data.inventory.available} available</strong>
                <small>{campaign.deliveriesToday} delivered today</small></span></div>
            </div>
            <div className="nwg-campaign-sites">
              <strong>Assigned shops ({campaign.sites.length})</strong>
              {campaign.sites.length ? campaign.sites.map((site) => (
                <span key={site.id}><MapPin size={14} /><span><strong>{site.name}</strong>{site.address ? ` · ${site.address}` : ''}</span></span>
              )) : <p>No shops have been assigned to this campaign.</p>}
            </div>
          </> : <EmptyState icon={Megaphone} title="No active campaign assigned"
            detail="Your campaign assignment and delivery locations will show here when they are available." />}
        </section>
        <MapPanel campaign={campaign} />
      </div>

      <div className="nwg-campaign-tools">
        <section className="nwg-card nwg-requests-card">
          <CardHeading icon={Package} title={`Requests (${campaignRequests.length})`}
            description="Partner or team requests related to your assigned campaign."
            trailing={campaign && <button type="button" className="nwg-link-button"
              aria-expanded={requestFormOpen} aria-controls="nwg-campaign-request-form"
              onClick={() => setRequestFormOpen((open) => !open)}>
              {requestFormOpen ? 'Cancel' : 'New request'}
            </button>} />
          {campaignRequests.length ? <div className="nwg-request-list">{campaignRequests.slice(0, 5).map((request) => (
            <article key={request.id} className="nwg-request-row">
              <span className="nwg-request-icon">{request.request_type === 'additional_stock' ? <Package size={18} /> : <FileCheck2 size={18} />}</span>
              <div><strong>{request.request_type.replaceAll('_', ' ')}</strong><p>{request.details}</p></div>
              <time>{formatDate(request.created_at)}</time><StatusPill status={request.status} />
            </article>
          ))}</div> : campaign && <p className="nwg-muted nwg-no-records">No requests have been submitted for this campaign.</p>}
          {campaign && requestFormOpen && <form id="nwg-campaign-request-form" className="nwg-inline-form"
            onSubmit={(event) => void submitRequest(event)}>
            <label>New request
              <select value={requestType} onChange={(event) => setRequestType(event.target.value)}>
                <option value="update_locality">Update locality</option>
                <option value="material_clarification">Material clarification</option>
              </select>
            </label>
            <label>Details<textarea required maxLength={1000} value={requestDetails}
              onChange={(event) => setRequestDetails(event.target.value)} placeholder="Tell the campaign owner what you need." /></label>
            <button type="submit" className="nwg-button nwg-button-primary" disabled={busy || requestDetails.trim().length < 3}>
              <Send size={15} />Send request
            </button>
          </form>}
          {!campaign && <p className="nwg-muted nwg-no-records">Requests will appear here after you receive a campaign assignment.</p>}
        </section>

        <section className="nwg-card nwg-damage-card">
          <CardHeading icon={AlertTriangle} title="Report Damage"
            description="Report a damaged, lost, or unusable WildCard." />
          {campaignDamageReports.length > 0 && <div className="nwg-damage-history">
            {campaignDamageReports.slice(0, 3).map((report) => <div key={report.id}>
              <span>{report.card_id || report.issue_type.replaceAll('_', ' ')}</span><StatusPill status={report.status} />
            </div>)}
          </div>}
          {campaign ? <form className="nwg-form" onSubmit={(event) => void submitDamage(event)}>
            <div className="nwg-form-two">
              <label>Card ID (optional)<input value={damageCardId} maxLength={80}
                onChange={(event) => setDamageCardId(event.target.value)} placeholder="e.g., WC-04217" /></label>
              <label>Issue type<select value={damageType} onChange={(event) => setDamageType(event.target.value)}>
                <option value="damaged">Damaged</option><option value="lost">Lost</option>
                <option value="unusable">Unusable</option><option value="other">Other</option>
              </select></label>
            </div>
            <label>Details (optional)<textarea value={damageDetails} maxLength={1000}
              onChange={(event) => setDamageDetails(event.target.value)} placeholder="Share a brief note about the issue." /></label>
            <button type="submit" className="nwg-button nwg-button-primary" disabled={busy}>
              <Send size={15} />Submit report
            </button>
          </form> : <p className="nwg-muted nwg-no-records">A campaign assignment is needed before reporting stock damage.</p>}
        </section>
      </div>
      {(message || error) && <p className={`nwg-feedback${error ? ' is-error' : ''}`} role={error ? 'alert' : 'status'}>{error || message}</p>}

      <section className="nwg-card nwg-table-card nwg-stock-history">
        <CardHeading icon={Package} title="Stock History"
          description={campaign ? `Stock movements for ${campaign.campaign.name}.` : 'Stock movements for your assigned campaigns.'} />
        {stockRows.length ? <>
          <div className="nwg-table-scroll"><table className="nwg-table">
          <thead><tr><th>Date & time</th><th>Activity</th><th>Quantity</th><th>Stock balance</th><th>Notes</th></tr></thead>
          <tbody>{stockRows.map((movement) => (
            <tr key={movement.id}>
              <td>{formatDate(movement.created_at)}</td>
              <td>{movement.movement_type.replaceAll('_', ' ')}</td>
              <td className={movement.quantity < 0 ? 'nwg-negative' : 'nwg-positive'}>
                {movement.quantity > 0 ? '+' : ''}{movement.quantity}</td>
              <td>{movement.balance}</td><td>{movement.notes || '—'}</td>
            </tr>
          ))}</tbody>
        </table></div>
          <div className="nwg-stock-cards">{stockRows.map((movement) => (
            <article className="nwg-stock-card" key={movement.id}>
              <div><strong>{movement.movement_type.replaceAll('_', ' ')}</strong><time>{formatDate(movement.created_at)}</time></div>
              <p>{movement.notes || 'Stock movement recorded'}</p>
              <span className={movement.quantity < 0 ? 'nwg-negative' : 'nwg-positive'}>
                {movement.quantity > 0 ? '+' : ''}{movement.quantity} cards · balance {movement.balance}
              </span>
            </article>
          ))}</div>
        </> : <EmptyState icon={Package} title="Stock history is empty"
          detail="Stock issues and approved deliveries will be recorded here." />}
      </section>
    </section>
  );
}

function ProofSection({ data, onRefresh }: { data: PartnerWorkspaceData; onRefresh: () => Promise<void> }) {
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessCategory, setBusinessCategory] = useState('');
  const [note, setNote] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [location, setLocation] = useState<{
    latitude: number;
    longitude: number;
    accuracy: number;
    capturedAt: string;
  } | null>(null);
  const [locationToken, setLocationToken] = useState('');
  const [locationSource, setLocationSource] = useState<'gps_reverse_geocoded' | 'gps_manual' | 'manual_no_gps'>('manual_no_gps');
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [selectedProof, setSelectedProof] = useState<PartnerProof | null>(null);
  const [correctingProofId, setCorrectingProofId] = useState('');
  const [correctionRequestNote, setCorrectionRequestNote] = useState('');
  const submissionIdempotency = useRef<{ fingerprint: string; key: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (cameraStream && videoRef.current) videoRef.current.srcObject = cameraStream;
  }, [cameraStream]);
  useEffect(() => () => cameraStream?.getTracks().forEach((track) => track.stop()), [cameraStream]);

  const startCamera = async () => {
    setCameraError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Live camera access requires HTTPS and a supported browser.');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
      setCameraStream(stream);
    } catch (reason) {
      setCameraError(reason instanceof Error ? reason.message : 'Camera access was not available. Use the photo picker instead.');
    }
  };
  const capturePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth || !video.videoHeight) {
      setCameraError('Wait for the camera preview, then capture the photo.');
      return;
    }
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    const captured = canvas.toDataURL('image/jpeg', 0.86);
    if (captured.length > 2.85 * 1024 * 1024) {
      setCameraError('This photo is larger than 2 MB. Move closer and capture again.');
      return;
    }
    setPhotoDataUrl(captured);
    cameraStream?.getTracks().forEach((track) => track.stop());
    setCameraStream(null);
  };
  const choosePhoto = async (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setError('Choose a JPEG, PNG, or WebP photo up to 2 MB.');
      return;
    }
    setError('');
    const reader = new FileReader();
    reader.onload = () => setPhotoDataUrl(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => setError('The selected proof photo could not be read.');
    reader.readAsDataURL(file);
  };
  const captureLocation = () => {
    setError('');
    setLocationError('');
    setLocation(null);
    setLocationToken('');
    setLocationSource('manual_no_gps');
    setDeliveryAddress('');
    if (!navigator.geolocation) {
      setLocationError('Location access is not available in this browser. Enter the delivery address manually.');
      return;
    }
    setLocationLoading(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords, timestamp }) => {
        const capturedAt = new Date(Number.isFinite(timestamp) ? timestamp : Date.now()).toISOString();
        const captured = {
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
          capturedAt,
        };
        setLocation(captured);
        setLocationToken('');
        setLocationSource('gps_manual');
        setDeliveryAddress('');
        try {
          const result = await partnerApi<{ address: string; token: string }>('/api/partners/reverse-geocode', {
            method: 'POST',
            body: JSON.stringify({
              latitude: captured.latitude,
              longitude: captured.longitude,
              accuracy: captured.accuracy,
              capturedAt: captured.capturedAt,
            }),
          });
          setDeliveryAddress(result.address);
          setLocationToken(result.token);
          setLocationSource('gps_reverse_geocoded');
        } catch (reason) {
          setLocationError(reason instanceof Error
            ? `${reason.message} Your coordinates are retained; enter the address manually or retry.`
            : 'Address lookup failed. Your coordinates are retained; enter the address manually or retry.');
        } finally {
          setLocationLoading(false);
        }
      },
      (reason) => {
        setLocationLoading(false);
        setLocationToken('');
        setLocationSource('manual_no_gps');
        const message = reason.code === reason.PERMISSION_DENIED
          ? 'Location permission was denied. Enable location access for this site in your browser settings, then retry. You can enter the address manually.'
          : reason.code === reason.POSITION_UNAVAILABLE
            ? 'Your device could not determine a location. Check device location services and retry, or enter the address manually.'
            : 'Location capture timed out. Retry or enter the address manually.';
        setLocationError(message);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };
  const beginCorrection = (proof: PartnerProof) => {
    setCorrectingProofId(proof.id);
    setBusinessName(proof.business_name);
    setBusinessCategory(proof.business_category);
    setDeliveryAddress(proof.delivery_address);
    setNote(proof.note);
    setPhotoDataUrl('');
    setLocation(null);
    setLocationToken('');
    setLocationSource('manual_no_gps');
    setLocationError('');
    setCameraError('');
    setError('');
    setMessage('Choose a replacement photo. Recapture the location or confirm the address before resubmitting.');
    setSelectedProof(null);
    window.requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const submitProof = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (navigator.userAgent.includes('NearGrowAndroid/') && !location) {
      setError('Share your current location before submitting delivery proof.');
      return;
    }
    if (deliveryAddress.trim().length < 3 || !photoDataUrl) {
      setError('Enter the delivery location, and capture or choose a proof photo.');
      return;
    }
    setBusy(true); setError(''); setMessage('');
    const submission = {
      deliveryAddress: deliveryAddress.trim(),
      photoDataUrl,
      note,
      businessName,
      businessCategory,
      latitude: location?.latitude ?? null,
      longitude: location?.longitude ?? null,
      accuracy: location?.accuracy ?? null,
      capturedAt: location?.capturedAt ?? null,
      locationAddressSource: location ? locationSource : 'manual_no_gps',
      locationToken,
    };
    const fingerprint = JSON.stringify(submission);
    if (submissionIdempotency.current?.fingerprint !== fingerprint) {
      submissionIdempotency.current = { fingerprint, key: crypto.randomUUID() };
    }
    try {
      await partnerApi(correctingProofId
        ? `/api/partners/proofs/${encodeURIComponent(correctingProofId)}/resubmit`
        : '/api/partners/proofs', {
        method: 'POST',
        body: JSON.stringify({ ...submission, submissionKey: submissionIdempotency.current.key }),
      });
      setPhotoDataUrl('');
      setBusinessName('');
      setBusinessCategory('');
      setNote('');
      setDeliveryAddress('');
      setLocation(null);
      setLocationToken('');
      setLocationSource('manual_no_gps');
      setLocationError('');
      setCorrectingProofId('');
      submissionIdempotency.current = null;
      setMessage(correctingProofId
        ? 'Your corrected proof was resubmitted and is Pending owner review.'
        : 'Your delivery proof was submitted for owner review.');
      try {
        await onRefresh();
      } catch {
        setError('Your proof was saved, but the history could not be refreshed. Use Refresh or reopen this page to confirm its status.');
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The proof could not be submitted. Your entered details are retained so you can retry.');
    }
    finally { setBusy(false); }
  };
  const requestProofCorrection = async (proof: PartnerProof) => {
    if (correctionRequestNote.trim().length < 3) {
      setError('Enter a reason for requesting correction.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await partnerApi(`/api/partners/proofs/${encodeURIComponent(proof.id)}/request-correction`, {
        method: 'POST',
        body: JSON.stringify({ reason: correctionRequestNote.trim() }),
      });
      setCorrectionRequestNote('');
      setSelectedProof(null);
      setMessage('Your correction request was sent for admin review. The approved reward remains unchanged until an admin reopens it.');
      try {
        await onRefresh();
      } catch {
        setError('Your correction request was saved, but history could not be refreshed. Use Refresh or reopen this page.');
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The correction request could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const history = data.proofs.filter((proof) => filter === 'all' || proof.status === filter);
  const visibleHistory = showAllHistory ? history : history.slice(0, 3);
  return (
    <section className="nwg-screen nwg-proof-screen" aria-labelledby="partner-workspace-page-title">
      <PageHeading eyebrow="Delivery & proofs" title="Delivery & Proofs"
        description="Visit any local business, record the delivery location, and submit a clear photo for owner review." />
      <div className="nwg-proof-layout">
        <section className="nwg-card nwg-capture-card">
          <CardHeading icon={Camera} title="Capture proof" />
          <form ref={formRef} onSubmit={(event) => void submitProof(event)} className="nwg-form">
            {correctingProofId && <div className="nwg-correction-banner" role="status">
              <span>Correcting delivery {correctingProofId.slice(0, 8).toUpperCase()}. This is a new evidence revision; it will not reserve another card.</span>
              <button type="button" className="nwg-link-button" onClick={() => {
                if (!window.confirm('Discard the correction draft?')) return;
                setCorrectingProofId('');
                setBusinessName('');
                setBusinessCategory('');
                setDeliveryAddress('');
                setNote('');
                setPhotoDataUrl('');
                setLocation(null);
                setLocationToken('');
                setLocationSource('manual_no_gps');
                setMessage('');
                setError('');
                submissionIdempotency.current = null;
              }}>Cancel correction</button>
            </div>}
            <div className="nwg-location-picker nwg-delivery-location">
              <label><span className="nwg-location-label">Current Delivery Location <span className="nwg-required">*</span></span>
                <textarea required minLength={3} maxLength={500} value={deliveryAddress}
                  onChange={(event) => {
                    setDeliveryAddress(event.target.value);
                    setLocationToken('');
                    setLocationSource(location ? 'gps_manual' : 'manual_no_gps');
                  }} placeholder="Detected address will appear here. You can also enter it manually." />
              </label>
              <button type="button" className="nwg-location-button" onClick={captureLocation} disabled={locationLoading}>
                <LocateFixed size={16} />{locationLoading ? 'Detecting address…' : location ? 'Refresh Location' : 'Use My Location'}
              </button>
              <small role="status" aria-live="polite">{locationLoading ? 'Requesting GPS location…' : 'Location is captured only when requested. Coordinates are sent to OpenStreetMap Nominatim to resolve the address and stored with this proof.'}</small>
            </div>
            {locationError && <p className="nwg-feedback is-error" role="alert">{locationError}</p>}
            {location && <section className="nwg-location-confirmation" aria-label="GPS location evidence">
              <div className="nwg-location-confirmation-heading">
                <CheckCircle2 size={18} />
                <strong>{locationSource === 'gps_reverse_geocoded' ? 'Location captured successfully' : 'GPS captured · address needs confirmation'}</strong>
              </div>
              <p>{deliveryAddress || 'Address lookup failed. Enter the delivery address above or retry location detection.'}</p>
              <dl>
                <div><dt>GPS coordinates</dt><dd>{location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}</dd></div>
                <div><dt>Accuracy</dt><dd>±{Math.round(location.accuracy)} m</dd></div>
                <div><dt>Captured</dt><dd>{formatDate(location.capturedAt)}</dd></div>
              </dl>
              <iframe title="Delivery location map preview"
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${location.longitude - 0.006}%2C${location.latitude - 0.004}%2C${location.longitude + 0.006}%2C${location.latitude + 0.004}&layer=mapnik&marker=${location.latitude}%2C${location.longitude}`}
                loading="lazy" referrerPolicy="no-referrer" />
              <small>© OpenStreetMap contributors</small>
            </section>}
            <p className="nwg-camera-instructions">Take a clear photo of the completed in-store handover. Camera controls stay available before and after capture.</p>
            <div className="nwg-camera-frame">
              {photoDataUrl ? <img src={photoDataUrl} alt="Captured partner proof preview" /> :
                cameraStream ? <video ref={videoRef} autoPlay muted playsInline aria-label="Live camera preview" /> :
                  <div className="nwg-camera-placeholder">
                    <Camera size={30} /><strong>Camera preview</strong>
                  </div>}
              <canvas ref={canvasRef} className="nwg-hidden-canvas" />
              {cameraStream && <span className="nwg-live-label"><span />Live camera</span>}
              {photoDataUrl && <span className="nwg-live-label nwg-captured-label"><Check size={14} />Captured photo</span>}
            </div>
            <div className="nwg-camera-actions">
              {!photoDataUrl && !cameraStream && <button type="button" className="nwg-button nwg-button-secondary" onClick={() => void startCamera()}>
                <Camera size={16} />Start live camera
              </button>}
              {cameraStream && <button type="button" className="nwg-button nwg-button-primary" onClick={capturePhoto}>
                <Camera size={16} />Capture photo
              </button>}
              {photoDataUrl && <button type="button" className="nwg-button nwg-button-secondary"
                onClick={() => { setPhotoDataUrl(''); setCameraError(''); }}><Camera size={16} />Retake photo</button>}
              <label className="nwg-button nwg-button-secondary nwg-file-label"><Upload size={15} />Use photo
                <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment"
                  onChange={(event) => void choosePhoto(event.target.files?.[0])} />
              </label>
            </div>
            {cameraError && <p className="nwg-feedback is-error" role="alert">{cameraError}</p>}
            <label>Additional note (optional)<textarea value={note} maxLength={200}
              onChange={(event) => setNote(event.target.value)} placeholder="Add a short note for the reviewer." />
              <small className="nwg-char-count">{note.length} / 200</small>
            </label>
            <div className="nwg-form-end">
              <span className="nwg-muted">{correctingProofId
                ? 'The original delivery card and reward remain linked to this proof. A corrected revision returns to Pending review.'
                : data.inventory.available > 0
                  ? 'Deliver anywhere. One card is reserved on submit; 1,000 NGA Coins are credited only after approval.'
                  : 'No unreserved WildCards are available. Request a restock before submitting.'}</span>
              <button type="submit" className="nwg-button nwg-button-primary"
                disabled={busy || (navigator.userAgent.includes('NearGrowAndroid/') && !location) || deliveryAddress.trim().length < 3 ||
                  !photoDataUrl || (!correctingProofId && data.inventory.available <= 0)}>
                <Send size={15} />{busy ? 'Submitting…' : correctingProofId ? 'Correct and resubmit' : 'Submit Delivery Proof'}
              </button>
            </div>
          </form>
          {error && <p className="nwg-feedback is-error" role="alert">{error}</p>}
          {message && <p className="nwg-feedback" role="status">{message}</p>}
        </section>

        <section className="nwg-card nwg-review-card">
          <CardHeading icon={Clock3} title="Review history"
            trailing={<select aria-label="Filter proof history" value={filter} onChange={(event) => {
              setFilter(event.target.value); setShowAllHistory(false);
            }}>
              <option value="all">All deliveries</option><option value="pending">Pending</option>
              <option value="approved">Approved</option><option value="rejected">Rejected</option>
              <option value="needs_correction">Needs correction</option>
              <option value="correction_requested">Correction requested</option>
            </select>} />
          {history.length ? <div className="nwg-proof-history">
            {visibleHistory.map((proof) => {
              const rewardLabel = proof.status === 'approved'
                ? `${formatNumber(proof.coins)} NGA Coins`
                : proof.status === 'pending'
                  ? 'Reward after approval'
                  : 'No coins awarded';
              return <button type="button" key={proof.id} className="nwg-proof-history-row" onClick={() => setSelectedProof(proof)}>
                <span className="nwg-proof-history-thumb">
                  <img src={proof.photoUrl} alt="" loading="lazy" />
                </span>
                <span className="nwg-proof-history-heading">
                  <strong>Delivery ID: {proof.id.slice(0, 8).toUpperCase()}</strong>
                  <span>{proof.business_name || campaignName(data, proof.campaign_id)}</span>
                </span>
                <small className="nwg-proof-history-address">
                  {proof.delivery_address || 'Address not provided in legacy record'}
                </small>
                <small className="nwg-proof-history-date"><CalendarDays size={13} />{formatDate(proof.submitted_at)}</small>
                <span className="nwg-proof-history-status">
                  <StatusPill status={proof.status} />
                  <small className="nwg-proof-history-reward">{rewardLabel}</small>
                </span>
                <ArrowRight size={17} />
              </button>;
            })}
          </div> : <EmptyState icon={FileCheck2} title="No proof history yet"
            detail="Your submissions and owner review decisions will appear here." />}
          {history.length > 3 && <button type="button" className="nwg-link-button"
            onClick={() => setShowAllHistory((showAll) => !showAll)}>
            {showAllHistory ? 'Show latest submissions' : 'View older submissions'} <ArrowRight size={14} />
          </button>}
          <p className="nwg-history-note"><ShieldCheck size={15} />Proof photos are private and available only to you and authorized NearGrow reviewers.</p>
        </section>
      </div>
      {selectedProof && <div className="nwg-modal-backdrop" role="presentation" onClick={() => setSelectedProof(null)}>
        <section className="nwg-proof-modal" role="dialog" aria-modal="true" aria-label="Proof submission details"
          onClick={(event) => event.stopPropagation()}>
          <button type="button" className="nwg-modal-close" onClick={() => setSelectedProof(null)} aria-label="Close proof details"><X size={20} /></button>
          <img src={selectedProof.photoUrl} alt="Partner submitted proof" />
          <h2>{selectedProof.business_name || campaignName(data, selectedProof.campaign_id)}</h2>
          {selectedProof.business_category && <p>{selectedProof.business_category}</p>}
          <p>{selectedProof.delivery_address || 'Address not provided in legacy record'}</p>
          {selectedProof.address_detail && <p>{selectedProof.address_detail}</p>}
          <p>{formatDate(selectedProof.submitted_at)} · {selectedProof.status === 'approved'
            ? `${formatNumber(selectedProof.coins)} NGA Coins earned` : 'No reward credited'}</p>
          <StatusPill status={selectedProof.status} />
          <p>{selectedProof.note || 'No note added.'}</p>
          {selectedProof.review_note && <p className="nwg-review-note"><strong>Owner note:</strong> {selectedProof.review_note}</p>}
          {selectedProof.revisions.length > 1 && <details className="nwg-proof-revision-history">
            <summary>Evidence revisions ({selectedProof.revisions.length})</summary>
            {selectedProof.revisions.map((revision) => <article key={revision.revision}>
              <strong>Revision {revision.revision} · {formatDate(revision.submitted_at)}</strong>
              <img src={revision.photoUrl} alt={`Proof evidence revision ${revision.revision}`} loading="lazy" />
              <p>{revision.delivery_address}</p>
              {revision.address_detail && <p>{revision.address_detail}</p>}
              {revision.note && <p>{revision.note}</p>}
            </article>)}
          </details>}
          {selectedProof.reviewHistory.length > 0 && <div className="nwg-proof-review-history">
            <strong>Review history</strong>
            <ol>{selectedProof.reviewHistory.map((event, index) => <li key={`${event.action}-${event.occurredAt}-${index}`}>
              <span>{event.action.replaceAll('_', ' ')}{event.revision ? ` · revision ${event.revision}` : ''}</span>
              <time>{formatDate(event.occurredAt)}</time>
              {event.reason && <p>{event.reason}</p>}
              {typeof event.details.compensatedAmount === 'number' &&
                <small>{formatNumber(event.details.compensatedAmount)} NGA Coins were reversed through a linked ledger entry.</small>}
            </li>)}</ol>
          </div>}
          {error && <p className="nwg-feedback is-error" role="alert">{error}</p>}
          {selectedProof.status === 'needs_correction' || selectedProof.status === 'rejected'
            ? <button type="button" className="nwg-button nwg-button-primary" disabled={busy}
                onClick={() => beginCorrection(selectedProof)}>
                <Camera size={15} />Correct and resubmit
              </button>
            : selectedProof.status === 'approved'
              ? <div className="nwg-proof-correction-request">
                <label>Request a correction from an admin
                  <textarea rows={2} maxLength={500} value={correctionRequestNote}
                    onChange={(event) => setCorrectionRequestNote(event.target.value)}
                    placeholder="Explain what needs to be corrected." />
                </label>
                <button type="button" className="nwg-button nwg-button-secondary"
                  disabled={busy || correctionRequestNote.trim().length < 3}
                  onClick={() => void requestProofCorrection(selectedProof)}>
                  {busy ? 'Sending…' : 'Request correction'}
                </button>
              </div>
              : selectedProof.status === 'correction_requested'
                ? <p className="nwg-feedback" role="status">Your correction request is awaiting admin review. The approved evidence and reward remain unchanged.</p>
                : null}
          {selectedProof.latitude !== null && selectedProof.longitude !== null &&
            <a className="nwg-button nwg-button-secondary" href={`https://www.google.com/maps?q=${selectedProof.latitude},${selectedProof.longitude}`}
              target="_blank" rel="noreferrer">View Location</a>}
        </section>
      </div>}
    </section>
  );
}

function EarningsSection({ data, onRefresh, onNavigate }: {
  data: PartnerWorkspaceData;
  onRefresh: () => Promise<void>;
  onNavigate: (section: SectionId) => void;
}) {
  const [query, setQuery] = useState('');
  const [withdrawalAmount, setWithdrawalAmount] = useState('');
  const [withdrawalFormOpen, setWithdrawalFormOpen] = useState(false);
  const [activityTab, setActivityTab] = useState<'deliveries' | 'ledger'>('ledger');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const balance = data.coinSummary.balance;
  const goal = 100000;
  const progress = Math.min(100, Math.round((balance / goal) * 100));
  const filteredLedger = useMemo(() => {
    const value = query.trim().toLowerCase();
    return data.ledger.filter((entry) => !value ||
      `${entry.reference} ${entry.notes} ${campaignName(data, entry.campaign_id)}`.toLowerCase().includes(value));
  }, [data, query]);
  const requestWithdrawal = async () => {
    const amount = Number(withdrawalAmount);
    if (!Number.isSafeInteger(amount) || amount < goal) {
      setError('Enter an amount of at least 100000 NGA Coins.');
      return;
    }
    setBusy(true); setError(''); setMessage('');
    try {
      await partnerApi('/api/partners/withdrawals', {
        method: 'POST',
        body: JSON.stringify({ amount }),
      });
      setWithdrawalAmount('');
      setWithdrawalFormOpen(false);
      setMessage('Your withdrawal request was sent to the Primary Owner for review.');
      await onRefresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The withdrawal request could not be submitted.'); }
    finally { setBusy(false); }
  };

  return (
    <section className="nwg-screen nwg-earnings-screen" aria-labelledby="partner-workspace-page-title">
      <PageHeading eyebrow="Activity" title="Activity"
        description="Your deliveries and coin transactions." />
      <section className="nwg-balance-strip">
        <div className="nwg-balance-total"><span><Coins size={27} /></span><div><strong>NGA Coins Balance</strong>
          <p>{formatNumber(balance)} <small>Available</small></p></div></div>
        <div className="nwg-balance-progress"><strong>Withdrawal Progress</strong>
          <div className="nwg-balance-bar"><span style={{ width: `${progress}%` }} /></div>
          <span>{formatNumber(balance)} of {formatNumber(goal)} NGA Coins</span></div>
        <strong className="nwg-balance-percent">{progress}%</strong>
        <div className="nwg-withdraw-action">
          <button type="button" className="nwg-button nwg-button-light" disabled={busy}
            onClick={() => setWithdrawalFormOpen(true)}><Upload size={16} />Withdraw</button>
          <button type="button" className="nwg-withdrawal-history-link"
            onClick={() => document.getElementById('nwg-withdrawal-history')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
            Withdrawal history <ArrowRight size={14} />
          </button>
          <small>Minimum {formatNumber(goal)} NGA Coins</small>
        </div>
      </section>
      {withdrawalFormOpen && <form className="nwg-card nwg-withdrawal-form" onSubmit={(event) => {
        event.preventDefault(); void requestWithdrawal();
      }}>
        {balance >= goal ? <>
          <label htmlFor="nwg-withdraw-amount">Amount to withdraw
            <input id="nwg-withdraw-amount" type="number" min={goal} max={balance} step="1" required
              value={withdrawalAmount} onChange={(event) => setWithdrawalAmount(event.target.value)}
              placeholder={String(goal)} />
          </label>
          <p>Available balance: {formatNumber(balance)} NGA Coins. The Primary Owner reviews every request.</p>
          <button type="submit" className="nwg-button nwg-button-primary"
            disabled={busy || Number(withdrawalAmount) < goal || Number(withdrawalAmount) > balance}>
            <Upload size={16} />{busy ? 'Sending…' : 'Request withdrawal'}
          </button>
        </> : <p>Earn {formatNumber(goal - balance)} more NGA Coins to reach the minimum withdrawal.</p>}
        <button type="button" className="nwg-button nwg-button-secondary"
          onClick={() => { setWithdrawalFormOpen(false); setWithdrawalAmount(''); }}>Cancel</button>
      </form>}
      {(error || message) && <p className={`nwg-feedback${error ? ' is-error' : ''}`} role={error ? 'alert' : 'status'}>{error || message}</p>}
      <div className="nwg-activity-tabs" role="tablist" aria-label="Partner activity">
        <button type="button" role="tab" aria-selected={activityTab === 'deliveries'}
          className={activityTab === 'deliveries' ? 'is-active' : ''} onClick={() => setActivityTab('deliveries')}>
          <Package size={17} />Deliveries
        </button>
        <button type="button" role="tab" aria-selected={activityTab === 'ledger'}
          className={activityTab === 'ledger' ? 'is-active' : ''} onClick={() => setActivityTab('ledger')}>
          <Coins size={17} />Coin ledger
        </button>
      </div>
      {activityTab === 'deliveries' ? (
        <section className="nwg-card nwg-activity-deliveries" role="tabpanel">
          <CardHeading icon={Package} title="Deliveries"
            description="Server-reviewed proof submissions and their latest status." />
          {data.proofs.length ? <div className="nwg-activity-delivery-list">
            {data.proofs.slice(0, 10).map((proof) => (
              <article className="nwg-activity-delivery-row" key={proof.id}>
                <span className="nwg-icon-box"><Package size={17} /></span>
                <span><strong>{proof.business_name || campaignName(data, proof.campaign_id)}</strong>
                  <small>{proof.delivery_address || 'Address not provided'} · {formatDate(proof.submitted_at)}</small>
                  <StatusPill status={proof.status} />
                </span>
                <span className="nwg-activity-delivery-result">
                  {proof.status === 'approved' ? `${formatNumber(proof.coins)} NGA Coins` : 'Awaiting review'}
                  {proof.photoUrl && <a className="nwg-photo-link" href={proof.photoUrl} target="_blank" rel="noreferrer">View proof</a>}
                </span>
              </article>
            ))}
          </div> : <EmptyState icon={FileCheck2} title="No deliveries yet"
            detail="Submitted proof and administrator review decisions will appear here." />}
          <button type="button" className="nwg-link-button" onClick={() => onNavigate('proof')}>
            Open delivery proof <ArrowRight size={15} />
          </button>
        </section>
      ) : (
      <>
      <section className="nwg-card nwg-table-card nwg-ledger-card">
        <CardHeading icon={Coins} title="Coin Ledger" description="A record of your recent coin activity."
          trailing={<label className="nwg-search"><Search size={16} /><input type="search" value={query}
            onChange={(event) => setQuery(event.target.value)} placeholder="Search by campaign or note…" /></label>} />
        {filteredLedger.length ? <>
          <div className="nwg-table-scroll"><table className="nwg-table">
          <thead><tr><th>Date & time</th><th>Activity</th><th>Campaign / reference</th><th>Coins</th><th>Status</th><th>Notes</th></tr></thead>
          <tbody>{filteredLedger.slice(0, 15).map((entry) => <tr key={entry.id}>
            <td>{formatDate(entry.created_at)}</td><td className={entry.amount >= 0 ? 'nwg-positive' : 'nwg-negative'}>
              {entry.amount >= 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />}{entry.entry_type === 'adjustment' ? 'administrator adjustment' : entry.entry_type}</td>
            <td>{entry.reference || campaignName(data, entry.campaign_id)}</td>
            <td className={entry.amount < 0 ? 'nwg-negative' : 'nwg-positive'}>{entry.amount > 0 ? '+' : ''}{formatNumber(entry.amount)}</td>
            <td><StatusPill status={entry.status} /></td><td>{entry.notes || '—'}</td>
          </tr>)}</tbody>
        </table></div>
          <div className="nwg-ledger-cards">{filteredLedger.slice(0, 15).map((entry) => (
            <article className="nwg-ledger-card-row" key={entry.id}>
              <div><strong>{entry.entry_type === 'adjustment' ? 'Administrator adjustment' : entry.entry_type}</strong>
                <StatusPill status={entry.status} /></div>
              <p>{entry.reference || campaignName(data, entry.campaign_id)}</p>
              <small>{formatDate(entry.created_at)}{entry.notes ? ` · ${entry.notes}` : ''}</small>
              <b className={entry.amount < 0 ? 'nwg-negative' : 'nwg-positive'}>
                {entry.amount > 0 ? '+' : ''}{formatNumber(entry.amount)} NGA Coins
              </b>
            </article>
          ))}</div>
        </> : <EmptyState icon={Coins} title={query ? 'No matching ledger entries' : 'No coin activity yet'}
          detail={query ? 'Try another search term.' : 'Approved proof rewards and withdrawal activity will appear here.'} />}
      </section>
      </>
      )}
      <div className="nwg-earnings-metrics">
        <MetricCard icon={Coins} label="Total Earned" value={formatNumber(data.coinSummary.totalEarned)} detail="Approved earnings" />
        <MetricCard icon={ArrowUp} label="Total Withdrawn" value={formatNumber(data.coinSummary.totalWithdrawn)} detail="Successfully transferred" />
        <MetricCard icon={Clock3} label="Pending Approval" value={formatNumber(data.coinSummary.pendingApproval)} detail="Awaiting review" />
        <MetricCard icon={BarChart3} label="Withdrawal Target" value={formatNumber(goal)} detail="Minimum for withdrawal" />
      </div>
      <div className="nwg-earnings-lower">
        <section className="nwg-card">
          <CardHeading icon={Clock3} title={`Pending Approval (${data.proofs.filter((proof) => proof.status === 'pending').length})`}
            description="Coins earned and awaiting owner verification." />
          {data.proofs.filter((proof) => proof.status === 'pending').length ? <div className="nwg-pending-list">
            {data.proofs.filter((proof) => proof.status === 'pending').slice(0, 5).map((proof) => (
              <div className="nwg-pending-row" key={proof.id}>
                <span className="nwg-icon-box"><Megaphone size={18} /></span>
                <span><strong>{campaignName(data, proof.campaign_id)}</strong><small>Proof submission · {formatDate(proof.submitted_at)}</small></span>
                <StatusPill status="pending" /><strong className="nwg-positive">+{formatNumber(proof.coins)}</strong>
              </div>
            ))}
          </div> : <EmptyState icon={CheckCircle2} title="No pending approvals"
            detail="Approved proof rewards will be added to your balance." />}
        </section>
        <section className="nwg-card nwg-target-card">
          <CardHeading icon={Crosshair} title="Withdrawal Progress"
            description="Reach 100,000 NGA Coins to request a withdrawal." />
          <div className="nwg-target-numbers">
            <span>Current<strong>{formatNumber(balance)}</strong></span>
            <span>Target<strong>{formatNumber(goal)}</strong></span>
            <span>Progress<strong>{progress}%</strong></span>
          </div>
        </section>
      </div>
      <section id="nwg-withdrawal-history" className="nwg-card nwg-withdrawal-history">
        <CardHeading icon={Wallet} title="Withdrawal history"
          description="Requests and their latest server-reviewed status." />
        {data.withdrawals.length ? <div className="nwg-withdrawal-history-list">
          {data.withdrawals.map((withdrawal) => (
            <article key={withdrawal.id} className="nwg-withdrawal-history-row">
              <span className="nwg-icon-box"><Wallet size={17} /></span>
              <span><strong>{formatNumber(withdrawal.amount)} NGA Coins</strong>
                <small>{formatDate(withdrawal.created_at)}{withdrawal.reference ? ` · ${withdrawal.reference}` : ''}</small></span>
              <StatusPill status={withdrawal.status} />
            </article>
          ))}
        </div> : <EmptyState icon={Wallet} title="No withdrawal requests yet"
          detail="Submitted requests will appear here after the server records them." />}
      </section>
    </section>
  );
}

function ProfileSection({ data, onProfileUpdated }: {
  data: PartnerWorkspaceData;
  onProfileUpdated: (profile: PartnerProfile) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(data.user.fullName);
  const [mobileNumber, setMobileNumber] = useState(data.user.mobileNumber);
  const [state, setState] = useState(data.user.state ?? '');
  const [preferredDeliveryAreas, setPreferredDeliveryAreas] = useState(data.user.preferredDeliveryAreas.join(', '));
  const [currentLocation, setCurrentLocation] = useState<PartnerLocationSubmission | null>(data.user.currentLocation);
  const initialCurrentLocation = useRef(data.user.currentLocation);
  const [busy, setBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarDraft, setAvatarDraft] = useState('');
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const chooseAvatar = (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setError('Choose a JPEG, PNG, or WebP photo up to 2 MB.');
      if (avatarInputRef.current) avatarInputRef.current.value = '';
      return;
    }
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setError('The selected profile photo could not be read.');
        return;
      }
      setAvatarDraft(reader.result);
    };
    reader.onerror = () => setError('The selected profile photo could not be read.');
    reader.readAsDataURL(file);
  };
  const saveAvatar = async () => {
    if (!avatarDraft) return;
    setAvatarBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await partnerApi<{ user: PartnerProfile }>('/api/partners/profile/photo', {
        method: 'POST',
        body: JSON.stringify({ photoDataUrl: avatarDraft }),
      });
      onProfileUpdated(response.user);
      setAvatarDraft('');
      if (avatarInputRef.current) avatarInputRef.current.value = '';
      setMessage('Profile photo saved.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Your profile photo could not be saved.');
    } finally { setAvatarBusy(false); }
  };
  const cancelAvatar = () => {
    setAvatarDraft('');
    if (avatarInputRef.current) avatarInputRef.current.value = '';
    setError('');
  };
  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      const currentLocationChanged = JSON.stringify(currentLocation) !== JSON.stringify(initialCurrentLocation.current);
      const response = await partnerApi<{ user: PartnerProfile }>('/api/partners/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          mobileNumber,
          state,
          preferredDeliveryAreas,
          ...(currentLocationChanged ? { currentLocation } : {}),
        }),
      });
      onProfileUpdated(response.user);
      setState(response.user.state ?? '');
      setPreferredDeliveryAreas(response.user.preferredDeliveryAreas.join(', '));
      setCurrentLocation(response.user.currentLocation);
      initialCurrentLocation.current = response.user.currentLocation;
      setEditing(false);
      setMessage('Your profile was saved.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Your profile could not be saved.'); }
    finally { setBusy(false); }
  };
  return (
    <section className="nwg-screen nwg-profile-screen" aria-labelledby="partner-workspace-page-title">
      <PageHeading eyebrow="Profile & support" title={`Profile & Support — ${data.user.fullName.split(/\s+/)[0]}`}
        description="Manage your partner profile, get help, and follow the independent WildCard delivery guide." />
      <div className="nwg-profile-top">
        <div className="nwg-profile-details">
          <section className="nwg-card nwg-profile-summary">
            <PartnerAvatar profile={data.user} className="nwg-profile-avatar" />
            <div><h2>{data.user.fullName}</h2><p>Partner ID: {data.user.id.slice(0, 8).toUpperCase()}
              <span className="nwg-separator">|</span><StatusPill status={data.user.status} /></p>
              <div className="nwg-profile-location-details">
                <span>Registration location: {data.user.registrationLocation?.address || 'Location not set'}</span>
                <span>Current location: {data.user.currentLocation?.address || 'Location not set'}</span>
                <span>State / Union Territory: {data.user.state || 'Not set yet'}</span>
                <span>Preferred delivery areas: {data.user.preferredDeliveryAreas.length
                  ? data.user.preferredDeliveryAreas.join(', ')
                  : 'Not specified'}</span>
              </div>
            </div>
          </section>
          <div className="nwg-profile-edit-row">
            <button className="nwg-button nwg-button-secondary" type="button" onClick={() => { setEditing((current) => !current); setError(''); }}>
              <Pencil size={15} />{editing ? 'Cancel edit' : 'Edit profile'}
            </button>
          </div>
        </div>
        {editing ? <section className="nwg-card nwg-edit-profile">
          <h2>Edit partner profile</h2>
          <form className="nwg-form" onSubmit={(event) => void saveProfile(event)}>
            <div className="nwg-avatar-editor">
              <PartnerAvatar
                profile={avatarDraft ? { ...data.user, avatarUrl: avatarDraft } : data.user}
                className="nwg-profile-avatar"
              />
              <div className="nwg-avatar-actions">
                <label className="nwg-button nwg-button-secondary" htmlFor="partner-avatar-file">
                  <Upload size={15} />Choose photo
                </label>
                <input
                  ref={avatarInputRef}
                  id="partner-avatar-file"
                  className="nwg-avatar-file-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => chooseAvatar(event.target.files?.[0])}
                />
                {avatarDraft && <>
                  <button type="button" className="nwg-button nwg-button-primary" disabled={avatarBusy} onClick={() => void saveAvatar()}>
                    <Check size={15} />{avatarBusy ? 'Saving…' : 'Save'}
                  </button>
                  <button type="button" className="nwg-button nwg-button-secondary" disabled={avatarBusy} onClick={cancelAvatar}>Cancel</button>
                </>}
              </div>
              <small>JPEG, PNG, or WebP · maximum 2 MB</small>
            </div>
            <div className="nwg-form-two">
              <label>Full name<input required autoComplete="name" maxLength={80} value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>
              <label>Mobile number<input required type="tel" autoComplete="tel" maxLength={24} value={mobileNumber} onChange={(event) => setMobileNumber(event.target.value)} /></label>
            </div>
            <label>State / Union Territory
              <select autoComplete="address-level1" value={state} onChange={(event) => setState(event.target.value)}>
                <option value="">Not set yet</option>
                {INDIAN_STATES_AND_UNION_TERRITORIES.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label>Preferred delivery areas (optional)
              <input maxLength={2000} value={preferredDeliveryAreas}
                onChange={(event) => setPreferredDeliveryAreas(event.target.value)}
                placeholder="e.g. Tilak Nagar, Janakpuri, Uttam Nagar" />
              <small>Informational only. You can deliver anywhere and update these areas anytime.</small>
            </label>
            <PartnerLocationCapture
              idPrefix="partner-profile-current-location"
              title="Current location"
              endpoint="/api/partners/reverse-geocode"
              value={currentLocation}
              onChange={setCurrentLocation}
              onDetectedState={(detectedState) => setState(detectedState)}
            />
            <label>Email address<input type="email" value={data.user.email} readOnly /></label>
            <button type="submit" className="nwg-button nwg-button-primary" disabled={busy}><Check size={15} />{busy ? 'Saving…' : 'Save changes'}</button>
          </form>
        </section> : <section className="nwg-card nwg-support-card">
          <div><h2>Need help?</h2><p>Contact our support team about WildCard deliveries, inventory, proofs, or earnings.</p></div>
          <a href="mailto:info@neargrowads.in" className="nwg-button nwg-button-primary"><MailCheck size={16} />Email support</a>
          <a href="tel:+919289810149" className="nwg-button nwg-button-secondary"><Phone size={16} />Call support</a>
        </section>}
      </div>
      {(error || message) && <p className={`nwg-feedback${error ? ' is-error' : ''}`} role={error ? 'alert' : 'status'}>{error || message}</p>}
      <section className="nwg-card nwg-handover-guide">
        <CardHeading icon={LifeBuoy} title="Three Step Handover Guide"
          description="Visit local businesses independently, capture delivery evidence, and submit your proof for owner review." />
        <div className="nwg-guide-steps">
          <article><MapPin size={27} /><span className="nwg-step-number">1</span><div><strong>Visit any local business</strong>
            <p>Introduce NearGrow WildCard to a legitimate local business. No campaign or area assignment is required.</p></div></article>
          <ArrowRight className="nwg-step-arrow" size={22} />
          <article><Camera size={27} /><span className="nwg-step-number">2</span><div><strong>Deliver and capture</strong>
            <p>Deliver the WildCard, capture the current location, and take a clear proof photo.</p></div></article>
          <ArrowRight className="nwg-step-arrow" size={22} />
          <article><Upload size={27} /><span className="nwg-step-number">3</span><div><strong>Submit and earn</strong>
            <p>Submit your proof. Receive 1,000 NGA Coins after owner approval.</p></div></article>
        </div>
      </section>
      <div className="nwg-examples-layout">
        <section className="nwg-card nwg-photo-examples">
          <CardHeading icon={Camera} title="Photo Examples"
            description="See what a good proof photo looks like versus a blurry one." />
          <div className="nwg-example-pair">
            <figure><div><img src="/images/wildcard/handover-clear-example.webp" alt="Example of a clear, focused shop handover photo" />
              <span className="nwg-example-label is-good"><Check size={13} />Clear (✓)</span></div>
              <figcaption><span>✓ In focus</span><span>✓ Well-lit</span><span>✓ Complete view</span></figcaption></figure>
            <figure><div><img src="/images/wildcard/handover-blurry-example.webp" alt="Example of an out-of-focus shop handover photo" />
              <span className="nwg-example-label is-bad"><X size={13} />Blurry (✕)</span></div>
              <figcaption className="is-bad"><span>× Out of focus</span><span>× Hard to read</span><span>× Not acceptable</span></figcaption></figure>
          </div>
        </section>
        <section className="nwg-card nwg-sample-data">
          <CardHeading icon={CircleHelp} title="Sample Data — Reference Only"
            description="Illustrative delivery details; not a live business or partner record." />
          <dl>
            <div><dt><Store size={16} />Business</dt><dd>Sample local grocery store</dd></div>
            <div><dt><MapPin size={16} />Delivery address</dt><dd>Example Street, Noida, India</dd></div>
            <div><dt><CalendarDays size={16} />Handover date</dt><dd>Reference only · not a live delivery</dd></div>
            <div><dt><Camera size={16} />Proof photo</dt><dd>One clear delivery photo</dd></div>
            <div><dt><Coins size={16} />Reward</dt><dd>1,000 NGA Coins after owner approval</dd></div>
          </dl>
          <p className="nwg-sample-warning"><ShieldCheck size={14} />Reference example only. This is not a live business, address, assignment, or partner record.</p>
        </section>
      </div>
    </section>
  );
}

export function PartnerWorkspace({
  profile,
  logoutError,
  onLogout,
  onNavigate,
  onOpenChat,
  busy,
}: {
  profile: PartnerProfile;
  logoutError: string;
  onLogout: () => void;
  onNavigate: (path: string) => void;
  onOpenChat: () => void;
  busy: boolean;
}) {
  const [section, setSection] = useState<SectionId>('dashboard');
  const [workspace, setWorkspace] = useState<PartnerWorkspaceData | null>(null);
  const [workspaceBusy, setWorkspaceBusy] = useState(true);
  const [workspaceError, setWorkspaceError] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileNavRef = useRef<HTMLElement>(null);
  const wasMobileNavOpen = useRef(false);

  const refreshWorkspace = useCallback(async () => {
    setWorkspaceError('');
    try {
      const data = await partnerApi<PartnerWorkspaceData & PartnerApiResponse>('/api/partners/dashboard');
      const inventoryValues = data.inventory ? Object.values(data.inventory) : [];
      if (!Array.isArray(data.campaigns) || !Array.isArray(data.proofs) ||
        !Array.isArray(data.stockHistory) || !Array.isArray(data.requests) ||
        !Array.isArray(data.damageReports) || !Array.isArray(data.ledger) ||
        !Array.isArray(data.withdrawals) || !data.coinSummary || !data.user ||
        !data.inventory || inventoryValues.some((value) => !Number.isSafeInteger(value) || value < 0) ||
        data.inventory.progressPercent > 100 ||
        !Number.isSafeInteger(data.deliveriesToday) || data.deliveriesToday < 0) {
        throw new Error('The partner workspace response was incomplete.');
      }
      setWorkspace(data);
    } catch (reason) {
      setWorkspaceError(reason instanceof Error ? reason.message : 'Partner workspace data could not be loaded.');
    } finally { setWorkspaceBusy(false); }
  }, []);

  useEffect(() => { void refreshWorkspace(); }, [refreshWorkspace]);

  useEffect(() => {
    if (!mobileNavOpen) {
      if (wasMobileNavOpen.current) mobileMenuButtonRef.current?.focus();
      wasMobileNavOpen.current = false;
      return;
    }

    wasMobileNavOpen.current = true;
    const drawer = mobileNavRef.current;
    const getFocusableElements = () => Array.from(
      drawer?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) ?? [],
    );
    getFocusableElements()[0]?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileNavOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;

      const focusableElements = getFocusableElements();
      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      if (!firstElement || !lastElement) return;
      if (!drawer?.contains(document.activeElement)) {
        event.preventDefault();
        firstElement.focus();
      } else if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const handleResize = () => {
      if (window.innerWidth > 720) setMobileNavOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [mobileNavOpen]);

  const selectSection = (nextSection: SectionId) => {
    setSection(nextSection);
    setMobileNavOpen(false);
  };

  return (
    <div className="partner-preview partner-workspace">
      <div className="partner-preview-layout">
        {mobileNavOpen && <button
          type="button"
          className="partner-workspace-mobile-backdrop"
          aria-label="Close partner navigation"
          onClick={() => setMobileNavOpen(false)}
        />}
        <aside
          id="partner-workspace-navigation"
          ref={mobileNavRef}
          className={`partner-preview-sidebar${mobileNavOpen ? ' is-mobile-open' : ''}`}
          role={mobileNavOpen ? 'dialog' : undefined}
          aria-modal={mobileNavOpen ? true : undefined}
          aria-label="Partner workspace"
        >
          <div className="partner-workspace-drawer-head">
            <p className="partner-preview-brand">NearGrow <span>WildCard</span></p>
            <button type="button" className="partner-workspace-mobile-close" aria-label="Close partner navigation"
              onClick={() => setMobileNavOpen(false)}>
              <X aria-hidden="true" size={19} />
            </button>
          </div>
          <nav aria-label="Partner workspace navigation">
            {sections.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" aria-current={section === id ? 'page' : undefined} onClick={() => selectSection(id)}>
                <Icon aria-hidden="true" size={18} /> <span>{label}</span>
              </button>
            ))}
          </nav>
        </aside>

        <div className="partner-preview-content">
          <header className="partner-preview-topline">
            <button
              ref={mobileMenuButtonRef}
              type="button"
              className="partner-workspace-mobile-menu"
              aria-label={mobileNavOpen ? 'Close partner navigation' : 'Open partner navigation'}
              aria-expanded={mobileNavOpen}
              aria-controls="partner-workspace-navigation"
              onClick={() => setMobileNavOpen((open) => !open)}
            >
              <Menu aria-hidden="true" size={19} />
            </button>
            <div className="partner-workspace-topline-brand">
              <NearGrowLogo size="sm" className="partner-workspace-logo-light" />
              <NearGrowLogo size="sm" variant="dark" className="partner-workspace-logo-dark" />
            </div>
            <button type="button" className="partner-workspace-ask-neo" onClick={onOpenChat}>
              <MessageCircle aria-hidden="true" size={16} /><span>Ask Neo</span>
            </button>
            <div className="partner-workspace-account">
              <PartnerAvatar
                profile={workspace?.user || profile}
                className="partner-workspace-account-avatar"
              />
              <span className="partner-workspace-account-copy">
                <strong>{workspace?.user.fullName || profile.fullName}</strong>
                <small>Delivery partner</small>
              </span>
            </div>
            <button type="button" onClick={onLogout} disabled={busy} className="partner-workspace-logout">
              <LogOut aria-hidden="true" size={15} /> Log out
            </button>
          </header>
          <nav className="partner-preview-mobile-tabs" aria-label="Partner workspace navigation">
            {sections.map(({ id, label }) => (
              <button key={id} type="button" aria-current={section === id ? 'page' : undefined} onClick={() => selectSection(id)}>
                {label}
              </button>
            ))}
          </nav>
          {logoutError && <p className="partner-workspace-error" role="alert">{logoutError}</p>}

          <main className="nwg-workspace-main">
            {workspaceBusy && <div className="nwg-loading" role="status">Loading your partner workspace…</div>}
            {!workspaceBusy && workspaceError && <section className="nwg-workspace-error" role="alert">
              <AlertTriangle size={24} /><div><strong>Partner workspace could not be loaded</strong><p>{workspaceError}</p>
                <button type="button" className="nwg-button nwg-button-secondary" onClick={() => { setWorkspaceBusy(true); void refreshWorkspace(); }}>
                  Retry
                </button></div>
            </section>}
            {!workspaceBusy && !workspaceError && workspace && <>
              {section === 'dashboard' && <DashboardSection data={workspace} onNavigate={setSection} />}
              {section === 'inventory' && <IndependentInventorySection data={workspace} onNavigate={setSection} onRefresh={refreshWorkspace} />}
              {section === 'proof' && <ProofSection data={workspace} onRefresh={refreshWorkspace} />}
              {section === 'earnings' && <EarningsSection data={workspace} onRefresh={refreshWorkspace}
                onNavigate={selectSection} />}
              {section === 'profile' && <ProfileSection data={workspace} onProfileUpdated={(user) => {
                setWorkspace((current) => current ? { ...current, user } : current);
              }} />}
            </>}
          </main>
        </div>
      </div>
      <nav className="partner-app-bottom-nav" aria-label="App navigation">
        <button type="button" onClick={() => onNavigate('/')}><House size={20} /><span>Home</span></button>
        <button type="button" onClick={() => onNavigate('/services')}><Package size={20} /><span>Explore</span></button>
        <button type="button" onClick={() => onNavigate('/blog')}><BookOpenText size={20} /><span>Insights</span></button>
        <button type="button" className="active" aria-current="page" onClick={() => selectSection('profile')}>
          <UserRound size={20} /><span>Account</span>
        </button>
      </nav>
    </div>
  );
}
