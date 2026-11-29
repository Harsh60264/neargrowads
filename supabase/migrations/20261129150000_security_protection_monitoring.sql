-- Persistent, atomic unauthorized-request monitoring and temporary source protection.
-- Protection defaults to monitoring; enforcement is enabled only by an owner action.

alter table public.security_alerts
  add column if not exists investigation_notes jsonb not null default '[]'::jsonb;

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

-- One-second buckets provide rolling-window counts with bounded per-source storage.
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

create table if not exists public.security_notification_claims (
  notification_key text primary key check (length(notification_key) between 1 and 160),
  last_claimed_at timestamptz not null default now()
);

alter table public.security_blocked_sources enable row level security;
alter table public.security_rate_limit_windows enable row level security;
alter table public.security_notification_claims enable row level security;

revoke all on public.security_blocked_sources, public.security_rate_limit_windows
  from public, anon, authenticated, service_role;
revoke all on public.security_notification_claims from public, anon, authenticated, service_role;
grant select, insert, update on public.security_blocked_sources to service_role;
grant select, insert, update, delete on public.security_rate_limit_windows to service_role;
grant select, insert, update, delete on public.security_notification_claims to service_role;

create or replace function public.claim_security_notification(
  p_notification_key text,
  p_min_interval_seconds integer default 900
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_claimed boolean := false;
  v_now timestamptz := clock_timestamp();
begin
  if p_notification_key is null or length(p_notification_key) < 1 or length(p_notification_key) > 160 or
     p_notification_key !~ '^[a-z0-9:-]+$' or
     p_min_interval_seconds is null or p_min_interval_seconds < 60 or p_min_interval_seconds > 86400 then
    raise exception 'Invalid security notification claim';
  end if;

  insert into public.security_notification_claims(notification_key, last_claimed_at)
  values (p_notification_key, v_now)
  on conflict (notification_key)
  do update set last_claimed_at = excluded.last_claimed_at
    where public.security_notification_claims.last_claimed_at <=
      v_now - make_interval(secs => p_min_interval_seconds)
  returning true into v_claimed;

  if pg_try_advisory_xact_lock(hashtextextended('security_notification_cleanup', 0)) then
    delete from public.security_notification_claims claims
    where claims.notification_key in (
      select expired.notification_key
      from public.security_notification_claims expired
      where expired.last_claimed_at < v_now - interval '30 days'
      order by expired.last_claimed_at
      limit 1000
      for update skip locked
    );
  end if;
  return coalesce(v_claimed, false);
end;
$$;

create or replace function public.consume_security_rate_limit(
  p_source_hash text,
  p_endpoint_key text,
  p_route text,
  p_method text,
  p_masked_source_ip text,
  p_encrypted_source_ip text,
  p_country text,
  p_region text,
  p_city text,
  p_user_agent text,
  p_device_type text,
  p_browser text,
  p_operating_system text,
  p_suspected_automation boolean,
  p_request_id uuid
)
returns table(
  allowed boolean,
  source_count_60_seconds integer,
  source_count_5_minutes integer,
  endpoint_count_60_seconds integer,
  endpoint_count_5_minutes integer,
  severity text,
  blocked boolean,
  retry_after_seconds integer,
  protection_mode text,
  incident_id uuid,
  notification_type text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_bucket timestamptz;
  v_settings jsonb;
  v_warn_60 integer;
  v_high_300 integer;
  v_critical_300 integer;
  v_mode text;
  v_source_60 integer := 0;
  v_source_300 integer := 0;
  v_endpoint_60 integer := 0;
  v_endpoint_300 integer := 0;
  v_endpoint_diversity integer := 0;
  v_severity text;
  v_blocked_until timestamptz;
  v_blocked boolean := false;
  v_owner_block boolean := false;
  v_auto_block_created boolean := false;
  v_restrict boolean := false;
  v_retry_after integer := 0;
  v_block_duration integer;
  v_incident_id uuid;
  v_event_id uuid;
  v_notification_type text;
  v_details jsonb;
begin
  if p_source_hash is null or p_source_hash !~ '^[a-f0-9]{64}$' or
     p_endpoint_key is null or p_endpoint_key !~ '^[a-z-]{1,40}$' or
     p_route is null or length(p_route) > 160 or
     p_method is null or p_method !~ '^[A-Z]{1,12}$' or
     (p_encrypted_source_ip is not null and
       (length(p_encrypted_source_ip) > 256 or
        p_encrypted_source_ip !~ '^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$')) or
     p_request_id is null then
    raise exception 'Invalid security rate-limit request metadata';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_source_hash, 0));

  select rules.settings into v_settings
  from public.security_detection_rules rules
  where rules.id = 'default';
  if v_settings is null then
    raise exception 'Security detection rules are unavailable';
  end if;
  v_warn_60 := coalesce((v_settings ->> 'unauthorizedRequests60Seconds')::integer, 10);
  v_high_300 := coalesce((v_settings ->> 'unauthorizedRequests5MinutesHigh')::integer, 25);
  v_critical_300 := coalesce((v_settings ->> 'unauthorizedRequests5MinutesCritical')::integer, 50);
  v_mode := case when v_settings ->> 'protectionMode' = 'enforce' then 'enforce' else 'monitor' end;
  if v_warn_60 < 2 or v_high_300 < v_warn_60 or v_critical_300 < v_high_300 then
    raise exception 'Saved unauthorized-request thresholds are invalid';
  end if;

  update public.security_blocked_sources sources
  set active = false,
      unblocked_at = coalesce(sources.unblocked_at, v_now)
  where sources.source_hash = p_source_hash
    and sources.active
    and sources.expires_at is not null
    and sources.expires_at <= v_now;

  v_bucket := date_trunc('second', v_now);
  insert into public.security_rate_limit_windows
    (source_hash, endpoint_key, window_started_at, request_count, updated_at)
  select p_source_hash, keys.endpoint_key, v_bucket, 1, v_now
  from unnest(array['*', p_endpoint_key]) as keys(endpoint_key)
  on conflict (source_hash, endpoint_key, window_started_at)
  do update set request_count = public.security_rate_limit_windows.request_count + 1,
                updated_at = v_now;

  delete from public.security_rate_limit_windows windows
  where windows.source_hash = p_source_hash
    and windows.window_started_at < v_now - interval '10 minutes';
  if pg_try_advisory_xact_lock(hashtextextended('security_rate_limit_cleanup', 0)) then
    with expired as (
      select windows.id
      from public.security_rate_limit_windows windows
      where windows.window_started_at < v_now - interval '10 minutes'
      order by windows.window_started_at
      limit 1000
      for update skip locked
    )
    delete from public.security_rate_limit_windows windows
    using expired
    where windows.id = expired.id;
  end if;

  select
    coalesce(sum(windows.request_count) filter (
      where windows.endpoint_key = '*' and windows.window_started_at > v_now - interval '60 seconds'
    ), 0)::integer,
    coalesce(sum(windows.request_count) filter (
      where windows.endpoint_key = '*' and windows.window_started_at > v_now - interval '5 minutes'
    ), 0)::integer,
    coalesce(sum(windows.request_count) filter (
      where windows.endpoint_key = p_endpoint_key and windows.window_started_at > v_now - interval '60 seconds'
    ), 0)::integer,
    coalesce(sum(windows.request_count) filter (
      where windows.endpoint_key = p_endpoint_key and windows.window_started_at > v_now - interval '5 minutes'
    ), 0)::integer
  into v_source_60, v_source_300, v_endpoint_60, v_endpoint_300
  from public.security_rate_limit_windows windows
  where windows.source_hash = p_source_hash
    and windows.window_started_at <= v_now;

  select count(distinct windows.endpoint_key)::integer
  into v_endpoint_diversity
  from public.security_rate_limit_windows windows
  where windows.source_hash = p_source_hash
    and windows.endpoint_key <> '*'
    and windows.window_started_at > v_now - interval '5 minutes'
    and windows.window_started_at <= v_now;

  select sources.expires_at, sources.blocked_by is not null
  into v_blocked_until, v_owner_block
  from public.security_blocked_sources sources
  where sources.source_hash = p_source_hash
    and sources.active
    and sources.mode = 'temporary'
    and sources.expires_at > v_now
  order by sources.blocked_at desc
  limit 1
  for update;
  v_blocked := found;
  v_owner_block := coalesce(v_owner_block, false);

  if greatest(v_source_60, v_endpoint_60) >= v_warn_60 or
     greatest(v_source_300, v_endpoint_300) >= v_high_300 then
    v_severity := case
      when greatest(v_source_300, v_endpoint_300) >= v_critical_300 then 'critical'
      else 'high'
    end;
  end if;

  if not v_blocked and v_mode = 'enforce' and v_source_300 >= v_critical_300 and
     coalesce(p_suspected_automation, false) and v_endpoint_diversity >= 3 then
    v_auto_block_created := not v_blocked;
    v_block_duration := case
      when v_source_300 >= 200 then 60
      when v_source_300 >= 100 then 15
      else 5
    end;
    insert into public.security_blocked_sources
      (source_hash, masked_source_ip, country, reason, mode, blocked_at, expires_at, active)
    values
      (p_source_hash, p_masked_source_ip, p_country,
       'Corroborated automated unauthorized-request burst', 'temporary', v_now,
       v_now + make_interval(mins => v_block_duration), true)
    on conflict (source_hash) where active
    do update set
      masked_source_ip = coalesce(excluded.masked_source_ip, public.security_blocked_sources.masked_source_ip),
      country = coalesce(excluded.country, public.security_blocked_sources.country),
      reason = excluded.reason,
      mode = 'temporary',
      blocked_at = v_now,
      expires_at = greatest(public.security_blocked_sources.expires_at, excluded.expires_at),
      active = true
    returning expires_at into v_blocked_until;
    v_blocked := true;
  end if;

  v_restrict := v_owner_block or
    (v_mode = 'enforce' and
      (v_blocked or v_source_300 >= v_high_300 or v_endpoint_300 >= v_high_300));
  if v_blocked and v_blocked_until is not null then
    v_retry_after := greatest(1, ceil(extract(epoch from (v_blocked_until - v_now)))::integer);
  elsif v_restrict then
    v_retry_after := 300;
  end if;

  if v_severity is not null then
    insert into public.security_alerts
      (rule_id, fingerprint, severity, status, title, summary, event_ids, first_seen_at, last_seen_at)
    values (
      'unauthorized_request_burst',
      p_source_hash || ':' || p_endpoint_key,
      v_severity,
      'new',
      case when v_severity = 'critical'
        then 'Critical unauthorized request burst'
        else 'High-risk unauthorized request burst'
      end,
      format(
        '%s unauthorized requests from this source in 5 minutes (%s in 60 seconds); endpoint %s (%s in 5 minutes). A 401 alone is not proof of an attack.',
        v_source_300, v_source_60, p_endpoint_key, v_endpoint_300
      ),
      '{}',
      v_now,
      v_now
    )
    on conflict (rule_id, fingerprint)
    do update set
      severity = case
        when public.security_alerts.severity = 'critical' or excluded.severity = 'critical' then 'critical'
        else 'high'
      end,
      status = case when public.security_alerts.status = 'resolved' then 'new' else public.security_alerts.status end,
      title = excluded.title,
      summary = excluded.summary,
      last_seen_at = excluded.last_seen_at,
      acknowledged_by = case when public.security_alerts.status = 'resolved' then null else public.security_alerts.acknowledged_by end,
      acknowledged_at = case when public.security_alerts.status = 'resolved' then null else public.security_alerts.acknowledged_at end,
      resolved_by = null,
      resolved_at = null,
      updated_at = v_now
    returning id into v_incident_id;
  end if;

  v_details := jsonb_strip_nulls(jsonb_build_object(
    'route', p_route,
    'method', p_method,
    'sourceHash', p_source_hash,
    'maskedSourceIp', p_masked_source_ip,
    'encryptedSourceIp', p_encrypted_source_ip,
    'approximateLocation', jsonb_strip_nulls(jsonb_build_object(
      'country', p_country,
      'region', p_region,
      'city', p_city
    )),
    'userAgent', left(coalesce(p_user_agent, ''), 200),
    'deviceType', p_device_type,
    'browser', p_browser,
    'operatingSystem', p_operating_system,
    'suspectedAutomatedTraffic', coalesce(p_suspected_automation, false),
    'requestCorrelationId', p_request_id,
    'requestCount60Seconds', v_source_60,
    'requestCount5Minutes', v_source_300,
    'endpointRequestCount60Seconds', v_endpoint_60,
    'endpointRequestCount5Minutes', v_endpoint_300,
    'distinctEndpointModules5Minutes', v_endpoint_diversity,
    'protectionMode', v_mode,
    'protectionStatus', case when v_restrict then 'rate_limited' else 'monitoring' end,
    'incidentId', v_incident_id
  ));

  insert into public.security_events
    (event_type, severity, subject_hash, route, status_code, details, occurred_at)
  values
    ('api.unauthorized',
     coalesce(v_severity, 'low'),
     p_source_hash,
     p_endpoint_key,
     case when v_restrict then 429 else 401 end,
     v_details,
     v_now)
  returning id into v_event_id;

  if v_incident_id is not null then
    update public.security_alerts alerts
    set event_ids = case
      when cardinality(alerts.event_ids) < 100 then array_append(alerts.event_ids, v_event_id)
      else alerts.event_ids
    end
    where alerts.id = v_incident_id;
  end if;

  if v_auto_block_created then
    insert into public.security_events
      (event_type, severity, subject_hash, route, status_code, details, occurred_at)
    values
      ('security.source.automatically_blocked',
       'critical',
       p_source_hash,
       p_endpoint_key,
       429,
       jsonb_strip_nulls(jsonb_build_object(
         'sourceHash', p_source_hash,
         'maskedSourceIp', p_masked_source_ip,
         'approximateLocation', jsonb_strip_nulls(jsonb_build_object(
           'country', p_country,
           'region', p_region,
           'city', p_city
         )),
         'expiresAt', v_blocked_until,
         'requestCount60Seconds', v_source_60,
         'requestCount5Minutes', v_source_300,
         'distinctEndpointModules5Minutes', v_endpoint_diversity,
         'requestCorrelationId', p_request_id,
         'incidentId', v_incident_id
       )),
       v_now)
    returning id into v_event_id;
    if v_incident_id is not null then
      update public.security_alerts alerts
      set event_ids = case
        when cardinality(alerts.event_ids) < 100 then array_append(alerts.event_ids, v_event_id)
        else alerts.event_ids
      end
      where alerts.id = v_incident_id;
    end if;
  end if;

  if v_auto_block_created and coalesce((v_settings ->> 'notifyAutomaticBlocks')::boolean, true) and
     public.claim_security_notification('automatic-block:' || p_source_hash, 900) then
    v_notification_type := 'automatic_block';
  elsif v_severity = 'critical' and
        coalesce((v_settings ->> 'notifyCriticalUnauthorizedSpikes')::boolean, true) and
        public.claim_security_notification('critical-unauthorized:' || p_source_hash || ':' || p_endpoint_key, 900) then
    v_notification_type := 'critical_unauthorized';
  end if;

  return query select
    not v_restrict,
    v_source_60,
    v_source_300,
    v_endpoint_60,
    v_endpoint_300,
    v_severity,
    v_blocked,
    v_retry_after,
    v_mode,
    v_incident_id,
    v_notification_type;
