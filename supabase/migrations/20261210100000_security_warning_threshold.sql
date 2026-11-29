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

  if greatest(v_source_60, v_endpoint_60) >= v_warn_60 then
    v_severity := 'medium';
  end if;
  if greatest(v_source_300, v_endpoint_300) >= v_high_300 then
    v_severity := 'high';
  end if;
  if greatest(v_source_300, v_endpoint_300) >= v_critical_300 then
    v_severity := 'critical';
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
      case v_severity
        when 'critical' then 'Critical unauthorized request burst'
        when 'high' then 'High-risk unauthorized request burst'
        else 'Unauthorized request warning'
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
        when public.security_alerts.severity = 'high' or excluded.severity = 'high' then 'high'
        else 'medium'
      end,
      status = case when public.security_alerts.status = 'resolved' then 'new' else public.security_alerts.status end,
      title = case
        when public.security_alerts.severity = 'critical' or excluded.severity = 'critical'
          then 'Critical unauthorized request burst'
        when public.security_alerts.severity = 'high' or excluded.severity = 'high'
          then 'High-risk unauthorized request burst'
        else 'Unauthorized request warning'
      end,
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

revoke all on function public.consume_security_rate_limit(
  text, text, text, text, text, text, text, text, text, text, text, text, text, boolean, uuid
) from public, anon, authenticated;
grant execute on function public.consume_security_rate_limit(
  text, text, text, text, text, text, text, text, text, text, text, text, text, boolean, uuid
) to service_role;
