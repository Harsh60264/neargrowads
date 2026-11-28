alter table public.partner_proofs
  drop constraint if exists partner_proofs_status_check,
  add constraint partner_proofs_status_check
    check (status in ('pending', 'approved', 'needs_correction', 'rejected', 'correction_requested'));

create table public.partner_proof_revisions (
  id uuid primary key default gen_random_uuid(),
  proof_id uuid not null references public.partner_proofs(id) on delete restrict,
  partner_profile_id uuid not null references public.partner_profiles(id) on delete cascade,
  revision_number integer not null check (revision_number > 0),
  photo_path text not null check (photo_path <> '' and photo_path = btrim(photo_path)),
  note text not null default '' check (char_length(note) <= 200),
  latitude double precision,
  longitude double precision,
  business_name text not null default '' check (char_length(business_name) <= 120),
  business_category text not null default '' check (char_length(business_category) <= 80),
  delivery_address text not null check (
    delivery_address = btrim(delivery_address) and char_length(delivery_address) <= 500 and
    (char_length(delivery_address) >= 3 or (revision_number = 1 and operation_type = 'initial'))
  ),
  address_detail text not null default '' check (char_length(address_detail) <= 240),
  location_address_source text not null default 'manual_no_gps'
    check (location_address_source in ('campaign_legacy', 'gps_reverse_geocoded', 'gps_manual', 'manual_no_gps')),
  location_accuracy_meters double precision,
  location_captured_at timestamptz,
  submitted_at timestamptz not null default now(),
  submitted_by uuid not null,
  operation_type text not null default 'initial'
    check (operation_type in ('initial', 'resubmission')),
  submission_key uuid,
  submission_fingerprint text check (
    submission_fingerprint is null or submission_fingerprint ~ '^[0-9a-f]{64}$'
  ),
  unique (proof_id, revision_number),
  check ((latitude is null and longitude is null) or
    (latitude between -90 and 90 and longitude between -180 and 180)),
  check ((latitude is null and location_accuracy_meters is null and location_captured_at is null) or
    (latitude is not null and location_accuracy_meters between 0 and 50000 and
      location_captured_at is not null) or
    (revision_number = 1 and operation_type = 'initial' and latitude is not null and
      location_accuracy_meters is null and location_captured_at is null and
      location_address_source = 'campaign_legacy')),
  check ((submission_key is null) = (submission_fingerprint is null))
);

alter table public.partner_proofs
  add column submission_key uuid,
  add column submission_fingerprint text check (
    submission_fingerprint is null or submission_fingerprint ~ '^[0-9a-f]{64}$'
  ),
  add constraint partner_proofs_submission_fingerprint_pair_check
    check ((submission_key is null) = (submission_fingerprint is null));

create unique index partner_proofs_submission_key_unique
  on public.partner_proofs (partner_profile_id, submission_key)
  where submission_key is not null;

create unique index partner_proof_revisions_submission_key_unique
  on public.partner_proof_revisions (partner_profile_id, submission_key)
  where submission_key is not null;
create index partner_proof_revisions_history
  on public.partner_proof_revisions (proof_id, revision_number desc);

alter table public.partner_proofs
  add column current_revision_id uuid;

insert into public.partner_proof_revisions (
  proof_id, partner_profile_id, revision_number, photo_path, note, latitude, longitude,
  business_name, business_category, delivery_address, address_detail,
  location_address_source, location_accuracy_meters, location_captured_at,
  submitted_at, submitted_by
)
select
  proof.id, proof.partner_profile_id, 1, proof.photo_path, proof.note, proof.latitude,
  proof.longitude, proof.business_name, proof.business_category, btrim(coalesce(proof.delivery_address, '')),
  proof.address_detail, proof.location_address_source, proof.location_accuracy_meters,
  proof.location_captured_at, proof.submitted_at, proof.partner_profile_id
from public.partner_proofs proof;

update public.partner_proofs proof
set current_revision_id = revision.id
from public.partner_proof_revisions revision
where revision.proof_id = proof.id and revision.revision_number = 1;

alter table public.partner_proofs
  add constraint partner_proofs_current_revision_fk
    foreign key (current_revision_id) references public.partner_proof_revisions(id) on delete set null;

create or replace function public.capture_initial_partner_proof_revision()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  revision_id uuid;
begin
  insert into public.partner_proof_revisions (
    proof_id, partner_profile_id, revision_number, photo_path, note, latitude, longitude,
    business_name, business_category, delivery_address, address_detail,
    location_address_source, location_accuracy_meters, location_captured_at,
    submitted_at, submitted_by, operation_type, submission_key, submission_fingerprint
  ) values (
    new.id, new.partner_profile_id, 1, new.photo_path, new.note, new.latitude, new.longitude,
    new.business_name, new.business_category, new.delivery_address, new.address_detail,
    new.location_address_source, new.location_accuracy_meters, new.location_captured_at,
    new.submitted_at, new.partner_profile_id, 'initial', new.submission_key,
    new.submission_fingerprint
  ) returning id into revision_id;

  update public.partner_proofs set current_revision_id = revision_id where id = new.id;
  insert into public.partner_proof_events (
    proof_id, partner_profile_id, revision_id, event_type, actor_id, created_at
  ) values (
    new.id, new.partner_profile_id, revision_id, 'submitted', new.partner_profile_id, new.submitted_at
  );
  return new;
end;
$$;

create trigger partner_proofs_capture_initial_revision
  after insert on public.partner_proofs
  for each row execute function public.capture_initial_partner_proof_revision();

create table public.partner_proof_events (
  id uuid primary key default gen_random_uuid(),
  proof_id uuid not null references public.partner_proofs(id) on delete restrict,
  partner_profile_id uuid not null,
  revision_id uuid references public.partner_proof_revisions(id) on delete set null,
  event_type text not null check (event_type in (
    'submitted', 'approved', 'needs_correction', 'rejected', 'correction_requested',
    'correction_request_denied', 'reopened_for_correction', 'resubmitted'
  )),
  actor_id uuid,
  reason text not null default '',
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now()
);

