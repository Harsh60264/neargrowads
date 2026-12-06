-- Add informational telemetry without changing existing severity values.
alter table public.security_events
  drop constraint if exists security_events_severity_check;
alter table public.security_events
  add constraint security_events_severity_check
  check (severity in ('informational', 'low', 'medium', 'high', 'critical'));

alter table public.security_alerts
  drop constraint if exists security_alerts_severity_check;
alter table public.security_alerts
  add constraint security_alerts_severity_check
  check (severity in ('informational', 'low', 'medium', 'high', 'critical'));
