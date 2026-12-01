-- Additive Security Operations capabilities. This version follows the existing
-- 20261211120000 migration so fresh installs preserve the repository's order.

alter table public.security_blocked_sources
  add column if not exists unblocked_reason text;

create table if not exists public.security_source_allowlist (
  id uuid primary key default gen_random_uuid(),
  source_hash text not null check (source_hash ~ '^[a-f0-9]{64}$'),
  masked_source_ip text,
  reason text not null check (length(btrim(reason)) between 3 and 300),
  active boolean not null default true,
  added_by uuid references public.admin_users(id) on delete set null,
  added_at timestamptz not null default now(),
  removed_by uuid references public.admin_users(id) on delete set null,
  removed_at timestamptz,
  removal_reason text,
  check ((active and removed_at is null) or not active)
);

create unique index if not exists security_source_allowlist_active_unique
  on public.security_source_allowlist(source_hash)
  where active;
create index if not exists security_source_allowlist_history
  on public.security_source_allowlist(source_hash, added_at desc);

alter table public.security_source_allowlist enable row level security;
revoke all on public.security_source_allowlist from public, anon, authenticated, service_role;
grant select on public.security_source_allowlist to service_role;

do $migration$
begin
  if exists (
    select 1
    from pg_constraint
    where conrelid = 'public.security_alerts'::regclass
      and conname = 'security_alerts_status_check'
  ) then
    alter table public.security_alerts drop constraint security_alerts_status_check;
  end if;
  alter table public.security_alerts
    add constraint security_alerts_status_check
    check (status in ('new', 'investigating', 'monitoring', 'mitigated', 'resolved', 'false_positive'));
end
$migration$;

create or replace function public.manage_security_source_block_v2(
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
  v_changed boolean := false;
begin
  if p_action is null or p_action not in ('block', 'unblock') or
     p_source_hash is null or p_source_hash !~ '^[a-f0-9]{64}$' or
     p_actor_id is null or p_reason is null or
     length(btrim(p_reason)) < 3 or length(p_reason) > 300 then
    raise exception 'Invalid source protection action';
  end if;
  if p_action = 'block' and
     (p_duration_minutes is null or p_duration_minutes < 15 or p_duration_minutes > 10080) then
    raise exception 'Temporary blocks must be between 15 minutes and 7 days';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_source_hash, 0));

  if p_action = 'block' then
    if exists (
      select 1 from public.security_blocked_sources sources
      where sources.source_hash = p_source_hash
        and sources.active
        and sources.mode = 'permanent'
    ) then
      raise exception 'A permanent source block cannot be converted to temporary; unblock it first';
    end if;

    insert into public.security_blocked_sources
      (source_hash, masked_source_ip, country, reason, mode, blocked_by, blocked_at, expires_at, active,
       unblocked_by, unblocked_at, unblocked_reason)
    values
      (p_source_hash, p_masked_source_ip, p_country, btrim(p_reason), 'temporary',
       p_actor_id, v_now, v_now + make_interval(mins => p_duration_minutes), true,
       null, null, null)
    on conflict (source_hash) where active
    do update set
      masked_source_ip = coalesce(excluded.masked_source_ip, public.security_blocked_sources.masked_source_ip),
      country = coalesce(excluded.country, public.security_blocked_sources.country),
      reason = excluded.reason,
      mode = 'temporary',
      blocked_by = p_actor_id,
      blocked_at = v_now,
      expires_at = excluded.expires_at,
      active = true,
      unblocked_by = null,
      unblocked_at = null,
      unblocked_reason = null
    returning * into v_block;
    v_changed := true;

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
      jsonb_build_object(
        'sourceHash', p_source_hash,
        'durationMinutes', p_duration_minutes,
        'reason', btrim(p_reason),
        'expiresAt', v_block.expires_at
      ));
    return jsonb_build_object('action', 'blocked', 'changed', true, 'block', to_jsonb(v_block));
  end if;

  update public.security_blocked_sources
  set active = false,
      unblocked_by = p_actor_id,
      unblocked_at = v_now,
      unblocked_reason = btrim(p_reason)
  where source_hash = p_source_hash and active
  returning * into v_block;
  v_changed := found;

  insert into public.security_events(event_type, severity, actor_id, subject_hash, route, details, occurred_at)
  values ('security.source.unblocked', 'medium', p_actor_id, p_source_hash, 'security-monitoring',
    jsonb_build_object('changed', v_changed, 'reason', btrim(p_reason)), v_now);
  insert into public.admin_audit_logs(actor_id, action, section, target_id, details)
  values (p_actor_id, 'security.source.unblocked', 'security', null,
    jsonb_build_object('sourceHash', p_source_hash, 'changed', v_changed, 'reason', btrim(p_reason)));
  return jsonb_build_object('action', 'unblocked', 'changed', v_changed);
