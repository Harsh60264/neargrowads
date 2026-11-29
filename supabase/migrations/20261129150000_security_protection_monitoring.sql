-- Additive monitoring-first persistent security protection storage.
-- This migration is prepared only; do not apply until separately approved.

create table if not exists public.security_blocked_sources (
  id uuid primary key default gen_random_uuid(),
  source_hash text not null,
  masked_source_ip text,
  country text,
  reason text not null,
  mode text not null default 'monitor'
    check (mode in ('monitor', 'temporary')),
  blocked_by uuid references public.admin_users(id) on delete set null,
  blocked_at timestamptz not null default now(),
  expires_at timestamptz,
  unblocked_by uuid references public.admin_users(id) on delete set null,
  unblocked_at timestamptz,
  active boolean not null default true,
  check (expires_at is null or expires_at > blocked_at)
);

create unique index if not exists security_blocked_sources_active_unique
  on public.security_blocked_sources(source_hash)
  where active = true;
create index if not exists security_blocked_sources_lookup
  on public.security_blocked_sources(active, expires_at, source_hash);

create table if not exists public.security_rate_limit_windows (
  id uuid primary key default gen_random_uuid(),
  source_hash text not null,
  endpoint_key text not null,
  window_started_at timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0),
  updated_at timestamptz not null default now(),
  unique(source_hash, endpoint_key, window_started_at)
);

create index if not exists security_rate_limit_windows_cleanup
  on public.security_rate_limit_windows(window_started_at, source_hash);

alter table public.security_blocked_sources enable row level security;
alter table public.security_rate_limit_windows enable row level security;

revoke all on public.security_blocked_sources, public.security_rate_limit_windows
  from public, anon, authenticated;
revoke all on public.security_blocked_sources, public.security_rate_limit_windows
  from service_role;
grant select, insert, update on public.security_blocked_sources to service_role;
grant select, insert, update on public.security_rate_limit_windows to service_role;

create or replace function public.consume_security_rate_limit(
  p_source_hash text,
  p_endpoint_key text,
  p_limit integer,
  p_window_seconds integer
)
returns table(allowed boolean, current_count integer, retry_after_seconds integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  window_start timestamptz;
  next_count integer;
begin
  if p_source_hash is null or length(p_source_hash) < 32 or
     p_limit < 1 or p_limit > 10000 or
     p_window_seconds < 10 or p_window_seconds > 3600 then
    return query select true, 0, 0;
    return;
  end if;
  window_start := to_timestamp(
    floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds
  );
  insert into public.security_rate_limit_windows
    (source_hash, endpoint_key, window_started_at, request_count, updated_at)
  values (p_source_hash, left(p_endpoint_key, 160), window_start, 1, clock_timestamp())
  on conflict (source_hash, endpoint_key, window_started_at)
  do update set request_count = public.security_rate_limit_windows.request_count + 1,
                updated_at = clock_timestamp()
  returning public.security_rate_limit_windows.request_count into next_count;
  return query
  select next_count <= p_limit,
         next_count,
         case
           when next_count <= p_limit then 0
           else greatest(1, p_window_seconds - (
             extract(epoch from clock_timestamp())::integer
             - extract(epoch from window_start)::integer
           ))
         end;
end;
$$;

revoke all on function public.consume_security_rate_limit(text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_security_rate_limit(text, text, integer, integer)
  to service_role;

comment on table public.security_blocked_sources is
  'Monitoring-first temporary owner-controlled source blocks. Public and authenticated roles have no access.';
comment on table public.security_rate_limit_windows is
  'Persistent bounded server-side rate-limit windows. Public and authenticated roles have no access.';
