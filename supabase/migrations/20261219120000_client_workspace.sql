begin;

create table public.client_businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 160),
  logo_path text,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.client_business_memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.client_businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  user_email text not null,
  status text not null default 'active' check (status in ('active', 'suspended', 'revoked')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (business_id, user_id)
);

create table public.client_business_services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.client_businesses(id) on delete cascade,
  service_slug text not null check (length(btrim(service_slug)) between 1 and 120),
  service_name text not null check (length(btrim(service_name)) between 1 and 160),
  assigned_at timestamptz not null default now(),
  assigned_by uuid references auth.users(id) on delete set null,
  unique (business_id, service_slug)
);

create table public.client_projects (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.client_businesses(id) on delete cascade,
  service_slug text,
  title text not null check (length(btrim(title)) between 1 and 200),
  description text not null default '',
  responsible_team_member_id uuid references public.admin_users(id) on delete set null,
  responsible_team_member text not null default '',
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'completed', 'on_hold')),
  publication_state text not null default 'draft' check (publication_state in ('draft', 'published', 'archived')),
  published_at timestamptz,
  published_by uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id)
);

create table public.client_files (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.client_businesses(id) on delete cascade,
  storage_path text not null unique,
  name text not null check (length(btrim(name)) between 1 and 240),
  category text not null check (category in ('brand_asset', 'report', 'deliverable', 'attachment', 'other')),
  content_type text not null,
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  publication_state text not null default 'draft' check (publication_state in ('draft', 'published', 'archived')),
  upload_state text not null default 'pending' check (upload_state in ('pending', 'complete', 'failed')),
  uploaded_by uuid not null references auth.users(id) on delete restrict,
  published_by uuid references auth.users(id) on delete set null,
  uploaded_at timestamptz not null default now(),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, business_id)
);

create table public.client_work_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.client_businesses(id) on delete cascade,
  project_id uuid,
  service_slug text,
  service_name text not null default 'NearGrow service',
  kind text not null default 'task' check (kind in ('task', 'creative', 'milestone', 'report', 'deliverable')),
  title text not null check (length(btrim(title)) between 1 and 200),
  description text not null default '',
  internal_notes text not null default '',
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'awaiting_client_approval', 'completed', 'on_hold')),
  publication_state text not null default 'draft' check (publication_state in ('draft', 'published', 'archived')),
  current_version integer not null default 0 check (current_version >= 0),
  platform text not null default '',
  scheduled_at timestamptz,
  due_at timestamptz,
  published_url text check (published_url is null or published_url ~ '^https://'),
  responsible_team_member_id uuid references public.admin_users(id) on delete set null,
  responsible_team_member text not null default '',
  published_at timestamptz,
  published_by uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id),
  foreign key (project_id, business_id) references public.client_projects(id, business_id)
);

create table public.client_work_item_versions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  work_item_id uuid not null,
  version_number integer not null check (version_number > 0),
  title text not null check (length(btrim(title)) between 1 and 200),
  description text not null default '',
  caption text not null default '',
  scheduled_at timestamptz,
  file_id uuid,
  external_url text check (external_url is null or external_url ~ '^https://'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (work_item_id, version_number),
  unique (id, business_id),
  foreign key (work_item_id, business_id) references public.client_work_items(id, business_id) on delete cascade,
  foreign key (file_id, business_id) references public.client_files(id, business_id)
);

create table public.client_approval_requests (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  work_item_id uuid not null,
  version_id uuid not null,
  version_number integer not null check (version_number > 0),
  status text not null default 'pending' check (status in ('pending', 'approved', 'changes_requested')),
  requested_by uuid references auth.users(id) on delete set null,
  requested_at timestamptz not null default now(),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  unique (work_item_id, version_number),
  unique (id, business_id),
  foreign key (work_item_id, business_id) references public.client_work_items(id, business_id) on delete cascade,
  foreign key (version_id, business_id) references public.client_work_item_versions(id, business_id) on delete cascade
);

