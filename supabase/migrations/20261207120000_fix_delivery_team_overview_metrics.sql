create or replace function public.get_delivery_team_overview(
  p_admin_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  result jsonb;
  today_start timestamptz;
  today_end timestamptz;
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'view');

  today_start := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  today_end := today_start + interval '1 day';

  with partner_balances as (
    select p.id, public.delivery_team_available_coins(p.id) as coins
    from public.partner_profiles p
  ),
  today_events as (
    select activity.created_at
    from public.delivery_team_activity activity
    where activity.created_at >= today_start and activity.created_at < today_end
    union all
    select proof.submitted_at
    from public.partner_proofs proof
    where proof.submitted_at >= today_start and proof.submitted_at < today_end
    union all
    select campaign_request.created_at
    from public.partner_campaign_requests campaign_request
    where campaign_request.created_at >= today_start and campaign_request.created_at < today_end
      and not exists (
        select 1
        from public.delivery_team_activity activity
        where activity.activity_type = 'WildCard restock requested'
          and activity.details ->> 'requestId' = campaign_request.id::text
      )
    union all
    select report.created_at
    from public.partner_damage_reports report
    where report.created_at >= today_start and report.created_at < today_end
    union all
    select withdrawal_request.created_at
    from public.partner_withdrawal_requests withdrawal_request
    where withdrawal_request.created_at >= today_start and withdrawal_request.created_at < today_end
  )
  select jsonb_build_object(
    'totalPartners', (select count(*) from public.partner_profiles),
    'activePartners', (select count(*) from public.partner_profiles where status = 'active'),
    'totalAvailableCoins', coalesce((select sum(coins) from partner_balances), 0),
    'totalIssuedStock', coalesce((
      select sum(quantity) from public.partner_stock_movements
      where movement_type in ('issued', 'restocked') and quantity > 0
    ), 0),
    'pendingRequests',
      (select count(*) from public.partner_campaign_requests where status = 'pending') +
      (select count(*) from public.partner_damage_reports where status = 'pending') +
      (select count(*) from public.partner_withdrawal_requests where status = 'requested'),
    'pendingProofs', (select count(*) from public.partner_proofs where status = 'pending'),
    'todaysActivity', (select count(*) from today_events),
    'lowStockThreshold', coalesce((
      select low_stock_threshold from public.delivery_team_settings where id = true
    ), 5)
  ) into result;

  return result;
end;
$$;

revoke all on function public.get_delivery_team_overview(uuid) from public, anon, authenticated;
grant execute on function public.get_delivery_team_overview(uuid) to service_role;

notify pgrst, 'reload schema';