end;
$$;

create or replace function public.manage_security_source_allowlist(
  p_action text,
  p_source_hash text,
  p_reason text,
  p_actor_id uuid,
  p_masked_source_ip text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_entry public.security_source_allowlist%rowtype;
  v_changed boolean := false;
begin
  if p_action is null or p_action not in ('add', 'remove') or
     p_source_hash is null or p_source_hash !~ '^[a-f0-9]{64}$' or
     p_actor_id is null or p_reason is null or
     length(btrim(p_reason)) < 3 or length(p_reason) > 300 then
    raise exception 'Invalid source allowlist action';
  end if;
  if p_masked_source_ip is not null and length(p_masked_source_ip) > 64 then
    raise exception 'Invalid masked source address';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_source_hash, 0));
  if p_action = 'add' then
    insert into public.security_source_allowlist
      (source_hash, masked_source_ip, reason, active, added_by, added_at, removed_by, removed_at, removal_reason)
    values (p_source_hash, p_masked_source_ip, btrim(p_reason), true, p_actor_id, v_now, null, null, null)
    on conflict (source_hash) where active
    do update set
      masked_source_ip = coalesce(excluded.masked_source_ip, public.security_source_allowlist.masked_source_ip),
      reason = excluded.reason,
      added_by = p_actor_id,
      added_at = v_now
    returning * into v_entry;
    v_changed := true;
  else
    update public.security_source_allowlist
    set active = false,
        removed_by = p_actor_id,
        removed_at = v_now,
        removal_reason = btrim(p_reason)
    where source_hash = p_source_hash and active
    returning * into v_entry;
    v_changed := found;
  end if;

  insert into public.security_events(event_type, severity, actor_id, subject_hash, route, details, occurred_at)
  values (
    case when p_action = 'add' then 'security.source.allowlisted' else 'security.source.allowlist_removed' end,
    'low', p_actor_id, p_source_hash, 'security-monitoring',
    jsonb_build_object('changed', v_changed, 'reason', btrim(p_reason)), v_now
  );
  insert into public.admin_audit_logs(actor_id, action, section, target_id, details)
  values (
    p_actor_id,
    case when p_action = 'add' then 'security.source.allowlisted' else 'security.source.allowlist_removed' end,
    'security', null,
    jsonb_build_object('sourceHash', p_source_hash, 'changed', v_changed, 'reason', btrim(p_reason))
  );
  return jsonb_build_object('action', p_action, 'changed', v_changed, 'entry', to_jsonb(v_entry));
end;
$$;