end;
$$;

create or replace function public.manage_security_source_block(
  p_action text,
  p_source_hash text,
  p_reason text,
  p_duration_minutes integer,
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
  v_rows integer;
begin
  if p_action is null or p_action not in ('block', 'unblock') or
     p_source_hash is null or p_source_hash !~ '^[a-f0-9]{64}$' or
     p_actor_id is null or
     p_reason is null or length(btrim(p_reason)) < 3 or length(p_reason) > 300 then
    raise exception 'Invalid source protection action';
  end if;
  if p_action = 'block' and
     (p_duration_minutes is null or p_duration_minutes not in (5, 15, 60, 1440)) then
    raise exception 'Temporary blocks must be 5 minutes, 15 minutes, 1 hour, or 24 hours';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_source_hash, 0));
  if p_action = 'block' then
    insert into public.security_blocked_sources
      (source_hash, masked_source_ip, country, reason, mode, blocked_by, blocked_at, expires_at, active)
    values
      (p_source_hash, p_masked_source_ip, p_country, btrim(p_reason), 'temporary',
       p_actor_id, v_now, v_now + make_interval(mins => p_duration_minutes), true)
    on conflict (source_hash) where active
    do update set
      masked_source_ip = coalesce(excluded.masked_source_ip, public.security_blocked_sources.masked_source_ip),
      country = coalesce(excluded.country, public.security_blocked_sources.country),
      reason = excluded.reason,
      mode = 'temporary',
      blocked_by = p_actor_id,
      blocked_at = v_now,
      expires_at = greatest(public.security_blocked_sources.expires_at, excluded.expires_at),
      active = true
    returning * into v_block;
    insert into public.security_events(event_type, severity, actor_id, subject_hash, route, details, occurred_at)
    values ('security.source.blocked', 'high', p_actor_id, p_source_hash, 'security-monitoring',
      jsonb_build_object(
        'durationMinutes', p_duration_minutes,
        'reason', btrim(p_reason),
        'maskedSourceIp', p_masked_source_ip,
        'expiresAt', v_block.expires_at
      ), v_now);
    insert into public.admin_audit_logs(actor_id, action, section, target_id, details)
    values (p_actor_id, 'security.source.blocked', 'security', null,
      jsonb_build_object('sourceHash', p_source_hash, 'durationMinutes', p_duration_minutes, 'reason', btrim(p_reason), 'expiresAt', v_block.expires_at));
    return jsonb_build_object('action', 'blocked', 'block', to_jsonb(v_block));
  end if;

  update public.security_blocked_sources
  set active = false, unblocked_by = p_actor_id, unblocked_at = v_now
  where source_hash = p_source_hash and active
  returning * into v_block;
  get diagnostics v_rows = row_count;
  insert into public.security_events(event_type, severity, actor_id, subject_hash, route, details, occurred_at)
  values ('security.source.unblocked', 'medium', p_actor_id, p_source_hash, 'security-monitoring',
    jsonb_build_object('changed', v_rows > 0), v_now);
  insert into public.admin_audit_logs(actor_id, action, section, target_id, details)
  values (p_actor_id, 'security.source.unblocked', 'security', null,
    jsonb_build_object('sourceHash', p_source_hash, 'changed', v_rows > 0));
  return jsonb_build_object('action', 'unblocked', 'changed', v_rows > 0);
