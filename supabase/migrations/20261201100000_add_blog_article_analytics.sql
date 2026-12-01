create table if not exists public.blog_analytics_settings (
  singleton boolean primary key default true check (singleton),
  tracking_started_at timestamptz not null default statement_timestamp()
);

insert into public.blog_analytics_settings (singleton)
values (true)
on conflict (singleton) do nothing;

create table if not exists public.blog_article_view_events (
  event_id uuid primary key,
  article_id text not null check (article_id ~ '^[a-zA-Z0-9_-]{8,80}$'),
  viewed_at timestamptz not null default statement_timestamp()
);

create index if not exists blog_article_view_events_article_time
  on public.blog_article_view_events (article_id, viewed_at desc);

create table if not exists public.blog_view_rate_limits (
  source_hash text primary key check (source_hash ~ '^[0-9a-f]{64}$'),
  bucket_start timestamptz not null,
  request_count smallint not null check (request_count between 1 and 21)
);

create index if not exists blog_view_rate_limits_bucket
  on public.blog_view_rate_limits (bucket_start);

alter table public.blog_analytics_settings enable row level security;
alter table public.blog_article_view_events enable row level security;
alter table public.blog_view_rate_limits enable row level security;

revoke all on public.blog_analytics_settings, public.blog_article_view_events, public.blog_view_rate_limits
  from public, anon, authenticated, service_role;

create or replace function public.record_blog_article_view(
  p_article_id text,
  p_event_id uuid,
  p_source_hash text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  current_bucket timestamptz := date_trunc('minute', statement_timestamp());
  request_count integer;
begin
  if p_article_id is null or p_article_id !~ '^[a-zA-Z0-9_-]{8,80}$'
    or p_event_id is null
    or p_source_hash is null or p_source_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid blog view event';
  end if;

  delete from public.blog_view_rate_limits
  where bucket_start < current_bucket - interval '2 minutes';

  insert into public.blog_view_rate_limits (source_hash, bucket_start, request_count)
  values (p_source_hash, current_bucket, 1)
  on conflict (source_hash) do update
    set bucket_start = excluded.bucket_start,
        request_count = case
          when public.blog_view_rate_limits.bucket_start = excluded.bucket_start
            then least(21, public.blog_view_rate_limits.request_count + 1)
          else 1
        end
  returning blog_view_rate_limits.request_count into request_count;

  if request_count > 20 then
    return false;
  end if;

  insert into public.blog_article_view_events (event_id, article_id)
  values (p_event_id, p_article_id)
  on conflict (event_id) do nothing;

  return found;
end;
$$;

revoke all on function public.record_blog_article_view(text, uuid, text) from public, anon, authenticated;
grant execute on function public.record_blog_article_view(text, uuid, text) to service_role;

create or replace function public.get_blog_view_summary()
returns jsonb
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
  event_counts as (
    select
      event.article_id,
      count(*) as total_views,
      count(*) filter (where event.viewed_at >= bounds.today_start) as views_today,
      count(*) filter (where event.viewed_at >= bounds.today_start - interval '6 days') as views_last_7_days,
      count(*) filter (where event.viewed_at >= bounds.today_start - interval '29 days') as views_last_30_days
    from public.blog_article_view_events event
    cross join bounds
    group by event.article_id
  )
  select jsonb_build_object(
    'trackingStartedAt', settings.tracking_started_at,
    'articles', coalesce(
      jsonb_agg(jsonb_build_object(
        'articleId', event_counts.article_id,
        'totalViews', event_counts.total_views,
        'viewsToday', event_counts.views_today,
        'viewsLast7Days', event_counts.views_last_7_days,
        'viewsLast30Days', event_counts.views_last_30_days,
        'trackingStartedAt', settings.tracking_started_at
      ) order by event_counts.total_views desc, event_counts.article_id)
        filter (where event_counts.article_id is not null),
      '[]'::jsonb
    )
  )
  from public.blog_analytics_settings settings
  left join event_counts on true
  where settings.singleton = true
  group by settings.tracking_started_at;
$$;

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
      count(*) as total_views,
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

revoke all on function public.get_blog_view_summary() from public, anon, authenticated;
revoke all on function public.get_blog_article_view_analytics(text) from public, anon, authenticated;
grant execute on function public.get_blog_view_summary() to service_role;
grant execute on function public.get_blog_article_view_analytics(text) to service_role;

comment on table public.blog_article_view_events is
  'First-party, pseudonymous blog view events. Tracking begins at blog_analytics_settings.tracking_started_at; no GA4 history is imported.';
comment on table public.blog_view_rate_limits is
  'Short-lived HMAC source hashes used for atomic abuse control on public blog view events.';