create or replace function public.get_security_ops_summary(
  p_start timestamptz,
  p_end timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_summary jsonb;
begin
  if p_start is null or p_end is null or p_end <= p_start or
     p_end > clock_timestamp() + interval '1 minute' or
     p_start < p_end - interval '366 days' then
    raise exception 'Invalid security summary time range';
  end if;

  select jsonb_build_object(
    'totalEvents', (
      select count(*) from public.security_monitoring_feed feed
      where feed.occurred_at >= p_start and feed.occurred_at < p_end
    ),
    'failedLogins', (
      select count(*) from public.security_events events
      where events.event_type = 'auth.login.failed'
        and events.occurred_at >= p_start and events.occurred_at < p_end
    ),
    'unauthorizedRequests', (
      select count(*) from public.security_events events
      where events.event_type = 'api.unauthorized'
        and events.status_code in (401, 403)
        and events.occurred_at >= p_start and events.occurred_at < p_end
    ),
    'suspiciousRequests', (
      select count(*) from public.security_events events
      where events.severity in ('high', 'critical')
        and events.occurred_at >= p_start and events.occurred_at < p_end
    ),
    'blockedRequests', (
      select count(*) from public.security_events events
      where events.status_code = 429
        and events.occurred_at >= p_start and events.occurred_at < p_end
    ),
    'uniqueSuspiciousIps', (
      select count(distinct events.subject_hash) from public.security_events events
      where events.event_type = 'api.unauthorized'
        and events.severity in ('high', 'critical')
        and events.subject_hash is not null
        and events.occurred_at >= p_start and events.occurred_at < p_end
    ),
    'currentlyBlockedIps', (
      select count(*) from public.security_blocked_sources sources
      where sources.active and (sources.expires_at is null or sources.expires_at > clock_timestamp())
    ),
    'highSeverityEvents', (
      select count(*) from public.security_events events
      where events.severity = 'high'
        and events.occurred_at >= p_start and events.occurred_at < p_end
    ),
    'criticalAlerts', (
      select count(*) from public.security_alerts alerts
      where alerts.severity = 'critical'
        and alerts.status not in ('resolved', 'false_positive')
        and alerts.first_seen_at >= p_start and alerts.first_seen_at < p_end
    ),
    'eventsLast24Hours', (
      select count(*) from public.security_monitoring_feed feed
      where feed.occurred_at >= clock_timestamp() - interval '24 hours'
    )
  ) into v_summary;
  return v_summary;
end;
$$;

create or replace function public.get_security_ip_intelligence(
  p_start timestamptz,
  p_end timestamptz,
  p_page integer default 1,
  p_page_size integer default 50
)
returns table(total_sources bigint, sources jsonb)
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_start is null or p_end is null or p_end <= p_start or
     p_end > clock_timestamp() + interval '1 minute' or
     p_start < p_end - interval '366 days' or
     p_page is null or p_page < 1 or p_page > 10000 or
     p_page_size is null or p_page_size < 1 or p_page_size > 100 then
    raise exception 'Invalid security IP intelligence query';
  end if;

  return query
  with grouped as (
    select
      events.subject_hash as source_hash,
      count(*)::bigint as observed_unauthorized_events,
      count(*) filter (where events.status_code in (401, 403))::bigint as unauthorized_requests,
      count(*) filter (where events.status_code = 429)::bigint as blocked_requests,
      min(events.occurred_at) as first_seen_at,
      max(events.occurred_at) as last_seen_at,
      max(case events.severity when 'critical' then 4 when 'high' then 3 when 'medium' then 2 else 1 end) as risk_order,
      array_agg(distinct events.route) filter (where events.route is not null) as endpoints,
      array_agg(distinct events.details ->> 'method') filter (where events.details ->> 'method' is not null) as methods,
      array_agg(distinct events.status_code) filter (where events.status_code is not null) as status_codes,
      (array_agg(events.details order by events.occurred_at desc, events.id desc))[1] as latest_details
    from public.security_events events
    where events.event_type = 'api.unauthorized'
      and events.subject_hash is not null
      and events.occurred_at >= p_start
      and events.occurred_at < p_end
    group by events.subject_hash
  ), joined as (
    select
      grouped.*,
      blocks.mode as block_mode,
      blocks.reason as block_reason,
      blocks.blocked_at,
      blocks.expires_at,
      allowlist.reason as allowlist_reason,
      allowlist.added_at as allowlisted_at
    from grouped
    left join lateral (
      select sources.mode, sources.reason, sources.blocked_at, sources.expires_at
      from public.security_blocked_sources sources
      where sources.source_hash = grouped.source_hash
        and sources.active
        and (sources.expires_at is null or sources.expires_at > clock_timestamp())
      order by sources.blocked_at desc
      limit 1
    ) blocks on true
    left join lateral (
      select entry.reason, entry.added_at
      from public.security_source_allowlist entry
      where entry.source_hash = grouped.source_hash and entry.active
      order by entry.added_at desc
      limit 1
    ) allowlist on true
  ), paged as (
    select *
    from joined
    order by last_seen_at desc, source_hash
    limit p_page_size
    offset (p_page - 1) * p_page_size
  )
  select
    (select count(*) from grouped),
    coalesce(
      jsonb_agg(jsonb_build_object(
        'sourceHash', paged.source_hash,
        'observedUnauthorizedEvents', paged.observed_unauthorized_events,
        'unauthorizedRequests', paged.unauthorized_requests,
        'blockedRequests', paged.blocked_requests,
        'firstSeenAt', paged.first_seen_at,
        'lastSeenAt', paged.last_seen_at,
        'riskLevel', case paged.risk_order when 4 then 'critical' when 3 then 'high' when 2 then 'medium' else 'low' end,
        'endpoints', coalesce(to_jsonb(paged.endpoints), '[]'::jsonb),
        'methods', coalesce(to_jsonb(paged.methods), '[]'::jsonb),
        'statusCodes', coalesce(to_jsonb(paged.status_codes), '[]'::jsonb),
        'maskedSourceIp', paged.latest_details ->> 'maskedSourceIp',
        'approximateLocation', paged.latest_details -> 'approximateLocation',
        'userAgent', paged.latest_details ->> 'userAgent',
        'networkProvider', paged.latest_details ->> 'networkProvider',
        'asn', paged.latest_details ->> 'asn',
        'block', case when paged.block_mode is null then null else jsonb_build_object(
          'mode', paged.block_mode,
          'reason', paged.block_reason,
          'blockedAt', paged.blocked_at,
          'expiresAt', paged.expires_at
        ) end,
        'allowlisted', paged.allowlist_reason is not null,
        'allowlistReason', paged.allowlist_reason,
        'allowlistedAt', paged.allowlisted_at
      ) order by paged.last_seen_at desc, paged.source_hash),
      '[]'::jsonb
    )
  from paged;
end;
$$;

create or replace function public.update_security_alert_status(
  p_alert_id uuid,
  p_status text,
  p_actor_id uuid
)
returns public.security_alerts
language plpgsql
security definer
set search_path = public
as $$
declare
  alert_row public.security_alerts%rowtype;
  next_row public.security_alerts%rowtype;
  event_name text;
begin
  if p_status not in ('investigating', 'monitoring', 'mitigated', 'resolved', 'false_positive') or
     p_actor_id is null then
    raise exception 'Invalid security incident status';
  end if;
  select * into alert_row
  from public.security_alerts
  where id = p_alert_id
  for update;
  if not found then
    return null;
  end if;
  if alert_row.status = p_status then
    return alert_row;
  end if;

  event_name := case p_status
    when 'investigating' then 'security.alert.acknowledged'
    when 'monitoring' then 'security.alert.monitoring'
    when 'mitigated' then 'security.alert.mitigated'
    when 'false_positive' then 'security.alert.false_positive'
    else 'security.alert.resolved'
  end;
  update public.security_alerts
  set status = p_status,
      acknowledged_by = coalesce(acknowledged_by, p_actor_id),
      acknowledged_at = coalesce(acknowledged_at, clock_timestamp()),
      resolved_by = case when p_status in ('mitigated', 'resolved', 'false_positive') then p_actor_id else null end,
      resolved_at = case when p_status in ('mitigated', 'resolved', 'false_positive') then clock_timestamp() else null end,
      updated_at = clock_timestamp()
  where id = p_alert_id
  returning * into next_row;

  insert into public.security_events(event_type, severity, actor_id, route, details)
  values (event_name, alert_row.severity, p_actor_id, 'security-monitoring',
    jsonb_build_object('alertId', p_alert_id, 'ruleId', alert_row.rule_id,
      'previousStatus', alert_row.status, 'status', p_status));
  insert into public.admin_audit_logs(actor_id, action, section, target_id, details)
  values (p_actor_id, event_name, 'security', null,
    jsonb_build_object('alertId', p_alert_id, 'ruleId', alert_row.rule_id,
      'previousStatus', alert_row.status, 'status', p_status));
  return next_row;
end;
$$;

do $migration$
declare
  v_definition text;
  v_updated_definition text;
  v_block_condition text :=
    'if not v_blocked and v_mode = ''enforce'' and v_source_300 >= v_critical_300 and';
  v_allowlist_condition text :=
    'if not v_blocked and v_mode = ''enforce'' and v_source_300 >= v_critical_300 and
     not exists (
       select 1 from public.security_source_allowlist allowlist
       where allowlist.source_hash = p_source_hash and allowlist.active
     ) and';
  v_old_duration text :=
    'v_block_duration := case
      when v_source_300 >= 200 then 60
      when v_source_300 >= 100 then 15
      else 5
    end;';
  v_new_duration text :=
    'v_block_duration := coalesce((v_settings ->> ''automaticBlockDurationMinutes'')::integer, 15);
    if v_block_duration not in (15, 60, 360, 1440, 10080) then
      raise exception ''Saved automatic block duration is invalid'';
    end if;';
begin
  v_definition := pg_get_functiondef(
    'public.consume_security_rate_limit(text,text,text,text,text,text,text,text,text,text,text,text,text,boolean,uuid)'::regprocedure
  );
  if position('public.security_source_allowlist allowlist' in v_definition) > 0 then
    return;
  end if;
  v_updated_definition := replace(v_definition, v_block_condition, v_allowlist_condition);
  v_updated_definition := replace(v_updated_definition, 'v_block_duration integer;', 'v_block_duration integer;
  v_notification_cooldown integer;');
  v_updated_definition := replace(
    v_updated_definition,
    'v_mode := case when v_settings ->> ''protectionMode'' = ''enforce'' then ''enforce'' else ''monitor'' end;',
    'v_mode := case when v_settings ->> ''protectionMode'' = ''enforce'' then ''enforce'' else ''monitor'' end;
  v_notification_cooldown := coalesce((v_settings ->> ''notificationCooldownSeconds'')::integer, 900);
  if v_notification_cooldown < 60 or v_notification_cooldown > 86400 then
    raise exception ''Saved notification cooldown is invalid'';
  end if;'
  );
  v_updated_definition := replace(v_updated_definition, v_old_duration, v_new_duration);
  v_updated_definition := replace(
    v_updated_definition,
    'public.claim_security_notification(''automatic-block:'' || p_source_hash, 900)',
    'public.claim_security_notification(''automatic-block:'' || p_source_hash, v_notification_cooldown)'
  );
  v_updated_definition := replace(
    v_updated_definition,
    'public.claim_security_notification(''critical-unauthorized:'' || p_source_hash || '':'' || p_endpoint_key, 900)',
    'public.claim_security_notification(''critical-unauthorized:'' || p_source_hash || '':'' || p_endpoint_key, v_notification_cooldown)'
  );
  if v_updated_definition = v_definition or
     position('public.security_source_allowlist allowlist' in v_updated_definition) = 0 or
     position('v_notification_cooldown integer' in v_updated_definition) = 0 or
     position('v_block_duration := coalesce' in v_updated_definition) = 0 or
     position('v_notification_cooldown)' in v_updated_definition) = 0 then
    raise exception 'Could not safely update the persistent rate-limit settings';
  end if;
  execute v_updated_definition;
end
$migration$;

revoke all on function public.manage_security_source_block_v2(text, text, text, integer, uuid, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.manage_security_source_block_v2(text, text, text, integer, uuid, text, text)
  to service_role;
revoke all on function public.manage_security_source_allowlist(text, text, text, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.manage_security_source_allowlist(text, text, text, uuid, text)
  to service_role;
revoke all on function public.get_security_ops_summary(timestamptz, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.get_security_ops_summary(timestamptz, timestamptz)
  to service_role;
revoke all on function public.get_security_ip_intelligence(timestamptz, timestamptz, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.get_security_ip_intelligence(timestamptz, timestamptz, integer, integer)
  to service_role;
revoke all on function public.update_security_alert_status(uuid, text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.update_security_alert_status(uuid, text, uuid)
  to service_role;

comment on table public.security_source_allowlist is
  'Owner-managed exact-source exception for automatic blocks only; it never grants authentication or authorization.';