end;
$$;

create or replace function public.add_security_alert_note(
  p_alert_id uuid,
  p_note text,
  p_actor_id uuid
)
returns public.security_alerts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_alert public.security_alerts%rowtype;
  v_note_index integer;
begin
  if p_alert_id is null or p_actor_id is null or p_note is null or
     length(btrim(p_note)) < 3 or length(p_note) > 1000 then
    raise exception 'Invalid security incident note';
  end if;

  update public.security_alerts alerts
  set investigation_notes = alerts.investigation_notes || jsonb_build_array(jsonb_build_object(
        'actorId', p_actor_id,
        'note', btrim(p_note),
        'createdAt', v_now
      )),
      updated_at = v_now
  where alerts.id = p_alert_id
    and jsonb_typeof(alerts.investigation_notes) = 'array'
    and jsonb_array_length(alerts.investigation_notes) < 1000
  returning * into v_alert;
  if not found then
    raise exception 'Security incident was not found or note limit was reached';
  end if;

  v_note_index := jsonb_array_length(v_alert.investigation_notes);
  insert into public.security_events(event_type, severity, actor_id, route, details, occurred_at)
  values ('security.alert.note_added', 'low', p_actor_id, 'security-monitoring',
    jsonb_build_object('alertId', p_alert_id, 'noteIndex', v_note_index), v_now);
  insert into public.admin_audit_logs(actor_id, action, section, target_id, details)
  values (p_actor_id, 'security.alert.note_added', 'security', null,
    jsonb_build_object('alertId', p_alert_id, 'noteIndex', v_note_index));
  return v_alert;