create index partner_proof_events_history
  on public.partner_proof_events (partner_profile_id, proof_id, created_at, id);

insert into public.partner_proof_events (
  proof_id, partner_profile_id, revision_id, event_type, actor_id, reason, created_at
)
select proof.id, proof.partner_profile_id, proof.current_revision_id,
  'submitted', proof.partner_profile_id, '', proof.submitted_at
from public.partner_proofs proof;

insert into public.partner_proof_events (
  proof_id, partner_profile_id, revision_id, event_type, actor_id, reason, created_at
)
select proof.id, proof.partner_profile_id, proof.current_revision_id, proof.status, proof.reviewed_by,
  proof.review_note, proof.reviewed_at
from public.partner_proofs proof
where proof.reviewed_at is not null
  and proof.status in ('approved', 'needs_correction', 'rejected');

alter table public.partner_coin_ledger
  add column proof_revision_id uuid references public.partner_proof_revisions(id) on delete restrict,
  add column related_proof_id uuid references public.partner_proofs(id) on delete restrict,
  add column compensates_ledger_entry_id uuid references public.partner_coin_ledger(id) on delete restrict;

update public.partner_coin_ledger ledger
set proof_revision_id = proof.current_revision_id
from public.partner_proofs proof
where ledger.proof_id = proof.id and ledger.entry_type = 'earning';

drop index if exists public.partner_coin_ledger_proof_unique;
create unique index partner_coin_ledger_proof_revision_unique
  on public.partner_coin_ledger (proof_revision_id)
  where entry_type = 'earning' and proof_revision_id is not null;
create unique index partner_coin_ledger_proof_legacy_unique
  on public.partner_coin_ledger (proof_id)
  where entry_type = 'earning' and proof_revision_id is null and proof_id is not null;
create unique index partner_coin_ledger_compensation_unique
  on public.partner_coin_ledger (compensates_ledger_entry_id)
  where compensates_ledger_entry_id is not null;

alter table public.partner_coin_ledger
  drop constraint if exists partner_coin_ledger_entry_integrity_check,
  add constraint partner_coin_ledger_entry_integrity_check
    check (
      (entry_type = 'earning' and amount > 0 and proof_id is not null and
        withdrawal_request_id is null and related_proof_id is null and
        compensates_ledger_entry_id is null) or
      (entry_type = 'withdrawal' and amount < 0 and proof_id is null and
        withdrawal_request_id is not null and proof_revision_id is null and
        related_proof_id is null and compensates_ledger_entry_id is null) or
      (entry_type = 'adjustment' and amount <> 0 and proof_id is null and
        withdrawal_request_id is null and administrator_id is not null and
        admin_previous_balance is not null and admin_resulting_balance is not null and
        proof_revision_id is null and
        ((related_proof_id is null and compensates_ledger_entry_id is null) or
          (related_proof_id is not null and compensates_ledger_entry_id is not null and amount < 0)))
    );

alter table public.partner_proof_revisions enable row level security;
revoke all on public.partner_proof_revisions from public, anon, authenticated, service_role;
grant select, insert on public.partner_proof_revisions to service_role;

alter table public.partner_proof_events enable row level security;
revoke all on public.partner_proof_events from public, anon, authenticated, service_role;
grant select, insert on public.partner_proof_events to service_role;

create or replace function public.delivery_team_reserved_proof_count(p_partner_profile_id uuid)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select count(*)::bigint
  from public.partner_proofs proof
  where proof.partner_profile_id = p_partner_profile_id
    and proof.status = 'pending'
    and exists (
      select 1 from public.partner_proof_revisions revision
      where revision.id = proof.current_revision_id and revision.revision_number = 1
    )
    and not exists (
      select 1 from public.partner_stock_movements movement
      where movement.proof_id = proof.id and movement.movement_type = 'distributed'
    );
$$;

revoke all on function public.delivery_team_reserved_proof_count(uuid)
  from public, anon, authenticated;
grant execute on function public.delivery_team_reserved_proof_count(uuid) to service_role;

