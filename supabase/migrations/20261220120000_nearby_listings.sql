begin;

create table public.nearby_listings (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('offer', 'job', 'event', 'service')),
  title text not null check (length(btrim(title)) between 1 and 200),
  description text not null check (length(btrim(description)) between 1 and 6000),
  category text not null check (length(btrim(category)) between 1 and 120),
  area text not null check (length(btrim(area)) between 1 and 120),
  image_url text check (image_url is null or image_url ~ '^https://'),
  starts_at timestamptz,
  expires_at timestamptz,
  contact_label text not null default '' check (length(contact_label) <= 100),
  contact_url text check (
    contact_url is null or contact_url ~ '^(https?://|mailto:|tel:)'
  ),
  publication_state text not null default 'draft'
    check (publication_state in ('draft', 'published', 'archived')),
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  published_by uuid references auth.users(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at is null or starts_at is null or expires_at > starts_at)
);

create index nearby_listings_public_lookup_idx
  on public.nearby_listings (kind, area, starts_at, created_at desc)
  where publication_state = 'published';

alter table public.nearby_listings enable row level security;

create policy nearby_listings_public_published_read
  on public.nearby_listings
  for select
  to anon, authenticated
  using (
    publication_state = 'published'
    and (expires_at is null or expires_at > now())
  );

grant select on public.nearby_listings to anon, authenticated;
grant all on public.nearby_listings to service_role;

commit;
