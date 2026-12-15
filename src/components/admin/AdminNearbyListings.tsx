import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Eye, MapPin, Pencil, Plus, RefreshCw, Search, X } from 'lucide-react';

type ListingKind = 'offer' | 'job' | 'event' | 'service';
type PublicationState = 'draft' | 'published' | 'archived';
interface NearbyAdminListing {
  id: string;
  kind: ListingKind;
  title: string;
  description: string;
  category: string;
  area: string;
  image_url: string | null;
  starts_at: string | null;
  expires_at: string | null;
  contact_label: string;
  contact_url: string | null;
  publication_state: PublicationState;
  created_at: string;
  updated_at: string;
}

interface ListingForm {
  kind: ListingKind;
  title: string;
  description: string;
  category: string;
  area: string;
  imageUrl: string;
  startsAt: string;
  expiresAt: string;
  contactLabel: string;
  contactUrl: string;
  publicationState: PublicationState;
}

const emptyForm: ListingForm = {
  kind: 'offer',
  title: '',
  description: '',
  category: '',
  area: '',
  imageUrl: '',
  startsAt: '',
  expiresAt: '',
  contactLabel: '',
  contactUrl: '',
  publicationState: 'draft',
};

const kindLabels: Record<ListingKind, string> = {
  offer: 'Nearby offers',
  job: 'Jobs & internships',
  event: 'Events & workshops',
  service: 'Local services',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseListing(value: unknown): NearbyAdminListing | undefined {
  if (!isRecord(value) || typeof value.id !== 'string' ||
    (value.kind !== 'offer' && value.kind !== 'job' && value.kind !== 'event' && value.kind !== 'service') ||
    typeof value.title !== 'string' || typeof value.description !== 'string' ||
    typeof value.category !== 'string' || typeof value.area !== 'string' ||
    (value.publication_state !== 'draft' && value.publication_state !== 'published' && value.publication_state !== 'archived')) return undefined;
  return {
    id: value.id,
    kind: value.kind,
    title: value.title,
    description: value.description,
    category: value.category,
    area: value.area,
    image_url: typeof value.image_url === 'string' ? value.image_url : null,
    starts_at: typeof value.starts_at === 'string' ? value.starts_at : null,
    expires_at: typeof value.expires_at === 'string' ? value.expires_at : null,
    contact_label: typeof value.contact_label === 'string' ? value.contact_label : '',
    contact_url: typeof value.contact_url === 'string' ? value.contact_url : null,
    publication_state: value.publication_state,
    created_at: typeof value.created_at === 'string' ? value.created_at : '',
    updated_at: typeof value.updated_at === 'string' ? value.updated_at : '',
  };
}

function localDateTime(value: string | null): string {
  if (!value || !Number.isFinite(Date.parse(value))) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function displayDate(value: string | null): string {
  if (!value || !Number.isFinite(Date.parse(value))) return 'Not scheduled';
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

async function request(path: string, method = 'GET', body?: unknown): Promise<unknown> {
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let payload: unknown;
  try { payload = await response.json() as unknown; } catch { payload = undefined; }
  if (!response.ok) {
    throw new Error(isRecord(payload) && typeof payload.message === 'string' ? payload.message : `Request failed (${response.status}).`);
  }
  return payload;
}

export function AdminNearbyListings({ canCreate, canEdit, canPublish }: {
  canCreate: boolean;
  canEdit: boolean;
  canPublish: boolean;
}) {
  const [listings, setListings] = useState<NearbyAdminListing[]>([]);
  const [filter, setFilter] = useState<ListingKind | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<PublicationState | 'all'>('all');
  const [query, setQuery] = useState('');
  const [areaFilter, setAreaFilter] = useState('');
  const [form, setForm] = useState<ListingForm>(emptyForm);
  const [editingId, setEditingId] = useState('');
  const [editingPublicationState, setEditingPublicationState] = useState<PublicationState | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [previewId, setPreviewId] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await request('/api/admin/nearby-listings');
      const rawListings = isRecord(result) ? result.listings : undefined;
      if (!Array.isArray(rawListings)) throw new Error('The nearby listing response is incomplete.');
      const parsed = rawListings.map(parseListing);
      if (parsed.some((listing) => !listing)) throw new Error('The nearby listing response contains invalid records.');
      setListings(parsed.filter((listing): listing is NearbyAdminListing => listing !== undefined));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Nearby listings could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const areaOptions = useMemo(() =>
    [...new Set(listings.map((listing) => listing.area.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
  [listings]);
  const filteredListings = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return listings.filter((listing) =>
      (filter === 'all' || listing.kind === filter) &&
      (statusFilter === 'all' || listing.publication_state === statusFilter) &&
      (!areaFilter || listing.area === areaFilter) &&
      (!normalizedQuery || `${listing.title} ${listing.description} ${listing.category} ${listing.area}`
        .toLocaleLowerCase().includes(normalizedQuery)));
  }, [areaFilter, filter, listings, query, statusFilter]);
  const publishedCount = listings.filter((listing) => listing.publication_state === 'published').length;
  const draftCount = listings.filter((listing) => listing.publication_state === 'draft').length;
  const now = Date.now();
  const expiringSoonCount = listings.filter((listing) => {
    if (listing.publication_state !== 'published' || !listing.expires_at) return false;
    const expiresAt = Date.parse(listing.expires_at);
    return Number.isFinite(expiresAt) && expiresAt >= now && expiresAt <= now + 14 * 24 * 60 * 60 * 1000;
  }).length;
  const publishedPreview = listings.find((listing) => listing.publication_state === 'published');
  const previewListing = listings.find((listing) => listing.id === previewId);

  const setField = <K extends keyof ListingForm>(key: K, value: ListingForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const resetForm = () => {
    setEditingId('');
    setEditingPublicationState(null);
    setForm(emptyForm);
    setFormOpen(false);
  };

  const editListing = (listing: NearbyAdminListing) => {
    setFormOpen(true);
    setEditingId(listing.id);
    setEditingPublicationState(listing.publication_state);
    setForm({
      kind: listing.kind,
      title: listing.title,
      description: listing.description,
      category: listing.category,
      area: listing.area,
      imageUrl: listing.image_url || '',
      startsAt: localDateTime(listing.starts_at),
      expiresAt: localDateTime(listing.expires_at),
      contactLabel: listing.contact_label,
      contactUrl: listing.contact_url || '',
      publicationState: listing.publication_state,
    });
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const dateValue = (value: string) => {
        if (!value) return null;
        const date = new Date(value);
        if (!Number.isFinite(date.getTime())) throw new Error('Check the listing dates.');
        return date.toISOString();
      };
      const body: Record<string, unknown> = {
        kind: form.kind,
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category.trim(),
        area: form.area.trim(),
        imageUrl: form.imageUrl.trim() || null,
        startsAt: dateValue(form.startsAt),
        expiresAt: dateValue(form.expiresAt),
        contactLabel: form.contactLabel.trim(),
        contactUrl: form.contactUrl.trim() || null,
      };
      if (!editingId || form.publicationState !== editingPublicationState) {
        body.publicationState = form.publicationState;
      }
      await request(editingId ? `/api/admin/nearby-listings/${encodeURIComponent(editingId)}` : '/api/admin/nearby-listings', editingId ? 'PATCH' : 'POST', body);
      setNotice(editingId ? 'Nearby listing updated.' : 'Nearby listing created as a draft.');
      resetForm();
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'The listing could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const updatePublication = async (listing: NearbyAdminListing, publicationState: PublicationState) => {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request(`/api/admin/nearby-listings/${encodeURIComponent(listing.id)}`, 'PATCH', { publicationState });
      setNotice(publicationState === 'published' ? 'Listing published to Explore Nearby.' :
        publicationState === 'draft' ? 'Listing unpublished.' : 'Listing archived.');
      await load();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'The listing status could not be changed.');
    } finally {
      setBusy(false);
    }
  };

  return <section className="admin-nearby-listings space-y-5" aria-label="Explore Nearby listing administration">
    <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#DCE5DC] bg-white p-5 shadow-sm">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#78907D]">Public community listings</p>
        <p className="mt-1 max-w-2xl text-sm text-[#69776C]">Manage public offers, jobs, events and local services. Only published, unexpired listings appear in the app.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => publishedPreview && setPreviewId(publishedPreview.id)} disabled={!publishedPreview} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#DCE5DC] bg-white px-3 text-sm font-semibold text-[#294B36] disabled:opacity-50">
          <Eye size={15} />Preview in app
        </button>
        <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#DCE5DC] bg-white px-3 text-sm font-semibold text-[#294B36] disabled:opacity-50">
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />Refresh
        </button>
        {canCreate && <button type="button" onClick={() => { resetForm(); setFormOpen(true); }} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#087746] px-4 text-sm font-semibold text-white">
          <Plus size={15} />Add listing
        </button>}
      </div>
    </div>
    {error && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
    {notice && <p className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800" role="status">{notice}</p>}

    <div className="grid gap-3 sm:grid-cols-3">
      {[
        { label: 'Published', value: publishedCount, detail: 'Visible in the app' },
        { label: 'Drafts', value: draftCount, detail: 'Not visible to the public' },
        { label: 'Expiring soon', value: expiringSoonCount, detail: 'Within the next 14 days' },
      ].map((stat) => <article key={stat.label} className="rounded-2xl border border-[#DCE5DC] bg-white p-4 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#718074]">{stat.label}</p>
        <p className="mt-1 text-2xl font-bold text-[#183322]">{stat.value}</p>
        <p className="mt-1 text-xs text-[#69776C]">{stat.detail}</p>
      </article>)}
    </div>

    {formOpen && (canCreate || (Boolean(editingId) && canEdit)) && <form className="grid gap-3 rounded-2xl border border-[#DCE5DC] bg-white p-4 shadow-sm md:grid-cols-2" onSubmit={(event) => void save(event)}>
      <div className="md:col-span-2 flex items-center justify-between gap-3">
        <h4 className="font-bold text-[#183322]">{editingId ? 'Edit listing' : 'Create a listing'}</h4>
        <button type="button" onClick={resetForm} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#DCE5DC] px-2 text-xs"><X size={14} />Cancel</button>
      </div>
      <label className="grid gap-1 text-sm font-semibold text-[#344C39]">Listing type
        <select required disabled={editingId ? !canEdit : !canCreate} value={form.kind} onChange={(event) => setField('kind', event.target.value as ListingKind)} className="min-h-10 rounded-xl border border-[#DCE5DC] bg-white px-3">
          {Object.entries(kindLabels).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold text-[#344C39]">Category
        <input required maxLength={120} value={form.category} onChange={(event) => setField('category', event.target.value)} placeholder="e.g. Food & dining" className="min-h-10 rounded-xl border border-[#DCE5DC] px-3" />
      </label>
      <label className="grid gap-1 text-sm font-semibold text-[#344C39] md:col-span-2">Title
        <input required minLength={1} maxLength={200} value={form.title} onChange={(event) => setField('title', event.target.value)} placeholder="Listing title" className="min-h-10 rounded-xl border border-[#DCE5DC] px-3" />
      </label>
      <label className="grid gap-1 text-sm font-semibold text-[#344C39] md:col-span-2">Description
        <textarea required minLength={1} maxLength={6000} value={form.description} onChange={(event) => setField('description', event.target.value)} placeholder="Accurate details, terms, requirements or event information" className="min-h-24 rounded-xl border border-[#DCE5DC] p-3" />
      </label>
      <label className="grid gap-1 text-sm font-semibold text-[#344C39]">Area
        <input required maxLength={120} value={form.area} onChange={(event) => setField('area', event.target.value)} placeholder="e.g. Indiranagar, Bengaluru" className="min-h-10 rounded-xl border border-[#DCE5DC] px-3" />
      </label>
      <label className="grid gap-1 text-sm font-semibold text-[#344C39]">Image URL (HTTPS)
        <input type="url" pattern="https://.*" value={form.imageUrl} onChange={(event) => setField('imageUrl', event.target.value)} placeholder="https://…" className="min-h-10 rounded-xl border border-[#DCE5DC] px-3" />
      </label>
      <label className="grid gap-1 text-sm font-semibold text-[#344C39]">Start / event date
        <input type="datetime-local" value={form.startsAt} onChange={(event) => setField('startsAt', event.target.value)} className="min-h-10 rounded-xl border border-[#DCE5DC] px-3" />
      </label>
      <label className="grid gap-1 text-sm font-semibold text-[#344C39]">Expiry date
        <input type="datetime-local" value={form.expiresAt} onChange={(event) => setField('expiresAt', event.target.value)} className="min-h-10 rounded-xl border border-[#DCE5DC] px-3" />
      </label>
      <label className="grid gap-1 text-sm font-semibold text-[#344C39]">Action label
        <input maxLength={100} value={form.contactLabel} onChange={(event) => setField('contactLabel', event.target.value)} placeholder="e.g. Apply, Book, Contact" className="min-h-10 rounded-xl border border-[#DCE5DC] px-3" />
      </label>
      <label className="grid gap-1 text-sm font-semibold text-[#344C39]">Contact / action URL
        <input value={form.contactUrl} onChange={(event) => setField('contactUrl', event.target.value)} placeholder="https://, mailto: or tel:" className="min-h-10 rounded-xl border border-[#DCE5DC] px-3" />
      </label>
      {canEdit && <label className="grid gap-1 text-sm font-semibold text-[#344C39]">Publication state
        <select value={form.publicationState} disabled={form.publicationState === 'published' && !canPublish} onChange={(event) => setField('publicationState', event.target.value as PublicationState)} className="min-h-10 rounded-xl border border-[#DCE5DC] bg-white px-3">
          <option value="draft">Draft</option><option value="published" disabled={!canPublish}>Published</option><option value="archived">Archived</option>
        </select>
      </label>}
      <div className="md:col-span-2 rounded-xl border border-[#DCE5DC] bg-[#F7F9F5] p-3">
        <p className="mb-2 text-xs font-bold uppercase text-[#6D796F]">Listing preview</p>
        {form.imageUrl.startsWith('https://') && <img src={form.imageUrl} alt="" className="mb-2 max-h-40 w-full rounded-lg object-cover" />}
        <strong className="block break-words text-[#183322]">{form.title || 'Listing title preview'}</strong>
        <p className="mt-1 text-xs text-[#69776C]"><MapPin size={13} className="mr-1 inline" />{form.area || 'Area'} · {form.category || 'Category'}</p>
        <p className="mt-1 break-words text-sm text-[#58675C]">{form.description || 'Description preview'}</p>
      </div>
      {(canCreate || canEdit) && <div className="flex flex-wrap items-center gap-2 md:col-span-2">
        <button disabled={busy || (!editingId && !canCreate)} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#087746] px-4 font-semibold text-white disabled:opacity-50"><Plus size={15} />{busy ? 'Saving…' : editingId ? 'Save changes' : 'Create draft'}</button>
        {editingId && form.publicationState === 'published' && canPublish && <span className="text-xs text-[#566B5C]">Changes to a published record update the public listing.</span>}
      </div>}
    </form>}

    <section className="space-y-4 rounded-2xl border border-[#DCE5DC] bg-white p-4 shadow-sm" aria-label="Nearby listing records">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter nearby listing types">
        <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')} className="rounded-full border border-[#DCE5DC] bg-white px-3 py-2 text-xs font-semibold">All ({listings.length})</button>
        {(Object.keys(kindLabels) as ListingKind[]).map((kind) => <button type="button" key={kind} aria-pressed={filter === kind} onClick={() => setFilter(kind)} className="rounded-full border border-[#DCE5DC] bg-white px-3 py-2 text-xs font-semibold">{kindLabels[kind]} ({listings.filter((listing) => listing.kind === kind).length})</button>)}
      </div>
      <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(150px,.45fr)_minmax(150px,.45fr)]">
        <label className="relative min-w-0">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#78907D]" />
          <span className="sr-only">Search nearby listings</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search title, category or area" className="min-h-10 w-full rounded-xl border border-[#DCE5DC] pl-9 pr-3 text-sm" />
        </label>
        <label className="sr-only" htmlFor="nearby-listing-area-filter">Filter by area</label>
        <select id="nearby-listing-area-filter" value={areaFilter} onChange={(event) => setAreaFilter(event.target.value)} className="min-h-10 min-w-0 rounded-xl border border-[#DCE5DC] bg-white px-3 text-sm">
          <option value="">All areas</option>{areaOptions.map((area) => <option key={area} value={area}>{area}</option>)}
        </select>
        <label className="sr-only" htmlFor="nearby-listing-status-filter">Filter by status</label>
        <select id="nearby-listing-status-filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as PublicationState | 'all')} className="min-h-10 min-w-0 rounded-xl border border-[#DCE5DC] bg-white px-3 text-sm">
          <option value="all">All statuses</option><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option>
        </select>
      </div>

      {loading && listings.length === 0 && <p className="text-sm text-[#69776C]" role="status">Loading listing records…</p>}
      {!loading && listings.length === 0 && !error && <p className="rounded-xl border border-dashed border-[#BFCDBF] p-5 text-center text-sm text-[#68756C]">No published or draft listing records yet. Add a listing to get started.</p>}
      {!loading && listings.length > 0 && filteredListings.length === 0 && <p className="rounded-xl border border-dashed border-[#BFCDBF] p-5 text-center text-sm text-[#68756C]">No listings match these filters. Try another search or clear a filter.</p>}
      <div className="grid gap-3 lg:grid-cols-2">
      {filteredListings.map((listing) => <article key={listing.id} className="grid min-w-0 gap-3 rounded-2xl border border-[#DCE5DC] bg-white p-4">
        {listing.image_url && <img src={listing.image_url} alt="" loading="lazy" className="max-h-44 w-full rounded-xl object-cover" />}
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
          <div className="min-w-0"><span className="text-xs font-bold uppercase tracking-wide text-[#6A806C]">{kindLabels[listing.kind]} · {listing.category}</span><h4 className="mt-1 break-words font-bold text-[#183322]">{listing.title}</h4><p className="mt-1 text-xs text-[#69776C]"><MapPin size={13} className="mr-1 inline" />{listing.area}</p></div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${listing.publication_state === 'published' ? 'bg-[#E5F3E4] text-[#247345]' : 'bg-[#EEF3ED] text-[#59695D]'}`}>{listing.publication_state}</span>
        </div>
        <p className="break-words whitespace-pre-wrap text-sm text-[#58675C]">{listing.description}</p>
        <p className="text-xs text-[#718074]">Starts {displayDate(listing.starts_at)} · Expires {displayDate(listing.expires_at)}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setPreviewId(listing.id)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#DCE5DC] px-3 text-xs font-semibold"><Eye size={14} />Preview</button>
          {canEdit && <button type="button" onClick={() => editListing(listing)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#DCE5DC] px-3 text-xs font-semibold"><Pencil size={14} />Edit</button>}
          {canPublish && listing.publication_state !== 'published' && <button type="button" disabled={busy} onClick={() => void updatePublication(listing, 'published')} className="min-h-9 rounded-lg border border-[#BBD5BE] px-3 text-xs font-bold text-[#087746]">Publish</button>}
          {canEdit && listing.publication_state === 'published' && <button type="button" disabled={busy} onClick={() => void updatePublication(listing, 'draft')} className="min-h-9 rounded-lg border border-[#DCE5DC] px-3 text-xs font-semibold">Unpublish</button>}
          {canEdit && listing.publication_state !== 'archived' && <button type="button" disabled={busy} onClick={() => void updatePublication(listing, 'archived')} className="min-h-9 rounded-lg border border-[#DCE5DC] px-3 text-xs font-semibold">Archive</button>}
        </div>
      </article>)}
      </div>
    </section>

    {previewListing && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) setPreviewId('');
    }}>
      <section role="dialog" aria-modal="true" aria-labelledby="nearby-listing-preview-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-wide text-[#78907D]">App listing preview · {kindLabels[previewListing.kind]}</p>
            <h3 id="nearby-listing-preview-title" className="mt-1 break-words text-xl font-bold text-[#183322]">{previewListing.title}</h3></div>
          <button type="button" onClick={() => setPreviewId('')} aria-label="Close preview" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[#DCE5DC]"><X size={17} /></button>
        </div>
        {previewListing.image_url && <img src={previewListing.image_url} alt="" className="mt-4 max-h-56 w-full rounded-xl object-cover" />}
        <p className="mt-3 text-sm text-[#536458]"><MapPin size={14} className="mr-1 inline" />{previewListing.area} · {previewListing.category}</p>
        <p className="mt-3 whitespace-pre-wrap break-words text-sm text-[#58675C]">{previewListing.description}</p>
        <p className="mt-3 text-xs text-[#718074]">Starts {displayDate(previewListing.starts_at)} · Expires {displayDate(previewListing.expires_at)}</p>
        {previewListing.contact_url && <a href={previewListing.contact_url} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-10 items-center rounded-xl bg-[#087746] px-4 text-sm font-semibold text-white">{previewListing.contact_label || 'Open listing action'}</a>}
        <p className="mt-3 text-xs text-[#718074]">Status: {previewListing.publication_state}</p>
      </section>
    </div>}
  </section>;
}
