-- Adds reviewed permanent source blocks and seven-day exact-IP retention.
-- Security event rows and non-IP investigation metadata are retained.

alter table public.security_blocked_sources
  drop constraint if exists security_blocked_sources_mode_check;

alter table public.security_blocked_sources
  add constraint security_blocked_sources_mode_check
  check (mode in ('monitor', 'temporary', 'permanent'));

do $migration$
declare
  v_definition text;
  v_updated_definition text;
  v_manage_definition text;
  v_updated_manage_definition text;
begin
  v_definition := pg_get_functiondef(
    'public.consume_security_rate_limit(text,text,text,text,text,text,text,text,text,text,text,text,text,boolean,uuid)'::regprocedure
  );
  v_updated_definition := regexp_replace(
    v_definition,
    'and sources\.mode = ''temporary''[[:space:]]+and sources\.expires_at > v_now',
    'and (sources.mode = ''permanent'' or (sources.mode = ''temporary'' and sources.expires_at > v_now))'
  );
  if v_updated_definition = v_definition and
     position('sources.mode = ''permanent''' in v_definition) = 0 then
    raise exception 'Could not extend the persistent protection RPC for permanent blocks';
  end if;
  execute v_updated_definition;

  v_manage_definition := pg_get_functiondef(
    'public.manage_security_source_block(text,text,text,integer,uuid,text,text)'::regprocedure
  );
  v_updated_manage_definition := replace(
    v_manage_definition,
    'perform pg_advisory_xact_lock(hashtextextended(p_source_hash, 0));',
    'perform pg_advisory_xact_lock(hashtextextended(p_source_hash, 0));
  if p_action = ''block'' and exists (
    select 1 from public.security_blocked_sources sources
    where sources.source_hash = p_source_hash and sources.active and sources.mode = ''permanent''
  ) then
    raise exception ''A permanent source block cannot be converted to temporary; unblock it first'';
  end if;'
  );
  if v_updated_manage_definition = v_manage_definition and
     position('A permanent source block cannot be converted to temporary' in v_manage_definition) = 0 then
    raise exception 'Could not protect permanent blocks from temporary downgrade';
  end if;
  execute v_updated_manage_definition;
end
$migration$;

create or replace function public.manage_security_source_permanent_block(
  p_source_hash text,
  p_reason text,
  p_actor_id uuid,
  p_masked_source_ip text default null,
  p_country text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_block public.security_blocked_sources%rowtype;
begin
  if p_source_hash is null or p_source_hash !~ '^[a-f0-9]{64}$' or
     p_actor_id is null or p_reason is null or
     length(btrim(p_reason)) < 3 or length(p_reason) > 300 then
    raise exception 'Invalid permanent source protection action';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_source_hash, 0));
  insert into public.security_blocked_sources
    (source_hash, masked_source_ip, country, reason, mode, blocked_by, blocked_at, expires_at, active,
     unblocked_by, unblocked_at)
  values
    (p_source_hash, p_masked_source_ip, p_country, btrim(p_reason), 'permanent', p_actor_id, v_now, null, true,
     null, null)
  on conflict (source_hash) where active
  do update set
    masked_source_ip = coalesce(excluded.masked_source_ip, public.security_blocked_sources.masked_source_ip),
    country = coalesce(excluded.country, public.security_blocked_sources.country),
    reason = excluded.reason,
    mode = 'permanent',
    blocked_by = p_actor_id,
    blocked_at = v_now,
    expires_at = null,
    active = true,
    unblocked_by = null,
    unblocked_at = null
  returning * into v_block;

  insert into public.security_events(event_type, severity, actor_id, subject_hash, route, details, occurred_at)
  values ('security.source.permanently_blocked', 'critical', p_actor_id, p_source_hash, 'security-monitoring',
    jsonb_build_object('reason', btrim(p_reason), 'maskedSourceIp', p_masked_source_ip, 'mode', 'permanent'), v_now);
  insert into public.admin_audit_logs(actor_id, action, section, target_id, details)
  values (p_actor_id, 'security.source.permanently_blocked', 'security', null,
    jsonb_build_object('sourceHash', p_source_hash, 'reason', btrim(p_reason), 'mode', 'permanent'));

  return jsonb_build_object('action', 'permanently_blocked', 'block', to_jsonb(v_block));
end;
$$;

create or replace function public.prevent_security_event_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_setting('app.security_retention', true) = 'on' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    if tg_op = 'UPDATE' and
       (new.id, new.event_type, new.severity, new.actor_id, new.subject_hash, new.route, new.status_code, new.occurred_at)
         is not distinct from
       (old.id, old.event_type, old.severity, old.actor_id, old.subject_hash, old.route, old.status_code, old.occurred_at) and
       old.details ? 'encryptedSourceIp' and
       old.occurred_at <= clock_timestamp() - interval '7 days' and
       new.details = old.details - 'encryptedSourceIp' - 'encryptedSourceIpExpiresAt' then
      return new;
    end if;
  end if;
  raise exception 'Security events are append-only except for expired exact-IP redaction';
end;
$$;

create or replace function public.redact_expired_security_source_ips(
  p_batch_size integer default 10000
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_redacted integer;
begin
  if p_batch_size is null or p_batch_size < 1 or p_batch_size > 10000 then
    raise exception 'Invalid exact source IP retention batch size';
  end if;

  perform set_config('app.security_retention', 'on', true);

  with expired_events as (
    select events.id
    from public.security_events events
    where events.details ? 'encryptedSourceIp'
      and events.occurred_at <= clock_timestamp() - interval '7 days'
    order by events.occurred_at, events.id
    limit p_batch_size
    for update skip locked
  ), redacted_events as (
    update public.security_events events
    set details = events.details - 'encryptedSourceIp' - 'encryptedSourceIpExpiresAt'
    from expired_events expired
    where events.id = expired.id
    returning events.id
  )
  select count(*)::integer into v_redacted from redacted_events;

  return v_redacted;
end;
$$;

create index if not exists security_events_source_ip_retention
  on public.security_events(occurred_at)
  where details ? 'encryptedSourceIp';

revoke all on function public.manage_security_source_permanent_block(text, text, uuid, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.manage_security_source_permanent_block(text, text, uuid, text, text)
  to service_role;

revoke all on function public.redact_expired_security_source_ips(integer)
  from public, anon, authenticated, service_role;
grant execute on function public.redact_expired_security_source_ips(integer)
  to service_role;

comment on function public.redact_expired_security_source_ips(integer) is
  'Redacts encrypted exact source IPs at seven days while preserving security event history and other evidence.';