create table public.client_approval_decisions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  approval_request_id uuid not null,
  reviewer_user_id uuid not null references auth.users(id) on delete restrict,
  decision text not null check (decision in ('approved', 'changes_requested')),
  feedback text not null default '' check (length(feedback) <= 2000),
  decided_at timestamptz not null default now(),
  unique (approval_request_id),
  foreign key (approval_request_id, business_id) references public.client_approval_requests(id, business_id) on delete cascade
);

create table public.client_support_threads (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.client_businesses(id) on delete cascade,
  title text not null check (length(btrim(title)) between 3 and 160),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  created_by uuid not null references auth.users(id) on delete restrict,
  client_request_key uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, client_request_key),
  unique (id, business_id)
);

create table public.client_support_replies (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  thread_id uuid not null,
  author_user_id uuid not null references auth.users(id) on delete restrict,
  message text not null check (length(btrim(message)) between 1 and 4000),
  is_internal boolean not null default false,
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  unique (thread_id, idempotency_key),
  foreign key (thread_id, business_id) references public.client_support_threads(id, business_id) on delete cascade
);

create table public.client_workspace_notifications (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.client_businesses(id) on delete cascade,
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  event_key text not null,
  type text not null check (type in ('update_published', 'approval_requested', 'approval_decided', 'support_reply')),
  title text not null check (length(title) between 1 and 160),
  body text not null default '' check (length(body) <= 500),
  destination text not null default '/client-workspace',
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  unique (recipient_user_id, event_key)
);