end;
$$;

create or replace function public.get_security_window_counts()
returns table(
  window_key text,
  unauthorized_requests bigint,
  failed_logins bigint,
  rate_limited_requests bigint
)
language sql
security definer
set search_path = public
as $$
  with ranges(window_key, window_size) as (
    values
      ('1m', interval '1 minute'),
      ('5m', interval '5 minutes'),
      ('15m', interval '15 minutes'),
      ('1h', interval '1 hour'),
      ('24h', interval '24 hours'),
      ('30d', interval '30 days')
  )
  select
    ranges.window_key,
    count(events.id) filter (
      where events.event_type = 'api.unauthorized'
        and events.status_code in (401, 403)
    ),
    count(events.id) filter (where events.event_type = 'auth.login.failed'),
    count(events.id) filter (
      where events.event_type = 'api.unauthorized' and events.status_code = 429
    )
  from ranges
  left join public.security_events events
    on events.occurred_at >= clock_timestamp() - ranges.window_size
  group by ranges.window_key
  order by case ranges.window_key
    when '1m' then 1 when '5m' then 2 when '15m' then 3
    when '1h' then 4 when '24h' then 5 else 6
  end
$$;

revoke all on function public.consume_security_rate_limit(
  text, text, text, text, text, text, text, text, text, text, text, text, text, boolean, uuid
) from public, anon, authenticated;
grant execute on function public.consume_security_rate_limit(
  text, text, text, text, text, text, text, text, text, text, text, text, text, boolean, uuid
) to service_role;
revoke all on function public.claim_security_notification(text, integer)
  from public, anon, authenticated;
grant execute on function public.claim_security_notification(text, integer)
  to service_role;
revoke all on function public.manage_security_source_block(text, text, text, integer, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.manage_security_source_block(text, text, text, integer, uuid, text, text)
  to service_role;
revoke all on function public.add_security_alert_note(uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function public.add_security_alert_note(uuid, text, uuid)
  to service_role;
revoke all on function public.get_security_window_counts()
  from public, anon, authenticated;
grant execute on function public.get_security_window_counts() to service_role;

comment on table public.security_blocked_sources is
  'Exact-source temporary owner-controlled blocks; expired blocks are not enforced. Public and authenticated roles have no access.';
comment on table public.security_rate_limit_windows is
  'Atomic one-second request buckets used for shared 60-second and 5-minute security thresholds.';
