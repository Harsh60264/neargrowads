begin;

create or replace function public.expire_delivery_submission_ips()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  expired_revision_count integer;
  expired_proof_count integer;
begin
  update public.partner_proof_revisions
  set submission_ip = null
  where submission_ip is not null and submitted_at < now() - interval '90 days';
  get diagnostics expired_revision_count = row_count;

  update public.partner_proofs
  set submission_ip = null
  where submission_ip is not null and submitted_at < now() - interval '90 days';
  get diagnostics expired_proof_count = row_count;

  return expired_revision_count + expired_proof_count;
end;
$$;

revoke all on function public.expire_delivery_submission_ips()
  from public, anon, authenticated;
grant execute on function public.expire_delivery_submission_ips() to service_role;

notify pgrst, 'reload schema';

commit;
