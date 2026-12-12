import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { BriefcaseBusiness, Check, Eye, EyeOff, FileUp, Plus, RefreshCw, Send } from 'lucide-react';

type AdminRow = Record<string, unknown> & { id: string };
interface AdminBusiness extends AdminRow { name: string; status: string; memberCount: number; }
interface AdminService { slug: string; title: string; }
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asRows(value: unknown): AdminRow[] {
  return Array.isArray(value) ? value.filter((row): row is AdminRow => isRecord(row) && typeof row.id === 'string') : [];
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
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

export function AdminClientWorkspace({ canCreate, canEdit, canPublish }: {
  canCreate: boolean;
  canEdit: boolean;
  canPublish: boolean;
}) {
  const [businesses, setBusinesses] = useState<AdminBusiness[]>([]);
  const [businessId, setBusinessId] = useState('');
  const [detail, setDetail] = useState<AdminWorkspaceDetail | null>(null);
  const [services, setServices] = useState<AdminService[]>([]);
  const [teamMembers, setTeamMembers] = useState<AdminTeamMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [previewMode, setPreviewMode] = useState(false);
  const [businessName, setBusinessName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [logoFileId, setLogoFileId] = useState('');
  const [serviceSlug, setServiceSlug] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [projectDescription, setProjectDescription] = useState('');
  const [projectServiceSlug, setProjectServiceSlug] = useState('');
  const [projectTeamMemberId, setProjectTeamMemberId] = useState('');
  const [workTitle, setWorkTitle] = useState('');
  const [workDescription, setWorkDescription] = useState('');
  const [workKind, setWorkKind] = useState('task');
  const [workServiceSlug, setWorkServiceSlug] = useState('');
  const [workProjectId, setWorkProjectId] = useState('');
  const [workTeamMemberId, setWorkTeamMemberId] = useState('');
  const [workStatus, setWorkStatus] = useState('planned');
  const [workPublication, setWorkPublication] = useState('draft');
  const [workPlatform, setWorkPlatform] = useState('');
  const [workScheduledAt, setWorkScheduledAt] = useState('');
  const [workDueAt, setWorkDueAt] = useState('');
  const [workCaption, setWorkCaption] = useState('');
  const [workExternalUrl, setWorkExternalUrl] = useState('');
  const [workFileId, setWorkFileId] = useState('');
  const [fileCategory, setFileCategory] = useState('deliverable');
  const [versionDraft, setVersionDraft] = useState<{
    itemId: string; title: string; description: string; caption: string; fileId: string;
    externalUrl: string; scheduledAt: string; requestApproval: boolean;
  } | null>(null);
  const [requestApproval, setRequestApproval] = useState(false);
  const [supportReply, setSupportReply] = useState<Record<string, string>>({});
  const [internalReply, setInternalReply] = useState<Record<string, boolean>>({});

  const root = '/api/admin/client-workspace';

  const loadBusinesses = useCallback(async () => {
    const result = await adminRequest(`${root}/businesses`);
    const list = isRecord(result) ? asRows(result.businesses) : [];
    setBusinesses(list.map((record) => ({
      id: record.id,
      name: text(record.name),
      status: text(record.status),
      memberCount: typeof record.memberCount === 'number' ? record.memberCount : 0,
    })));
    setBusinessId((current) => list.some((item) => item.id === current) ? current : list[0]?.id || '');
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
  }, []);

  const refresh = useCallback(async () => {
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
        fetch('/api/services', { credentials: 'same-origin' }).then(async (response) => {
          if (!response.ok) throw new Error('Published services could not be loaded.');
          const result: unknown = await response.json();
          const list = isRecord(result) ? result.services : undefined;
          if (!Array.isArray(list)) throw new Error('Published services could not be loaded.');
          setServices(list.flatMap((service) => isRecord(service) && typeof service.slug === 'string' && typeof service.title === 'string'
            ? [{ slug: service.slug, title: service.title }]
            : []));
        }),
      ]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Client workspace data could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [loadBusinesses]);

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
    !previewMode || item.publication_state === 'published') || [], [detail, previewMode]);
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

  async function createWorkItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await act(workPublication === 'published' ? 'Work item published.' : 'Work item saved as a draft.', async () => {
      const body: Record<string, unknown> = {
        title: workTitle.trim(),
        description: workDescription.trim(),
        kind: workKind,
        serviceSlug: workServiceSlug || undefined,
        projectId: workProjectId || undefined,
        responsibleTeamMemberId: workTeamMemberId,
        status: requestApproval ? 'awaiting_client_approval' : workStatus,
        publicationState: workPublication,
        platform: workPlatform.trim(),
        scheduledAt: workScheduledAt ? new Date(workScheduledAt).toISOString() : undefined,
        dueAt: workDueAt ? new Date(workDueAt).toISOString() : undefined,
        requestApproval,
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

  return <section className="space-y-6" aria-label="Client workspace administration">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#78907D]">Business access and client-visible delivery</p>
        <h2 className="mt-1 text-2xl font-bold text-[#183322]">Client Workspace</h2>
        <p className="mt-1 text-sm text-[#69776C]">Only published records appear in the client app. Internal notes remain staff-only.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setPreviewMode((current) => !current)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#DCE5DC] bg-white px-3 text-sm font-semibold text-[#294B36]">
          {previewMode ? <EyeOff size={16} /> : <Eye size={16} />}{previewMode ? 'Exit client preview' : 'Client preview'}
        </button>
        <button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#DCE5DC] bg-white px-3 text-sm font-semibold text-[#294B36] disabled:opacity-50">
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />Refresh
        </button>
      </div>
    </div>

    {error && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
    {notice && <p className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800" role="status">{notice}</p>}

    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(260px,.75fr)]">
      <section className="rounded-2xl border border-[#DCE5DC] bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-3"><BriefcaseBusiness className="text-[#2F8147]" /><div><h3 className="font-bold text-[#183322]">Businesses</h3><p className="text-xs text-[#6D796F]">{businesses.length} managed businesses</p></div></div>
        <label className="mb-4 block text-sm font-semibold text-[#344C39]">Selected business
          <select className="mt-1 min-h-11 w-full rounded-xl border border-[#DCE5DC] bg-white px-3" value={businessId} onChange={(event) => setBusinessId(event.target.value)}>
            <option value="">Select a business</option>
            {businesses.map((business) => <option key={business.id} value={business.id}>{business.name} · {business.memberCount} members · {business.status}</option>)}
          </select>
        </label>
        {canCreate && <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(event) => void createBusiness(event)}>
          <input required minLength={2} maxLength={160} value={businessName} onChange={(event) => setBusinessName(event.target.value)} placeholder="New business name" className="min-h-11 min-w-0 flex-1 rounded-xl border border-[#DCE5DC] px-3" />
          <button disabled={busy} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#087746] px-4 font-semibold text-white disabled:opacity-50"><Plus size={16} />Add business</button>
        </form>}
      </section>

      {detail && <section className="rounded-2xl border border-[#DCE5DC] bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-3"><h3 className="font-bold text-[#183322]">Client membership</h3><span className="rounded-full bg-[#E5F3E4] px-3 py-1 text-xs font-semibold text-[#247345]">{text(detail.business.status)}</span></div>
        {canEdit && <form className="mb-4 flex flex-col gap-2 sm:flex-row" onSubmit={(event) => {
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
        {canCreate && <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(event) => void linkMember(event)}>
          <input required type="email" value={memberEmail} onChange={(event) => setMemberEmail(event.target.value)} placeholder="Confirmed client account email" className="min-h-11 min-w-0 flex-1 rounded-xl border border-[#DCE5DC] px-3" />
          <button disabled={busy} className="min-h-11 rounded-xl bg-[#087746] px-4 font-semibold text-white disabled:opacity-50">Link account</button>
        </form>}
        <div className="mt-4 space-y-2">{detail.memberships.map((member) => <div key={member.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F7F9F5] p-3 text-sm">
          <span className="min-w-0 break-all font-medium text-[#273B2C]">{text(member.user_email)}</span>
          <div className="flex items-center gap-2"><span className="text-xs text-[#69776C]">{text(member.status)}</span>
            {canEdit && <button type="button" disabled={busy} onClick={() => void act('Membership status updated.', async () => {
              await adminRequest(businessPath(`/memberships/${encodeURIComponent(member.id)}`), 'PATCH', { status: member.status === 'active' ? 'suspended' : 'active' });
            })} className="rounded-lg border border-[#DCE5DC] px-2 py-1 text-xs font-semibold">{member.status === 'active' ? 'Suspend' : 'Reactivate'}</button>}
          </div>
        </div>)}</div>
      </section>}
    </div>

    {!businessId && <div className="rounded-2xl border border-dashed border-[#BFCDBF] bg-[#F8FAF6] p-8 text-center text-sm text-[#68756C]">Create or select a business to manage client-visible work.</div>}

    {detail && <>
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#DCE5DC] bg-white p-5">
          <h3 className="font-bold text-[#183322]">Assigned services</h3>
          {canCreate && <form className="mt-3 flex flex-wrap gap-2" onSubmit={(event) => void assignService(event)}>
            <select required value={serviceSlug} onChange={(event) => setServiceSlug(event.target.value)} className="min-h-11 min-w-0 flex-1 rounded-xl border border-[#DCE5DC] bg-white px-3">
              <option value="">Choose a published service</option>{services.map((service) => <option key={service.slug} value={service.slug}>{service.title}</option>)}
            </select>
            <button disabled={busy || !serviceSlug} className="min-h-11 rounded-xl bg-[#087746] px-4 font-semibold text-white disabled:opacity-50">Assign</button>
          </form>}
          <div className="mt-3 flex flex-wrap gap-2">{detail.services.map((service) => <span key={service.id} className="inline-flex items-center gap-2 rounded-full bg-[#E5F3E4] px-3 py-2 text-sm text-[#295538]">{text(service.service_name)}
            {canEdit && <button type="button" aria-label={`Unassign ${text(service.service_name)}`} onClick={() => void act('Service unassigned.', async () => {
              await adminRequest(businessPath(`/services/${encodeURIComponent(text(service.service_slug))}`), 'DELETE');
            })} className="font-bold">×</button>}
          </span>)}</div>
        </div>
        <div className="rounded-2xl border border-[#DCE5DC] bg-white p-5">
          <h3 className="font-bold text-[#183322]">Projects</h3>
          {canCreate && <form className="mt-3 grid gap-2" onSubmit={(event) => void createProject(event)}>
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
          <div className="mt-4 space-y-2">{visibleProjects.map((project) => <article key={project.id} className="rounded-xl border border-[#E1E9E1] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><strong>{text(project.title)}</strong><span className="rounded-full bg-[#EEF3ED] px-2 py-1 text-xs">{text(project.publication_state)} · {text(project.status)}</span></div>
            {!previewMode && <p className="mt-1 text-xs text-[#718074]">{text(project.description)}</p>}
            {!previewMode && canPublish && project.publication_state !== 'published' && <button type="button" disabled={busy} onClick={() => void act('Project published to the client.', async () => {
              await adminRequest(businessPath(`/projects/${encodeURIComponent(project.id)}`), 'PATCH', { publicationState: 'published' });
            })} className="mt-2 text-xs font-bold text-[#087746]">Publish to client</button>}
          </article>)}</div>
        </div>
      </section>

      {!previewMode && <section className="rounded-2xl border border-[#DCE5DC] bg-white p-5">
        <h3 className="font-bold text-[#183322]">Create work update or approval</h3>
        {canCreate && <form className="mt-4 grid gap-3 md:grid-cols-2" onSubmit={(event) => void createWorkItem(event)}>
          <input required maxLength={200} value={workTitle} onChange={(event) => setWorkTitle(event.target.value)} placeholder="Task, milestone or creative title" className="min-h-11 rounded-xl border border-[#DCE5DC] px-3" />
          <select value={workKind} onChange={(event) => setWorkKind(event.target.value)} className="min-h-11 rounded-xl border border-[#DCE5DC] bg-white px-3">
            <option value="task">Task</option><option value="creative">Creative / content</option><option value="milestone">Milestone</option><option value="report">Report</option><option value="deliverable">Deliverable</option>
          </select>
          <textarea maxLength={6000} value={workDescription} onChange={(event) => setWorkDescription(event.target.value)} placeholder="Client-visible update or deliverable description" className="min-h-24 rounded-xl border border-[#DCE5DC] p-3 md:col-span-2" />
          <select value={workServiceSlug} onChange={(event) => setWorkServiceSlug(event.target.value)} className="min-h-11 rounded-xl border border-[#DCE5DC] bg-white px-3">
            <option value="">General business work</option>{detail.services.map((service) => <option key={service.id} value={text(service.service_slug)}>{text(service.service_name)}</option>)}
          </select>
          <select value={workProjectId} onChange={(event) => setWorkProjectId(event.target.value)} className="min-h-11 rounded-xl border border-[#DCE5DC] bg-white px-3">
            <option value="">No project</option>{detail.projects.map((project) => <option key={project.id} value={project.id}>{text(project.title)}</option>)}
          </select>
          <select value={workStatus} onChange={(event) => setWorkStatus(event.target.value)} className="min-h-11 rounded-xl border border-[#DCE5DC] bg-white px-3">
            <option value="planned">Planned</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="on_hold">On hold</option>
          </select>
          <input value={workPlatform} onChange={(event) => setWorkPlatform(event.target.value)} maxLength={120} placeholder="Platform / channel (optional)" className="min-h-11 rounded-xl border border-[#DCE5DC] px-3" />
          <select required value={workTeamMemberId} onChange={(event) => setWorkTeamMemberId(event.target.value)} className="min-h-11 rounded-xl border border-[#DCE5DC] bg-white px-3">
            <option value="">Responsible team member</option>{teamMembers.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm text-[#405444]">Scheduled date <input type="datetime-local" value={workScheduledAt} onChange={(event) => setWorkScheduledAt(event.target.value)} className="min-h-10 min-w-0 rounded-lg border border-[#DCE5DC] px-2" /></label>
          <label className="flex items-center gap-2 text-sm text-[#405444]">Due date <input type="datetime-local" value={workDueAt} onChange={(event) => setWorkDueAt(event.target.value)} className="min-h-10 min-w-0 rounded-lg border border-[#DCE5DC] px-2" /></label>
          {workKind === 'creative' && <>
            <textarea maxLength={2000} value={workCaption} onChange={(event) => setWorkCaption(event.target.value)} placeholder="Caption or creative text" className="min-h-20 rounded-xl border border-[#DCE5DC] p-3 md:col-span-2" />
            <select value={workFileId} onChange={(event) => setWorkFileId(event.target.value)} className="min-h-11 rounded-xl border border-[#DCE5DC] bg-white px-3 md:col-span-2">
              <option value="">No file attached</option>{detail.files.filter((file) => file.upload_state === 'complete').map((file) => <option key={file.id} value={file.id}>{text(file.name)} · {text(file.category)}</option>)}
            </select>
            <input type="url" value={workExternalUrl} onChange={(event) => setWorkExternalUrl(event.target.value)} placeholder="HTTPS preview or review link" className="min-h-11 rounded-xl border border-[#DCE5DC] px-3 md:col-span-2" />
          </>}
          <label className="flex items-center gap-2 text-sm text-[#405444]"><input type="checkbox" checked={workPublication === 'published'} disabled={!canPublish} onChange={(event) => setWorkPublication(event.target.checked ? 'published' : 'draft')} />Publish to client</label>
          {workKind === 'creative' && <label className="flex items-center gap-2 text-sm text-[#405444]"><input type="checkbox" checked={requestApproval} disabled={!canPublish || workPublication !== 'published'} onChange={(event) => setRequestApproval(event.target.checked)} />Request client approval</label>}
          <button disabled={busy || !workTitle.trim()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#087746] px-4 font-semibold text-white disabled:opacity-50 md:col-span-2 md:justify-self-start"><Plus size={16} />Save work item</button>
        </form>}
      </section>}

      <section className="rounded-2xl border border-[#DCE5DC] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-bold text-[#183322]">Work timeline and approvals</h3>{previewMode && <span className="text-xs text-[#65806A]">Published client view</span>}</div>
        <div className="mt-4 grid gap-3 lg:grid-cols-2">{visibleItems.map((item) => {
          const versions = versionsFor(item.id);
          const requests = detail.approvals.filter((approval) => approval.work_item_id === item.id);
          const responsibleId = text(item.responsible_team_member_id);
          return <article key={item.id} className="rounded-2xl border border-[#E1E9E1] p-4">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><h4 className="font-bold text-[#243B2A]">{text(item.title)}</h4><p className="mt-1 text-xs text-[#6A786D]">{text(item.service_name)}{text(item.platform) ? ` · ${text(item.platform)}` : ''}</p></div>
              <span className="rounded-full bg-[#E5F3E4] px-2.5 py-1 text-xs font-semibold text-[#2C6D40]">{text(item.status).replaceAll('_', ' ')}</span></div>
            <p className="mt-2 whitespace-pre-wrap text-sm text-[#58675C]">{text(item.description)}</p>
            <p className="mt-2 text-xs text-[#78847A]">Due {dateLabel(item.due_at)} · Updated {dateLabel(item.updated_at)}</p>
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
        {visibleItems.length === 0 && <p className="mt-4 text-sm text-[#6D796F]">{previewMode ? 'No published work is visible to the client yet.' : 'No work items have been added to this business.'}</p>}
      </section>

      {!previewMode && <section className="rounded-2xl border border-[#DCE5DC] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-bold text-[#183322]">Files, reports and deliverables</h3>
          {canCreate && <div className="flex flex-wrap items-center gap-2">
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
        <div className="mt-4 grid gap-2 sm:grid-cols-2">{visibleFiles.map((file) => <article key={file.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E1E9E1] p-3">
          <div className="min-w-0"><strong className="break-all text-sm">{text(file.name)}</strong><p className="text-xs text-[#718074]">{text(file.category)} · {dateLabel(file.uploaded_at)} · {text(file.upload_state)}</p></div>
          {file.upload_state === 'complete' && <button type="button" disabled={busy} onClick={() => void openAdminFile(file.id)} className="rounded-lg border border-[#DCE5DC] px-3 py-2 text-xs font-semibold text-[#385640]">Preview / download</button>}
          {!previewMode && canPublish && file.upload_state === 'complete' && file.publication_state !== 'published' && <button type="button" disabled={busy} onClick={() => void act('File published to the client.', async () => {
            await adminRequest(businessPath(`/files/${encodeURIComponent(file.id)}`), 'PATCH', { publicationState: 'published' });
          })} className="rounded-lg border border-[#BBD5BE] px-3 py-2 text-xs font-bold text-[#087746]">Publish</button>}
        </article>)}</div>
      </section>}

      <section className="rounded-2xl border border-[#DCE5DC] bg-white p-5">
        <h3 className="font-bold text-[#183322]">Client support threads</h3>
        <div className="mt-4 space-y-4">{detail.threads.map((thread) => <article key={thread.id} className="rounded-2xl border border-[#E1E9E1] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-bold">{text(thread.title)}</h4><span className="text-xs text-[#6F7C72]">{text(thread.status)} · {dateLabel(thread.updated_at)}</span></div>
          <div className="mt-3 space-y-2">{repliesFor(thread.id).map((reply) => <div key={reply.id} className={`rounded-lg p-3 text-sm ${reply.is_internal ? 'border border-amber-200 bg-amber-50 text-amber-950' : 'bg-[#F5F8F3] text-[#405444]'}`}>
            <p className="whitespace-pre-wrap">{text(reply.message)}</p><p className="mt-1 text-[11px]">{reply.is_internal ? 'Internal note' : 'Client-visible reply'} · {dateLabel(reply.created_at)}</p>
          </div>)}</div>
          {!previewMode && canEdit && <div className="mt-3 grid gap-2">
            <textarea value={supportReply[thread.id] || ''} onChange={(event) => setSupportReply((current) => ({ ...current, [thread.id]: event.target.value }))} maxLength={4000} placeholder="Reply to the client or add an internal note" className="min-h-20 rounded-xl border border-[#DCE5DC] p-3" />
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={internalReply[thread.id] === true} onChange={(event) => setInternalReply((current) => ({ ...current, [thread.id]: event.target.checked }))} />Internal note (hidden from client)</label>
            <button type="button" disabled={busy || !supportReply[thread.id]?.trim()} onClick={() => void sendSupportReply(thread.id)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#087746] px-4 text-sm font-semibold text-white disabled:opacity-50"><Send size={15} />Send</button>
          </div>}
        </article>)}</div>
        {detail.threads.length === 0 && <p className="mt-3 text-sm text-[#6D796F]">No client support requests yet.</p>}
      </section>

      {previewMode && <div className="fixed bottom-5 right-5 z-20 rounded-xl bg-[#173D2A] px-4 py-3 text-xs font-semibold text-white shadow-xl"><Check size={14} className="mr-1 inline" />Showing published client-visible records only</div>}
    </>}
  </section>;
}
