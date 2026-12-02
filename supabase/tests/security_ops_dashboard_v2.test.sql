begin;

do $$
declare
  v_actor uuid;
  v_source_allowlisted text := repeat('a', 64);
  v_source_automatic text := repeat('b', 64);
  v_source_manual text := repeat('c', 64);
  v_source_monitor text := repeat('d', 64);
  v_source_duration text := repeat('e', 64);
  v_source_volume_only text := repeat('f', 64);
  v_event_id uuid := gen_random_uuid();
  v_alert_id uuid := gen_random_uuid();
  v_result jsonb;
  v_summary jsonb;
  v_total bigint;
  v_sources jsonb;
  v_outcome record;
  v_status public.security_alerts%rowtype;
  v_rejected boolean;
begin
  select id into v_actor
  from public.admin_users
  where status = 'active'
  order by created_at
  limit 1;
  if v_actor is null then
    raise exception 'An active isolated administrator is required for security RPC tests';
  end if;

  update public.security_detection_rules
  set settings = settings || jsonb_build_object(
    'protectionMode', 'monitor',
    'unauthorizedRequests60Seconds', 2,
    'unauthorizedRequests5MinutesHigh', 2,
    'unauthorizedRequests5MinutesCritical', 2,
    'automaticBlockDurationMinutes', 15,
    'notificationCooldownSeconds', 60
  )
  where id = 'default';

  perform public.consume_security_rate_limit(
    v_source_monitor, 'admin-leads', '/api/admin/leads', 'GET',
    '203.0.114.0/24', null, null, null, null, 'test-agent', 'desktop', 'Other', 'Other', true, gen_random_uuid()
  );
  perform public.consume_security_rate_limit(
    v_source_monitor, 'admin-users', '/api/admin/users', 'GET',
    '203.0.114.0/24', null, null, null, null, 'test-agent', 'desktop', 'Other', 'Other', true, gen_random_uuid()
  );
  select * into v_outcome from public.consume_security_rate_limit(
    v_source_monitor, 'admin-settings', '/api/admin/settings', 'GET',
    '203.0.114.0/24', null, null, null, null, 'test-agent', 'desktop', 'Other', 'Other', true, gen_random_uuid()
  );
  if v_outcome.protection_mode <> 'monitor' or v_outcome.blocked or exists (
    select 1 from public.security_blocked_sources
    where source_hash = v_source_monitor and active
  ) then
    raise exception 'Monitor-only mode created an automatic source block';
  end if;
  if v_outcome.severity <> 'critical' then
    raise exception 'Corroborated automated activity across distinct endpoints was not classified as critical';
  end if;

  perform public.consume_security_rate_limit(
    v_source_volume_only, 'admin-leads', '/api/admin/leads', 'GET',
    '203.0.115.0/24', null, null, null, null, 'browser-agent', 'desktop', 'Chrome', 'Windows', false, gen_random_uuid()
  );
  perform public.consume_security_rate_limit(
    v_source_volume_only, 'admin-users', '/api/admin/users', 'GET',
    '203.0.115.0/24', null, null, null, null, 'browser-agent', 'desktop', 'Chrome', 'Windows', false, gen_random_uuid()
  );
  select * into v_outcome from public.consume_security_rate_limit(
    v_source_volume_only, 'admin-settings', '/api/admin/settings', 'GET',
    '203.0.115.0/24', null, null, null, null, 'browser-agent', 'desktop', 'Chrome', 'Windows', false, gen_random_uuid()
  );
  if v_outcome.severity <> 'high' or exists (
    select 1 from public.security_events
    where subject_hash = v_source_volume_only
      and event_type = 'api.unauthorized'
      and severity = 'critical'
  ) then
    raise exception 'Request volume without automation corroboration was classified as critical';
  end if;

  update public.security_detection_rules
  set settings = settings || jsonb_build_object('protectionMode', 'enforce')
  where id = 'default';

  v_result := public.manage_security_source_block_v2(
    'block', v_source_manual, 'isolated manual block test', 360, v_actor, '203.0.113.0/24', 'ZZ'
  );
  if v_result ->> 'action' <> 'blocked' or
     (v_result #>> '{block,mode}') <> 'temporary' or
     (v_result #>> '{block,reason}') <> 'isolated manual block test' then
    raise exception 'Manual temporary block did not persist its reason and mode';
  end if;
  if (v_result #>> '{block,expires_at}')::timestamptz < clock_timestamp() + interval '5 hours 59 minutes' then
    raise exception 'Custom six-hour block duration was not applied';
  end if;
  perform public.manage_security_source_block_v2(
    'block', v_source_manual, 'isolated manual block test', 360, v_actor
  );
  if (select count(*) from public.security_blocked_sources
      where source_hash = v_source_manual and active) <> 1 then
    raise exception 'Duplicate block calls created more than one active source block';
  end if;

  v_result := public.manage_security_source_block_v2(
    'unblock', v_source_manual, 'isolated unblock test', null, v_actor
  );
  if v_result ->> 'changed' <> 'true' or not exists (
    select 1 from public.security_blocked_sources
    where source_hash = v_source_manual and not active and unblocked_reason = 'isolated unblock test'
  ) then
    raise exception 'Manual unblock did not preserve its reason';
  end if;

  v_result := public.manage_security_source_block_v2(
    'block', v_source_duration, 'isolated minimum duration test', 15, v_actor
  );
  if (v_result #>> '{block,expires_at}')::timestamptz < clock_timestamp() + interval '14 minutes' or
     (v_result #>> '{block,expires_at}')::timestamptz > clock_timestamp() + interval '16 minutes' then
    raise exception 'Minimum 15-minute block duration was not applied';
  end if;
  perform public.manage_security_source_block_v2(
    'unblock', v_source_duration, 'remove minimum duration test block', null, v_actor
  );
  v_result := public.manage_security_source_block_v2(
    'block', v_source_duration, 'isolated maximum duration test', 10080, v_actor
  );
  if (v_result #>> '{block,expires_at}')::timestamptz < clock_timestamp() + interval '6 days 23 hours' then
    raise exception 'Maximum seven-day block duration was not applied';
  end if;
  perform public.manage_security_source_block_v2(
    'unblock', v_source_duration, 'remove maximum duration test block', null, v_actor
  );

  v_rejected := false;
  begin
    perform public.manage_security_source_block_v2(
      'block', v_source_manual, 'too short', 14, v_actor
    );
  exception when others then
    v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Temporary block duration below 15 minutes was accepted';
  end if;

  v_result := public.manage_security_source_allowlist(
    'add', v_source_allowlisted, 'isolated allowlist test', v_actor, '198.51.100.0/24'
  );
  if v_result ->> 'changed' <> 'true' then
    raise exception 'The source was not added to the allowlist';
  end if;

  perform public.consume_security_rate_limit(
    v_source_allowlisted, 'admin-leads', '/api/admin/leads', 'GET',
    '198.51.100.0/24', null, null, null, null, 'test-agent', 'desktop', 'Other', 'Other', true, gen_random_uuid()
  );
  perform public.consume_security_rate_limit(
    v_source_allowlisted, 'admin-users', '/api/admin/users', 'GET',
    '198.51.100.0/24', null, null, null, null, 'test-agent', 'desktop', 'Other', 'Other', true, gen_random_uuid()
  );
  select * into v_outcome from public.consume_security_rate_limit(
    v_source_allowlisted, 'admin-settings', '/api/admin/settings', 'GET',
    '198.51.100.0/24', null, null, null, null, 'test-agent', 'desktop', 'Other', 'Other', true, gen_random_uuid()
  );
  if v_outcome.blocked or v_outcome.allowed then
    raise exception 'Allowlisting should suppress automatic blocks but must not bypass rate limits';
  end if;
  if exists (
    select 1 from public.security_blocked_sources
    where source_hash = v_source_allowlisted and active
  ) then
    raise exception 'An allowlisted source received an automatic block';
  end if;

  perform public.consume_security_rate_limit(
    v_source_automatic, 'admin-leads', '/api/admin/leads', 'GET',
    '192.0.2.0/24', null, null, null, null, 'test-agent', 'desktop', 'Other', 'Other', true, gen_random_uuid()
  );
  perform public.consume_security_rate_limit(
    v_source_automatic, 'admin-users', '/api/admin/users', 'GET',
    '192.0.2.0/24', null, null, null, null, 'test-agent', 'desktop', 'Other', 'Other', true, gen_random_uuid()
  );
  select * into v_outcome from public.consume_security_rate_limit(
    v_source_automatic, 'admin-settings', '/api/admin/settings', 'GET',
    '192.0.2.0/24', null, null, null, null, 'test-agent', 'desktop', 'Other', 'Other', true, gen_random_uuid()
  );
  if not v_outcome.blocked or not exists (
    select 1 from public.security_blocked_sources
    where source_hash = v_source_automatic and active and mode = 'temporary'
  ) then
    raise exception 'Corroborated automatic blocking did not enforce its temporary source block';
  end if;

  insert into public.security_events(id, event_type, severity, actor_id, subject_hash, route, status_code, details)
  values (
    v_event_id, 'api.unauthorized', 'high', null, v_source_allowlisted, 'admin-leads', 401,
    jsonb_build_object('route', '/api/admin/leads', 'method', 'GET', 'maskedSourceIp', '198.51.100.0/24')
  );
  v_summary := public.get_security_ops_summary(clock_timestamp() - interval '1 minute', clock_timestamp() + interval '1 minute');
  if (v_summary ->> 'unauthorizedRequests')::integer < 1 or
     (v_summary ->> 'uniqueSuspiciousIps')::integer < 1 then
    raise exception 'Security summary omitted the isolated unauthorized event';
  end if;

  select total_sources, sources into v_total, v_sources
  from public.get_security_ip_intelligence(clock_timestamp() - interval '1 minute', clock_timestamp() + interval '1 minute', 1, 50);
  if v_total < 1 or not exists (
    select 1
    from jsonb_array_elements(v_sources) source
    where source ->> 'sourceHash' = v_source_allowlisted
      and (source ->> 'unauthorizedRequests')::integer >= 1
  ) then
    raise exception 'IP intelligence omitted the isolated source details';
  end if;

  insert into public.security_alerts(
    id, rule_id, fingerprint, severity, status, title, summary, event_ids, first_seen_at, last_seen_at
  ) values (
    v_alert_id, 'isolated_test', v_source_allowlisted, 'high', 'new', 'Isolated test alert',
    'Synthetic validation only; this is not a real incident.', array[v_event_id], clock_timestamp(), clock_timestamp()
  );
  v_status := public.update_security_alert_status(v_alert_id, 'false_positive', v_actor);
  if v_status.status <> 'false_positive' or v_status.resolved_by <> v_actor then
    raise exception 'False-positive incident state was not audited and persisted';
  end if;

  v_result := public.manage_security_source_allowlist(
    'remove', v_source_allowlisted, 'isolated allowlist removal test', v_actor
  );
  if v_result ->> 'changed' <> 'true' or exists (
    select 1 from public.security_source_allowlist
    where source_hash = v_source_allowlisted and active
  ) then
    raise exception 'The source was not removed from the allowlist';
  end if;

  if has_table_privilege('authenticated', 'public.security_source_allowlist', 'SELECT') or
     has_function_privilege(
       'authenticated',
       'public.manage_security_source_allowlist(text,text,text,uuid,text)',
       'EXECUTE'
     ) or
     not has_function_privilege(
       'service_role',
       'public.manage_security_source_allowlist(text,text,text,uuid,text)',
       'EXECUTE'
     ) then
    raise exception 'Security allowlist RLS or RPC grants are not service-role-only';
  end if;
end
$$;

rollback;