create or replace function public.get_partner_inventory_summary(p_partner_profile_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  with movement_totals as (
    select
      coalesce(sum(quantity), 0)::bigint as on_hand,
      coalesce(sum(quantity) filter (
        where movement_type in ('issued', 'restocked', 'adjusted') and quantity > 0
      ), 0)::bigint as total_received,
      coalesce(sum(quantity) filter (where movement_type = 'issued' and quantity > 0), 0)::bigint as issued,
      coalesce(sum(quantity) filter (where movement_type = 'restocked' and quantity > 0), 0)::bigint as restocked,
      coalesce(sum(-quantity) filter (where movement_type = 'distributed' and quantity < 0), 0)::bigint as delivered,
      coalesce(sum(-quantity) filter (
        where (movement_type = 'damaged' or
          (movement_type = 'adjusted' and notes like 'Damage/loss:%')) and quantity < 0
      ), 0)::bigint as damaged,
      coalesce(sum(-quantity) filter (where movement_type = 'returned' and quantity < 0), 0)::bigint as returned
    from public.partner_stock_movements
    where partner_profile_id = p_partner_profile_id
  ),
  reservations as (
    select public.delivery_team_reserved_proof_count(p_partner_profile_id) as reserved
  )
  select jsonb_build_object(
    'totalReceived', movement_totals.total_received,
    'available', greatest(0::bigint, movement_totals.on_hand - reservations.reserved),
    'delivered', movement_totals.delivered,
    'reserved', reservations.reserved,
    'damaged', movement_totals.damaged,
    'returned', movement_totals.returned,
    'issued', movement_totals.issued,
    'restocked', movement_totals.restocked,
    'progressPercent', case
      when movement_totals.total_received > 0 then
        least(100, floor(movement_totals.delivered * 100.0 / movement_totals.total_received)::integer)
      else 0
    end
  )
  from movement_totals cross join reservations;
$$;

create or replace function public.enforce_partner_stock_movement()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  current_balance bigint;
  reserved_count bigint;
  assignment_partner_id uuid;
begin
  perform 1 from public.partner_profiles where id = new.partner_profile_id for update;
  if not found then raise exception 'Delivery partner not found'; end if;

  if new.assignment_id is not null then
    select partner_profile_id into assignment_partner_id
    from public.partner_campaign_assignments where id = new.assignment_id;
    if assignment_partner_id is distinct from new.partner_profile_id then
      raise exception 'Campaign assignment does not belong to this partner'; end if;
  end if;

  if new.movement_type in ('issued', 'restocked') and new.quantity not between 1 and 100 then
    raise exception 'An issue or restock transaction must contain between 1 and 100 WildCards';
  end if;
  if new.movement_type = 'distributed' and
    (new.quantity <> -1 or new.proof_id is null or not exists (
      select 1 from public.partner_proofs proof
      where proof.id = new.proof_id and proof.partner_profile_id = new.partner_profile_id
        and proof.assignment_id is not distinct from new.assignment_id
        and proof.status = 'pending'
    ) or exists (
      select 1 from public.partner_stock_movements movement where movement.proof_id = new.proof_id
    )) then
    raise exception 'A delivery movement must consume one pending proof exactly once';
  end if;
  if new.movement_type = 'damaged' and new.quantity >= 0 then
    raise exception 'A damage movement must remove physical stock';
  end if;

  select coalesce(sum(quantity), 0) into current_balance
  from public.partner_stock_movements where partner_profile_id = new.partner_profile_id;
  reserved_count := public.delivery_team_reserved_proof_count(new.partner_profile_id);
  if new.quantity < 0 and (
    (new.movement_type = 'distributed' and current_balance < reserved_count) or
    (new.movement_type <> 'distributed' and current_balance + new.quantity < reserved_count)
  ) then
    raise exception 'This movement would consume stock reserved for pending proofs';
  end if;
  return new;
end;
$$;

create or replace function public.admin_manage_partner_stock(
  p_admin_id uuid,
  p_partner_profile_id uuid,
  p_assignment_id uuid,
  p_movement_type text,
  p_quantity integer,
  p_notes text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  partner public.partner_profiles%rowtype;
  assignment public.partner_campaign_assignments%rowtype;
  prior_movement public.partner_stock_movements%rowtype;
  previous_balance bigint;
  resulting_balance bigint;
  reserved_count bigint;
  movement_id uuid;
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'edit');
  if p_movement_type not in ('issued', 'restocked', 'returned', 'adjusted', 'damaged') or
    p_quantity = 0 or abs(p_quantity::bigint) > 1000000 or p_idempotency_key is null or
    char_length(btrim(coalesce(p_notes, ''))) not between 3 and 500 or
    (p_movement_type in ('issued', 'restocked') and p_quantity < 1) or
    (p_movement_type in ('returned', 'damaged') and p_quantity > -1) then
    raise exception 'A valid stock movement, quantity, reason and idempotency key are required';
  end if;
  if p_movement_type in ('issued', 'restocked') and p_quantity > 100 then
    raise exception 'An issue or restock transaction cannot exceed 100 WildCards';
  end if;

  select * into partner from public.partner_profiles where id = p_partner_profile_id for update;
  if not found then raise exception 'Delivery partner not found'; end if;
  if p_assignment_id is not null then
    select * into assignment from public.partner_campaign_assignments
    where id = p_assignment_id and partner_profile_id = p_partner_profile_id for update;
    if not found then raise exception 'Campaign assignment does not belong to this partner'; end if;
  end if;

  select * into prior_movement from public.partner_stock_movements where idempotency_key = p_idempotency_key;
  if found then
    if prior_movement.partner_profile_id <> p_partner_profile_id or
      prior_movement.assignment_id is distinct from p_assignment_id or
      prior_movement.movement_type <> p_movement_type or
      prior_movement.quantity <> p_quantity or prior_movement.notes <> btrim(p_notes) or
      prior_movement.administrator_id is distinct from p_admin_id then
      raise exception 'Idempotency key was already used for a different stock movement';
    end if;
    return jsonb_build_object(
      'movementId', prior_movement.id,
      'previousBalance', prior_movement.previous_balance,
      'resultingBalance', prior_movement.resulting_balance,
      'replayed', true
    );
  end if;

  select coalesce(sum(quantity), 0) into previous_balance
  from public.partner_stock_movements where partner_profile_id = p_partner_profile_id;
  reserved_count := public.delivery_team_reserved_proof_count(p_partner_profile_id);
  resulting_balance := previous_balance + p_quantity;
  if resulting_balance < reserved_count then
    raise exception 'This movement would make unreserved partner stock negative';
  end if;

  insert into public.partner_stock_movements (
    assignment_id, partner_profile_id, movement_type, quantity, notes,
    created_by, administrator_id, previous_balance, resulting_balance, idempotency_key
  ) values (
    p_assignment_id, p_partner_profile_id, p_movement_type, p_quantity, btrim(p_notes),
    p_admin_id, p_admin_id, previous_balance, resulting_balance, p_idempotency_key
  ) returning id into movement_id;

  insert into public.delivery_team_activity (
    activity_type, actor_id, partner_profile_id, partner_name, campaign_id, details, status
  ) values (
    case p_movement_type
      when 'issued' then 'WildCard stock issued'
      when 'restocked' then 'WildCard stock restocked'
      when 'returned' then 'WildCard stock returned'
      when 'damaged' then 'WildCard stock marked damaged or lost'
      else 'WildCard stock adjusted'
    end,
    p_admin_id, partner.id, partner.full_name, assignment.campaign_id,
    jsonb_build_object(
      'quantity', p_quantity, 'previousBalance', previous_balance,
      'resultingBalance', resulting_balance, 'reason', btrim(p_notes),
      'movementId', movement_id
    ),
    'recorded'
  );
  return jsonb_build_object(
    'movementId', movement_id,
    'previousBalance', previous_balance,
    'resultingBalance', resulting_balance,
    'replayed', false
  );
end;
$$;

create or replace function public.submit_independent_partner_proof(
  p_partner_profile_id uuid,
  p_photo_path text,
  p_business_name text,
  p_business_category text,
  p_delivery_address text,
  p_address_detail text,
  p_note text,
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy_meters double precision,
  p_captured_at timestamptz,
  p_address_source text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  proof_id uuid;
  current_balance bigint;
  reserved_count bigint;
begin
  perform 1 from public.partner_profiles
  where id = p_partner_profile_id and status = 'active' for update;
  if not found then raise exception 'Active partner profile not found'; end if;

  if p_photo_path is null or p_photo_path not like p_partner_profile_id::text || '/%' then
    raise exception 'The proof photo is not owned by this partner';
  end if;
  if char_length(coalesce(p_business_name, '')) > 120 or
    (p_business_name is not null and p_business_name <> btrim(p_business_name)) then
    raise exception 'The business name is invalid';
  end if;
  if char_length(coalesce(p_business_category, '')) > 80 or
    (p_business_category is not null and p_business_category <> btrim(p_business_category)) then
    raise exception 'The business category is invalid';
  end if;
  if p_delivery_address is null or p_delivery_address <> btrim(p_delivery_address) or
    char_length(p_delivery_address) not between 3 and 500 or
    char_length(coalesce(p_address_detail, '')) > 240 or
    (p_address_detail is not null and p_address_detail <> btrim(p_address_detail)) then
    raise exception 'Enter a valid delivery address';
  end if;
  if char_length(coalesce(p_note, '')) > 200 then raise exception 'The proof note is too long'; end if;
  if (p_latitude is null) <> (p_longitude is null) or
    (p_latitude is not null and
      (p_latitude not between -90 and 90 or p_longitude not between -180 and 180)) then
    raise exception 'The captured location is invalid';
  end if;
  if p_latitude is null then
    if p_accuracy_meters is not null or p_captured_at is not null or
      p_address_source is distinct from 'manual_no_gps' then
      raise exception 'Manual address submissions cannot include fabricated GPS evidence';
    end if;
  elsif p_accuracy_meters is null or p_accuracy_meters <= 0 or p_accuracy_meters > 50000 or
    p_captured_at is null or p_captured_at < now() - interval '30 minutes' or
    p_captured_at > now() + interval '1 minute' or
    p_address_source is null or p_address_source not in ('gps_reverse_geocoded', 'gps_manual') then
    raise exception 'The GPS evidence is invalid or too old';
  end if;

  select coalesce(sum(quantity), 0) into current_balance
  from public.partner_stock_movements where partner_profile_id = p_partner_profile_id;
  reserved_count := public.delivery_team_reserved_proof_count(p_partner_profile_id);
  if current_balance - reserved_count < 1 then
    raise exception 'No unreserved WildCard stock is available';
  end if;

  insert into public.partner_proofs (
    assignment_id, campaign_id, site_id, partner_profile_id, photo_path, note,
    latitude, longitude, coins, business_name, business_category, delivery_address,
    address_detail, location_accuracy_meters, location_captured_at, location_address_source
  ) values (
    null, null, null, p_partner_profile_id, p_photo_path, coalesce(p_note, ''),
    p_latitude, p_longitude, 1000, coalesce(p_business_name, ''), coalesce(p_business_category, ''),
    p_delivery_address, coalesce(p_address_detail, ''), p_accuracy_meters, p_captured_at,
    p_address_source
  ) returning id into proof_id;

  insert into public.partner_coin_ledger (
    partner_profile_id, campaign_id, proof_id, entry_type, amount, status, reference, notes
  ) values (
    p_partner_profile_id, null, proof_id, 'earning', 1000, 'pending',
    coalesce(nullif(p_business_name, ''), 'Independent delivery'),
    'Independent WildCard delivery proof submitted; one card reserved pending review'
  );
  return proof_id;
end;
$$;

create function public.submit_independent_partner_proof(
  p_partner_profile_id uuid,
  p_photo_path text,
  p_business_name text,
  p_business_category text,
  p_delivery_address text,
  p_address_detail text,
  p_note text,
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy_meters double precision,
  p_captured_at timestamptz,
  p_address_source text,
  p_submission_key uuid,
  p_submission_fingerprint text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  proof_id uuid;
  revision_id uuid;
  current_balance bigint;
  reserved_count bigint;
  existing_proof public.partner_proofs%rowtype;
begin
  perform 1 from public.partner_profiles
  where id = p_partner_profile_id and status = 'active' for update;
  if not found then raise exception 'Active partner profile not found'; end if;

  if p_submission_key is null or p_submission_fingerprint is null or
    p_submission_fingerprint !~ '^[0-9a-f]{64}$' then
    raise exception 'A valid proof submission idempotency key is required';
  end if;

  select * into existing_proof from public.partner_proofs
  where partner_profile_id = p_partner_profile_id and submission_key = p_submission_key;
  if found then
    if existing_proof.submission_fingerprint <> p_submission_fingerprint then
      raise exception 'Proof submission idempotency key was reused with different evidence';
    end if;
    return jsonb_build_object(
      'proofId', existing_proof.id,
      'revisionId', existing_proof.current_revision_id,
      'replayed', true
    );
  end if;
  if exists (
    select 1 from public.partner_proof_revisions
    where partner_profile_id = p_partner_profile_id and submission_key = p_submission_key
  ) then
    raise exception 'Proof submission idempotency key was already used for a correction';
  end if;

  if p_photo_path is null or p_photo_path not like p_partner_profile_id::text || '/%' then
    raise exception 'The proof photo is not owned by this partner';
  end if;
  if char_length(coalesce(p_business_name, '')) > 120 or
    (p_business_name is not null and p_business_name <> btrim(p_business_name)) then
    raise exception 'The optional business name is invalid';
  end if;
  if char_length(coalesce(p_business_category, '')) > 80 or
    (p_business_category is not null and p_business_category <> btrim(p_business_category)) then
    raise exception 'The optional business category is invalid';
  end if;
  if p_delivery_address is null or p_delivery_address <> btrim(p_delivery_address) or
    char_length(p_delivery_address) not between 3 and 500 or
    char_length(coalesce(p_address_detail, '')) > 240 or
    (p_address_detail is not null and p_address_detail <> btrim(p_address_detail)) then
    raise exception 'Enter a valid delivery address';
  end if;
  if char_length(coalesce(p_note, '')) > 200 then raise exception 'The proof note is too long'; end if;
  if (p_latitude is null) <> (p_longitude is null) or
    (p_latitude is not null and
      (p_latitude not between -90 and 90 or p_longitude not between -180 and 180)) then
    raise exception 'The captured location is invalid';
  end if;
  if p_latitude is null then
    if p_accuracy_meters is not null or p_captured_at is not null or
      p_address_source is distinct from 'manual_no_gps' then
      raise exception 'Manual address submissions cannot include fabricated GPS evidence';
    end if;
  elsif p_accuracy_meters is null or p_accuracy_meters <= 0 or p_accuracy_meters > 50000 or
    p_captured_at is null or p_captured_at < now() - interval '30 minutes' or
    p_captured_at > now() + interval '1 minute' or
    p_address_source is null or p_address_source not in ('gps_reverse_geocoded', 'gps_manual') then
    raise exception 'The GPS evidence is invalid or too old';
  end if;

  select coalesce(sum(quantity), 0) into current_balance
  from public.partner_stock_movements where partner_profile_id = p_partner_profile_id;
  reserved_count := public.delivery_team_reserved_proof_count(p_partner_profile_id);
  if current_balance - reserved_count < 1 then
    raise exception 'No unreserved WildCard stock is available';
  end if;

  insert into public.partner_proofs (
    assignment_id, campaign_id, site_id, partner_profile_id, photo_path, note,
    latitude, longitude, coins, business_name, business_category, delivery_address,
    address_detail, location_accuracy_meters, location_captured_at, location_address_source,
    submission_key, submission_fingerprint
  ) values (
    null, null, null, p_partner_profile_id, p_photo_path, coalesce(p_note, ''),
    p_latitude, p_longitude, 1000, coalesce(p_business_name, ''),
    coalesce(p_business_category, ''), p_delivery_address, coalesce(p_address_detail, ''),
    p_accuracy_meters, p_captured_at, p_address_source, p_submission_key,
    p_submission_fingerprint
  ) returning id into proof_id;

  select current_revision_id into revision_id
  from public.partner_proofs where id = proof_id;

  insert into public.partner_coin_ledger (
    partner_profile_id, campaign_id, proof_id, proof_revision_id,
    entry_type, amount, status, reference, notes
  ) values (
    p_partner_profile_id, null, proof_id, revision_id, 'earning', 1000, 'pending',
    coalesce(nullif(p_business_name, ''), 'Independent delivery'),
    'Independent WildCard delivery proof submitted; one card reserved pending review'
  );
  return jsonb_build_object(
    'proofId', proof_id,
    'revisionId', revision_id,
    'replayed', false
  );
end;
$$;

revoke all on function public.submit_independent_partner_proof(
  uuid, text, text, text, text, text, text, double precision, double precision,
  double precision, timestamptz, text, uuid, text
) from public, anon, authenticated;
grant execute on function public.submit_independent_partner_proof(
  uuid, text, text, text, text, text, text, double precision, double precision,
  double precision, timestamptz, text, uuid, text
) to service_role;

create or replace function public.partner_request_proof_correction(
  p_partner_profile_id uuid,
  p_proof_id uuid,
  p_reason text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  proof public.partner_proofs%rowtype;
begin
  perform 1 from public.partner_profiles
  where id = p_partner_profile_id and status = 'active' for update;
  if not found then raise exception 'Active partner profile not found'; end if;
  select * into proof from public.partner_proofs
  where id = p_proof_id and partner_profile_id = p_partner_profile_id for update;
  if not found then raise exception 'Partner proof not found'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 3 and 500 then
    raise exception 'Enter a correction request reason';
  end if;
  if proof.status = 'correction_requested' then return proof.status; end if;
  if proof.status <> 'approved' then
    raise exception 'Only an approved proof can request a correction';
  end if;

  update public.partner_proofs set status = 'correction_requested' where id = proof.id;
  insert into public.partner_proof_events (
    proof_id, partner_profile_id, revision_id, event_type, actor_id, reason
  ) values (
    proof.id, proof.partner_profile_id, proof.current_revision_id, 'correction_requested',
    p_partner_profile_id, btrim(p_reason)
  );
  insert into public.delivery_team_activity (
    activity_type, actor_id, partner_profile_id, partner_name, campaign_id, details, status
  ) values (
    'Partner requested proof correction', p_partner_profile_id, proof.partner_profile_id,
    (select full_name from public.partner_profiles where id = p_partner_profile_id),
    proof.campaign_id,
    jsonb_build_object('proofId', proof.id, 'reason', btrim(p_reason)),
    'correction_requested'
  );
  return 'correction_requested';
end;
$$;

revoke all on function public.partner_request_proof_correction(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.partner_request_proof_correction(uuid, uuid, text) to service_role;

create or replace function public.partner_resubmit_proof(
  p_partner_profile_id uuid,
  p_proof_id uuid,
  p_photo_path text,
  p_business_name text,
  p_business_category text,
  p_delivery_address text,
  p_address_detail text,
  p_note text,
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy_meters double precision,
  p_captured_at timestamptz,
  p_address_source text,
  p_submission_key uuid,
  p_submission_fingerprint text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  proof public.partner_proofs%rowtype;
  previous_revision public.partner_proof_revisions%rowtype;
  revision_id uuid;
  next_revision_number integer;
begin
  perform 1 from public.partner_profiles
  where id = p_partner_profile_id and status = 'active' for update;
  if not found then raise exception 'Active partner profile not found'; end if;

  if p_submission_key is null or p_submission_fingerprint is null or
    p_submission_fingerprint !~ '^[0-9a-f]{64}$' then
    raise exception 'A valid proof correction idempotency key is required';
  end if;

  select * into previous_revision from public.partner_proof_revisions
  where partner_profile_id = p_partner_profile_id and submission_key = p_submission_key;
  if found then
    if previous_revision.proof_id <> p_proof_id or
      previous_revision.operation_type <> 'resubmission' or
      previous_revision.submission_fingerprint <> p_submission_fingerprint then
      raise exception 'Proof correction idempotency key was reused with different evidence';
    end if;
    return jsonb_build_object(
      'proofId', previous_revision.proof_id,
      'revisionId', previous_revision.id,
      'replayed', true
    );
  end if;
  if exists (
    select 1 from public.partner_proofs
    where partner_profile_id = p_partner_profile_id and submission_key = p_submission_key
  ) then
    raise exception 'Proof correction idempotency key was already used for an initial submission';
  end if;

  select * into proof from public.partner_proofs
  where id = p_proof_id and partner_profile_id = p_partner_profile_id for update;
  if not found then raise exception 'Partner proof not found'; end if;
  if proof.status not in ('needs_correction', 'rejected') then
    raise exception 'Only a rejected or correction-requested proof can be resubmitted';
  end if;

  if p_photo_path is null or p_photo_path not like p_partner_profile_id::text || '/%' then
    raise exception 'The proof photo is not owned by this partner';
  end if;
  if char_length(coalesce(p_business_name, '')) > 120 or
    (p_business_name is not null and p_business_name <> btrim(p_business_name)) or
    char_length(coalesce(p_business_category, '')) > 80 or
    (p_business_category is not null and p_business_category <> btrim(p_business_category)) then
    raise exception 'The optional business details are invalid';
  end if;
  if p_delivery_address is null or p_delivery_address <> btrim(p_delivery_address) or
    char_length(p_delivery_address) not between 3 and 500 or
    char_length(coalesce(p_address_detail, '')) > 240 or
    (p_address_detail is not null and p_address_detail <> btrim(p_address_detail)) then
    raise exception 'Enter a valid delivery address';
  end if;
  if char_length(coalesce(p_note, '')) > 200 then raise exception 'The proof note is too long'; end if;
  if (p_latitude is null) <> (p_longitude is null) or
    (p_latitude is not null and
      (p_latitude not between -90 and 90 or p_longitude not between -180 and 180)) then
    raise exception 'The captured location is invalid';
  end if;
  if p_latitude is null then
    if p_accuracy_meters is not null or p_captured_at is not null or
      p_address_source is distinct from 'manual_no_gps' then
      raise exception 'Manual address submissions cannot include fabricated GPS evidence';
    end if;
  elsif p_accuracy_meters is null or p_accuracy_meters <= 0 or p_accuracy_meters > 50000 or
    p_captured_at is null or p_captured_at < now() - interval '30 minutes' or
    p_captured_at > now() + interval '1 minute' or
    p_address_source is null or p_address_source not in ('gps_reverse_geocoded', 'gps_manual') then
    raise exception 'The GPS evidence is invalid or too old';
  end if;

  select coalesce(max(revision_number), 0) + 1 into next_revision_number
  from public.partner_proof_revisions where proof_id = proof.id;

  insert into public.partner_proof_revisions (
    proof_id, partner_profile_id, revision_number, photo_path, note, latitude, longitude,
    business_name, business_category, delivery_address, address_detail,
    location_address_source, location_accuracy_meters, location_captured_at,
    submitted_by, operation_type, submission_key, submission_fingerprint
  ) values (
    proof.id, p_partner_profile_id, next_revision_number, p_photo_path, coalesce(p_note, ''),
    p_latitude, p_longitude, coalesce(p_business_name, ''), coalesce(p_business_category, ''),
    p_delivery_address, coalesce(p_address_detail, ''), p_address_source,
    p_accuracy_meters, p_captured_at, p_partner_profile_id, 'resubmission',
    p_submission_key, p_submission_fingerprint
  ) returning id into revision_id;

  update public.partner_proofs
  set current_revision_id = revision_id, status = 'pending', review_note = '',
      submitted_at = now(), reviewed_at = null, reviewed_by = null
  where id = proof.id;

  insert into public.partner_coin_ledger (
    partner_profile_id, campaign_id, proof_id, proof_revision_id,
    entry_type, amount, status, reference, notes
  ) values (
    p_partner_profile_id, proof.campaign_id, proof.id, revision_id,
    'earning', proof.coins, 'pending',
    coalesce(nullif(p_business_name, ''), nullif(proof.business_name, ''), 'Delivery correction'),
    'Corrected delivery evidence submitted; reward remains pending owner review'
  );

  insert into public.partner_proof_events (
    proof_id, partner_profile_id, revision_id, event_type, actor_id, reason, details
  ) values (
    proof.id, p_partner_profile_id, revision_id, 'resubmitted', p_partner_profile_id, '',
    jsonb_build_object('revision', next_revision_number)
  );
  return jsonb_build_object(
    'proofId', proof.id,
    'revisionId', revision_id,
    'replayed', false
  );
end;
$$;

revoke all on function public.partner_resubmit_proof(
  uuid, uuid, text, text, text, text, text, text, double precision, double precision,
  double precision, timestamptz, text, uuid, text
) from public, anon, authenticated;
grant execute on function public.partner_resubmit_proof(
  uuid, uuid, text, text, text, text, text, text, double precision, double precision,
  double precision, timestamptz, text, uuid, text
) to service_role;

create or replace function public.apply_partner_damage_report_review(
  p_report_id uuid,
  p_reviewer_id uuid,
  p_decision text,
  p_review_note text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  report public.partner_damage_reports%rowtype;
  partner public.partner_profiles%rowtype;
  previous_balance bigint;
  reserved_count bigint;
  movement_kind text;
begin
  if p_decision not in ('resolved', 'rejected') or
    char_length(btrim(coalesce(p_review_note, ''))) not between 3 and 500 then
    raise exception 'A valid damage report outcome and review note are required';
  end if;
  select * into report from public.partner_damage_reports where id = p_report_id for update;
  if not found then raise exception 'Damage report not found'; end if;
  if report.status = p_decision then return report.status; end if;
  if report.status <> 'pending' then raise exception 'Damage report has already been reviewed'; end if;
  select * into partner from public.partner_profiles where id = report.partner_profile_id for update;
  if not found then raise exception 'Delivery partner not found'; end if;

  if p_decision = 'resolved' then
    select coalesce(sum(quantity), 0) into previous_balance
    from public.partner_stock_movements where partner_profile_id = partner.id;
    reserved_count := public.delivery_team_reserved_proof_count(partner.id);
    if previous_balance - reserved_count < 1 then
      raise exception 'No unreserved partner stock remains to record this damage or loss';
    end if;
    movement_kind := case when report.issue_type = 'lost' then 'adjusted' else 'damaged' end;
    insert into public.partner_stock_movements (
      assignment_id, partner_profile_id, movement_type, quantity, notes,
      created_by, administrator_id, previous_balance, resulting_balance, damage_report_id
    ) values (
      report.assignment_id, partner.id, movement_kind, -1,
      'Damage/loss: ' || report.issue_type ||
        coalesce(' · ' || nullif(report.card_id, ''), '') ||
        ' · ' || btrim(p_review_note),
      p_reviewer_id, p_reviewer_id, previous_balance, previous_balance - 1, report.id
    );
  end if;

  update public.partner_damage_reports
  set status = p_decision, review_note = btrim(p_review_note),
      reviewed_at = now(), reviewed_by = p_reviewer_id
  where id = report.id;

  insert into public.delivery_team_activity (
    activity_type, actor_id, partner_profile_id, partner_name, details, status
  ) values (
    case when p_decision = 'resolved' then 'Damage or loss recorded' else 'Damage report rejected' end,
    p_reviewer_id, partner.id, partner.full_name,
    jsonb_build_object(
      'reportId', report.id, 'issueType', report.issue_type, 'cardId', report.card_id,
      'reviewNote', btrim(p_review_note)
    ),
    p_decision
  );
  return p_decision;
end;
$$;

create or replace function public.admin_review_partner_proof_v2(
  p_admin_id uuid,
  p_proof_id uuid,
  p_decision text,
  p_review_note text,
  p_confirm_reopen boolean
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  proof public.partner_proofs%rowtype;
  partner public.partner_profiles%rowtype;
  reward public.partner_coin_ledger%rowtype;
  current_balance bigint;
  revision_number integer;
  changed_rows integer;
  v_partner_profile_id uuid;
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'edit');
  if p_decision not in (
    'approved', 'needs_correction', 'rejected',
    'reopen_for_correction', 'deny_correction_request'
  ) or char_length(coalesce(p_review_note, '')) > 500 or
    ((p_decision <> 'approved') and char_length(btrim(coalesce(p_review_note, ''))) < 3) then
    raise exception 'A valid proof decision and required review reason are needed';
  end if;
  if p_decision = 'reopen_for_correction' and p_confirm_reopen is not true then
    raise exception 'Confirm that the previously approved delivery reward will be reversed';
  end if;

  select proof_row.partner_profile_id into v_partner_profile_id
  from public.partner_proofs proof_row where proof_row.id = p_proof_id;
  if not found then raise exception 'Partner proof not found'; end if;
  select * into partner from public.partner_profiles
  where id = v_partner_profile_id for update;
  if not found then raise exception 'Delivery partner not found'; end if;
  select * into proof from public.partner_proofs where id = p_proof_id for update;
  if not found or proof.partner_profile_id <> partner.id then
    raise exception 'Partner proof not found';
  end if;

  if proof.status = p_decision then return proof.status; end if;

  if proof.status = 'correction_requested' and p_decision = 'deny_correction_request' then
    update public.partner_proofs
    set status = 'approved', review_note = btrim(p_review_note),
        reviewed_at = now(), reviewed_by = p_admin_id
    where id = proof.id;
    insert into public.partner_proof_events (
      proof_id, partner_profile_id, revision_id, event_type, actor_id, reason
    ) values (
      proof.id, partner.id, proof.current_revision_id, 'correction_request_denied',
      p_admin_id, btrim(p_review_note)
    );
    insert into public.delivery_team_activity (
      activity_type, actor_id, partner_profile_id, partner_name, campaign_id, details, status
    ) values (
      'Proof correction request declined', p_admin_id, partner.id, partner.full_name,
      proof.campaign_id,
      jsonb_build_object('proofId', proof.id, 'reviewNote', btrim(p_review_note)),
      'approved'
    );
    return 'approved';
  end if;

  if proof.status in ('approved', 'correction_requested') and
    p_decision = 'reopen_for_correction' then
    if proof.status = 'correction_requested' or proof.status = 'approved' then
      select * into reward from public.partner_coin_ledger ledger
      where ledger.proof_id = proof.id and ledger.entry_type = 'earning'
        and ledger.status = 'approved'
        and (ledger.proof_revision_id = proof.current_revision_id or
          (ledger.proof_revision_id is null and proof.current_revision_id is not null))
      order by ledger.created_at desc
      limit 1
      for update;
      if not found then
        raise exception 'The approved proof reward ledger entry could not be verified';
      end if;
      if exists (
        select 1 from public.partner_coin_ledger compensation
        where compensation.compensates_ledger_entry_id = reward.id
      ) then
        raise exception 'This proof reward has already been reversed';
      end if;
      current_balance := public.delivery_team_available_coins(partner.id);
      if current_balance < reward.amount then
        raise exception 'Insufficient available NGA Coins to reverse this proof reward';
      end if;

      insert into public.partner_coin_ledger (
        partner_profile_id, entry_type, amount, status, reference, notes,
        administrator_id, admin_previous_balance, admin_resulting_balance,
        related_proof_id, compensates_ledger_entry_id
      ) values (
        partner.id, 'adjustment', -reward.amount, 'approved',
        'Proof reward correction', 'Compensation for approved proof ' || proof.id::text ||
          ': ' || btrim(p_review_note),
        p_admin_id, current_balance, current_balance - reward.amount,
        proof.id, reward.id
      );

      update public.partner_proofs
      set status = 'needs_correction', review_note = btrim(p_review_note),
          reviewed_at = now(), reviewed_by = p_admin_id
      where id = proof.id;
      insert into public.partner_proof_events (
        proof_id, partner_profile_id, revision_id, event_type, actor_id, reason,
        details
      ) values (
        proof.id, partner.id, proof.current_revision_id, 'reopened_for_correction',
        p_admin_id, btrim(p_review_note),
        jsonb_build_object('compensatedLedgerId', reward.id, 'compensatedAmount', reward.amount)
      );
      insert into public.delivery_team_activity (
        activity_type, actor_id, partner_profile_id, partner_name, campaign_id, details, status
      ) values (
        'Proof reopened for correction', p_admin_id, partner.id, partner.full_name,
        proof.campaign_id,
        jsonb_build_object(
          'proofId', proof.id, 'reviewNote', btrim(p_review_note),
          'compensatedAmount', reward.amount, 'compensatedLedgerId', reward.id
        ),
        'needs_correction'
      );
      return 'needs_correction';
    end if;
  end if;

  if proof.status <> 'pending' or p_decision not in ('approved', 'needs_correction', 'rejected') then
    raise exception 'Partner proof has already been reviewed or the requested action is not allowed';
  end if;

  select revision.revision_number into revision_number
  from public.partner_proof_revisions revision
  where revision.id = proof.current_revision_id and revision.proof_id = proof.id;
  if not found then raise exception 'The current proof revision could not be verified'; end if;

  select * into reward from public.partner_coin_ledger ledger
  where ledger.proof_id = proof.id and ledger.entry_type = 'earning'
    and ledger.status = 'pending'
    and (ledger.proof_revision_id = proof.current_revision_id or
      (ledger.proof_revision_id is null and revision_number = 1))
  for update;
  if not found then
    raise exception 'The pending proof reward ledger entry could not be verified';
  end if;

  if revision_number = 1 and not exists (
    select 1 from public.partner_stock_movements movement
    where movement.proof_id = proof.id and movement.movement_type = 'distributed'
  ) then
    select coalesce(sum(quantity), 0) into current_balance
    from public.partner_stock_movements where partner_profile_id = partner.id;
    if current_balance < public.delivery_team_reserved_proof_count(partner.id) then
      raise exception 'A reserved WildCard is not backed by physical stock';
    end if;
    insert into public.partner_stock_movements (
      assignment_id, partner_profile_id, movement_type, quantity, proof_id, notes, created_by
    ) values (
      proof.assignment_id, partner.id, 'distributed', -1, proof.id,
      'Distributed for submitted delivery proof', null
    );
  end if;

  if p_decision = 'approved' then
    update public.partner_coin_ledger
    set status = 'approved',
        notes = coalesce(nullif(btrim(p_review_note), ''), 'Proof approved; NGA Coins credited')
    where id = reward.id and status = 'pending';
  else
    update public.partner_coin_ledger
    set status = 'rejected', notes = btrim(p_review_note)
    where id = reward.id and status = 'pending';
  end if;
  get diagnostics changed_rows = row_count;
  if changed_rows <> 1 then raise exception 'The pending proof reward ledger entry changed during review'; end if;

  update public.partner_proofs
  set coins = case when p_decision = 'approved' then reward.amount else coins end,
      status = p_decision, review_note = btrim(coalesce(p_review_note, '')),
      reviewed_at = now(), reviewed_by = p_admin_id
  where id = proof.id;

  insert into public.partner_proof_events (
    proof_id, partner_profile_id, revision_id, event_type, actor_id, reason, details
  ) values (
    proof.id, partner.id, proof.current_revision_id, p_decision, p_admin_id,
    btrim(coalesce(p_review_note, '')),
    jsonb_build_object('coins', case when p_decision = 'approved' then reward.amount else 0 end)
  );
  insert into public.delivery_team_activity (
    activity_type, actor_id, partner_profile_id, partner_name, campaign_id, details, status
  ) values (
    case p_decision when 'approved' then 'Proof approved'
      when 'rejected' then 'Proof rejected' else 'Proof needs correction' end,
    p_admin_id, partner.id, partner.full_name, proof.campaign_id,
    jsonb_build_object(
      'proofId', proof.id, 'coins', case when p_decision = 'approved' then reward.amount else 0 end,
      'reviewNote', btrim(coalesce(p_review_note, ''))
    ),
    p_decision
  );
  return p_decision;
end;
$$;

create or replace function public.apply_partner_proof_review(
  p_proof_id uuid,
  p_reviewer_id uuid,
  p_decision text,
  p_review_note text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.assert_delivery_team_admin(p_reviewer_id, 'edit');
  return public.admin_review_partner_proof_v2(
    p_reviewer_id, p_proof_id, p_decision, p_review_note, false
  );
end;
$$;

create or replace function public.admin_review_partner_proof(
  p_admin_id uuid,
  p_proof_id uuid,
  p_decision text,
  p_review_note text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'edit');
  return public.admin_review_partner_proof_v2(
    p_admin_id, p_proof_id, p_decision, p_review_note, false
  );
end;
$$;

create or replace function public.review_partner_proof(
  p_proof_id uuid,
  p_owner_id uuid,
  p_decision text,
  p_review_note text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if not exists (
    select 1 from public.admin_users
    where id = p_owner_id and is_primary_owner = true and status = 'active' and role = 'owner'
  ) then raise exception 'Only the active Primary Owner can review partner proofs'; end if;
  return public.admin_review_partner_proof_v2(
    p_owner_id, p_proof_id, p_decision, p_review_note, false
  );
end;
$$;

revoke all on function public.admin_review_partner_proof_v2(uuid, uuid, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.admin_review_partner_proof_v2(uuid, uuid, text, text, boolean)
  to service_role;
revoke all on function public.apply_partner_proof_review(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.apply_partner_proof_review(uuid, uuid, text, text) to service_role;
revoke all on function public.admin_review_partner_proof(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.admin_review_partner_proof(uuid, uuid, text, text) to service_role;
revoke all on function public.review_partner_proof(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.review_partner_proof(uuid, uuid, text, text) to service_role;

create or replace function public.get_delivery_team_overview(p_admin_id uuid)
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
        select 1 from public.delivery_team_activity activity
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
    'pendingProofs', (
      select count(*) from public.partner_proofs
      where status in ('pending', 'correction_requested')
    ),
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

revoke all on function public.capture_initial_partner_proof_revision() from public, anon, authenticated;
notify pgrst, 'reload schema';



