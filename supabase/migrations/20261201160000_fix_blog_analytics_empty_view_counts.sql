create or replace function public.get_blog_article_view_analytics(p_article_id text)
returns table (
  article_id text,
  total_views bigint,
  views_today bigint,
  views_last_7_days bigint,
  views_last_30_days bigint,
  tracking_started_at timestamptz,
  daily_views jsonb
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  with bounds as (
    select
      date_trunc('day', statement_timestamp() at time zone 'UTC') at time zone 'UTC' as today_start,
      (statement_timestamp() at time zone 'UTC')::date as utc_today
  ),
  article_events as (
    select event.viewed_at
    from public.blog_article_view_events event
    where event.article_id = p_article_id
  ),
  daily as (
    select
      (article_event.viewed_at at time zone 'UTC')::date as view_date,
      count(*) as views
    from article_events article_event
    cross join bounds
    where article_event.viewed_at >= bounds.today_start - interval '29 days'
    group by (article_event.viewed_at at time zone 'UTC')::date
  ),
  metrics as (
    select
      count(article_event.viewed_at) as total_views,
      count(*) filter (where article_event.viewed_at >= bounds.today_start) as views_today,
      count(*) filter (where article_event.viewed_at >= bounds.today_start - interval '6 days') as views_last_7_days,
      count(*) filter (where article_event.viewed_at >= bounds.today_start - interval '29 days') as views_last_30_days
    from bounds
    left join article_events article_event on true
  )
  select
    p_article_id,
    metrics.total_views,
    metrics.views_today,
    metrics.views_last_7_days,
    metrics.views_last_30_days,
    settings.tracking_started_at,
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'date', to_char(day.view_date, 'YYYY-MM-DD'),
          'views', coalesce(daily.views, 0)
        )
        order by day.view_date
      )
      from bounds
      cross join lateral generate_series(bounds.utc_today - 29, bounds.utc_today, interval '1 day') as series(day_start)
      cross join lateral (select series.day_start::date as view_date) day
      left join daily on daily.view_date = day.view_date
    ), '[]'::jsonb)
  from metrics
  cross join public.blog_analytics_settings settings
  where settings.singleton = true;
$$;

revoke all on function public.get_blog_article_view_analytics(text) from public, anon, authenticated;
grant execute on function public.get_blog_article_view_analytics(text) to service_role;