create table public.client_workspace_notification_preferences (
  business_id uuid not null references public.client_businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  update_reminders boolean not null default true,
  approval_reminders boolean not null default true,
  support_reminders boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

create index client_business_memberships_user_active_idx
  on public.client_business_memberships (user_id, business_id) where status = 'active';
create index client_work_items_business_published_idx
  on public.client_work_items (business_id, updated_at desc) where publication_state = 'published';
create index client_work_items_due_idx
  on public.client_work_items (business_id, due_at) where publication_state = 'published' and due_at is not null;
create index client_files_business_visible_idx
  on public.client_files (business_id, uploaded_at desc) where upload_state = 'complete';
create index client_approval_requests_pending_idx
  on public.client_approval_requests (business_id, requested_at desc) where status = 'pending';
create index client_support_threads_business_updated_idx
  on public.client_support_threads (business_id, updated_at desc);
create index client_support_replies_business_created_idx
  on public.client_support_replies (business_id, created_at);
create index client_workspace_notifications_recipient_idx
  on public.client_workspace_notifications (recipient_user_id, created_at desc);

create or replace function public.client_workspace_is_member(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.client_business_memberships membership
    join public.client_businesses business on business.id = membership.business_id
    where membership.business_id = p_business_id
      and membership.user_id = auth.uid()
      and membership.status = 'active'
      and business.status = 'active'
  );
$$;

create or replace function public.client_workspace_admin_can(p_action text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.admin_users admin
    where admin.id = auth.uid()
      and admin.status = 'active'
      and (
        admin.role = 'owner'
        or (
          admin.permissions -> 'clientWorkspace' ->> 'view' = 'true'
          and case p_action
            when 'view' then true
            when 'create' then admin.permissions -> 'clientWorkspace' ->> 'create' = 'true'
            when 'edit' then admin.permissions -> 'clientWorkspace' ->> 'edit' = 'true'
            when 'publish' then admin.permissions -> 'clientWorkspace' ->> 'publish' = 'true'
            else false
          end
        )
      )
  );
$$;

revoke all on function public.client_workspace_is_member(uuid) from public, anon;
revoke all on function public.client_workspace_admin_can(text) from public, anon;
grant execute on function public.client_workspace_is_member(uuid) to authenticated, service_role;
grant execute on function public.client_workspace_admin_can(text) to authenticated, service_role;

alter table public.client_businesses enable row level security;
alter table public.client_business_memberships enable row level security;
alter table public.client_business_services enable row level security;
alter table public.client_projects enable row level security;
alter table public.client_work_items enable row level security;
alter table public.client_work_item_versions enable row level security;
alter table public.client_approval_requests enable row level security;
alter table public.client_approval_decisions enable row level security;
alter table public.client_files enable row level security;
alter table public.client_support_threads enable row level security;
alter table public.client_support_replies enable row level security;
alter table public.client_workspace_notifications enable row level security;
alter table public.client_workspace_notification_preferences enable row level security;

create policy client_businesses_member_read on public.client_businesses
  for select to authenticated using (public.client_workspace_is_member(id));
create policy client_businesses_admin_read on public.client_businesses
  for select to authenticated using (public.client_workspace_admin_can('view'));
create policy client_memberships_self_read on public.client_business_memberships
  for select to authenticated using (user_id = auth.uid() or public.client_workspace_admin_can('view'));
create policy client_services_member_read on public.client_business_services
  for select to authenticated using (public.client_workspace_is_member(business_id) or public.client_workspace_admin_can('view'));
create policy client_projects_visible_read on public.client_projects
  for select to authenticated using (
    public.client_workspace_admin_can('view')
    or (publication_state = 'published' and public.client_workspace_is_member(business_id))
  );
create policy client_work_items_visible_read on public.client_work_items
  for select to authenticated using (
    public.client_workspace_admin_can('view')
    or (publication_state = 'published' and public.client_workspace_is_member(business_id))
  );
create policy client_work_item_versions_visible_read on public.client_work_item_versions
  for select to authenticated using (
    public.client_workspace_admin_can('view')
    or (
      public.client_workspace_is_member(business_id)
      and exists (
        select 1 from public.client_work_items item
        where item.id = work_item_id and item.business_id = business_id and item.publication_state = 'published'
      )
    )
  );
create policy client_approval_requests_visible_read on public.client_approval_requests
  for select to authenticated using (
    public.client_workspace_admin_can('view')
    or (
      public.client_workspace_is_member(business_id)
      and exists (
        select 1 from public.client_work_items item
        where item.id = work_item_id and item.business_id = business_id and item.publication_state = 'published'
      )
    )
  );
create policy client_approval_decisions_visible_read on public.client_approval_decisions
  for select to authenticated using (
    public.client_workspace_admin_can('view')
    or public.client_workspace_is_member(business_id)
  );
create policy client_files_visible_read on public.client_files
  for select to authenticated using (
    public.client_workspace_admin_can('view')
    or (
      upload_state = 'complete'
      and public.client_workspace_is_member(business_id)
      and (publication_state = 'published' or uploaded_by = auth.uid())
    )
  );
create policy client_support_threads_member_read on public.client_support_threads
  for select to authenticated using (public.client_workspace_is_member(business_id) or public.client_workspace_admin_can('view'));
create policy client_support_replies_member_read on public.client_support_replies
  for select to authenticated using (
    public.client_workspace_admin_can('view')
    or (not is_internal and public.client_workspace_is_member(business_id))
  );
create policy client_notifications_recipient_read on public.client_workspace_notifications
  for select to authenticated using (
    recipient_user_id = auth.uid()
    and (public.client_workspace_is_member(business_id) or public.client_workspace_admin_can('view'))
  );
create policy client_preferences_self_read on public.client_workspace_notification_preferences
  for select to authenticated using (user_id = auth.uid() and public.client_workspace_is_member(business_id));

grant select on public.client_businesses,
  public.client_business_memberships,
  public.client_business_services,
  public.client_projects,
  public.client_work_items,
  public.client_work_item_versions,
  public.client_approval_requests,
  public.client_approval_decisions,
  public.client_files,
  public.client_support_threads,
  public.client_support_replies,
  public.client_workspace_notifications,
  public.client_workspace_notification_preferences to authenticated;
grant all on public.client_businesses,
  public.client_business_memberships,
  public.client_business_services,
  public.client_projects,
  public.client_work_items,
  public.client_work_item_versions,
  public.client_approval_requests,
  public.client_approval_decisions,
  public.client_files,
  public.client_support_threads,
  public.client_support_replies,
  public.client_workspace_notifications,
  public.client_workspace_notification_preferences to service_role;
revoke all on public.client_businesses,
  public.client_business_memberships,
  public.client_business_services,
  public.client_projects,
  public.client_work_items,
  public.client_work_item_versions,
  public.client_approval_requests,
  public.client_approval_decisions,
  public.client_files,
  public.client_support_threads,
  public.client_support_replies,
  public.client_workspace_notifications,
  public.client_workspace_notification_preferences from anon;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'client-workspace-files',
  'client-workspace-files',
  false,
  10485760,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.client_workspace_decide_approval(
  p_user_id uuid,
  p_business_id uuid,
  p_work_item_id uuid,
  p_expected_version integer,
  p_decision text,
  p_feedback text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  request_row public.client_approval_requests%rowtype;
  item_row public.client_work_items%rowtype;
  prior_decision public.client_approval_decisions%rowtype;
  decision_id uuid;
  clean_feedback text := btrim(coalesce(p_feedback, ''));
begin
  if p_decision not in ('approved', 'changes_requested')
    or length(clean_feedback) > 2000
    or (p_decision = 'changes_requested' and length(clean_feedback) < 3) then
    raise exception 'Invalid approval decision.' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.client_business_memberships membership
    join public.client_businesses business on business.id = membership.business_id
    where membership.user_id = p_user_id and membership.business_id = p_business_id
      and membership.status = 'active' and business.status = 'active'
  ) then
    raise exception 'Business membership is required.' using errcode = '42501';
  end if;

  select * into request_row
  from public.client_approval_requests
  where business_id = p_business_id and work_item_id = p_work_item_id
    and version_number = p_expected_version
  for update;
  if not found then
    raise exception 'Approval request was not found.' using errcode = 'P0002';
  end if;

  select * into item_row
  from public.client_work_items
  where id = p_work_item_id and business_id = p_business_id
  for update;
  if not found or item_row.publication_state <> 'published'
    or item_row.current_version <> p_expected_version
    or request_row.version_id is null then
    raise exception 'The reviewed version is no longer current.' using errcode = '40001';
  end if;

  if request_row.status <> 'pending' then
    select * into prior_decision
    from public.client_approval_decisions
    where approval_request_id = request_row.id;
    if found
      and prior_decision.reviewer_user_id = p_user_id
      and prior_decision.decision = p_decision
      and prior_decision.feedback = clean_feedback then
      return jsonb_build_object('decisionId', prior_decision.id, 'alreadyRecorded', true);
    end if;
    raise exception 'This version already has a decision.' using errcode = '40001';
  end if;

  insert into public.client_approval_decisions (
    business_id, approval_request_id, reviewer_user_id, decision, feedback
  ) values (
    p_business_id, request_row.id, p_user_id, p_decision, clean_feedback
  ) returning id into decision_id;

  update public.client_approval_requests
  set status = p_decision, decided_by = p_user_id, decided_at = now()
  where id = request_row.id;

  update public.client_work_items
  set status = 'in_progress', updated_at = now(), updated_by = p_user_id
  where id = p_work_item_id;

  insert into public.client_workspace_notifications (
    business_id, recipient_user_id, event_key, type, title, body, destination
  )
  select p_business_id,
    admin.id,
    'approval_decided:' || request_row.id::text || ':' || decision_id::text,
    'approval_decided',
    'Client approval decision received',
    left(item_row.title || ' · ' || p_decision, 500),
    '/admin/client-workspace'
  from public.admin_users admin
  where admin.status = 'active'
    and (
      admin.role = 'owner'
      or (
        admin.permissions -> 'clientWorkspace' ->> 'view' = 'true'
        and admin.permissions -> 'clientWorkspace' ->> 'edit' = 'true'
      )
    )
  on conflict (recipient_user_id, event_key) do nothing;

  return jsonb_build_object('decisionId', decision_id, 'alreadyRecorded', false);
end;
$$;

create or replace function public.client_workspace_create_support_request(
  p_user_id uuid,
  p_business_id uuid,
  p_idempotency_key uuid,
  p_title text,
  p_message text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  thread_id uuid;
  existing_thread public.client_support_threads%rowtype;
begin
  if length(btrim(coalesce(p_title, ''))) not between 3 and 160
    or length(btrim(coalesce(p_message, ''))) not between 1 and 4000 then
    raise exception 'Support request details are invalid.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.client_business_memberships membership
    join public.client_businesses business on business.id = membership.business_id
    where membership.user_id = p_user_id and membership.business_id = p_business_id
      and membership.status = 'active' and business.status = 'active'
  ) then
    raise exception 'Business membership is required.' using errcode = '42501';
  end if;

  insert into public.client_support_threads (
    business_id, title, created_by, client_request_key
  ) values (
    p_business_id, btrim(p_title), p_user_id, p_idempotency_key
  )
  on conflict (business_id, client_request_key) do nothing
  returning id into thread_id;

  if thread_id is null then
    select * into existing_thread
    from public.client_support_threads
    where business_id = p_business_id and client_request_key = p_idempotency_key
    for update;
    if existing_thread.created_by <> p_user_id or existing_thread.title <> btrim(p_title) then
      raise exception 'Request key is already in use.' using errcode = '23505';
    end if;
    return jsonb_build_object('threadId', existing_thread.id, 'alreadyRecorded', true);
  end if;

  insert into public.client_support_replies (
    business_id, thread_id, author_user_id, message, idempotency_key
  ) values (
    p_business_id, thread_id, p_user_id, btrim(p_message), p_idempotency_key
  );
  return jsonb_build_object('threadId', thread_id, 'alreadyRecorded', false);
end;
$$;

create or replace function public.client_workspace_post_support_reply(
  p_user_id uuid,
  p_business_id uuid,
  p_thread_id uuid,
  p_idempotency_key uuid,
  p_message text,
  p_is_internal boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  thread_row public.client_support_threads%rowtype;
  reply_id uuid;
  is_staff boolean;
begin
  if length(btrim(coalesce(p_message, ''))) not between 1 and 4000 then
    raise exception 'Reply message is invalid.' using errcode = '22023';
  end if;
  select exists (
    select 1 from public.admin_users admin
    where admin.id = p_user_id and admin.status = 'active'
  ) into is_staff;
  if p_is_internal and not is_staff then
    raise exception 'Staff access is required for internal notes.' using errcode = '42501';
  end if;
  if not is_staff and not exists (
    select 1 from public.client_business_memberships membership
    join public.client_businesses business on business.id = membership.business_id
    where membership.user_id = p_user_id and membership.business_id = p_business_id
      and membership.status = 'active' and business.status = 'active'
  ) then
    raise exception 'Business membership is required.' using errcode = '42501';
  end if;

  select * into thread_row
  from public.client_support_threads
  where id = p_thread_id and business_id = p_business_id
  for update;
  if not found then
    raise exception 'Support thread was not found.' using errcode = 'P0002';
  end if;
  if p_is_internal and not is_staff then
    raise exception 'Staff access is required for internal notes.' using errcode = '42501';
  end if;

  insert into public.client_support_replies (
    business_id, thread_id, author_user_id, message, is_internal, idempotency_key
  ) values (
    p_business_id, p_thread_id, p_user_id, btrim(p_message), p_is_internal, p_idempotency_key
  )
  on conflict (thread_id, idempotency_key) do nothing
  returning id into reply_id;

  if reply_id is null then
    select id into reply_id from public.client_support_replies
    where thread_id = p_thread_id and idempotency_key = p_idempotency_key;
    if not exists (
      select 1 from public.client_support_replies
      where id = reply_id and author_user_id = p_user_id and message = btrim(p_message)
    ) then
      raise exception 'Reply key is already in use.' using errcode = '23505';
    end if;
    return jsonb_build_object('replyId', reply_id, 'alreadyRecorded', true);
  end if;

  update public.client_support_threads
  set status = case when is_staff then 'in_progress' else 'open' end,
      updated_at = now()
  where id = p_thread_id;
  return jsonb_build_object('replyId', reply_id, 'alreadyRecorded', false);
end;
$$;

create or replace function public.client_workspace_mark_notification_read(
  p_user_id uuid,
  p_business_id uuid,
  p_notification_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if not exists (
    select 1 from public.client_business_memberships
    where user_id = p_user_id and business_id = p_business_id and status = 'active'
  ) then
    raise exception 'Business membership is required.' using errcode = '42501';
  end if;
  update public.client_workspace_notifications
  set is_read = true
  where id = p_notification_id
    and business_id = p_business_id
    and recipient_user_id = p_user_id;
  return found;
end;
$$;

create or replace function public.client_workspace_create_item_version(
  p_business_id uuid,
  p_work_item_id uuid,
  p_actor_id uuid,
  p_expected_version integer,
  p_title text,
  p_description text,
  p_caption text,
  p_scheduled_at timestamptz,
  p_file_id uuid,
  p_external_url text,
  p_request_approval boolean
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  item_row public.client_work_items%rowtype;
  version_id uuid;
  approval_id uuid;
  next_version integer;
begin
  if length(btrim(coalesce(p_title, ''))) not between 1 and 200
    or length(coalesce(p_description, '')) > 6000
    or length(coalesce(p_caption, '')) > 2000
    or (p_external_url is not null and p_external_url !~ '^https://')
    or p_expected_version < 0 then
    raise exception 'Deliverable version details are invalid.' using errcode = '22023';
  end if;

  select * into item_row
  from public.client_work_items
  where id = p_work_item_id and business_id = p_business_id
  for update;
  if not found then
    raise exception 'Work item was not found.' using errcode = 'P0002';
  end if;
  if item_row.current_version <> p_expected_version then
    raise exception 'The work item changed. Refresh before adding a version.' using errcode = '40001';
  end if;
  if p_request_approval and item_row.publication_state <> 'published' then
    raise exception 'Publish the work item before requesting client approval.' using errcode = '22023';
  end if;
  if p_file_id is not null and not exists (
    select 1 from public.client_files
    where id = p_file_id and business_id = p_business_id and upload_state = 'complete'
  ) then
    raise exception 'The deliverable file is unavailable.' using errcode = '22023';
  end if;

  next_version := p_expected_version + 1;
  insert into public.client_work_item_versions (
    business_id, work_item_id, version_number, title, description, caption,
    scheduled_at, file_id, external_url, created_by
  ) values (
    p_business_id, p_work_item_id, next_version, btrim(p_title),
    coalesce(p_description, ''), coalesce(p_caption, ''), p_scheduled_at,
    p_file_id, p_external_url, p_actor_id
  ) returning id into version_id;

  update public.client_work_items
  set title = btrim(p_title),
      description = coalesce(p_description, ''),
      current_version = next_version,
      scheduled_at = p_scheduled_at,
      status = case when p_request_approval then 'awaiting_client_approval' else 'in_progress' end,
      updated_by = p_actor_id,
      updated_at = now()
  where id = p_work_item_id;

  if p_request_approval then
    insert into public.client_approval_requests (
      business_id, work_item_id, version_id, version_number, requested_by
    ) values (
      p_business_id, p_work_item_id, version_id, next_version, p_actor_id
    ) returning id into approval_id;
  end if;

  return jsonb_build_object(
    'workItemId', p_work_item_id,
    'versionId', version_id,
    'version', next_version,
    'approvalRequestId', approval_id
  );
end;
$$;

revoke all on function public.client_workspace_decide_approval(uuid, uuid, uuid, integer, text, text) from public, anon, authenticated;
revoke all on function public.client_workspace_create_support_request(uuid, uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.client_workspace_post_support_reply(uuid, uuid, uuid, uuid, text, boolean) from public, anon, authenticated;
revoke all on function public.client_workspace_mark_notification_read(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.client_workspace_create_item_version(uuid, uuid, uuid, integer, text, text, text, timestamptz, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.client_workspace_decide_approval(uuid, uuid, uuid, integer, text, text) to service_role;
grant execute on function public.client_workspace_create_support_request(uuid, uuid, uuid, text, text) to service_role;
grant execute on function public.client_workspace_post_support_reply(uuid, uuid, uuid, uuid, text, boolean) to service_role;
grant execute on function public.client_workspace_mark_notification_read(uuid, uuid, uuid) to service_role;
grant execute on function public.client_workspace_create_item_version(uuid, uuid, uuid, integer, text, text, text, timestamptz, uuid, text, boolean) to service_role;

create or replace function public.client_workspace_notify_event()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  member_row record;
  event text;
  notification_type text;
  notification_title text;
  notification_body text;
  event_destination text := '/client-workspace';
begin
  if tg_table_name = 'client_work_items' then
    if new.publication_state <> 'published' then
      return new;
    end if;
    if tg_op = 'UPDATE' then
      if old.publication_state = 'published'
        and new.updated_at is not distinct from old.updated_at then
        return new;
      end if;
    end if;
    event := 'work_item_published:' || new.id::text || ':' || new.updated_at::text;
    notification_type := 'update_published';
    notification_title := 'New work update';
    notification_body := left(new.title, 500);
  elsif tg_table_name = 'client_approval_requests' then
    if new.status <> 'pending' then return new; end if;
    select left(item.title, 500) into notification_body
    from public.client_work_items item
    where item.id = new.work_item_id
      and item.business_id = new.business_id
      and item.publication_state = 'published';
    if not found then return new; end if;
    event := 'approval_requested:' || new.id::text;
    notification_type := 'approval_requested';
    notification_title := 'Approval needed';
  elsif tg_table_name = 'client_support_replies' then
    if new.is_internal then return new; end if;
    if exists (select 1 from public.admin_users admin where admin.id = new.author_user_id and admin.status = 'active') then
      for member_row in
        select user_id from public.client_business_memberships
        where business_id = new.business_id and status = 'active'
      loop
        insert into public.client_workspace_notifications (
          business_id, recipient_user_id, event_key, type, title, body, destination
        ) values (
          new.business_id, member_row.user_id, 'support_reply:' || new.id::text,
          'support_reply', 'Your team replied', left(new.message, 500),
          '/client-workspace/support/' || new.thread_id::text
        ) on conflict (recipient_user_id, event_key) do nothing;
      end loop;
      return new;
    end if;
    for member_row in
      select admin.id from public.admin_users admin
      where admin.status = 'active'
        and (
          admin.role = 'owner'
          or (
            admin.permissions -> 'clientWorkspace' ->> 'view' = 'true'
            and admin.permissions -> 'clientWorkspace' ->> 'edit' = 'true'
          )
        )
    loop
      insert into public.client_workspace_notifications (
        business_id, recipient_user_id, event_key, type, title, body, destination
      ) values (
        new.business_id, member_row.id, 'support_reply:' || new.id::text,
        'support_reply', 'Client support reply received', left(new.message, 500),
        '/admin/client-workspace'
      ) on conflict (recipient_user_id, event_key) do nothing;
    end loop;
    return new;
  else
    return new;
  end if;

  for member_row in
    select user_id from public.client_business_memberships
    where business_id = new.business_id and status = 'active'
  loop
    insert into public.client_workspace_notifications (
      business_id, recipient_user_id, event_key, type, title, body, destination
    ) values (
      new.business_id, member_row.user_id, event, notification_type,
      notification_title, coalesce(notification_body, ''), event_destination
    ) on conflict (recipient_user_id, event_key) do nothing;
  end loop;

  return new;
end;
$$;

create trigger client_work_items_notify_published
  after insert or update of publication_state, updated_at on public.client_work_items
  for each row execute function public.client_workspace_notify_event();
create trigger client_approval_requests_notify
  after insert on public.client_approval_requests
  for each row execute function public.client_workspace_notify_event();
create trigger client_support_replies_notify
  after insert on public.client_support_replies
  for each row execute function public.client_workspace_notify_event();

revoke all on function public.client_workspace_notify_event() from public, anon, authenticated;
grant execute on function public.client_workspace_notify_event() to service_role;

commit;
