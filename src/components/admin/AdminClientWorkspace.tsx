import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  BriefcaseBusiness,
  Check,
  ClipboardList,
  Eye,
  EyeOff,
  FileUp,
  FolderKanban,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Settings,
  ShoppingBag,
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
  threads: AdminRow[];
  replies: AdminRow[];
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
    throw new Error(isRecord(payload) && typeof payload.message === 'string'
      ? payload.message
      : `Request failed (${response.status}).`);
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
  const [cmsTab, setCmsTab] = useState<'clients' | 'enquiries' | 'services' | 'projects' | 'orders' | 'workUpdates' | 'setup'>('workUpdates');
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
  const [workCaption, setWorkCaption] = useState('');
  const [workExternalUrl, setWorkExternalUrl] = useState('');
  const [workFileId, setWorkFileId] = useState('');
  const [workAttachmentFileIds, setWorkAttachmentFileIds] = useState<string[]>([]);
  const workAttachmentInput = useRef<HTMLInputElement>(null);
  const [fileCategory, setFileCategory] = useState('deliverable');
  const [historyServiceFilter, setHistoryServiceFilter] = useState('');
  const [openThreadId, setOpenThreadId] = useState('');
  const [versionDraft, setVersionDraft] = useState<{
    itemId: string; title: string; description: string; caption: string; fileId: string;
    externalUrl: string; scheduledAt: string; requestApproval: boolean;
  } | null>(null);
  const [requestApproval, setRequestApproval] = useState(false);
  const [supportReply, setSupportReply] = useState<Record<string, string>>({});
  const [internalReply, setInternalReply] = useState<Record<string, boolean>>({});

  const root = '/api/admin/client-workspace';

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
      threads: asRows(result.threads),
      replies: asRows(result.replies),
    });
    setRenameBusinessName(text(result.business.name));
  }, []);

  const refresh = useCallback(async (selectedBusinessId?: string) => {
    setLoading(true);
    setError('');
    try {
      await Promise.all([
        loadBusinesses(),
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
      ]);
      if (selectedBusinessId) await loadDetail(selectedBusinessId);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Client workspace data could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [loadBusinesses, loadDetail]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    let active = true;
    if (!businessId) { setDetail(null); return; }
    setError('');
    void loadDetail(businessId).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : 'Business records could not be loaded.');
    });
    return () => { active = false; };
  }, [businessId, loadDetail]);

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
    if (busy) return;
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
      setWorkProjectId('');
      setWorkTeamMemberId('');
      setRequestApproval(false);
    });
  }

  async function createVersion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!versionDraft) return;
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
    if (!businessId || busy) return;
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

  const repliesFor = (threadId: string) => detail?.replies.filter((reply) =>
    reply.thread_id === threadId && (!previewMode || reply.is_internal !== true)) || [];
  const versionsFor = (itemId: string) => detail?.versions.filter((version) => version.work_item_id === itemId) || [];
  const ownerEmail = text(detail?.business.owner_email);
  const activeBusinesses = businesses.filter((business) => business.status === 'active');
  const archivedBusinesses = businesses.filter((business) => business.status === 'archived');

  return <section className="admin-client-workspace ng-cw-root w-full max-w-none space-y-5" data-theme={theme} aria-label="Client workspace administration">
    <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={() => setPreviewMode((current) => !current)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#DCE5DC] bg-white px-3 text-sm font-semibold text-[#294B36]">
          {previewMode ? <EyeOff size={16} /> : <Eye size={16} />}{previewMode ? 'Exit client preview' : 'Client preview'}
        </button>
        <button type="button" onClick={() => void refresh(businessId)} disabled={loading} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#DCE5DC] bg-white px-3 text-sm font-semibold text-[#294B36] disabled:opacity-50">
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />Refresh
        </button>
    </div>

    {error && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
    {notice && <p className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800" role="status">{notice}</p>}

    {detail && <section className="ng-cw-card overflow-hidden" aria-label="Selected business summary">
      <div className="grid min-w-0 gap-4 p-4 lg:grid-cols-[minmax(220px,0.9fr)_minmax(0,2fr)] lg:items-center">
        <label className="block min-w-0 text-xs font-bold tracking-wide text-[#78907D]">
          Select client business ({activeBusinesses.length})
          <select aria-label="Change selected business" value={businessId} onChange={(event) => setBusinessId(event.target.value)} className="mt-1.5 min-h-11 w-full min-w-0 rounded-xl border border-[#DCE5DC] bg-white px-3 text-sm font-semibold text-[#294B36]">
            {activeBusinesses.map((business) => <option key={business.id} value={business.id}>{business.name}</option>)}
          </select>
        </label>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_repeat(2,minmax(120px,1fr))]">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-[#78907D]">Selected business</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h3 className="truncate text-lg font-bold text-[#183322]">{text(detail.business.name)}</h3>
              <span className="rounded-full bg-[#E5F3E4] px-2.5 py-1 text-xs font-semibold text-[#247345]">{text(detail.business.status)}</span>
            </div>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-[#78907D]">Active members</p>
            <p className="mt-1 text-sm font-semibold text-[#183322] tabular-nums">{detail.memberships.filter((member) => member.status === 'active').length}</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-[#78907D]">Owner email</p>
            <p className="mt-1 break-all text-sm font-semibold text-[#183322]">{ownerEmail || 'Not provided'}</p>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 divide-y divide-[#E8EEE8] border-t border-[#E8EEE8] bg-[#F8FAF7] text-xs sm:grid-cols-4 sm:divide-y-0 sm:divide-x">
        <div className="flex items-center justify-between gap-3 px-4 py-3"><span className="text-[#69776C]">Assigned services</span><strong className="text-[#183322] tabular-nums">{detail.services.length}</strong></div>
        <div className="flex items-center justify-between gap-3 px-4 py-3"><span className="text-[#69776C]">Projects</span><strong className="text-[#183322] tabular-nums">{detail.projects.length}</strong></div>
        <div className="flex items-center justify-between gap-3 px-4 py-3"><span className="text-[#69776C]">Open requests</span><strong className="text-[#183322] tabular-nums">{detail.threads.filter((thread) => thread.status !== 'resolved').length}</strong></div>
        <div className="flex items-center justify-between gap-3 px-4 py-3"><span className="text-[#69776C]">Published updates</span><strong className="text-[#087746] tabular-nums">{detail.items.filter((item) => item.publication_state === 'published').length}</strong></div>
      </div>
    </section>}

    <div className="ng-cw-card min-w-0 p-1.5">
      <nav className="ng-cw-scroll flex min-w-0 items-center gap-1 overflow-x-auto" aria-label="Client Workspace sections">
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
            className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              cmsTab === id
                ? 'bg-[#108951] text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
            }`}
          >
            {icon}
            {label}
          </button>
        ))}
      </nav>
    </div>

    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(260px,.75fr)]">
      <section className={`${cmsTab === 'clients' ? '' : 'hidden '}ng-cw-card p-5`}>
        <div className="mb-4 flex items-center gap-3"><BriefcaseBusiness className="text-[#2F8147]" /><div><h3 className="font-bold text-[#183322]">Businesses</h3><p className="text-xs text-[#6D796F]">{businessesLoaded ? `${activeBusinesses.length} active · ${archivedBusinesses.length} archived` : loading ? 'Loading business records…' : 'Business records unavailable'}</p></div></div>
        {!previewMode && canCreate && businessesLoaded && <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(event) => void createBusiness(event)}>
          <input required minLength={2} maxLength={160} value={businessName} onChange={(event) => setBusinessName(event.target.value)} placeholder="New business name" className="min-h-11 min-w-0 flex-1 rounded-xl border border-[#DCE5DC] px-3" />
          <button disabled={busy} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#087746] px-4 font-semibold text-white disabled:opacity-50"><Plus size={16} />Add business</button>
        </form>}
        <div className="ng-cw-table-wrap mt-4">
          <table className="ng-cw-table">
            <thead><tr><th>Business</th><th>Members</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{activeBusinesses.map((business) => <tr key={business.id}>
              <td><strong className="text-[#273B2C]">{business.name}</strong></td>
              <td className="ng-cw-tabular">{business.memberCount}</td>
              <td><span className="ng-cw-status-pill" data-tone="green">{text(business.status).replaceAll('_', ' ')}</span></td>
              <td><button type="button" onClick={() => setBusinessId(business.id)} aria-current={business.id === businessId ? 'true' : undefined} className="min-h-8 whitespace-nowrap rounded-lg border border-[#DCE5DC] px-2.5 text-xs font-semibold text-[#385640]">{business.id === businessId ? 'Selected' : 'Open workspace'}</button></td>
            </tr>)}</tbody>
          </table>
        </div>
        {activeBusinesses.length === 0 && <p className="mt-3 text-sm text-[#6D796F]">No active client businesses.</p>}
        {!businessesLoaded && !loading && <p className="mt-4 text-sm text-[#6D796F]">Business records could not be loaded. Refresh to retry.</p>}
        {archivedBusinesses.length > 0 && <div className="mt-5 border-t border-[#E1E9E1] pt-4">
          <h4 className="text-sm font-bold text-[#526456]">Archived businesses</h4>
          <div className="ng-cw-table-wrap mt-2">
            <table className="ng-cw-table">
              <thead><tr><th>Business</th><th>Members</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>{archivedBusinesses.map((business) => <tr key={business.id}>
                <td><strong className="text-[#273B2C]">{business.name}</strong></td>
                <td className="ng-cw-tabular">{business.memberCount}</td>
                <td><span className="ng-cw-status-pill" data-tone="amber">Archived</span></td>
                <td>{!previewMode && canEdit && <button type="button" disabled={busy} onClick={() => void act('Business restored.', async () => {
                  const result = await adminRequest(`${root}/businesses/${encodeURIComponent(business.id)}`, 'PATCH', { status: 'active' });
                  if (isRecord(result) && isRecord(result.business)) setBusinessId(business.id);
                })} className="min-h-8 whitespace-nowrap rounded-lg border border-[#BBD5BE] px-2.5 text-xs font-bold text-[#087746]">Restore</button>}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </div>}
      </section>

      {detail && <section className={`${cmsTab === 'clients' ? '' : 'hidden '}ng-cw-card p-5`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h3 className="font-bold text-[#183322]">Client membership</h3><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-[#E5F3E4] px-3 py-1 text-xs font-semibold text-[#247345]">{text(detail.business.status)}</span>
          {!previewMode && canEdit && text(detail.business.status) === 'active' && <button type="button" disabled={busy} onClick={() => void act('Business archived. Order and membership records are preserved.', async () => {
            await adminRequest(businessPath(), 'PATCH', { status: 'archived' });
          })} className="min-h-9 rounded-lg border border-amber-300 px-3 text-xs font-bold text-amber-900">Archive business</button>}
          {!previewMode && canEdit && text(detail.business.status) === 'archived' && <button type="button" disabled={busy} onClick={() => void act('Business restored.', async () => {
            await adminRequest(businessPath(), 'PATCH', { status: 'active' });
          })} className="min-h-9 rounded-lg border border-[#BBD5BE] px-3 text-xs font-bold text-[#087746]">Restore business</button>}
        </div></div>
        {!previewMode && canEdit && <form className="mb-4 flex flex-col gap-2 sm:flex-row" onSubmit={(event) => {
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
        {!previewMode && canEdit && <form className="mb-4 flex flex-col gap-2 sm:flex-row" onSubmit={(event) => void saveBusinessName(event)}>
          <input required minLength={2} maxLength={160} value={renameBusinessName} onChange={(event) => setRenameBusinessName(event.target.value)} aria-label="Business name" placeholder="Business name" className="min-h-10 min-w-0 flex-1 rounded-xl border border-[#DCE5DC] px-3 text-sm" />
          <button disabled={busy || !renameBusinessName.trim() || renameBusinessName.trim() === text(detail.business.name)} className="min-h-10 rounded-xl border border-[#BBD5BE] px-3 text-sm font-semibold text-[#087746]">Save business name</button>
        </form>}
        {!previewMode && canCreate && <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(event) => void linkMember(event)}>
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
                {!previewMode && canEdit && <>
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

    <section className={`${cmsTab === 'orders' ? '' : 'hidden '}rounded-2xl border border-[#DCE5DC] bg-white p-5 shadow-sm`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="font-bold text-[#183322]">Recent service orders</h3>
          <p className="text-xs text-[#6D796F]">Payment attempts and fulfillment statuses are read from the order records.</p></div>
        <span className="text-xs font-semibold text-[#6D796F]">{orders.length} orders</span>
      </div>
      {orders.length === 0
        ? <p className="text-sm text-[#6D796F]">No service orders have been placed yet.</p>
        : <div className="ng-cw-table-wrap"><table className="ng-cw-table">
          <thead><tr><th>Order</th><th>Business</th><th>Amount</th><th>Payment</th><th>Latest attempt</th><th>Service</th></tr></thead>
          <tbody>{orders.map((order) => {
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
      <section className="grid gap-4">
        <div className={`${cmsTab === 'services' ? '' : 'hidden '}rounded-2xl border border-[#DCE5DC] bg-white p-5`}>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div><h3 className="font-bold text-[#183322]">Assigned services</h3><p className="mt-1 text-xs text-[#6D796F]">Services assigned to this business and their published updates.</p></div>
            <span className="text-xs font-semibold text-[#6D796F]">{detail.services.length} services</span>
          </div>
          {!previewMode && canCreate && <form className="mt-3 flex flex-wrap gap-2" onSubmit={(event) => void assignService(event)}>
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
                  {!previewMode && canEdit && service.assignment_source !== 'purchase' && <button type="button" aria-label={`Unassign ${text(service.service_name)}`} onClick={() => void act('Service unassigned.', async () => {
                    await adminRequest(businessPath(`/services/${encodeURIComponent(text(service.service_slug))}`), 'DELETE');
                  })} className="min-h-8 whitespace-nowrap rounded-lg border border-rose-200 px-2.5 text-xs font-semibold text-rose-800">Unassign</button>}
                </div></td>
              </tr>)}</tbody>
            </table>
          </div>
          {detail.services.length === 0 && <p className="mt-3 text-sm text-[#6D796F]">No services are assigned or purchased for this business.</p>}
        </div>
        <div className={`${cmsTab === 'projects' ? '' : 'hidden '}rounded-2xl border border-[#DCE5DC] bg-white p-5`}>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div><h3 className="font-bold text-[#183322]">Projects</h3><p className="mt-1 text-xs text-[#6D796F]">Manage project details and client visibility.</p></div>
            <span className="text-xs font-semibold text-[#6D796F]">{visibleProjects.length} projects</span>
          </div>
          {!previewMode && canCreate && <form className="mt-3 grid gap-2" onSubmit={(event) => void createProject(event)}>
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
                  {!previewMode && canEdit && <button type="button" disabled={busy} onClick={() => setProjectDraft(projectDraft?.id === project.id ? null : {
                    id: project.id,
                    title: text(project.title),
                    description: text(project.description),
                    serviceSlug: text(project.service_slug),
                    responsibleTeamMemberId: text(project.responsible_team_member_id),
                    status: text(project.status, 'planned'),
                  })} className="min-h-8 whitespace-nowrap rounded-lg border border-[#DCE5DC] px-2.5 text-xs font-semibold text-[#385640]">{projectDraft?.id === project.id ? 'Cancel edit' : 'Edit'}</button>}
                  {!previewMode && canPublish && project.publication_state !== 'published' && <button type="button" disabled={busy} onClick={() => void act('Project published to the client.', async () => {
                    await adminRequest(businessPath(`/projects/${encodeURIComponent(project.id)}`), 'PATCH', { publicationState: 'published' });
                  })} className="min-h-8 whitespace-nowrap rounded-lg border border-[#BBD5BE] px-2.5 text-xs font-bold text-[#087746]">Publish</button>}
                  {!previewMode && canEdit && project.publication_state === 'published' && <button type="button" disabled={busy} onClick={() => void act('Project moved to draft.', async () => {
                    await adminRequest(businessPath(`/projects/${encodeURIComponent(project.id)}`), 'PATCH', { publicationState: 'draft' });
                  })} className="min-h-8 whitespace-nowrap rounded-lg border border-[#DCE5DC] px-2.5 text-xs font-semibold text-[#526456]">Move to draft</button>}
                </div></td>
              </tr>)}</tbody>
            </table>
          </div>}
          {visibleProjects.length === 0 && <p className="mt-3 text-sm text-[#6D796F]">{previewMode ? 'No published projects are visible to the client yet.' : 'No projects have been created for this business yet.'}</p>}
          {!previewMode && projectDraft && <form className="mt-4 grid gap-2 rounded-xl border border-[#E1E9E1] bg-[#F7F9F5] p-4 md:grid-cols-2" onSubmit={(event) => void updateProject(event)}>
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

      {!previewMode && <section className={`${cmsTab === 'workUpdates' ? '' : 'hidden '}rounded-2xl border border-[#DCE5DC] bg-white p-5`}>
        <div className="ng-cw-section-banner mb-4 flex items-center gap-3 p-4">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D9F3E3] text-[#087746]"><ClipboardList size={19} /></span>
          <div className="min-w-0">
            <h3 className="font-bold text-[#183322]">Add Work Update</h3>
            <p className="mt-1 text-xs text-[#69776C]">Create and publish a client-visible progress update.</p>
          </div>
        </div>
        <div className="relative mb-4 grid grid-cols-2 gap-3 border-b border-[#E1E9E1] px-1 pb-4 sm:grid-cols-4" aria-label="Work update steps">
          <span aria-hidden="true" className="absolute left-[12.5%] right-[12.5%] top-4 hidden h-px bg-[#CBE5D2] sm:block" />
          {[
            ['1', 'Service'],
            ['2', 'Update'],
            ['3', 'Photos / files'],
            ['4', 'Publish'],
          ].map(([step, label]) => (
            <div key={step} className="ng-cw-progress-step relative flex items-center gap-2">
              <span className={`relative z-10 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${step === '1' ? 'border-[#087746] bg-[#087746] text-white' : 'border-[#CBE5D2] bg-white text-[#087746]'}`}>{step}</span>
              <span className={`truncate text-xs font-semibold ${step === '1' ? 'text-[#087746]' : 'text-[#526456]'}`}>{label}</span>
            </div>
          ))}
        </div>
        {detail.services.length === 0 && <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950" role="status">
          <span>No assigned or purchased service is available for this business. Assign a service before creating an update.</span>
          <button type="button" onClick={() => setCmsTab('services')} className="min-h-10 rounded-lg border border-amber-300 bg-white px-3 font-bold text-[#087746]">Open Services</button>
        </div>}
        {canCreate && <form className="mt-4 grid w-full grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" onSubmit={(event) => void createWorkItem('draft', event)}>
          <label className="grid min-w-0 gap-1.5 text-xs font-bold text-[#526456]">Assigned service
            <select required value={workServiceSlug} onChange={(event) => setWorkServiceSlug(event.target.value)} className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] bg-white px-3 text-sm font-medium text-[#183322]">
              <option value="">Choose an assigned service</option>{detail.services.map((service) => <option key={service.id} value={text(service.service_slug)}>{text(service.service_name)}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5 text-xs font-bold text-[#526456]">Update title
            <input required maxLength={200} value={workTitle} onChange={(event) => setWorkTitle(event.target.value)} placeholder="Update title" className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] px-3 text-sm font-normal" />
          </label>
          <label className="grid min-w-0 gap-1.5 text-xs font-bold text-[#526456]">Update type
            <select aria-label="Update type" value={workKind} onChange={(event) => setWorkKind(event.target.value)} className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] bg-white px-3 text-sm font-medium">
              <option value="task">Task</option><option value="creative">Creative / content</option><option value="milestone">Milestone</option><option value="report">Report</option><option value="deliverable">Deliverable</option>
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5 text-xs font-bold text-[#526456] xl:col-span-3">Details for this update
            <textarea maxLength={6000} value={workDescription} onChange={(event) => setWorkDescription(event.target.value)} placeholder="Details for this update" className="min-h-24 min-w-0 rounded-lg border border-[#DCE5DC] p-3 text-sm font-normal" />
          </label>
          <label className="grid min-w-0 gap-1.5 text-xs font-bold text-[#526456]">Project
            <select value={workProjectId} onChange={(event) => setWorkProjectId(event.target.value)} className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] bg-white px-3 text-sm font-medium">
              <option value="">No project</option>{detail.projects.map((project) => <option key={project.id} value={project.id}>{text(project.title)}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5 text-xs font-bold text-[#526456]">Platform / channel
            <input value={workPlatform} onChange={(event) => setWorkPlatform(event.target.value)} maxLength={120} placeholder="Optional" className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] px-3 text-sm font-normal" />
          </label>
          <label className="grid min-w-0 gap-1.5 text-xs font-bold text-[#526456]">Status
            <select value={workStatus} onChange={(event) => setWorkStatus(event.target.value)} className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] bg-white px-3 text-sm font-medium">
              <option value="planned">Planned</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="on_hold">On hold</option>
            </select>
          </label>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:col-span-2">
            <label className="grid min-w-0 gap-1.5 text-xs font-bold text-[#526456]">Update date
              <input type="datetime-local" value={workScheduledAt} onChange={(event) => setWorkScheduledAt(event.target.value)} className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] px-2 text-sm font-normal" />
            </label>
            <label className="grid min-w-0 gap-1.5 text-xs font-bold text-[#526456]">Due date
              <input type="datetime-local" value={workDueAt} onChange={(event) => setWorkDueAt(event.target.value)} className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] px-2 text-sm font-normal" />
            </label>
          </div>
          <label className="grid min-w-0 gap-1.5 text-xs font-bold text-[#526456]">Responsible team member
            <select required value={workTeamMemberId} onChange={(event) => setWorkTeamMemberId(event.target.value)} className="min-h-11 min-w-0 rounded-lg border border-[#DCE5DC] bg-white px-3 text-sm font-medium">
              <option value="">Choose a team member</option>{teamMembers.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
            </select>
          </label>
          <div className="ng-cw-file-panel min-w-0 rounded-xl border border-dashed border-[#B9CABD] bg-[#FAFCFA] p-4 xl:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><strong className="text-sm text-[#183322]">Photos or files</strong><p className="mt-1 text-xs text-[#69776C]">Files are shared only after publication.</p></div>
              <input ref={workAttachmentInput} type="file" accept="image/jpeg,image/png,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" className="hidden" onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file) void uploadWorkAttachment(file);
              }} />
              <button type="button" disabled={busy} onClick={() => workAttachmentInput.current?.click()} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#BBD5BE] bg-white px-3 text-sm font-bold text-[#087746]"><Plus size={16} />Choose files</button>
            </div>
            {workAttachmentFileIds.length > 0 && <div className="mt-3 flex flex-wrap gap-2">
              {workAttachmentFileIds.map((fileId) => {
                const file = detail.files.find((entry) => entry.id === fileId);
                return <span key={fileId} className="inline-flex items-center gap-2 rounded-lg bg-[#EEF3ED] px-3 py-2 text-xs text-[#405444]">
                  {text(file?.name, 'Attached file')}
                  <button type="button" aria-label={`Remove ${text(file?.name, 'attached file')}`} onClick={() => setWorkAttachmentFileIds((current) => current.filter((id) => id !== fileId))} className="font-bold">×</button>
                </span>;
              })}
            </div>}
          </div>
          {workKind === 'creative' && <>
            <label className="grid min-w-0 gap-1.5 text-xs font-bold text-[#526456] xl:col-span-2">Caption or creative text
              <textarea maxLength={2000} value={workCaption} onChange={(event) => setWorkCaption(event.target.value)} placeholder="Caption or creative text" className="min-h-20 rounded-lg border border-[#DCE5DC] p-3 text-sm font-normal" />
            </label>
            <label className="grid min-w-0 gap-1.5 text-xs font-bold text-[#526456]">File attachment
              <select value={workFileId} onChange={(event) => setWorkFileId(event.target.value)} className="min-h-11 rounded-lg border border-[#DCE5DC] bg-white px-3 text-sm font-medium">
                <option value="">No file attached</option>{detail.files.filter((file) => file.upload_state === 'complete').map((file) => <option key={file.id} value={file.id}>{text(file.name)} · {text(file.category)}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1.5 text-xs font-bold text-[#526456] xl:col-span-2">Preview or review link
              <input type="url" value={workExternalUrl} onChange={(event) => setWorkExternalUrl(event.target.value)} placeholder="HTTPS preview or review link" className="min-h-11 rounded-lg border border-[#DCE5DC] px-3 text-sm font-normal" />
            </label>
            <label className="flex min-w-0 items-center gap-2 text-sm text-[#405444]"><input type="checkbox" checked={requestApproval} disabled={!canPublish} onChange={(event) => setRequestApproval(event.target.checked)} />Request client approval when publishing</label>
          </>}
          <div className="flex flex-wrap justify-end gap-2 border-t border-[#E1E9E1] pt-4 md:col-span-2 xl:col-span-3">
            <button type="submit" disabled={busy || !workTitle.trim() || (detail.services.length > 0 && !workServiceSlug)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#BBD5BE] px-4 font-semibold text-[#087746] disabled:opacity-50"><Plus size={16} />Save draft</button>
            {canPublish && <button type="button" disabled={busy || !workTitle.trim() || (detail.services.length > 0 && !workServiceSlug)} onClick={() => void createWorkItem('published')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#087746] px-4 font-semibold text-white disabled:opacity-50"><Send size={16} />Publish to client</button>}
          </div>
        </form>}
      </section>}

      <section className={`${cmsTab === 'workUpdates' ? '' : 'hidden '}rounded-2xl border border-[#DCE5DC] bg-white p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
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
            {!previewMode && <div className="mt-3 grid gap-2 sm:grid-cols-2">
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
            {!previewMode && canEdit && <button type="button" disabled={busy} onClick={() => setVersionDraft(versionDraft?.itemId === item.id ? null : {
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
            {!previewMode && versionDraft?.itemId === item.id && <form className="mt-3 grid gap-2 rounded-xl bg-[#F7F9F5] p-3" onSubmit={(event) => void createVersion(event)}>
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

      <section className={`${cmsTab === 'setup' ? '' : 'hidden '}rounded-2xl border border-[#DCE5DC] bg-white p-5`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h3 className="font-bold text-[#183322]">Files, reports and deliverables</h3><p className="mt-1 text-xs text-[#6D796F]">Manage stored files and client visibility for this business.</p></div>
          {!previewMode && canCreate && <div className="flex flex-wrap items-center gap-2">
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
                {!previewMode && canPublish && file.upload_state === 'complete' && file.publication_state !== 'published' && <button type="button" disabled={busy} onClick={() => void act('File published to the client.', async () => {
                  await adminRequest(businessPath(`/files/${encodeURIComponent(file.id)}`), 'PATCH', { publicationState: 'published' });
                })} className="min-h-8 rounded-lg border border-[#BBD5BE] px-2.5 text-xs font-bold text-[#087746]">Publish</button>}
                {!previewMode && canEdit && file.publication_state === 'published' && <button type="button" disabled={busy} onClick={() => void act('File moved to draft.', async () => {
                  await adminRequest(businessPath(`/files/${encodeURIComponent(file.id)}`), 'PATCH', { publicationState: 'draft' });
                })} className="min-h-8 rounded-lg border border-[#DCE5DC] px-2.5 text-xs font-semibold text-[#526456]">Move to draft</button>}
                {!previewMode && canEdit && <button type="button" disabled={busy} onClick={() => void deleteFile(file)} className="min-h-8 rounded-lg border border-rose-200 px-2.5 text-xs font-semibold text-rose-800">Remove</button>}
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>}
        {visibleFiles.length === 0 && <p className="mt-4 text-sm text-[#6D796F]">{previewMode ? 'No published files are visible to the client yet.' : 'No workspace files have been uploaded yet.'}</p>}
      </section>

      <section className={`${cmsTab === 'enquiries' ? '' : 'hidden '}rounded-2xl border border-[#DCE5DC] bg-white p-5`}>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div><h3 className="font-bold text-[#183322]">Enquiries</h3><p className="mt-1 text-xs text-[#6D796F]">Client app support requests and their existing reply history.</p></div>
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
          {!previewMode && canEdit && <div className="mt-3 grid gap-2">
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
