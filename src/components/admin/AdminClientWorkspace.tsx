import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Building2,
  BriefcaseBusiness,
  Check,
  ClipboardList,
  Eye,
  EyeOff,
  FileUp,
  FolderKanban,
  MapPin,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Settings,
  ShoppingBag,
  UserRound,
  Users,
} from 'lucide-react';
import './clientWorkspaceReference.css';

type AdminRow = Record<string, unknown> & { id: string };
interface AdminBusiness extends AdminRow { name: string; status: string; memberCount: number; }
interface AdminService { slug: string; title: string; }
interface AdminOrder extends AdminRow {
  orderReference: string;
  createdAt: string;
  amountPaise: number;
  paymentStatus: string;
  fulfillmentStatus: string;
  paymentAttemptStatus?: string;
  businessId?: string;
  items: { title: string; quantity: number }[];
}
interface AdminTeamMember { id: string; name: string; }
interface AdminWorkspaceDetail {
  business: AdminRow;
  memberships: AdminRow[];
  services: AdminRow[];
  projects: AdminRow[];
  items: AdminRow[];
  versions: AdminRow[];
  approvals: AdminRow[];
  decisions: AdminRow[];
  files: AdminRow[];
  enquiries: AdminRow[];
  threads: AdminRow[];
  replies: AdminRow[];
}

class AdminRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'AdminRequestError';
  }
}

const sampleBusinessId = '10000000-0000-4000-8000-000000000001';
const sampleServiceId = '20000000-0000-4000-8000-000000000001';
const sampleProjectId = '30000000-0000-4000-8000-000000000001';
const sampleMemberId = '40000000-0000-4000-8000-000000000001';
const sampleWorkItemId = '50000000-0000-4000-8000-000000000001';

const developmentSampleBusinesses: AdminBusiness[] = [
  { id: sampleBusinessId, name: 'BrightLeaf Café', status: 'active', memberCount: 3 },
  { id: '10000000-0000-4000-8000-000000000002', name: 'UrbanPet Care', status: 'active', memberCount: 2 },
  { id: '10000000-0000-4000-8000-000000000003', name: 'GreenHome Interiors', status: 'archived', memberCount: 1 },
];

const developmentSampleDetail: AdminWorkspaceDetail = {
  business: {
    id: sampleBusinessId,
    name: 'BrightLeaf Café',
    status: 'active',
    owner_email: 'client@brightleaf.example',
    owner_contact_name: 'A. Khanna',
    location: 'Bengaluru, IN',
    created_at: '2026-01-15T10:00:00.000Z',
    updated_at: '2026-12-15T10:00:00.000Z',
  },
  memberships: [
    { id: sampleMemberId, user_id: '60000000-0000-4000-8000-000000000001', user_email: 'client@brightleaf.example', status: 'active', created_at: '2026-01-15T10:00:00.000Z' },
    { id: '40000000-0000-4000-8000-000000000002', user_id: '60000000-0000-4000-8000-000000000002', user_email: 'manager@brightleaf.example', status: 'active', created_at: '2026-02-01T10:00:00.000Z' },
    { id: '40000000-0000-4000-8000-000000000003', user_id: '60000000-0000-4000-8000-000000000003', user_email: 'staff@brightleaf.example', status: 'active', created_at: '2026-03-01T10:00:00.000Z' },
  ],
  services: [
    { id: sampleServiceId, service_slug: 'local-seo', service_name: 'Local SEO Setup', assignment_source: 'purchase', assigned_at: '2026-01-15T10:00:00.000Z', assigned_by: 'system' },
    { id: '20000000-0000-4000-8000-000000000002', service_slug: 'content-publishing', service_name: 'Content Publishing', assignment_source: 'admin', assigned_at: '2026-02-02T10:00:00.000Z', assigned_by: sampleMemberId },
    { id: '20000000-0000-4000-8000-000000000003', service_slug: 'listing-management', service_name: 'Listing Management', assignment_source: 'admin', assigned_at: '2026-02-10T10:00:00.000Z', assigned_by: sampleMemberId },
  ],
  projects: [
    { id: sampleProjectId, service_slug: 'local-seo', title: 'SEO Setup', description: 'Improve local discovery and business profile coverage.', responsible_team_member_id: sampleMemberId, responsible_team_member: 'M. Das', status: 'in_progress', publication_state: 'published', published_at: '2026-01-20T10:00:00.000Z', created_at: '2026-01-16T10:00:00.000Z', updated_at: '2026-12-14T10:00:00.000Z' },
    { id: '30000000-0000-4000-8000-000000000002', service_slug: 'content-publishing', title: 'Content Plan', description: 'Monthly editorial plan and publishing calendar.', responsible_team_member_id: sampleMemberId, responsible_team_member: 'S. Iyer', status: 'planned', publication_state: 'published', published_at: '2026-02-05T10:00:00.000Z', created_at: '2026-02-03T10:00:00.000Z', updated_at: '2026-12-12T10:00:00.000Z' },
    { id: '30000000-0000-4000-8000-000000000003', service_slug: 'listing-management', title: 'Listings Update', description: 'Review business listing information and service details.', responsible_team_member_id: sampleMemberId, responsible_team_member: 'M. Das', status: 'planned', publication_state: 'draft', created_at: '2026-02-11T10:00:00.000Z', updated_at: '2026-12-10T10:00:00.000Z' },
  ],
  items: [
    { id: sampleWorkItemId, project_id: sampleProjectId, service_slug: 'local-seo', service_name: 'Local SEO Setup', kind: 'milestone', title: 'Business profile updates completed', description: 'Updated the profile details and submitted the latest changes for review.', internal_notes: 'Sample staff-only note.', status: 'in_progress', publication_state: 'published', current_version: 1, platform: 'Google Business Profile', scheduled_at: '2026-12-14T09:00:00.000Z', due_at: '2026-12-18T12:00:00.000Z', published_url: null, responsible_team_member_id: sampleMemberId, responsible_team_member: 'M. Das', published_at: '2026-12-14T10:00:00.000Z', created_by: sampleMemberId, created_at: '2026-12-12T10:00:00.000Z', updated_at: '2026-12-14T10:00:00.000Z', updated_by: sampleMemberId },
    { id: '50000000-0000-4000-8000-000000000002', project_id: '30000000-0000-4000-8000-000000000002', service_slug: 'content-publishing', service_name: 'Content Publishing', kind: 'task', title: 'December content calendar', description: 'Drafting the next set of seasonal posts and captions.', internal_notes: '', status: 'planned', publication_state: 'draft', current_version: 0, platform: 'Instagram', scheduled_at: '2026-12-16T09:00:00.000Z', due_at: '2026-12-20T12:00:00.000Z', published_url: null, responsible_team_member_id: sampleMemberId, responsible_team_member: 'S. Iyer', published_at: null, created_by: sampleMemberId, created_at: '2026-12-13T10:00:00.000Z', updated_at: '2026-12-15T10:00:00.000Z', updated_by: sampleMemberId },
  ],
  versions: [
    { id: '70000000-0000-4000-8000-000000000001', work_item_id: sampleWorkItemId, version_number: 1, title: 'Business profile updates completed', description: 'Updated the profile details and submitted the latest changes for review.', caption: '', scheduled_at: '2026-12-14T09:00:00.000Z', file_id: '80000000-0000-4000-8000-000000000001', external_url: null, created_by: sampleMemberId, created_at: '2026-12-14T10:00:00.000Z' },
  ],
  approvals: [],
  decisions: [],
  files: [
    { id: '80000000-0000-4000-8000-000000000001', storage_path: 'sample/brightleaf/homepage-wireframe.jpg', name: 'homepage-wireframe.jpg', category: 'deliverable', content_type: 'image/jpeg', size_bytes: 2516582, publication_state: 'published', upload_state: 'complete', uploaded_by: sampleMemberId, published_by: sampleMemberId, uploaded_at: '2026-12-14T10:00:00.000Z', published_at: '2026-12-14T10:10:00.000Z' },
    { id: '80000000-0000-4000-8000-000000000002', storage_path: 'sample/brightleaf/project-brief.pdf', name: 'project-brief.pdf', category: 'attachment', content_type: 'application/pdf', size_bytes: 1153434, publication_state: 'draft', upload_state: 'complete', uploaded_by: sampleMemberId, uploaded_at: '2026-12-13T10:00:00.000Z' },
  ],
  enquiries: [
    { id: 'c0000000-0000-4000-8000-000000000001', client_user_id: '60000000-0000-4000-8000-000000000001', service_topic: 'Local SEO progress', message: 'Could you share the next steps for our business profile update?', status: 'new', response_message: '', created_at: '2026-12-15T10:00:00.000Z', updated_at: '2026-12-15T10:00:00.000Z' },
  ],
  threads: [
    { id: '90000000-0000-4000-8000-000000000001', title: 'Weekend menu update', status: 'open', created_by: '60000000-0000-4000-8000-000000000001', created_at: '2026-12-12T10:00:00.000Z', updated_at: '2026-12-15T10:00:00.000Z' },
    { id: '90000000-0000-4000-8000-000000000002', title: 'Business profile changes', status: 'in_progress', created_by: '60000000-0000-4000-8000-000000000002', created_at: '2026-12-10T10:00:00.000Z', updated_at: '2026-12-14T10:00:00.000Z' },
  ],
  replies: [
    { id: 'a0000000-0000-4000-8000-000000000001', thread_id: '90000000-0000-4000-8000-000000000001', author_user_id: '60000000-0000-4000-8000-000000000001', message: 'Can the updated menu be shared before Friday?', is_internal: false, idempotency_key: 'sample-reply-1', created_at: '2026-12-15T10:00:00.000Z' },
    { id: 'a0000000-0000-4000-8000-000000000002', thread_id: '90000000-0000-4000-8000-000000000002', author_user_id: sampleMemberId, message: 'We are checking the requested profile details.', is_internal: false, idempotency_key: 'sample-reply-2', created_at: '2026-12-14T10:00:00.000Z' },
  ],
};

const developmentSampleTeamMembers: AdminTeamMember[] = [
  { id: sampleMemberId, name: 'M. Das' },
  { id: '40000000-0000-4000-8000-000000000004', name: 'S. Iyer' },
];

const developmentSampleOrders: AdminOrder[] = [
  { id: 'b0000000-0000-4000-8000-000000000001', orderReference: 'NG-SAMPLE-2087', createdAt: '2026-12-12T10:00:00.000Z', amountPaise: 125000, paymentStatus: 'paid', fulfillmentStatus: 'in_progress', businessId: sampleBusinessId, items: [{ title: 'Local SEO Setup', quantity: 1 }] },
  { id: 'b0000000-0000-4000-8000-000000000002', orderReference: 'NG-SAMPLE-2086', createdAt: '2026-12-08T10:00:00.000Z', amountPaise: 85000, paymentStatus: 'paid', fulfillmentStatus: 'completed', businessId: sampleBusinessId, items: [{ title: 'Content Publishing', quantity: 1 }] },
];

const developmentSampleServices: AdminService[] = [
  { slug: 'local-seo', title: 'Local SEO Setup' },
  { slug: 'content-publishing', title: 'Content Publishing' },
  { slug: 'listing-management', title: 'Listing Management' },
];

function developmentSampleDetailFor(business: AdminBusiness): AdminWorkspaceDetail {
  const profile = business.id === sampleBusinessId
    ? { email: 'client@brightleaf.example', contact: 'A. Khanna', location: 'Bengaluru, IN' }
    : business.name === 'UrbanPet Care'
      ? { email: 'client@urbanpetcare.example', contact: 'R. Mehta', location: 'Pune, IN' }
      : { email: 'client@greenhomeinteriors.example', contact: 'S. Rao', location: 'Hyderabad, IN' };
  const domain = profile.email.split('@')[1].split('.')[0];
  return {
    ...developmentSampleDetail,
    business: {
      ...developmentSampleDetail.business,
      id: business.id,
      name: business.name,
      status: business.status,
      owner_email: profile.email,
      owner_contact_name: profile.contact,
      location: profile.location,
    },
    memberships: developmentSampleDetail.memberships.slice(0, business.memberCount).map((member, index) => ({
      ...member,
      user_email: `${index === 0 ? 'client' : `member-${index}`}@${domain}.example`,
    })),
    threads: developmentSampleDetail.threads.map((thread, index) => ({
      ...thread,
      title: `${business.name} ${index === 0 ? 'service update' : 'workspace question'}`,
    })),
    replies: developmentSampleDetail.replies.map((reply, index) => ({
      ...reply,
      message: `Sample ${business.name} workspace reply ${index + 1}.`,
    })),
    files: developmentSampleDetail.files.map((file) => ({
      ...file,
      name: text(file.name).replace('homepage-wireframe', `${domain}-campaign-preview`),
      storage_path: text(file.storage_path).replace('brightleaf', domain),
    })),
  };
}

const adminCurrencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 2,
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asRows(value: unknown): AdminRow[] {
  return Array.isArray(value) ? value.filter((row): row is AdminRow => isRecord(row) && typeof row.id === 'string') : [];
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function adminOrders(value: unknown): AdminOrder[] {
  if (!Array.isArray(value)) throw new Error('The service order response is incomplete.');
  return value.map((entry) => {
    if (!isRecord(entry)) throw new Error('The service order response contains an invalid record.');
    const items = Array.isArray(entry.items) ? entry.items.flatMap((item) =>
      isRecord(item) && typeof item.title === 'string' &&
      typeof item.quantity === 'number' && Number.isSafeInteger(item.quantity) && item.quantity > 0
        ? [{ title: item.title, quantity: item.quantity }]
        : []) : [];
    if (typeof entry.id !== 'string' ||
      typeof entry.orderReference !== 'string' || typeof entry.createdAt !== 'string' ||
      typeof entry.amountPaise !== 'number' || !Number.isSafeInteger(entry.amountPaise) ||
      typeof entry.paymentStatus !== 'string' || typeof entry.fulfillmentStatus !== 'string' ||
      !Array.isArray(entry.items) || items.length !== entry.items.length ||
      (entry.businessId !== undefined && typeof entry.businessId !== 'string') ||
      (entry.paymentAttemptStatus !== undefined && typeof entry.paymentAttemptStatus !== 'string')) {
      throw new Error('The service order response contains an invalid record.');
    }
    return {
      id: entry.id,
      orderReference: entry.orderReference,
      createdAt: entry.createdAt,
      amountPaise: entry.amountPaise,
      paymentStatus: entry.paymentStatus,
      fulfillmentStatus: entry.fulfillmentStatus,
      ...(typeof entry.paymentAttemptStatus === 'string' ? { paymentAttemptStatus: entry.paymentAttemptStatus } : {}),
      ...(typeof entry.businessId === 'string' ? { businessId: entry.businessId } : {}),
      items,
    };
  });
}

function dateLabel(value: unknown): string {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function dateTimeLocal(value: unknown): string {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

async function adminRequest(path: string, method = 'GET', body?: unknown): Promise<unknown> {
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let payload: unknown;
  try { payload = await response.json() as unknown; } catch { payload = undefined; }
  if (!response.ok) {
    throw new AdminRequestError(isRecord(payload) && typeof payload.message === 'string'
      ? payload.message
      : `Request failed (${response.status}).`, response.status);
  }
  return payload;
}

export function AdminClientWorkspace({ canCreate, canEdit, canPublish, theme }: {
  canCreate: boolean;
  canEdit: boolean;
  canPublish: boolean;
  theme: 'light' | 'dark';
}) {
  const [businesses, setBusinesses] = useState<AdminBusiness[]>([]);
  const [businessesLoaded, setBusinessesLoaded] = useState(false);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [businessId, setBusinessId] = useState('');
  const [detail, setDetail] = useState<AdminWorkspaceDetail | null>(null);
  const [services, setServices] = useState<AdminService[]>([]);
  const [teamMembers, setTeamMembers] = useState<AdminTeamMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [previewMode, setPreviewMode] = useState(false);
  const [samplePreview, setSamplePreview] = useState(false);
  const [cmsTab, setCmsTab] = useState<'clients' | 'enquiries' | 'services' | 'projects' | 'orders' | 'workUpdates' | 'setup'>('workUpdates');
  const [businessSearch, setBusinessSearch] = useState('');
  const [businessStatusFilter, setBusinessStatusFilter] = useState<'all' | 'active' | 'archived'>('all');
  const [showMembershipDetails, setShowMembershipDetails] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [showServiceAssign, setShowServiceAssign] = useState(false);
  const [showProjectCreate, setShowProjectCreate] = useState(false);
  const [businessName, setBusinessName] = useState('');
  const [renameBusinessName, setRenameBusinessName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [logoFileId, setLogoFileId] = useState('');
  const [serviceSlug, setServiceSlug] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [projectDescription, setProjectDescription] = useState('');
  const [projectServiceSlug, setProjectServiceSlug] = useState('');
  const [projectTeamMemberId, setProjectTeamMemberId] = useState('');
  const [projectDraft, setProjectDraft] = useState<{
    id: string;
    title: string;
    description: string;
    serviceSlug: string;
    responsibleTeamMemberId: string;
    status: string;
  } | null>(null);
  const [workTitle, setWorkTitle] = useState('');
  const [workDescription, setWorkDescription] = useState('');
  const [workKind, setWorkKind] = useState('task');
  const [workServiceSlug, setWorkServiceSlug] = useState('');
  const [workProjectId, setWorkProjectId] = useState('');
  const [workTeamMemberId, setWorkTeamMemberId] = useState('');
  const [workStatus, setWorkStatus] = useState('planned');
  const [workPlatform, setWorkPlatform] = useState('');
  const [workScheduledAt, setWorkScheduledAt] = useState('');
  const [workDueAt, setWorkDueAt] = useState('');
  const [includeWorkInternalNote, setIncludeWorkInternalNote] = useState(true);
  const [workInternalNote, setWorkInternalNote] = useState('');
  const [workCaption, setWorkCaption] = useState('');
  const [workExternalUrl, setWorkExternalUrl] = useState('');
  const [workFileId, setWorkFileId] = useState('');
  const [workAttachmentFileIds, setWorkAttachmentFileIds] = useState<string[]>([]);
  const workAttachmentInput = useRef<HTMLInputElement>(null);
  const [fileCategory, setFileCategory] = useState('deliverable');
  const [historyServiceFilter, setHistoryServiceFilter] = useState('');
  const [openThreadId, setOpenThreadId] = useState('');
  const [openEnquiryId, setOpenEnquiryId] = useState('');
  const [enquiryStatusFilter, setEnquiryStatusFilter] = useState('all');
  const [enquirySearch, setEnquirySearch] = useState('');
  const [enquiryStatusDrafts, setEnquiryStatusDrafts] = useState<Record<string, string>>({});
  const [enquiryResponseDrafts, setEnquiryResponseDrafts] = useState<Record<string, string>>({});
  const [versionDraft, setVersionDraft] = useState<{
    itemId: string; title: string; description: string; caption: string; fileId: string;
    externalUrl: string; scheduledAt: string; requestApproval: boolean;
  } | null>(null);
  const [requestApproval, setRequestApproval] = useState(false);
  const [supportReply, setSupportReply] = useState<Record<string, string>>({});
  const [internalReply, setInternalReply] = useState<Record<string, boolean>>({});

  const root = '/api/admin/client-workspace';

  const loadDevelopmentSamples = useCallback(() => {
    setSamplePreview(true);
    setBusinesses(developmentSampleBusinesses);
    setBusinessesLoaded(true);
    setBusinessId(sampleBusinessId);
    setDetail(developmentSampleDetail);
    setOrders(developmentSampleOrders);
    setServices(developmentSampleServices);
    setTeamMembers(developmentSampleTeamMembers);
  }, []);

  const loadBusinesses = useCallback(async () => {
    setBusinessesLoaded(false);
    const result = await adminRequest(`${root}/businesses`);
    const list = isRecord(result) ? asRows(result.businesses) : [];
    setBusinesses(list.map((record) => ({
      id: record.id,
      name: text(record.name),
      status: text(record.status),
      memberCount: typeof record.memberCount === 'number' ? record.memberCount : 0,
    })));
    setBusinessesLoaded(true);
    setSamplePreview(false);
    setBusinessId((current) => {
      const active = list.filter((item) => text(item.status, 'active') === 'active');
      return active.some((item) => item.id === current) ? current : active[0]?.id || '';
    });
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) { setDetail(null); return; }
    const result = await adminRequest(`${root}/businesses/${encodeURIComponent(id)}`);
    if (!isRecord(result) || !isRecord(result.business) || typeof result.business.id !== 'string') {
      throw new Error('The business workspace response is incomplete.');
    }
    setDetail({
      business: result.business as AdminRow,
      memberships: asRows(result.memberships),
      services: asRows(result.services),
      projects: asRows(result.projects),
      items: asRows(result.items),
      versions: asRows(result.versions),
      approvals: asRows(result.approvals),
      decisions: asRows(result.decisions),
      files: asRows(result.files),
      enquiries: asRows(result.enquiries),
      threads: asRows(result.threads),
      replies: asRows(result.replies),
    });
    setRenameBusinessName(text(result.business.name));
  }, []);

  const refresh = useCallback(async (selectedBusinessId?: string) => {
    setLoading(true);
    setError('');
    try {
      const [businessResult, supportingDataResult] = await Promise.allSettled([
        loadBusinesses(),
        Promise.all([
          adminRequest(`${root}/team-members`).then((result) => {
            const records = isRecord(result) ? asRows(result.teamMembers) : [];
            setTeamMembers(records.flatMap((member) =>
              typeof member.id === 'string' && typeof member.name === 'string'
                ? [{ id: member.id, name: member.name }]
                : []));
          }),
          adminRequest(`${root}/orders`).then((result) => {
            setOrders(isRecord(result) ? adminOrders(result.orders) : adminOrders(undefined));
          }),
          fetch('/api/services', { credentials: 'same-origin' }).then(async (response) => {
            let result: unknown;
            try { result = await response.json() as unknown; } catch { result = undefined; }
            if (!response.ok) {
              throw new Error(isRecord(result) && typeof result.message === 'string'
                ? result.message
                : `Published services could not be loaded (HTTP ${response.status}).`);
            }
            const list = isRecord(result) ? result.services : undefined;
            if (!Array.isArray(list)) throw new Error('Published services could not be loaded.');
            setServices(list.flatMap((service) => isRecord(service) && typeof service.slug === 'string' && typeof service.title === 'string'
              ? [{ slug: service.slug, title: service.title }]
              : []));
          }),
        ]),
      ]);
      if (businessResult.status === 'rejected') throw businessResult.reason;
      if (supportingDataResult.status === 'rejected') throw supportingDataResult.reason;
      if (selectedBusinessId && !samplePreview) await loadDetail(selectedBusinessId);
    } catch (loadError) {
      const businessListUnavailable = loadError instanceof AdminRequestError &&
        loadError.status === 503 &&
        /^Client Workspace data is unavailable: public\.client_business(?:es|_memberships) is missing/.test(loadError.message);
      if (import.meta.env.DEV && businessListUnavailable) {
        loadDevelopmentSamples();
        setError(loadError.message);
      } else {
        setError(loadError instanceof Error ? loadError.message : 'Client workspace data could not be loaded.');
      }
    } finally {
      setLoading(false);
    }
  }, [loadBusinesses, loadDetail, loadDevelopmentSamples, samplePreview]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    let active = true;
    if (!businessId) { setDetail(null); return; }
    if (samplePreview) {
      const business = developmentSampleBusinesses.find((item) => item.id === businessId);
      if (business) setDetail(developmentSampleDetailFor(business));
      return () => { active = false; };
    }
    setError('');
    void loadDetail(businessId).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : 'Business records could not be loaded.');
    });
    return () => { active = false; };
  }, [businessId, loadDetail, samplePreview]);

  useEffect(() => {
    setWorkServiceSlug((current) => {
      if (!detail) return '';
      const assigned = detail.services.flatMap((service) =>
        typeof service.service_slug === 'string' && typeof service.service_name === 'string'
          ? [{ slug: text(service.service_slug), name: text(service.service_name) }]
          : []);
      if (assigned.some((service) => service.slug === current)) return current;
      return assigned.length === 1 ? assigned[0].slug : '';
    });
  }, [businessId, detail]);

  const act = async (label: string, operation: () => Promise<void>) => {
    if (busy || samplePreview) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await operation();
      setNotice(label);
      if (businessId) await loadDetail(businessId);
      await loadBusinesses();
    } catch (operationError) {
      setError(operationError instanceof Error ? operationError.message : 'The change could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const businessPath = (suffix = '') => `${root}/businesses/${encodeURIComponent(businessId)}${suffix}`;
  const visibleItems = useMemo(() => detail?.items.filter((item) =>
    (!previewMode || item.publication_state === 'published') &&
    (!historyServiceFilter || (historyServiceFilter === '__general'
      ? !item.service_slug
      : item.service_slug === historyServiceFilter))) || [],
  [detail, historyServiceFilter, previewMode]);
  const visibleProjects = useMemo(() => detail?.projects.filter((project) =>
    !previewMode || project.publication_state === 'published') || [], [detail, previewMode]);
  const visibleFiles = useMemo(() => detail?.files.filter((file) =>
    !previewMode || file.publication_state === 'published' && file.upload_state === 'complete') || [], [detail, previewMode]);

  async function createBusiness(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await act('Business created.', async () => {
      const result = await adminRequest(`${root}/businesses`, 'POST', { name: businessName.trim() });
      const createdBusiness = isRecord(result) && isRecord(result.business) ? result.business : undefined;
      if (!createdBusiness || typeof createdBusiness.id !== 'string') {
        throw new Error('The server did not return the created business.');
      }
      const createdBusinessId = createdBusiness.id;
      setBusinessName('');
      setBusinesses((current) => [...current, {
        id: createdBusinessId,
        name: text(createdBusiness.name),
        status: text(createdBusiness.status, 'active'),
        memberCount: 0,
      }]);
      setBusinessId(createdBusinessId);
    });
  }

  async function saveBusinessName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = renameBusinessName.trim();
    if (!name || name === text(detail?.business.name)) return;
    await act('Business name updated.', async () => {
      await adminRequest(businessPath(), 'PATCH', { name });
    });
  }

  async function linkMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await act('Client account linked.', async () => {
      await adminRequest(businessPath('/memberships'), 'POST', { email: memberEmail.trim() });
      setMemberEmail('');
    });
  }

  async function assignService(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await act('Service assigned.', async () => {
      await adminRequest(businessPath('/services'), 'POST', { serviceSlug });
      setServiceSlug('');
      setShowServiceAssign(false);
    });
  }

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await act('Project saved as a draft.', async () => {
      await adminRequest(businessPath('/projects'), 'POST', {
        title: projectTitle.trim(),
        description: projectDescription.trim(),
        serviceSlug: projectServiceSlug || undefined,
        responsibleTeamMemberId: projectTeamMemberId,
        publicationState: 'draft',
      });
      setProjectTitle('');
      setProjectDescription('');
      setProjectServiceSlug('');
      setProjectTeamMemberId('');
      setShowProjectCreate(false);
    });
  }

  async function updateProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!projectDraft) return;
    await act('Project updated.', async () => {
      await adminRequest(businessPath(`/projects/${encodeURIComponent(projectDraft.id)}`), 'PATCH', {
        title: projectDraft.title.trim(),
        description: projectDraft.description.trim(),
        serviceSlug: projectDraft.serviceSlug || null,
        ...(projectDraft.responsibleTeamMemberId
          ? { responsibleTeamMemberId: projectDraft.responsibleTeamMemberId }
          : {}),
        status: projectDraft.status,
      });
      setProjectDraft(null);
    });
  }

  async function createWorkItem(publication: 'draft' | 'published', event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    await act(publication === 'published' ? 'Work update published to the client.' : 'Work update saved as a draft.', async () => {
      const body: Record<string, unknown> = {
        title: workTitle.trim(),
        description: workDescription.trim(),
        kind: workKind,
        serviceSlug: workServiceSlug || undefined,
        projectId: workProjectId || undefined,
        responsibleTeamMemberId: workTeamMemberId,
        status: publication === 'published' && requestApproval ? 'awaiting_client_approval' : workStatus,
        publicationState: publication,
        platform: workPlatform.trim(),
        scheduledAt: workScheduledAt ? new Date(workScheduledAt).toISOString() : undefined,
        dueAt: workDueAt ? new Date(workDueAt).toISOString() : undefined,
        requestApproval,
        attachmentFileIds: workAttachmentFileIds,
        internalNotes: includeWorkInternalNote ? workInternalNote.trim() : '',
      };
      if (workKind === 'creative') {
        body.version = {
          title: workTitle.trim(),
          description: workDescription.trim(),
          caption: workCaption.trim(),
          fileId: workFileId || null,
          externalUrl: workExternalUrl.trim() || null,
        };
      }
      await adminRequest(businessPath('/items'), 'POST', body);
      setWorkTitle('');
      setWorkDescription('');
      setWorkCaption('');
      setWorkExternalUrl('');
      setWorkFileId('');
      setWorkAttachmentFileIds([]);
      setWorkScheduledAt('');
      setWorkDueAt('');
      setWorkInternalNote('');
      setIncludeWorkInternalNote(true);
      setWorkProjectId('');
      setWorkTeamMemberId('');
      setRequestApproval(false);
    });
  }

  async function createVersion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!versionDraft || samplePreview) return;
    const item = detail?.items.find((record) => record.id === versionDraft.itemId);
    if (!item) { setError('Refresh the workspace before creating a new version.'); return; }
    if (versionDraft.requestApproval && !versionDraft.fileId && !versionDraft.externalUrl.trim()) {
      setError('Attach a file or HTTPS preview link before requesting approval.');
      return;
    }
    await act('New deliverable version saved.', async () => {
      await adminRequest(businessPath(`/items/${encodeURIComponent(item.id)}/versions`), 'POST', {
        expectedVersion: Number(item.current_version),
        title: versionDraft.title.trim(),
        description: versionDraft.description.trim(),
        caption: versionDraft.caption.trim(),
        fileId: versionDraft.fileId || null,
        externalUrl: versionDraft.externalUrl.trim() || null,
        scheduledAt: versionDraft.scheduledAt ? new Date(versionDraft.scheduledAt).toISOString() : undefined,
        requestApproval: versionDraft.requestApproval,
      });
      setVersionDraft(null);
    });
  }

  async function updateItem(item: AdminRow, update: Record<string, unknown>, noticeText: string) {
    await act(noticeText, async () => {
      await adminRequest(businessPath(`/items/${encodeURIComponent(item.id)}`), 'PATCH', update);
    });
  }

  async function uploadFile(file: File, category: string) {
    if (!businessId) return;
    await act('File uploaded privately. Publish it when it is ready for the client.', async () => {
      const signed = await adminRequest(businessPath('/files/upload-url'), 'POST', {
        name: file.name,
        contentType: file.type,
        sizeBytes: file.size,
        category,
      });
      if (!isRecord(signed) || typeof signed.fileId !== 'string' || typeof signed.uploadUrl !== 'string') {
        throw new Error('The upload service returned an invalid target.');
      }

      const target = new URL(signed.uploadUrl);
      if (target.protocol !== 'https:') throw new Error('The upload target is not secure.');
      const uploaded = await fetch(target.toString(), {
        method: 'PUT',
        headers: { 'Content-Type': file.type, 'x-upsert': 'false' },
        body: file,
      });
      if (!uploaded.ok) throw new Error('The file could not be uploaded to protected storage.');
      await adminRequest(businessPath(`/files/${encodeURIComponent(signed.fileId)}/complete`), 'POST', {});
    });
  }

  async function deleteFile(file: AdminRow) {
    if (!window.confirm(`Remove "${text(file.name)}" from this workspace?`)) return;
    await act('File removed from the workspace.', async () => {
      await adminRequest(businessPath(`/files/${encodeURIComponent(file.id)}`), 'DELETE');
    });
  }

  async function uploadWorkAttachment(file: File) {
    if (!businessId || busy || samplePreview) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const signed = await adminRequest(businessPath('/files/upload-url'), 'POST', {
        name: file.name,
        contentType: file.type,
        sizeBytes: file.size,
        category: 'deliverable',
      });
      if (!isRecord(signed) || typeof signed.fileId !== 'string' || typeof signed.uploadUrl !== 'string') {
        throw new Error('The upload service returned an invalid target.');
      }
      const target = new URL(signed.uploadUrl);
      if (target.protocol !== 'https:') throw new Error('The upload target is not secure.');
      const uploaded = await fetch(target.toString(), {
        method: 'PUT',
        headers: { 'Content-Type': file.type, 'x-upsert': 'false' },
        body: file,
      });
      if (!uploaded.ok) throw new Error('The file could not be uploaded to protected storage.');
      await adminRequest(businessPath(`/files/${encodeURIComponent(signed.fileId)}/complete`), 'POST', {});
      const attachedFileId: string = signed.fileId;
      setWorkAttachmentFileIds((current: string[]) => [...current, attachedFileId]);
      setWorkFileId((current: string) => current || attachedFileId);
      setNotice('Attachment uploaded and ready to share.');
      await loadDetail(businessId);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'The attachment could not be uploaded.');
    } finally {
      setBusy(false);
    }
  }

  async function openAdminFile(fileId: string) {
    if (samplePreview) return;
    const result = await adminRequest(businessPath(`/files/${encodeURIComponent(fileId)}/url`));
    if (!isRecord(result) || typeof result.url !== 'string') {
      throw new Error('The protected file link is invalid.');
    }
    const target = new URL(result.url);
    if (target.protocol !== 'https:') throw new Error('The protected file link is not secure.');
    window.open(target.toString(), '_blank', 'noopener,noreferrer');
  }

  async function sendSupportReply(threadId: string) {
    const message = supportReply[threadId]?.trim();
    if (!message) return;
    await act(internalReply[threadId] ? 'Internal note saved.' : 'Client reply sent.', async () => {
      await adminRequest(businessPath(`/support/${encodeURIComponent(threadId)}/replies`), 'POST', {
        message,
        isInternal: internalReply[threadId] === true,
        idempotencyKey: crypto.randomUUID(),
      });
      setSupportReply((current) => ({ ...current, [threadId]: '' }));
    });
  }

  async function saveBusinessEnquiry(enquiry: AdminRow) {
    const status = enquiryStatusDrafts[enquiry.id] || text(enquiry.status, 'new');
    const responseMessage = enquiryResponseDrafts[enquiry.id] ?? text(enquiry.response_message);
    await act('Business enquiry updated.', async () => {
      await adminRequest(businessPath(`/enquiries/${encodeURIComponent(enquiry.id)}`), 'PATCH', {
        status,
        responseMessage,
      });
    });
  }

  const repliesFor = (threadId: string) => detail?.replies.filter((reply) =>
    reply.thread_id === threadId && (!previewMode || reply.is_internal !== true)) || [];
  const visibleBusinessEnquiries = detail?.enquiries.filter((enquiry) => {
    const status = text(enquiry.status, 'new');
    const member = detail.memberships.find((item) => item.user_id === enquiry.client_user_id);
    const searchable = `${enquiry.id} ${enquiry.service_topic} ${enquiry.message} ${member?.user_email || ''}`.toLowerCase();
    return (enquiryStatusFilter === 'all' || status === enquiryStatusFilter) &&
      searchable.includes(enquirySearch.trim().toLowerCase());
  }) || [];
  const versionsFor = (itemId: string) => detail?.versions.filter((version) => version.work_item_id === itemId) || [];
  const activeBusinesses = businesses.filter((business) => business.status === 'active');
  const archivedBusinesses = businesses.filter((business) => business.status === 'archived');
  const visibleBusinesses = businesses.filter((business) => {
    const matchesSearch = `${business.name} ${business.status}`.toLowerCase().includes(businessSearch.trim().toLowerCase());
    const matchesStatus = businessStatusFilter === 'all' || business.status === businessStatusFilter;
    return matchesSearch && matchesStatus;
  });
  const visibleOrders = orders.filter((order) => {
    const linkedBusiness = businesses.find((business) => business.id === order.businessId);
    const searchText = `${order.orderReference} ${linkedBusiness?.name || ''} ${order.items.map((item) => item.title).join(' ')} ${order.paymentStatus} ${order.fulfillmentStatus}`.toLowerCase();
    return searchText.includes(orderSearch.trim().toLowerCase()) &&
      (orderStatusFilter === 'all' || order.fulfillmentStatus.toLowerCase() === orderStatusFilter);
  });
  const selectedBusiness = activeBusinesses.find((business) => business.id === businessId);
  const selectedBusinessDetail = detail?.business.id === businessId ? detail : null;
  const selectedBusinessOwnerEmail = text(selectedBusinessDetail?.business.owner_email);
  const selectedBusinessName = selectedBusinessDetail
    ? text(selectedBusinessDetail.business.name)
    : selectedBusiness?.name;
  const selectedBusinessStatus = selectedBusinessDetail
    ? text(selectedBusinessDetail.business.status)
    : selectedBusiness?.status;
  const activeMemberCount = selectedBusinessDetail
    ? selectedBusinessDetail.memberships.filter((member) => member.status === 'active').length
    : selectedBusiness?.memberCount;
  const businessSelector = (
    <select aria-label="Change selected business" value={businessId} disabled={!businessesLoaded || activeBusinesses.length === 0} onChange={(event) => setBusinessId(event.target.value)} className="mt-1.5 min-h-11 w-full min-w-0 rounded-xl border border-[#DCE5DC] bg-white px-3 text-sm font-semibold text-[#294B36] disabled:cursor-not-allowed disabled:bg-[#F8FAF7] disabled:text-[#718074]">
      {!businessId && <option value="">{error ? 'Business list unavailable' : businessesLoaded ? 'No active business selected' : 'Loading businesses…'}</option>}
      {activeBusinesses.map((business) => <option key={business.id} value={business.id}>{business.name}</option>)}
    </select>
  );
  const businessSummary = (
    <section className="ng-cw-card ng-cw-business-summary is-compact" aria-label="Selected business summary">
      <div className="ng-cw-business-summary__identity">
        <span className="ng-cw-business-summary__monogram" aria-hidden="true">
          {selectedBusinessName?.trim().charAt(0).toUpperCase() || <Building2 size={20} />}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-lg font-bold text-[#183322]">
              {selectedBusinessName || (error ? 'Business list unavailable' : businessesLoaded ? 'No active businesses' : 'Loading business list…')}
            </h3>
            <span className="ng-cw-status-pill" data-tone="green">
              {text(selectedBusinessStatus, error ? 'Unavailable' : businessesLoaded ? 'No selection' : 'Loading').replaceAll('_', ' ')}
            </span>
          </div>
          <p className="mt-1 truncate text-xs text-[#526456]">
            {selectedBusinessDetail ? selectedBusinessOwnerEmail || 'Client email unavailable' : selectedBusinessName ? error ? 'Unavailable' : 'Loading business details…' : '—'}
          </p>
        </div>
      </div>
      <div className="ng-cw-business-summary__item">
        <UserRound className="ng-cw-business-summary__icon" size={20} aria-hidden="true" />
        <div className="min-w-0">
          <p className="ng-cw-business-summary__label">Owner / Contact</p>
          <p className="ng-cw-business-summary__value">{text(selectedBusinessDetail?.business.owner_contact_name, 'Unavailable')}</p>
        </div>
      </div>
      <div className="ng-cw-business-summary__item">
        <MapPin className="ng-cw-business-summary__icon" size={20} aria-hidden="true" />
        <div className="min-w-0">
          <p className="ng-cw-business-summary__label">Location</p>
          <p className="ng-cw-business-summary__value">{text(selectedBusinessDetail?.business.location, 'Unavailable')}</p>
        </div>
      </div>
      <div className="ng-cw-business-summary__item ng-cw-business-summary__members">
        <Users className="ng-cw-business-summary__icon" size={20} aria-hidden="true" />
        <div className="min-w-0">
          <p className="ng-cw-business-summary__label">Members</p>
          <p className="ng-cw-business-summary__value">{activeMemberCount ?? '—'} members</p>
        </div>
      </div>
    </section>
  );
  const readOnlyPreview = previewMode || samplePreview;

  return <section className={`admin-client-workspace ng-cw-root w-full max-w-none ${samplePreview ? 'is-sample-preview' : ''}`} data-theme={theme} data-active-tab={cmsTab} aria-label="Client workspace administration">
    <div className="ng-cw-workspace-toolbar">
        <h2 className="ng-cw-workspace-title">Client Workspace</h2>
        <label className="ng-cw-toolbar-selector">
          Client business
          {businessSelector}
        </label>
        <div className="ng-cw-toolbar-actions">
          <button type="button" onClick={() => setPreviewMode((current) => !current)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#DCE5DC] bg-white px-3 text-sm font-semibold text-[#294B36]">
            {previewMode ? <EyeOff size={16} /> : <Eye size={16} />}{previewMode ? 'Exit client preview' : 'Client preview'}
          </button>
          <button type="button" onClick={() => void refresh(businessId)} disabled={loading} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#DCE5DC] bg-white px-3 text-sm font-semibold text-[#294B36] disabled:opacity-50">
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />Refresh
          </button>
        </div>
    </div>

    {error && !samplePreview && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
    {notice && <p className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800" role="status">{notice}</p>}

    {samplePreview && <div className="ng-cw-sample-banner" role="status">
      <strong>LOCAL SAMPLE PREVIEW</strong>
      <span title={error}>{error}</span>
      <span>Sample records are read-only and never saved.</span>
    </div>}
    {businessSummary}

    <div className="ng-cw-tab-shell">
      <nav className="ng-cw-scroll ng-cw-tab-nav flex min-w-0 items-center gap-1 overflow-x-auto" aria-label="Client Workspace sections">
        {([
          ['clients', 'Clients / Members', <Users className="h-4 w-4 shrink-0" />],
          ['enquiries', 'Enquiries', <MessageSquare className="h-4 w-4 shrink-0" />],
          ['services', 'Services', <BriefcaseBusiness className="h-4 w-4 shrink-0" />],
          ['projects', 'Projects', <FolderKanban className="h-4 w-4 shrink-0" />],
          ['orders', 'Orders', <ShoppingBag className="h-4 w-4 shrink-0" />],
          ['workUpdates', 'Work Updates', <ClipboardList className="h-4 w-4 shrink-0" />],
          ['setup', 'Setup & Files', <Settings className="h-4 w-4 shrink-0" />],
        ] as const).map(([id, label, icon]) => (
          <button
            type="button"
            key={id}
            aria-current={cmsTab === id ? 'page' : undefined}
            onClick={() => setCmsTab(id)}
            className={`ng-cw-tab-button inline-flex min-h-11 shrink-0 items-center gap-2 px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${cmsTab === id ? 'is-active' : ''}`}
          >
            {icon}
            {label}
          </button>
        ))}
      </nav>
    </div>
    <div className={`${cmsTab === 'clients' ? '' : 'hidden '}grid min-w-0 gap-4`}>
      <section className="ng-cw-card ng-cw-tab-panel p-5">
        <div className="ng-cw-section-banner ng-cw-client-list-header mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3"><BriefcaseBusiness className="text-[#2F8147]" /><div><h3 className="font-bold text-[#183322]">Client businesses</h3><p className="text-xs text-[#6D796F]">{businessesLoaded ? `${activeBusinesses.length} active · ${archivedBusinesses.length} archived` : loading ? 'Loading business records…' : 'Business records unavailable'}</p></div></div>
          {!readOnlyPreview && canCreate && businessesLoaded && <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(event) => void createBusiness(event)}>
            <input required minLength={2} maxLength={160} value={businessName} onChange={(event) => setBusinessName(event.target.value)} placeholder="New business name" aria-label="New business name" className="min-h-10 min-w-0 flex-1 rounded-xl border border-[#DCE5DC] px-3 text-sm" />
            <button disabled={busy} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#087746] px-4 text-sm font-semibold text-white disabled:opacity-50"><Plus size={16} />Add business</button>
          </form>}
        </div>
        <div className="ng-cw-business-filters">
          <label className="ng-cw-search-field">
            <span className="sr-only">Search client businesses</span>
            <input type="search" value={businessSearch} onChange={(event) => setBusinessSearch(event.target.value)} placeholder="Search by business name or status…" />
          </label>
          <div className="ng-cw-status-filters" role="group" aria-label="Filter businesses by status">
            {([
              ['all', 'All'],
              ['active', 'Active'],
              ['archived', 'Archived'],
            ] as const).map(([status, label]) => <button key={status} type="button" aria-pressed={businessStatusFilter === status} className={businessStatusFilter === status ? 'is-active' : ''} onClick={() => setBusinessStatusFilter(status)}>{label}</button>)}
          </div>
        </div>
        <div className="ng-cw-table-wrap">
          <table className="ng-cw-table">
            <thead><tr><th>Business / Client</th><th>Members</th><th>Account status</th><th>Actions</th></tr></thead>
            <tbody>{visibleBusinesses.map((business) => <tr key={business.id}>
              <td><strong className="text-[#273B2C]">{business.name}</strong></td>
              <td className="ng-cw-tabular">{business.memberCount}</td>
              <td><span className="ng-cw-status-pill" data-tone={business.status === 'active' ? 'green' : business.status === 'archived' ? 'amber' : undefined}>{text(business.status).replaceAll('_', ' ')}</span></td>
              <td><div className="flex flex-wrap items-center gap-2">
                {business.status === 'active' && <button type="button" onClick={() => { setBusinessId(business.id); setShowMembershipDetails(false); }} aria-current={business.id === businessId ? 'true' : undefined} className="min-h-8 whitespace-nowrap rounded-lg border border-[#DCE5DC] px-2.5 text-xs font-semibold text-[#385640]">{business.id === businessId ? 'Selected' : 'Open workspace'}</button>}
                {business.status === 'active' && <button type="button" onClick={() => { setBusinessId(business.id); setShowMembershipDetails(true); }} className="min-h-8 whitespace-nowrap rounded-lg border border-[#DCE5DC] px-2.5 text-xs font-semibold text-[#385640]">Manage members</button>}
                {business.status === 'archived' && !readOnlyPreview && canEdit && <button type="button" disabled={busy} onClick={() => void act('Business restored.', async () => {
                  const result = await adminRequest(`${root}/businesses/${encodeURIComponent(business.id)}`, 'PATCH', { status: 'active' });
                  if (isRecord(result) && isRecord(result.business)) setBusinessId(business.id);
                })} className="min-h-8 whitespace-nowrap rounded-lg border border-[#BBD5BE] px-2.5 text-xs font-bold text-[#087746]">Restore</button>}
                {business.status === 'archived' && (readOnlyPreview || !canEdit) && <span className="text-xs text-[#718074]">Archived</span>}
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>
        {businessesLoaded && visibleBusinesses.length === 0 && <p className="mt-3 text-sm text-[#6D796F]">{businesses.length === 0 ? 'No client businesses are available.' : 'No businesses match this search and status filter.'}</p>}
        {!businessesLoaded && !loading && <p className="mt-4 text-sm text-[#6D796F]">Business records could not be loaded. Refresh to retry.</p>}
      </section>

      {detail && showMembershipDetails && <section className="ng-cw-card ng-cw-tab-panel p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h3 className="font-bold text-[#183322]">Client membership</h3><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-[#E5F3E4] px-3 py-1 text-xs font-semibold text-[#247345]">{text(detail.business.status)}</span>
          <button type="button" onClick={() => setShowMembershipDetails(false)} className="min-h-8 rounded-lg border border-[#DCE5DC] px-2.5 text-xs font-semibold text-[#385640]">Close members</button>
          {!readOnlyPreview && canEdit && text(detail.business.status) === 'active' && <button type="button" disabled={busy} onClick={() => void act('Business archived. Order and membership records are preserved.', async () => {
            await adminRequest(businessPath(), 'PATCH', { status: 'archived' });
          })} className="min-h-9 rounded-lg border border-amber-300 px-3 text-xs font-bold text-amber-900">Archive business</button>}
          {!readOnlyPreview && canEdit && text(detail.business.status) === 'archived' && <button type="button" disabled={busy} onClick={() => void act('Business restored.', async () => {
            await adminRequest(businessPath(), 'PATCH', { status: 'active' });
          })} className="min-h-9 rounded-lg border border-[#BBD5BE] px-3 text-xs font-bold text-[#087746]">Restore business</button>}
        </div></div>
        {!readOnlyPreview && canEdit && <form className="mb-4 flex flex-col gap-2 sm:flex-row" onSubmit={(event) => {
          event.preventDefault();
          if (!logoFileId) return;
          void act('Business logo updated.', async () => {
            await adminRequest(businessPath(), 'PATCH', { logoFileId });
            setLogoFileId('');
          });
        }}>
          <select required value={logoFileId} onChange={(event) => setLogoFileId(event.target.value)} className="min-h-10 min-w-0 flex-1 rounded-xl border border-[#DCE5DC] bg-white px-3 text-sm">
            <option value="">Choose a completed brand image for the logo</option>
            {detail.files.filter((file) => file.category === 'brand_asset' && file.upload_state === 'complete').map((file) =>
              <option key={file.id} value={file.id}>{text(file.name)}</option>)}
          </select>
          <button disabled={busy || !logoFileId} className="min-h-10 rounded-xl border border-[#DCE5DC] px-3 text-sm font-semibold">Set business logo</button>
        </form>}
        {!readOnlyPreview && canEdit && <form className="mb-4 flex flex-col gap-2 sm:flex-row" onSubmit={(event) => void saveBusinessName(event)}>
          <input required minLength={2} maxLength={160} value={renameBusinessName} onChange={(event) => setRenameBusinessName(event.target.value)} aria-label="Business name" placeholder="Business name" className="min-h-10 min-w-0 flex-1 rounded-xl border border-[#DCE5DC] px-3 text-sm" />
          <button disabled={busy || !renameBusinessName.trim() || renameBusinessName.trim() === text(detail.business.name)} className="min-h-10 rounded-xl border border-[#BBD5BE] px-3 text-sm font-semibold text-[#087746]">Save business name</button>
        </form>}
        {!readOnlyPreview && canCreate && <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(event) => void linkMember(event)}>
          <input required type="email" value={memberEmail} onChange={(event) => setMemberEmail(event.target.value)} placeholder="Confirmed client account email" className="min-h-11 min-w-0 flex-1 rounded-xl border border-[#DCE5DC] px-3" />
          <button disabled={busy} className="min-h-11 rounded-xl bg-[#087746] px-4 font-semibold text-white disabled:opacity-50">Link account</button>
        </form>}
        <div className="ng-cw-table-wrap mt-4">
          <table className="ng-cw-table">
            <thead><tr><th>Client account</th><th>Access status</th><th>Actions</th></tr></thead>
            <tbody>{detail.memberships.map((member) => <tr key={member.id}>
              <td className="break-all font-medium text-[#273B2C]">{text(member.user_email)}</td>
              <td><span className="ng-cw-status-pill" data-tone={member.status === 'active' ? 'green' : member.status === 'revoked' ? 'red' : 'amber'}>{text(member.status).replaceAll('_', ' ')}</span></td>
              <td><div className="flex flex-wrap items-center gap-2">
                {!readOnlyPreview && canEdit && <>
                  <button type="button" disabled={busy} onClick={() => void act('Membership status updated.', async () => {
                    await adminRequest(businessPath(`/memberships/${encodeURIComponent(member.id)}`), 'PATCH', { status: member.status === 'active' ? 'suspended' : 'active' });
                  })} className="min-h-8 whitespace-nowrap rounded-lg border border-[#DCE5DC] px-2.5 text-xs font-semibold">{member.status === 'active' ? 'Suspend' : 'Reactivate'}</button>
                  {member.status !== 'revoked' && <button type="button" disabled={busy} onClick={() => {
                    if (!window.confirm(`Revoke workspace access for ${text(member.user_email)}?`)) return;
                    void act('Membership access revoked.', async () => {
                      await adminRequest(businessPath(`/memberships/${encodeURIComponent(member.id)}`), 'PATCH', { status: 'revoked' });
                    });
                  }} className="min-h-8 whitespace-nowrap rounded-lg border border-rose-200 px-2.5 text-xs font-semibold text-rose-800">Revoke</button>}
                </>}
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>
        {detail.memberships.length === 0 && <p className="mt-3 text-sm text-[#6D796F]">No client accounts are linked to this business.</p>}
      </section>}
    </div>

    <section className={`${cmsTab === 'orders' ? '' : 'hidden '}ng-cw-tab-panel`}>
      <div className="ng-cw-section-banner mb-3 flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
        <div><h3 className="font-bold text-[#183322]">Recent service orders</h3>
          <p className="text-xs text-[#6D796F]">Payment attempts and fulfillment statuses are read from the order records.</p></div>
        <span className="text-xs font-semibold text-[#6D796F]">{visibleOrders.length} of {orders.length} orders</span>
      </div>
      <div className="ng-cw-business-filters">
        <label className="ng-cw-search-field">
          <span className="sr-only">Search service orders</span>
          <input type="search" value={orderSearch} onChange={(event) => setOrderSearch(event.target.value)} placeholder="Search by order ID, business, or service…" />
        </label>
        <div className="ng-cw-status-filters" role="group" aria-label="Filter orders by fulfillment status">
          {([
            ['all', 'All'],
            ['open', 'Open'],
            ['in_progress', 'In progress'],
            ['completed', 'Completed'],
            ['cancelled', 'Cancelled'],
          ] as const).map(([status, label]) => <button key={status} type="button" aria-pressed={orderStatusFilter === status} className={orderStatusFilter === status ? 'is-active' : ''} onClick={() => setOrderStatusFilter(status)}>{label}</button>)}
        </div>
      </div>
      {orders.length === 0
        ? <p className="text-sm text-[#6D796F]">No service orders have been placed yet.</p>
        : visibleOrders.length === 0
          ? <p className="text-sm text-[#6D796F]">No service orders match this search and status filter.</p>
        : <div className="ng-cw-table-wrap"><table className="ng-cw-table">
          <thead><tr><th>Order</th><th>Business</th><th>Amount</th><th>Payment</th><th>Latest attempt</th><th>Service</th></tr></thead>
          <tbody>{visibleOrders.map((order) => {
          const linkedBusiness = businesses.find((business) => business.id === order.businessId);
          const failedAttempt = ['FAILED', 'USER_DROPPED', 'VOID', 'CANCELLED'].includes(order.paymentAttemptStatus || '');
          return <tr key={order.id}>
            <td><strong className="block text-[#273B2C]">{order.items.map((item) =>
              `${item.title}${item.quantity > 1 ? ` × ${item.quantity}` : ''}`).join(', ') || 'NearGrow service'}</strong>
              <span className="mt-1 block text-xs text-[#718074]">{order.orderReference} · {dateLabel(order.createdAt)}</span></td>
            <td>{order.businessId ? linkedBusiness?.name ?? 'Linked workspace' : 'Not linked · awaiting verified payment'}</td>
            <td className="whitespace-nowrap font-semibold">{adminCurrencyFormatter.format(order.amountPaise / 100)}</td>
            <td><span className="ng-cw-status-pill" data-tone={failedAttempt || order.paymentStatus === 'failed' ? 'red' : order.paymentStatus === 'paid' ? 'green' : 'amber'}>{order.paymentStatus.replaceAll('_', ' ')}</span></td>
            <td>{order.paymentAttemptStatus ? <span className="ng-cw-status-pill" data-tone={failedAttempt ? 'red' : undefined}>{order.paymentAttemptStatus.replaceAll('_', ' ').toLowerCase()}</span> : '—'}</td>
            <td><span className="ng-cw-status-pill" data-tone={order.fulfillmentStatus === 'cancelled' ? 'red' : undefined}>{order.fulfillmentStatus.replaceAll('_', ' ')}</span></td>
          </tr>;
        })}</tbody>
        </table></div>}
    </section>

    {!businessId && businessesLoaded && <div className="rounded-2xl border border-dashed border-[#BFCDBF] bg-[#F8FAF6] p-8 text-center text-sm text-[#68756C]">Create or select a business to manage client-visible work.</div>}

    {detail && <>
      <section className={`${cmsTab === 'services' || cmsTab === 'projects' ? '' : 'hidden '}grid gap-4`}>
        <div className={`${cmsTab === 'services' ? '' : 'hidden '}ng-cw-tab-panel`}>
          <div className="ng-cw-section-banner mb-3 flex flex-wrap items-end justify-between gap-3 px-3 py-2.5">
            <div><h3 className="font-bold text-[#183322]">Assigned services</h3><p className="mt-1 text-xs text-[#6D796F]">Services assigned to this business and their published updates.</p></div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#6D796F]">{detail.services.length} services</span>
              {!readOnlyPreview && canCreate && <button type="button" onClick={() => setShowServiceAssign((current) => !current)} className="min-h-8 rounded-lg bg-[#087746] px-3 text-xs font-semibold text-white">{showServiceAssign ? 'Cancel' : 'Assign service'}</button>}
            </div>
          </div>
          {!readOnlyPreview && canCreate && showServiceAssign && <form className="mt-3 flex flex-wrap gap-2" onSubmit={(event) => void assignService(event)}>
            <select required value={serviceSlug} onChange={(event) => setServiceSlug(event.target.value)} className="min-h-11 min-w-0 flex-1 rounded-xl border border-[#DCE5DC] bg-white px-3">
              <option value="">Choose a published service</option>{services.map((service) => <option key={service.slug} value={service.slug}>{service.title}</option>)}
            </select>
            <button disabled={busy || !serviceSlug} className="min-h-11 rounded-xl bg-[#087746] px-4 font-semibold text-white disabled:opacity-50">Assign service</button>
          </form>}
          <div className="ng-cw-table-wrap mt-4">
            <table className="ng-cw-table">
              <thead><tr><th>Service</th><th>Assignment</th><th>Assigned</th><th>Published updates</th><th>Actions</th></tr></thead>
              <tbody>{detail.services.map((service) => <tr key={service.id}>
                <td><strong className="text-[#273B2C]">{text(service.service_name)}</strong></td>
                <td><span className="ng-cw-status-pill" data-tone={service.assignment_source === 'purchase' ? 'green' : undefined}>{service.assignment_source === 'purchase' ? 'Purchased' : 'Assigned'}</span></td>
                <td>{dateLabel(service.assigned_at)}</td>
                <td className="ng-cw-tabular">{detail.items.filter((item) => item.service_slug === service.service_slug && item.publication_state === 'published').length}</td>
                <td><div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => { setHistoryServiceFilter(text(service.service_slug)); setCmsTab('workUpdates'); }} className="min-h-8 whitespace-nowrap rounded-lg border border-[#DCE5DC] px-2.5 text-xs font-semibold text-[#385640]">View updates</button>
                  {!readOnlyPreview && canEdit && service.assignment_source !== 'purchase' && <button type="button" aria-label={`Unassign ${text(service.service_name)}`} onClick={() => void act('Service unassigned.', async () => {
                    await adminRequest(businessPath(`/services/${encodeURIComponent(text(service.service_slug))}`), 'DELETE');
                  })} className="min-h-8 whitespace-nowrap rounded-lg border border-rose-200 px-2.5 text-xs font-semibold text-rose-800">Unassign</button>}
                </div></td>
              </tr>)}</tbody>
            </table>
          </div>
          {detail.services.length === 0 && <p className="mt-3 text-sm text-[#6D796F]">No services are assigned or purchased for this business.</p>}
        </div>
        <div className={`${cmsTab === 'projects' ? '' : 'hidden '}ng-cw-tab-panel`}>
          <div className="ng-cw-section-banner mb-3 flex flex-wrap items-end justify-between gap-3 px-3 py-2.5">
            <div><h3 className="font-bold text-[#183322]">Projects</h3><p className="mt-1 text-xs text-[#6D796F]">Manage project details and client visibility.</p></div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#6D796F]">{visibleProjects.length} projects</span>
              {!readOnlyPreview && canCreate && <button type="button" onClick={() => setShowProjectCreate((current) => !current)} className="min-h-8 rounded-lg bg-[#087746] px-3 text-xs font-semibold text-white">{showProjectCreate ? 'Cancel' : 'Create project'}</button>}
            </div>
          </div>
          {!readOnlyPreview && canCreate && showProjectCreate && <form className="mt-3 grid gap-2" onSubmit={(event) => void createProject(event)}>
            <input required maxLength={200} value={projectTitle} onChange={(event) => setProjectTitle(event.target.value)} placeholder="Project or campaign title" className="min-h-11 rounded-xl border border-[#DCE5DC] px-3" />
            <textarea maxLength={6000} value={projectDescription} onChange={(event) => setProjectDescription(event.target.value)} placeholder="Client-visible description" className="min-h-20 rounded-xl border border-[#DCE5DC] p-3" />
            <select value={projectServiceSlug} onChange={(event) => setProjectServiceSlug(event.target.value)} className="min-h-11 rounded-xl border border-[#DCE5DC] bg-white px-3">
              <option value="">General project</option>{detail.services.map((service) => <option key={service.id} value={text(service.service_slug)}>{text(service.service_name)}</option>)}
            </select>
            <select required value={projectTeamMemberId} onChange={(event) => setProjectTeamMemberId(event.target.value)} className="min-h-11 rounded-xl border border-[#DCE5DC] bg-white px-3">
              <option value="">Responsible team member</option>{teamMembers.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
            </select>
            <button disabled={busy} className="min-h-10 justify-self-start rounded-xl bg-[#087746] px-4 font-semibold text-white disabled:opacity-50">Save project draft</button>
          </form>}
          {visibleProjects.length > 0 && <div className="ng-cw-table-wrap mt-4">
            <table className="ng-cw-table">
              <thead><tr><th>Project</th><th>Service</th><th>Responsible</th><th>Status</th><th>Visibility</th><th>Updated</th><th>Actions</th></tr></thead>
              <tbody>{visibleProjects.map((project) => <tr key={project.id}>
                <td><strong className="block text-[#273B2C]">{text(project.title)}</strong><span className="ng-cw-cell-preview mt-1 text-xs text-[#718074]">{text(project.description)}</span></td>
                <td>{text(detail.services.find((service) => service.service_slug === project.service_slug)?.service_name, 'General project')}</td>
                <td>{text(project.responsible_team_member, '—')}</td>
                <td><span className="ng-cw-status-pill">{text(project.status).replaceAll('_', ' ')}</span></td>
                <td><span className="ng-cw-status-pill" data-tone={project.publication_state === 'published' ? 'green' : 'amber'}>{text(project.publication_state)}</span></td>
                <td>{dateLabel(project.updated_at)}</td>
                <td><div className="flex flex-wrap items-center gap-2">
                  {!readOnlyPreview && canEdit && <button type="button" disabled={busy} onClick={() => setProjectDraft(projectDraft?.id === project.id ? null : {
                    id: project.id,
                    title: text(project.title),
                    description: text(project.description),
                    serviceSlug: text(project.service_slug),
                    responsibleTeamMemberId: text(project.responsible_team_member_id),
                    status: text(project.status, 'planned'),
                  })} className="min-h-8 whitespace-nowrap rounded-lg border border-[#DCE5DC] px-2.5 text-xs font-semibold text-[#385640]">{projectDraft?.id === project.id ? 'Cancel edit' : 'Edit'}</button>}
                  {!readOnlyPreview && canPublish && project.publication_state !== 'published' && <button type="button" disabled={busy} onClick={() => void act('Project published to the client.', async () => {
                    await adminRequest(businessPath(`/projects/${encodeURIComponent(project.id)}`), 'PATCH', { publicationState: 'published' });
                  })} className="min-h-8 whitespace-nowrap rounded-lg border border-[#BBD5BE] px-2.5 text-xs font-bold text-[#087746]">Publish</button>}
                  {!readOnlyPreview && canEdit && project.publication_state === 'published' && <button type="button" disabled={busy} onClick={() => void act('Project moved to draft.', async () => {
                    await adminRequest(businessPath(`/projects/${encodeURIComponent(project.id)}`), 'PATCH', { publicationState: 'draft' });
                  })} className="min-h-8 whitespace-nowrap rounded-lg border border-[#DCE5DC] px-2.5 text-xs font-semibold text-[#526456]">Move to draft</button>}
                </div></td>
              </tr>)}</tbody>
            </table>
          </div>}
          {visibleProjects.length === 0 && <p className="mt-3 text-sm text-[#6D796F]">{previewMode ? 'No published projects are visible to the client yet.' : 'No projects have been created for this business yet.'}</p>}
          {!readOnlyPreview && projectDraft && <form className="mt-4 grid gap-2 rounded-xl border border-[#E1E9E1] bg-[#F7F9F5] p-4 md:grid-cols-2" onSubmit={(event) => void updateProject(event)}>
            <input required maxLength={200} value={projectDraft.title} onChange={(event) => setProjectDraft((current) => current ? { ...current, title: event.target.value } : current)} aria-label="Project title" className="min-h-10 rounded-lg border border-[#DCE5DC] px-3 text-sm" />
            <textarea maxLength={6000} value={projectDraft.description} onChange={(event) => setProjectDraft((current) => current ? { ...current, description: event.target.value } : current)} aria-label="Project description" className="min-h-20 rounded-lg border border-[#DCE5DC] p-3 text-sm md:col-span-2" />
            <select value={projectDraft.serviceSlug} onChange={(event) => setProjectDraft((current) => current ? { ...current, serviceSlug: event.target.value } : current)} aria-label="Project service" className="min-h-10 rounded-lg border border-[#DCE5DC] bg-white px-3 text-sm">
              <option value="">General project</option>{detail.services.map((service) => <option key={service.id} value={text(service.service_slug)}>{text(service.service_name)}</option>)}
            </select>
            <select value={projectDraft.responsibleTeamMemberId} onChange={(event) => setProjectDraft((current) => current ? { ...current, responsibleTeamMemberId: event.target.value } : current)} aria-label="Responsible team member" className="min-h-10 rounded-lg border border-[#DCE5DC] bg-white px-3 text-sm">
              <option value="">Keep existing team member</option>{teamMembers.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
            </select>
            <select value={projectDraft.status} onChange={(event) => setProjectDraft((current) => current ? { ...current, status: event.target.value } : current)} aria-label="Project status" className="min-h-10 rounded-lg border border-[#DCE5DC] bg-white px-3 text-sm">
              <option value="planned">Planned</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="on_hold">On hold</option>
            </select>
            <button disabled={busy || !projectDraft.title.trim()} className="min-h-10 justify-self-start rounded-lg bg-[#087746] px-3 text-sm font-semibold text-white disabled:opacity-50">Save project</button>
          </form>}
        </div>
      </section>

      {(!previewMode || samplePreview) && <section className={`${cmsTab === 'workUpdates' ? '' : 'hidden '}ng-cw-card ng-cw-update-composer`}>
        <div className="ng-cw-section-banner ng-cw-update-heading">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D9F3E3] text-[#087746]"><ClipboardList size={19} /></span>
          <div className="min-w-0">
            <h3 className="font-bold text-[#183322]">Add Work Update</h3>
            <p className="mt-1 text-xs text-[#69776C]">Create and publish a client-visible progress update.</p>
          </div>
        </div>
        <div className="ng-cw-update-steps" aria-label="Work update steps">
          {[
            ['1', 'Service', 'Select service & basics'],
            ['2', 'Update', 'Add details & assignment'],
            ['3', 'Photos / files', 'Upload related files'],
            ['4', 'Publish', 'Save or publish to client'],
          ].map(([step, label, description]) => (
            <div key={step} className={`ng-cw-update-step ${step === '1' ? 'is-active' : ''}`}>
              <span className="ng-cw-update-step__number">{step}</span>
              <span className="min-w-0">
                <strong>{label}</strong>
                <small>{description}</small>
              </span>
            </div>
          ))}
        </div>
        {detail.services.length === 0 && <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950" role="status">
          <span>No assigned or purchased service is available for this business. Assign a service before creating an update.</span>
          <button type="button" onClick={() => setCmsTab('services')} className="min-h-10 rounded-lg border border-amber-300 bg-white px-3 font-bold text-[#087746]">Open Services</button>
        </div>}
        {canCreate && <form className="ng-cw-update-form" onSubmit={(event) => void createWorkItem('draft', event)}>
          <div className="ng-cw-update-grid ng-cw-update-basics">
            <label className="ng-cw-form-field">Assigned service
              <select required value={workServiceSlug} onChange={(event) => setWorkServiceSlug(event.target.value)} className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] bg-white px-3 text-sm font-medium text-[#183322]">
                <option value="">Choose an assigned service</option>{detail.services.map((service) => <option key={service.id} value={text(service.service_slug)}>{text(service.service_name)}</option>)}
              </select>
            </label>
            <label className="ng-cw-form-field">Status
              <select value={workStatus} onChange={(event) => setWorkStatus(event.target.value)} className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] bg-white px-3 text-sm font-medium">
                <option value="planned">Planned</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="on_hold">On hold</option>
              </select>
            </label>
            <label className="ng-cw-form-field">Update title
              <input required maxLength={200} value={workTitle} onChange={(event) => setWorkTitle(event.target.value)} placeholder="E.g., Website homepage wireframe completed" className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] px-3 text-sm font-normal" />
            </label>
          </div>
          <div className="ng-cw-update-grid ng-cw-update-schedule">
            <label className="ng-cw-form-field">Update date &amp; time
              <input type="datetime-local" value={workScheduledAt} onChange={(event) => setWorkScheduledAt(event.target.value)} className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] px-2 text-sm font-normal" />
            </label>
            <label className="ng-cw-form-field">Due date &amp; time
              <input type="datetime-local" value={workDueAt} onChange={(event) => setWorkDueAt(event.target.value)} className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] px-2 text-sm font-normal" />
            </label>
            <label className="ng-cw-form-field">Update type
              <select aria-label="Update type" value={workKind} onChange={(event) => setWorkKind(event.target.value)} className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] bg-white px-3 text-sm font-medium">
                <option value="task">Task</option><option value="creative">Creative / content</option><option value="milestone">Milestone</option><option value="report">Report</option><option value="deliverable">Deliverable</option>
              </select>
            </label>
            <label className="ng-cw-form-field">Responsible team member
              <select required value={workTeamMemberId} onChange={(event) => setWorkTeamMemberId(event.target.value)} className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] bg-white px-3 text-sm font-medium">
                <option value="">Choose a team member</option>{teamMembers.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
              </select>
            </label>
          </div>
          <div className="ng-cw-update-grid ng-cw-update-project">
            <label className="ng-cw-form-field">Project
              <select value={workProjectId} onChange={(event) => setWorkProjectId(event.target.value)} className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] bg-white px-3 text-sm font-medium">
                <option value="">No project</option>{detail.projects.map((project) => <option key={project.id} value={project.id}>{text(project.title)}</option>)}
              </select>
            </label>
            <label className="ng-cw-form-field">Platform / channel <span className="font-normal text-slate-400">(optional)</span>
              <input value={workPlatform} onChange={(event) => setWorkPlatform(event.target.value)} maxLength={120} placeholder="Select platform or channel" className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] px-3 text-sm font-normal" />
            </label>
          </div>
          <label className="ng-cw-form-field ng-cw-details-field">Details for this update <span className="text-rose-600">*</span>
            <textarea required maxLength={6000} value={workDescription} onChange={(event) => setWorkDescription(event.target.value)} placeholder="Describe what was done, the current progress, and next steps (e.g., tasks completed, changes, blockers, etc.)." className="min-h-24 min-w-0 rounded-lg border border-[#DCE5DC] p-3 text-sm font-normal" />
            <span className="ng-cw-character-count">{workDescription.length} / 6,000</span>
          </label>
          <div className="ng-cw-attachments">
            <div
              className="ng-cw-upload-dropzone"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const file = event.dataTransfer.files[0];
                if (file) void uploadWorkAttachment(file);
              }}
            >
              <FileUp className="ng-cw-upload-dropzone__icon" size={24} aria-hidden="true" />
              <strong>Photos / files <span className="font-normal text-slate-400">(optional)</span></strong>
              <p>Drop a file here, or choose one. Files remain private until publication.</p>
              <input ref={workAttachmentInput} type="file" accept="image/jpeg,image/png,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" className="hidden" onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file) void uploadWorkAttachment(file);
              }} />
              <button type="button" disabled={busy} onClick={() => workAttachmentInput.current?.click()} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#BBD5BE] bg-white px-3 text-sm font-bold text-[#087746]"><FileUp size={16} />Choose files</button>
            </div>
            <div className="ng-cw-selected-files">
              <h4>Selected files ({workAttachmentFileIds.length})</h4>
              {workAttachmentFileIds.length > 0 ? <ul>
                {workAttachmentFileIds.map((fileId) => {
                  const file = detail.files.find((entry) => entry.id === fileId);
                  return <li key={fileId}>
                    <span className="ng-cw-selected-file__icon"><FileUp size={16} aria-hidden="true" /></span>
                    <span className="ng-cw-selected-file__name">
                      <strong>{text(file?.name, 'Attached file')}</strong>
                      <small>{text(file?.category, 'Workspace file')}</small>
                    </span>
                    <button type="button" aria-label={`Remove ${text(file?.name, 'attached file')}`} onClick={() => setWorkAttachmentFileIds((current) => current.filter((id) => id !== fileId))}>Remove</button>
                  </li>;
                })}
              </ul> : <p className="ng-cw-no-selected-files">No files attached to this update yet.</p>}
            </div>
          </div>
          {workKind === 'creative' && <>
            <div className="ng-cw-update-grid ng-cw-update-creative-grid">
              <label className="ng-cw-form-field">Caption or creative text
                <textarea maxLength={2000} value={workCaption} onChange={(event) => setWorkCaption(event.target.value)} placeholder="Caption or creative text" className="min-h-20 rounded-lg border border-[#DCE5DC] p-3 text-sm font-normal" />
              </label>
              <label className="ng-cw-form-field">File attachment
                <select value={workFileId} onChange={(event) => setWorkFileId(event.target.value)} className="min-h-11 rounded-lg border border-[#DCE5DC] bg-white px-3 text-sm font-medium">
                  <option value="">No file attached</option>{detail.files.filter((file) => file.upload_state === 'complete').map((file) => <option key={file.id} value={file.id}>{text(file.name)} · {text(file.category)}</option>)}
                </select>
              </label>
              <label className="ng-cw-form-field">Preview or review link
                <input type="url" value={workExternalUrl} onChange={(event) => setWorkExternalUrl(event.target.value)} placeholder="HTTPS preview or review link" className="min-h-11 rounded-lg border border-[#DCE5DC] px-3 text-sm font-normal" />
              </label>
              <label className="ng-cw-approval-option"><input type="checkbox" checked={requestApproval} disabled={!canPublish} onChange={(event) => setRequestApproval(event.target.checked)} />Request client approval when publishing</label>
            </div>
          </>}
          <div className="ng-cw-update-footer">
            <div className="ng-cw-private-note">
              <div className="ng-cw-private-note__toggle">
                <span>Internal note (private)</span>
                <button
                  type="button"
                  role="switch"
                  aria-label="Include an internal note"
                  aria-checked={includeWorkInternalNote}
                  className={`ng-cw-note-switch ${includeWorkInternalNote ? 'is-on' : ''}`}
                  onClick={() => setIncludeWorkInternalNote((current) => !current)}
                >
                  <span />
                </button>
              </div>
              <textarea
                disabled={!includeWorkInternalNote}
                maxLength={6000}
                value={workInternalNote}
                onChange={(event) => setWorkInternalNote(event.target.value)}
                placeholder="Add an internal note for your team (e.g., reminders, context, or next actions)…"
                className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] p-3 text-sm disabled:bg-[#F5F7F5]"
              />
            </div>
            <div className="ng-cw-update-submit">
              <p><Check size={16} aria-hidden="true" />Only published records are visible in the client app. Internal notes remain staff-only and are never shown to the client.</p>
              <div className="flex flex-wrap justify-end gap-2">
                <button type="submit" disabled={busy || !workTitle.trim() || (detail.services.length > 0 && !workServiceSlug)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#BBD5BE] px-4 font-semibold text-[#087746] disabled:opacity-50"><Plus size={16} />Save draft</button>
                {canPublish && <button type="button" disabled={busy || !workTitle.trim() || (detail.services.length > 0 && !workServiceSlug)} onClick={() => void createWorkItem('published')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#087746] px-4 font-semibold text-white disabled:opacity-50"><Send size={16} />Publish update</button>}
              </div>
            </div>
          </div>
        </form>}
      </section>}

      <section className={`${cmsTab === 'workUpdates' ? '' : 'hidden '}ng-cw-tab-panel`}>
        <div className="ng-cw-section-banner flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
          <h3 className="font-bold text-[#183322]">Work timeline and approvals</h3>
          <div className="flex flex-wrap items-center gap-2">
            {previewMode && <span className="text-xs text-[#65806A]">Published client view</span>}
            <label className="flex items-center gap-2 text-xs font-semibold text-[#526456]">
              Service history
              <select aria-label="Filter work history by service" value={historyServiceFilter} onChange={(event) => setHistoryServiceFilter(event.target.value)} className="min-h-10 max-w-56 rounded-lg border border-[#DCE5DC] bg-white px-2 text-sm">
                <option value="">All services</option>
                <option value="__general">General business work</option>
                {detail.services.map((service) => <option key={service.id} value={text(service.service_slug)}>{text(service.service_name)}</option>)}
              </select>
            </label>
          </div>
        </div>
        <div className="mt-4 grid w-full gap-3 md:grid-cols-2">{visibleItems.map((item) => {
          const versions = versionsFor(item.id);
          const requests = detail.approvals.filter((approval) => approval.work_item_id === item.id);
          const responsibleId = text(item.responsible_team_member_id);
          const creatorId = text(item.created_by);
          const addedBy = teamMembers.find((member) => member.id === creatorId)?.name ||
            text(item.responsible_team_member, 'NearGrow team');
          return <article key={item.id} className="rounded-2xl border border-[#E1E9E1] p-4">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><h4 className="font-bold text-[#243B2A]">{text(item.title)}</h4><p className="mt-1 text-xs text-[#6A786D]">{text(item.service_name)}{text(item.platform) ? ` · ${text(item.platform)}` : ''}</p></div>
              <span className="rounded-full bg-[#E5F3E4] px-2.5 py-1 text-xs font-semibold text-[#2C6D40]">{text(item.status).replaceAll('_', ' ')}</span></div>
            <p className="mt-2 whitespace-pre-wrap text-sm text-[#58675C]">{text(item.description)}</p>
            <p className="mt-2 text-xs text-[#78847A]">Due {dateLabel(item.due_at)} · Updated {dateLabel(item.updated_at)}</p>
              <p className="mt-1 text-xs text-[#78847A]">Added by {addedBy} · Media {versions.filter((version) => version.file_id).length}</p>
            {!readOnlyPreview && <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {canEdit && <>
                <input aria-label={`Title for ${text(item.title)}`} defaultValue={text(item.title)} maxLength={200} onBlur={(event) => {
                  if (event.currentTarget.value.trim() && event.currentTarget.value !== text(item.title)) void updateItem(item, { title: event.currentTarget.value }, 'Work title updated.');
                }} className="min-h-10 rounded-lg border border-[#DCE5DC] px-2 text-sm" />
                <select aria-label={`Responsible team member for ${text(item.title)}`} value={responsibleId} onChange={(event) => {
                  if (event.target.value) void updateItem(item, { responsibleTeamMemberId: event.target.value }, 'Work owner updated.');
                }} className="min-h-10 rounded-lg border border-[#DCE5DC] bg-white px-2 text-sm">
                  {responsibleId && !teamMembers.some((member) => member.id === responsibleId) &&
                    <option value={responsibleId}>{text(item.responsible_team_member, 'Inactive team member')}</option>}
                  {!responsibleId && <option value="">No active team member</option>}
                  {teamMembers.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                </select>
                <select aria-label={`Service for ${text(item.title)}`} value={text(item.service_slug)} onChange={(event) => void updateItem(item, { serviceSlug: event.target.value }, 'Work service updated.')} className="min-h-10 rounded-lg border border-[#DCE5DC] bg-white px-2 text-sm">
                  <option value="">General business work</option>
                  {detail.services.map((service) => <option key={service.id} value={text(service.service_slug)}>{text(service.service_name)}</option>)}
                </select>
                <textarea aria-label={`Description for ${text(item.title)}`} defaultValue={text(item.description)} maxLength={6000} onBlur={(event) => {
                  if (event.currentTarget.value !== text(item.description)) void updateItem(item, { description: event.currentTarget.value }, 'Work description updated.');
                }} className="min-h-16 rounded-lg border border-[#DCE5DC] p-2 text-sm sm:col-span-2" />
                <label className="text-xs font-semibold text-[#526456]">Scheduled
                  <input type="datetime-local" defaultValue={dateTimeLocal(item.scheduled_at)} onBlur={(event) => {
                    if (event.currentTarget.value !== dateTimeLocal(item.scheduled_at)) void updateItem(item, {
                      scheduledAt: event.currentTarget.value ? new Date(event.currentTarget.value).toISOString() : null,
                    }, 'Schedule updated.');
                  }} className="mt-1 min-h-10 w-full rounded-lg border border-[#DCE5DC] px-2" />
                </label>
                <label className="text-xs font-semibold text-[#526456]">Due
                  <input type="datetime-local" defaultValue={dateTimeLocal(item.due_at)} onBlur={(event) => {
                    if (event.currentTarget.value !== dateTimeLocal(item.due_at)) void updateItem(item, {
                      dueAt: event.currentTarget.value ? new Date(event.currentTarget.value).toISOString() : null,
                    }, 'Deadline updated.');
                  }} className="mt-1 min-h-10 w-full rounded-lg border border-[#DCE5DC] px-2" />
                </label>
              </>}
              {canEdit && <select aria-label={`Status for ${text(item.title)}`} value={text(item.status)} onChange={(event) => void updateItem(item, { status: event.target.value }, 'Work status updated.')} className="min-h-10 rounded-lg border border-[#DCE5DC] bg-white px-2 text-sm">
                <option value="planned">Planned</option><option value="in_progress">In progress</option><option value="awaiting_client_approval">Awaiting approval</option><option value="completed">Completed</option><option value="on_hold">On hold</option>
              </select>}
              {canPublish && item.publication_state !== 'published' && <button type="button" disabled={busy} onClick={() => void updateItem(item, { publicationState: 'published' }, 'Work update published to the client.')} className="rounded-lg border border-[#BBD5BE] px-3 py-2 text-xs font-bold text-[#087746]">Publish update</button>}
              {canEdit && item.publication_state === 'published' && <button type="button" disabled={busy} onClick={() => void updateItem(item, { publicationState: 'draft' }, 'Work update moved to draft.')} className="rounded-lg border border-[#DCE5DC] px-3 py-2 text-xs font-semibold text-[#526456]">Move to draft</button>}
              {canEdit && <label className="text-xs font-semibold text-[#526456]">Internal notes<textarea defaultValue={text(item.internal_notes)} maxLength={6000} onBlur={(event) => {
                if (event.currentTarget.value !== text(item.internal_notes)) void updateItem(item, { internalNotes: event.currentTarget.value }, 'Internal note saved.');
              }} className="mt-1 min-h-16 w-full rounded-lg border border-[#DCE5DC] p-2 text-sm" /></label>}
            </div>}
            {versions.length > 0 && <div className="mt-3 border-t border-[#E9EEE8] pt-3">
              <p className="text-xs font-bold uppercase tracking-wide text-[#6E7D70]">Version history</p>
              {versions.map((version) => {
                const approval = requests.find((entry) => entry.version_number === version.version_number);
                const decision = detail.decisions.find((entry) => entry.approval_request_id === approval?.id);
                return <div key={version.id} className="mt-2 rounded-lg bg-[#F7F9F5] p-3 text-xs">
                  <strong>Version {String(version.version_number)} · {text(approval?.status, 'Not submitted')}</strong>
                  {decision && <p className="mt-1">Decision: {text(decision.decision)} · {dateLabel(decision.decided_at)}{text(decision.feedback) ? ` · ${text(decision.feedback)}` : ''}</p>}
                  {!previewMode && <p className="mt-1 text-[#728074]">Created {dateLabel(version.created_at)} · Reviewer {text(decision?.reviewer_user_id, '—')}</p>}
                </div>;
              })}
            </div>}
            {!readOnlyPreview && canEdit && <button type="button" disabled={busy} onClick={() => setVersionDraft(versionDraft?.itemId === item.id ? null : {
              itemId: item.id,
              title: text(item.title),
              description: text(item.description),
              caption: '',
              fileId: '',
              externalUrl: '',
              scheduledAt: '',
              requestApproval: false,
            })} className="mt-3 rounded-lg border border-[#BBD5BE] px-3 py-2 text-xs font-bold text-[#087746]">
              {versionDraft?.itemId === item.id ? 'Cancel revision' : `Submit new version · v${Number(item.current_version) + 1}`}
            </button>}
            {!readOnlyPreview && versionDraft?.itemId === item.id && <form className="mt-3 grid gap-2 rounded-xl bg-[#F7F9F5] p-3" onSubmit={(event) => void createVersion(event)}>
              <input required maxLength={200} value={versionDraft.title} onChange={(event) => setVersionDraft((current) => current ? { ...current, title: event.target.value } : current)} placeholder="Version title" className="min-h-10 rounded-lg border border-[#DCE5DC] px-3" />
              <textarea maxLength={6000} value={versionDraft.description} onChange={(event) => setVersionDraft((current) => current ? { ...current, description: event.target.value } : current)} placeholder="Client-visible description" className="min-h-20 rounded-lg border border-[#DCE5DC] p-3" />
              <textarea maxLength={2000} value={versionDraft.caption} onChange={(event) => setVersionDraft((current) => current ? { ...current, caption: event.target.value } : current)} placeholder="Caption or version notes" className="min-h-16 rounded-lg border border-[#DCE5DC] p-3" />
              <select value={versionDraft.fileId} onChange={(event) => setVersionDraft((current) => current ? { ...current, fileId: event.target.value } : current)} className="min-h-10 rounded-lg border border-[#DCE5DC] bg-white px-3">
                <option value="">No attached file</option>{detail.files.filter((file) => file.upload_state === 'complete').map((file) => <option key={file.id} value={file.id}>{text(file.name)}</option>)}
              </select>
              <input type="url" value={versionDraft.externalUrl} onChange={(event) => setVersionDraft((current) => current ? { ...current, externalUrl: event.target.value } : current)} placeholder="HTTPS preview or review link" className="min-h-10 rounded-lg border border-[#DCE5DC] px-3" />
              <label className="flex items-center gap-2 text-sm text-[#405444]">Scheduled date <input type="datetime-local" value={versionDraft.scheduledAt} onChange={(event) => setVersionDraft((current) => current ? { ...current, scheduledAt: event.target.value } : current)} className="min-h-10 rounded-lg border border-[#DCE5DC] px-2" /></label>
              <label className="flex items-center gap-2 text-sm text-[#405444]"><input type="checkbox" checked={versionDraft.requestApproval} disabled={!canPublish} onChange={(event) => setVersionDraft((current) => current ? { ...current, requestApproval: event.target.checked } : current)} />Request client approval for this version</label>
              <button disabled={busy || !versionDraft.title.trim()} className="min-h-10 rounded-lg bg-[#087746] px-3 text-sm font-semibold text-white disabled:opacity-50">Save new version</button>
            </form>}
          </article>;
        })}</div>
        {visibleItems.length === 0 && <p className="mt-4 text-sm text-[#6D796F]">{previewMode ? 'No published work is visible to the client yet.' : historyServiceFilter ? 'No work items are assigned to this service.' : 'No work items have been added to this business.'}</p>}
      </section>

      <section className={`${cmsTab === 'setup' ? '' : 'hidden '}ng-cw-tab-panel`}>
        <div className="ng-cw-section-banner flex flex-wrap items-end justify-between gap-3 px-3 py-2.5">
          <div><h3 className="font-bold text-[#183322]">Files, reports and deliverables</h3><p className="mt-1 text-xs text-[#6D796F]">Manage stored files and client visibility for this business.</p></div>
          {!readOnlyPreview && canCreate && <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Uploaded file category" value={fileCategory} onChange={(event) => setFileCategory(event.target.value)} className="min-h-10 rounded-xl border border-[#DCE5DC] bg-white px-3 text-sm">
              <option value="brand_asset">Brand asset</option><option value="report">Report</option><option value="deliverable">Deliverable</option><option value="attachment">Attachment</option><option value="other">Other</option>
            </select>
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#087746] px-3 text-sm font-semibold text-white"><FileUp size={16} />Upload file
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" className="sr-only" onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file) void uploadFile(file, fileCategory);
              }} />
            </label>
          </div>}
        </div>
        {visibleFiles.length > 0 && <div className="ng-cw-table-wrap mt-4">
          <table className="ng-cw-table">
            <thead><tr><th>File</th><th>Category</th><th>Uploaded</th><th>Upload status</th><th>Client visibility</th><th>Actions</th></tr></thead>
            <tbody>{visibleFiles.map((file) => <tr key={file.id}>
              <td><strong className="break-all text-[#273B2C]">{text(file.name)}</strong></td>
              <td>{text(file.category)}</td>
              <td>{dateLabel(file.uploaded_at)}</td>
              <td><span className="ng-cw-status-pill" data-tone={file.upload_state === 'complete' ? 'green' : 'amber'}>{text(file.upload_state)}</span></td>
              <td><span className="ng-cw-status-pill" data-tone={file.publication_state === 'published' ? 'green' : 'amber'}>{text(file.publication_state)}</span></td>
              <td><div className="flex flex-wrap items-center gap-2">
                {file.upload_state === 'complete' && <button type="button" disabled={busy} onClick={() => void openAdminFile(file.id)} className="min-h-8 whitespace-nowrap rounded-lg border border-[#DCE5DC] px-2.5 text-xs font-semibold text-[#385640]">Preview / download</button>}
                {!readOnlyPreview && canPublish && file.upload_state === 'complete' && file.publication_state !== 'published' && <button type="button" disabled={busy} onClick={() => void act('File published to the client.', async () => {
                  await adminRequest(businessPath(`/files/${encodeURIComponent(file.id)}`), 'PATCH', { publicationState: 'published' });
                })} className="min-h-8 rounded-lg border border-[#BBD5BE] px-2.5 text-xs font-bold text-[#087746]">Publish</button>}
                {!readOnlyPreview && canEdit && file.publication_state === 'published' && <button type="button" disabled={busy} onClick={() => void act('File moved to draft.', async () => {
                  await adminRequest(businessPath(`/files/${encodeURIComponent(file.id)}`), 'PATCH', { publicationState: 'draft' });
                })} className="min-h-8 rounded-lg border border-[#DCE5DC] px-2.5 text-xs font-semibold text-[#526456]">Move to draft</button>}
                {!readOnlyPreview && canEdit && <button type="button" disabled={busy} onClick={() => void deleteFile(file)} className="min-h-8 rounded-lg border border-rose-200 px-2.5 text-xs font-semibold text-rose-800">Remove</button>}
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>}
        {visibleFiles.length === 0 && <p className="mt-4 text-sm text-[#6D796F]">{previewMode ? 'No published files are visible to the client yet.' : 'No workspace files have been uploaded yet.'}</p>}
      </section>

      <section className={`${cmsTab === 'enquiries' ? '' : 'hidden '}ng-cw-tab-panel`}>
        {!previewMode && <>
          <div className="ng-cw-section-banner mb-3 flex flex-wrap items-end justify-between gap-3 px-3 py-2.5">
            <div>
              <h3 className="font-bold text-[#183322]">Business enquiries</h3>
              <p className="mt-1 text-xs text-[#6D796F]">Messages submitted by authorized client accounts. These remain separate from support conversations and public website leads.</p>
            </div>
            <span className="text-xs font-semibold text-[#6D796F]">{detail.enquiries.length} enquiries</span>
          </div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5" aria-label="Enquiry status filters">
              {(['all', 'new', 'in_progress', 'replied', 'closed'] as const).map((status) => (
                <button key={status} type="button" aria-pressed={enquiryStatusFilter === status}
                  onClick={() => setEnquiryStatusFilter(status)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${enquiryStatusFilter === status ? 'border-[#108951] bg-[#108951] text-white' : 'border-[#DCE5DC] bg-white text-[#526456]'}`}>
                  {status === 'all' ? 'All' : status.replace('_', ' ')}
                </button>
              ))}
            </div>
            <input aria-label="Search business enquiries" value={enquirySearch}
              onChange={(event) => setEnquirySearch(event.target.value)}
              placeholder="Search by client, topic, or message"
              className="min-h-10 min-w-56 flex-1 rounded-lg border border-[#DCE5DC] bg-white px-3 text-sm sm:max-w-xs" />
          </div>
          {visibleBusinessEnquiries.length > 0 && <div className="ng-cw-table-wrap">
            <table className="ng-cw-table">
              <thead><tr><th>Enquiry</th><th>Client / topic</th><th>Message</th><th>Submitted</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>{visibleBusinessEnquiries.map((enquiry) => {
                const member = detail.memberships.find((item) => item.user_id === enquiry.client_user_id);
                return <tr key={enquiry.id}>
                  <td className="font-semibold">{text(enquiry.id).slice(0, 12)}</td>
                  <td><strong className="block">{text(member?.user_email, 'Linked client')}</strong><span className="text-xs text-[#718074]">{text(enquiry.service_topic)}</span></td>
                  <td><span className="ng-cw-cell-preview">{text(enquiry.message)}</span></td>
                  <td>{dateLabel(enquiry.created_at)}</td>
                  <td><span className="ng-cw-status-pill" data-tone={enquiry.status === 'closed' || enquiry.status === 'replied' ? 'green' : 'amber'}>{text(enquiry.status).replaceAll('_', ' ')}</span></td>
                  <td><button type="button" aria-expanded={openEnquiryId === enquiry.id}
                    onClick={() => setOpenEnquiryId((current) => current === enquiry.id ? '' : enquiry.id)}
                    className="min-h-8 whitespace-nowrap rounded-lg border border-[#DCE5DC] px-2.5 text-xs font-semibold text-[#385640]">
                    {openEnquiryId === enquiry.id ? 'Hide' : 'Review'}
                  </button></td>
                </tr>;
              })}</tbody>
            </table>
          </div>}
          {visibleBusinessEnquiries.length === 0 && <p className="rounded-xl border border-dashed border-[#DCE5DC] p-5 text-sm text-[#6D796F]">No business enquiries match this search.</p>}
          {detail.enquiries.filter((enquiry) => enquiry.id === openEnquiryId).map((enquiry) => (
            <article key={enquiry.id} className="mt-4 rounded-xl border border-[#E1E9E1] bg-[#FBFCFA] p-4">
              <h4 className="font-bold text-[#243B2A]">{text(enquiry.service_topic)}</h4>
              <p className="mt-2 whitespace-pre-wrap text-sm text-[#405444]">{text(enquiry.message)}</p>
              {text(enquiry.response_message) && <p className="mt-3 whitespace-pre-wrap rounded-lg bg-[#F0F6F0] p-3 text-sm text-[#405444]"><strong>Previous response:</strong> {text(enquiry.response_message)}</p>}
              {!readOnlyPreview && canEdit && <div className="mt-3 grid gap-2">
                <label className="grid gap-1 text-xs font-semibold text-[#526456]">Status
                  <select value={enquiryStatusDrafts[enquiry.id] || text(enquiry.status, 'new')}
                    onChange={(event) => setEnquiryStatusDrafts((current) => ({ ...current, [enquiry.id]: event.target.value }))}
                    className="min-h-10 rounded-lg border border-[#DCE5DC] bg-white px-3 text-sm">
                    <option value="new">New</option><option value="in_progress">In progress</option><option value="replied">Replied</option><option value="closed">Closed</option>
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-semibold text-[#526456]">Client-visible response
                  <textarea maxLength={4000} value={enquiryResponseDrafts[enquiry.id] ?? text(enquiry.response_message)}
                    onChange={(event) => setEnquiryResponseDrafts((current) => ({ ...current, [enquiry.id]: event.target.value }))}
                    className="min-h-20 rounded-xl border border-[#DCE5DC] bg-white p-3 text-sm" />
                </label>
                <button type="button" disabled={busy || samplePreview} onClick={() => void saveBusinessEnquiry(enquiry)}
                  className="min-h-10 justify-self-start rounded-xl bg-[#087746] px-4 text-sm font-semibold text-white disabled:opacity-50">Save review</button>
              </div>}
            </article>
          ))}
        </>}
        <div className="ng-cw-section-banner mb-3 flex flex-wrap items-end justify-between gap-3 px-3 py-2.5">
          <div><h3 className="font-bold text-[#183322]">Client support requests</h3><p className="mt-1 text-xs text-[#6D796F]">Conversations from linked client accounts. Public website enquiries remain in Leads &amp; Inquiries.</p></div>
          <span className="text-xs font-semibold text-[#6D796F]">{detail.threads.length} requests</span>
        </div>
        {detail.threads.length > 0 && <div className="ng-cw-table-wrap">
          <table className="ng-cw-table">
            <thead><tr><th>Request</th><th>Client account</th><th>Status</th><th>Updated</th><th>Conversation</th></tr></thead>
            <tbody>{detail.threads.map((thread) => {
              const clientEmail = detail.memberships.find((member) => member.user_id === thread.created_by)?.user_email;
              const firstReply = repliesFor(thread.id)[0];
              return <tr key={thread.id}>
                <td><strong className="block text-[#273B2C]">{text(thread.title)}</strong><span className="ng-cw-cell-preview mt-1 text-xs text-[#718074]">{text(firstReply?.message)}</span></td>
                <td className="break-all">{text(clientEmail, 'Linked client')}</td>
                <td><span className="ng-cw-status-pill" data-tone={thread.status === 'resolved' ? 'green' : thread.status === 'open' ? 'amber' : undefined}>{text(thread.status).replaceAll('_', ' ')}</span></td>
                <td>{dateLabel(thread.updated_at)}</td>
                <td><button type="button" aria-expanded={openThreadId === thread.id} onClick={() => setOpenThreadId((current) => current === thread.id ? '' : thread.id)} className="min-h-8 whitespace-nowrap rounded-lg border border-[#DCE5DC] px-2.5 text-xs font-semibold text-[#385640]">{openThreadId === thread.id ? 'Hide thread' : 'View thread'}</button></td>
              </tr>;
            })}</tbody>
          </table>
        </div>}
        {detail.threads.filter((thread) => thread.id === openThreadId).map((thread) => <article key={thread.id} className="mt-4 rounded-xl border border-[#E1E9E1] bg-[#FBFCFA] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-bold text-[#243B2A]">{text(thread.title)}</h4><p className="mt-1 text-xs text-[#6F7C72]">{text(thread.status).replaceAll('_', ' ')} · Updated {dateLabel(thread.updated_at)}</p></div><button type="button" onClick={() => setOpenThreadId('')} className="min-h-9 rounded-lg border border-[#DCE5DC] px-3 text-xs font-semibold text-[#526456]">Close</button></div>
          <div className="mt-3 space-y-2">{repliesFor(thread.id).map((reply) => <div key={reply.id} className={`rounded-lg p-3 text-sm ${reply.is_internal ? 'border border-amber-200 bg-amber-50 text-amber-950' : 'bg-[#F5F8F3] text-[#405444]'}`}>
            <p className="whitespace-pre-wrap">{text(reply.message)}</p><p className="mt-1 text-[11px]">{reply.is_internal ? 'Internal note · staff only' : 'Client-visible reply'} · {dateLabel(reply.created_at)}</p>
          </div>)}</div>
          {!readOnlyPreview && canEdit && <div className="mt-3 grid gap-2">
            <textarea value={supportReply[thread.id] || ''} onChange={(event) => setSupportReply((current) => ({ ...current, [thread.id]: event.target.value }))} maxLength={4000} placeholder="Reply to the client or add an internal note" className="min-h-20 rounded-xl border border-[#DCE5DC] p-3" />
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={internalReply[thread.id] === true} onChange={(event) => setInternalReply((current) => ({ ...current, [thread.id]: event.target.checked }))} />Internal note (hidden from client)</label>
            <button type="button" disabled={busy || !supportReply[thread.id]?.trim()} onClick={() => void sendSupportReply(thread.id)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#087746] px-4 text-sm font-semibold text-white disabled:opacity-50"><Send size={15} />Send</button>
          </div>}
        </article>)}
        {detail.threads.length === 0 && <p className="mt-3 text-sm text-[#6D796F]">No client support requests yet.</p>}
      </section>

      {previewMode && <div className="fixed bottom-5 right-5 z-20 rounded-xl bg-[#173D2A] px-4 py-3 text-xs font-semibold text-white shadow-xl"><Check size={14} className="mr-1 inline" />Showing published client-visible records only</div>}
    </>}
  </section>;
}
