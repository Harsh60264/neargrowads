begin;

do $$
declare
  v_event_id uuid := gen_random_uuid();
  v_alert_id uuid := gen_random_uuid();
begin
  insert into public.security_events(id, event_type, severity)
  values (v_event_id, 'security.severity.informational_test', 'informational');

  insert into public.security_alerts(
    id, rule_id, fingerprint, severity, title, summary, first_seen_at, last_seen_at
  ) values (
    v_alert_id, 'security.severity.informational_test', v_event_id::text, 'informational',
    'Informational severity test', 'Transaction-scoped schema validation.', now(), now()
  );

  if not exists (
    select 1 from public.security_events
    where id = v_event_id and severity = 'informational'
  ) or not exists (
    select 1 from public.security_alerts
    where id = v_alert_id and severity = 'informational'
  ) then
    raise exception 'Informational security severity was not stored';
  end if;
end
$$;

rollback;
