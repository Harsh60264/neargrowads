alter table public.partner_stock_handovers
  add column handover_source text not null default 'allocation'
    check (handover_source in ('allocation', 'manual_offline')),
  add column proof_path text,
  add column admin_confirmed_at timestamptz,
  add column admin_confirmed_by uuid references public.admin_users(id) on delete restrict,
  add column admin_confirmation_note text,
  add column partner_received_quantity integer check (
    partner_received_quantity is null or partner_received_quantity between 1 and 100
  ),
  add column partner_discrepancy_note text,
  add column partner_discrepancy_reported_at timestamptz,
  add column partner_discrepancy_reported_by uuid references public.partner_profiles(id) on delete restrict,
  add column reversed_at timestamptz,
  add column reversed_by uuid references public.admin_users(id) on delete restrict,
  add column reversal_note text,
  add constraint partner_stock_handovers_admin_confirmation_check check (
    (admin_confirmed_at is null) = (admin_confirmed_by is null) and
    (admin_confirmed_at is null) = (admin_confirmation_note is null) and
    (admin_confirmation_note is null or char_length(btrim(admin_confirmation_note)) between 3 and 500)
  ),
  add constraint partner_stock_handovers_discrepancy_check check (
    (partner_discrepancy_reported_at is null) = (partner_discrepancy_reported_by is null) and
    (partner_discrepancy_reported_at is null) = (partner_received_quantity is null) and
    (partner_discrepancy_reported_at is null) = (partner_discrepancy_note is null) and
    (partner_discrepancy_note is null or char_length(btrim(partner_discrepancy_note)) between 3 and 500) and
    (partner_received_quantity is null or partner_received_quantity <> quantity)
  ),
  add constraint partner_stock_handovers_reversal_check check (
    (reversed_at is null) = (reversed_by is null) and
    (reversed_at is null) = (reversal_note is null) and
    (reversal_note is null or char_length(btrim(reversal_note)) between 3 and 500)
  ),
  add constraint partner_stock_handovers_acknowledgement_exclusive check (
    acknowledged_at is null or admin_confirmed_at is null
  );

create table public.partner_stock_handover_events (
  id uuid primary key default gen_random_uuid(),
  handover_id uuid not null references public.partner_stock_handovers(id) on delete restrict,
  event_type text not null check (event_type in (
    'manual_recorded', 'partner_acknowledged', 'partner_discrepancy_reported',
    'admin_confirmed_offline', 'quantity_corrected', 'reversed'
  )),
  actor_type text not null check (actor_type in ('admin', 'partner')),
  actor_id uuid not null,
  details jsonb not null default '{}'::jsonb,
  idempotency_key uuid unique,
  created_at timestamptz not null default clock_timestamp()
);

alter table public.partner_stock_handover_events enable row level security;
revoke all on public.partner_stock_handover_events from public, anon, authenticated, service_role;
grant select on public.partner_stock_handover_events to service_role;
create index partner_stock_handover_events_recent
  on public.partner_stock_handover_events (handover_id, created_at desc, id desc);

create table public.partner_stock_handover_corrections (
  id uuid primary key default gen_random_uuid(),
  handover_id uuid not null references public.partner_stock_handovers(id) on delete restrict,
  allocation_movement_id uuid not null references public.partner_stock_movements(id) on delete restrict,
  previous_quantity integer not null check (previous_quantity between 1 and 100),
  corrected_quantity integer not null check (corrected_quantity between 0 and 99),
  quantity_delta integer not null check (quantity_delta < 0),
  reason text not null check (char_length(btrim(reason)) between 3 and 500),
  administrator_id uuid not null references public.admin_users(id) on delete restrict,
  idempotency_key uuid not null unique,
  created_at timestamptz not null default now(),
  check (corrected_quantity < previous_quantity),
  check (quantity_delta = corrected_quantity - previous_quantity)
);

alter table public.partner_stock_handover_corrections enable row level security;
revoke all on public.partner_stock_handover_corrections from public, anon, authenticated, service_role;
grant select on public.partner_stock_handover_corrections to service_role;
create index partner_stock_handover_corrections_recent
  on public.partner_stock_handover_corrections (handover_id, created_at desc, id desc);

alter table public.partner_stock_movements
  add column confirmed_handover_id uuid references public.partner_stock_handovers(id) on delete restrict,
  add column handover_correction_id uuid references public.partner_stock_handover_corrections(id) on delete restrict,
  drop constraint partner_stock_movements_movement_type_check,
  add constraint partner_stock_movements_movement_type_check check (movement_type in (
    'issued', 'restocked', 'distributed', 'adjusted', 'returned', 'damaged',
    'central_received', 'allocated', 'central_adjusted', 'allocation_reversal',
    'allocation_correction'
  )),
  drop constraint partner_stock_movements_scope_check,
  add constraint partner_stock_movements_scope_check check (
    (inventory_scope = 'partner' and partner_profile_id is not null and
      recipient_partner_profile_id is null and movement_type in
        ('issued', 'restocked', 'distributed', 'adjusted', 'returned', 'damaged')) or
    (inventory_scope = 'central' and partner_profile_id is null and assignment_id is null and
      proof_id is null and movement_type in
        ('central_received', 'allocated', 'central_adjusted', 'allocation_reversal', 'allocation_correction'))
  ),
  drop constraint partner_stock_movements_central_direction_check,
  add constraint partner_stock_movements_central_direction_check check (
    inventory_scope <> 'central' or
    (movement_type = 'central_received' and quantity > 0 and recipient_partner_profile_id is null) or
    (movement_type = 'allocated' and quantity < 0 and recipient_partner_profile_id is not null) or
    (movement_type = 'allocation_reversal' and quantity > 0 and recipient_partner_profile_id is not null) or
    (movement_type = 'central_adjusted' and quantity <> 0 and recipient_partner_profile_id is null) or
    (movement_type = 'allocation_correction' and quantity > 0 and recipient_partner_profile_id is not null)
  ),
  add constraint partner_stock_movements_handover_link_check check (
    (confirmed_handover_id is null or
      (inventory_scope = 'partner' and movement_type = 'issued' and handover_id is null)) and
    (handover_correction_id is null or
      (inventory_scope = 'partner' and related_movement_id is null) or
      (inventory_scope = 'central' and related_movement_id is not null))
  );

create unique index partner_stock_movements_confirmed_handover_unique
  on public.partner_stock_movements (confirmed_handover_id) where confirmed_handover_id is not null;
create unique index partner_stock_movements_handover_correction_scope_unique
  on public.partner_stock_movements (handover_correction_id, inventory_scope)
  where handover_correction_id is not null;

create or replace function public.guard_partner_stock_handover_update()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if row(new.id, new.allocation_movement_id, new.partner_profile_id, new.quantity,
      new.handed_over_at, new.recorded_by, new.note, new.idempotency_key, new.created_at,
      new.handover_source, new.proof_path)
      is distinct from
     row(old.id, old.allocation_movement_id, old.partner_profile_id, old.quantity,
      old.handed_over_at, old.recorded_by, old.note, old.idempotency_key, old.created_at,
      old.handover_source, old.proof_path) then
    raise exception 'A stock handover is immutable except for its one-time acknowledgement, discrepancy, confirmation, or reversal';
  end if;
  if old.reversed_at is not null then
    raise exception 'A reversed stock handover is immutable';
  end if;
  if new.reversed_at is not null then
    if old.reversed_at is not null or new.reversed_by is null or
      char_length(btrim(coalesce(new.reversal_note, ''))) not between 3 and 500 or
      row(new.acknowledged_at, new.acknowledged_by, new.admin_confirmed_at,
        new.admin_confirmed_by, new.admin_confirmation_note, new.partner_received_quantity,
        new.partner_discrepancy_note, new.partner_discrepancy_reported_at,
        new.partner_discrepancy_reported_by)
        is distinct from
      row(old.acknowledged_at, old.acknowledged_by, old.admin_confirmed_at,
        old.admin_confirmed_by, old.admin_confirmation_note, old.partner_received_quantity,
        old.partner_discrepancy_note, old.partner_discrepancy_reported_at,
        old.partner_discrepancy_reported_by) then
      raise exception 'A stock handover reversal must preserve its acknowledgement history';
    end if;
    return new;
  end if;
  if old.acknowledged_at is not null or old.admin_confirmed_at is not null then
    raise exception 'A confirmed stock handover is immutable except for a controlled reversal';
  end if;
  if old.partner_discrepancy_reported_at is not null then
    if new.partner_discrepancy_reported_at is distinct from old.partner_discrepancy_reported_at or
      new.partner_discrepancy_reported_by is distinct from old.partner_discrepancy_reported_by or
      new.partner_received_quantity is distinct from old.partner_received_quantity or
      new.partner_discrepancy_note is distinct from old.partner_discrepancy_note or
      new.acknowledged_at is not null or new.acknowledged_by is not null or
      new.admin_confirmed_at is null or new.admin_confirmed_by is null or
      char_length(btrim(coalesce(new.admin_confirmation_note, ''))) not between 3 and 500 then
      raise exception 'A reported quantity discrepancy requires an administrator confirmation or reversal';
    end if;
    return new;
  end if;
  if new.acknowledged_at is not null then
    if new.acknowledged_by is distinct from old.partner_profile_id or
      new.admin_confirmed_at is not null or new.admin_confirmed_by is not null or
      new.admin_confirmation_note is not null or new.partner_received_quantity is not null or
      new.partner_discrepancy_note is not null or new.partner_discrepancy_reported_at is not null or
      new.partner_discrepancy_reported_by is not null then
      raise exception 'A partner acknowledgement must be recorded only for the verified partner';
    end if;
    return new;
  end if;
  if new.partner_discrepancy_reported_at is not null then
    if new.partner_discrepancy_reported_by is distinct from old.partner_profile_id or
      new.partner_received_quantity is null or
      new.partner_received_quantity = public.get_effective_partner_handover_quantity(old.id) or
      char_length(btrim(coalesce(new.partner_discrepancy_note, ''))) not between 3 and 500 or
      new.admin_confirmed_at is not null or new.acknowledged_at is not null then
      raise exception 'A quantity discrepancy must be reported by the receiving partner';
    end if;
    return new;
  end if;
  if new.admin_confirmed_at is not null then
    if new.admin_confirmed_by is null or
      char_length(btrim(coalesce(new.admin_confirmation_note, ''))) not between 3 and 500 or
      new.acknowledged_at is not null then
      raise exception 'Offline confirmation requires a responsible administrator and note';
    end if;
    return new;
  end if;
  raise exception 'A stock handover update did not record an allowed acknowledgement event';
end;
$$;

create or replace function public.guard_partner_stock_handover_event()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  raise exception 'Stock handover audit events are append-only';
end;
$$;
create trigger partner_stock_handover_events_immutable
  before update or delete on public.partner_stock_handover_events
  for each row execute function public.guard_partner_stock_handover_event();
create trigger partner_stock_handover_corrections_immutable
  before update or delete on public.partner_stock_handover_corrections
  for each row execute function public.guard_partner_stock_handover_event();
revoke all on function public.guard_partner_stock_handover_event() from public, anon, authenticated, service_role;

create or replace function public.get_effective_partner_handover_quantity(p_handover_id uuid)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select h.quantity::bigint + coalesce(sum(c.quantity_delta), 0)::bigint
  from public.partner_stock_handovers h
  left join public.partner_stock_handover_corrections c on c.handover_id = h.id
  where h.id = p_handover_id
  group by h.id, h.quantity;
$$;
revoke all on function public.get_effective_partner_handover_quantity(uuid) from public, anon, authenticated;
grant execute on function public.get_effective_partner_handover_quantity(uuid) to service_role;

create or replace function public.guard_partner_handover_stock_movement()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  handover public.partner_stock_handovers%rowtype;
  correction public.partner_stock_handover_corrections%rowtype;
begin
  if new.confirmed_handover_id is not null then
    select * into handover from public.partner_stock_handovers
    where id = new.confirmed_handover_id for update;
    if not found or new.inventory_scope <> 'partner' or new.movement_type <> 'issued' or
      new.partner_profile_id <> handover.partner_profile_id or handover.reversed_at is not null or
      new.quantity <> public.get_effective_partner_handover_quantity(handover.id) or
      (handover.acknowledged_by is distinct from handover.partner_profile_id and handover.admin_confirmed_by is null) then
      raise exception 'A confirmed handover stock movement must match its immutable receipt';
    end if;
  end if;
  if new.handover_correction_id is not null then
    select * into correction from public.partner_stock_handover_corrections
    where id = new.handover_correction_id;
    if not found or (new.inventory_scope = 'partner' and new.related_movement_id is not null) then
      raise exception 'A handover correction movement must reference its permanent correction record';
    end if;
    select * into handover from public.partner_stock_handovers where id = correction.handover_id;
    if new.inventory_scope = 'partner' then
      if new.movement_type <> 'adjusted' or new.partner_profile_id <> handover.partner_profile_id or
        new.quantity <> correction.quantity_delta or new.related_movement_id is not null then
        raise exception 'A partner stock correction must match its handover correction';
      end if;
    elsif new.inventory_scope = 'central' then
      if new.movement_type <> 'allocation_correction' or
        new.recipient_partner_profile_id <> handover.partner_profile_id or
        new.related_movement_id <> correction.allocation_movement_id or
        new.quantity <> -correction.quantity_delta then
        raise exception 'A central stock correction must match its handover correction';
      end if;
    end if;
  end if;
  return new;
end;
$$;
create trigger partner_stock_handover_movement_guard
  before insert on public.partner_stock_movements
  for each row execute function public.guard_partner_handover_stock_movement();
revoke all on function public.guard_partner_handover_stock_movement() from public, anon, authenticated, service_role;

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
      coalesce((
        select sum(receipt.quantity + coalesce((
          select sum(adjustment.quantity) from public.partner_stock_movements adjustment
          where adjustment.inventory_scope = 'partner' and adjustment.movement_type = 'adjusted'
            and adjustment.related_movement_id = receipt.id
        ), 0))
        from public.partner_stock_movements receipt
        where receipt.partner_profile_id = p_partner_profile_id and receipt.inventory_scope = 'partner'
          and receipt.movement_type in ('issued', 'restocked') and receipt.quantity > 0
      ), 0)::bigint + coalesce((
        select sum(adjustment.quantity) from public.partner_stock_movements adjustment
        where adjustment.inventory_scope = 'partner' and adjustment.movement_type = 'adjusted'
          and adjustment.handover_correction_id is not null
          and exists (
            select 1 from public.partner_stock_handover_corrections correction
            join public.partner_stock_handovers handover on handover.id = correction.handover_id
            where correction.id = adjustment.handover_correction_id
              and handover.partner_profile_id = p_partner_profile_id
          )
      ), 0)::bigint as total_received,
      coalesce(sum(quantity) filter (where movement_type = 'issued' and quantity > 0), 0)::bigint as issued,
      coalesce(sum(quantity) filter (where movement_type = 'restocked' and quantity > 0), 0)::bigint as restocked,
      coalesce(sum(-quantity) filter (where movement_type = 'distributed' and quantity < 0), 0)::bigint as delivered,
      coalesce((
        select sum(-movement.quantity - coalesce((
          select sum(adjustment.quantity) from public.partner_stock_movements adjustment
          where adjustment.inventory_scope = 'partner' and adjustment.movement_type = 'adjusted'
            and adjustment.related_movement_id = movement.id
        ), 0))
        from public.partner_stock_movements movement
        where movement.partner_profile_id = p_partner_profile_id and movement.inventory_scope = 'partner'
          and movement.movement_type = 'damaged' and movement.quantity < 0
      ), 0)::bigint as damaged,
      coalesce((
        select sum(-movement.quantity - coalesce((
          select sum(adjustment.quantity) from public.partner_stock_movements adjustment
          where adjustment.inventory_scope = 'partner' and adjustment.movement_type = 'adjusted'
            and adjustment.related_movement_id = movement.id
        ), 0))
        from public.partner_stock_movements movement
        where movement.partner_profile_id = p_partner_profile_id and movement.inventory_scope = 'partner'
          and movement.movement_type = 'returned' and movement.quantity < 0
      ), 0)::bigint as returned
    from public.partner_stock_movements
    where partner_profile_id = p_partner_profile_id and inventory_scope = 'partner'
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
    'progressPercent', case when movement_totals.total_received > 0 then
      least(100, floor(movement_totals.delivered * 100.0 / movement_totals.total_received)::integer)
      else 0 end
  )
  from movement_totals cross join reservations;
$$;

create or replace function public.admin_record_manual_partner_stock_handover(
  p_admin_id uuid,
  p_partner_profile_id uuid,
  p_quantity integer,
  p_handed_over_at timestamptz,
  p_note text,
  p_acknowledgement text,
  p_admin_confirmation_note text,
  p_allocation_movement_id uuid,
  p_proof_path text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  partner public.partner_profiles%rowtype;
  allocation public.partner_stock_movements%rowtype;
  prior public.partner_stock_handovers%rowtype;
  admin_name text;
  remaining_quantity bigint;
  existing_unhanded_quantity bigint;
  central_balance bigint;
  partner_balance bigint;
  handover_id uuid;
  allocation_id uuid;
  resulting_balance bigint;
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'edit');
  if p_quantity is null or p_quantity not between 1 and 100 or p_handed_over_at is null or
    p_handed_over_at > now() + interval '5 minutes' or
    char_length(btrim(coalesce(p_note, ''))) not between 3 and 500 or
    p_acknowledgement is null or p_acknowledgement not in ('awaiting_partner', 'confirmed_offline') or
    (p_acknowledgement = 'confirmed_offline' and
      char_length(btrim(coalesce(p_admin_confirmation_note, ''))) not between 3 and 500) or
    (p_acknowledgement = 'awaiting_partner' and coalesce(p_admin_confirmation_note, '') <> '') or
    p_idempotency_key is null or
    (p_proof_path is not null and p_proof_path !~ ('^' || p_partner_profile_id::text || '/handovers/[0-9a-f-]{36}\.(jpg|png|webp)$')) then
    raise exception 'Invalid manual offline handover details';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_idempotency_key::text));
  select * into prior from public.partner_stock_handovers where idempotency_key = p_idempotency_key;
  if found then
    if prior.partner_profile_id <> p_partner_profile_id or prior.quantity <> p_quantity or
      prior.handed_over_at <> p_handed_over_at or prior.note <> btrim(p_note) or
      prior.handover_source <> 'manual_offline' or
      prior.admin_confirmation_note is distinct from nullif(btrim(coalesce(p_admin_confirmation_note, '')), '') or
      prior.proof_path is distinct from p_proof_path or
      (p_allocation_movement_id is not null and prior.allocation_movement_id <> p_allocation_movement_id) then
      raise exception 'Idempotency key was reused with different manual handover details';
    end if;
    return jsonb_build_object(
      'handoverId', prior.id, 'allocationId', prior.allocation_movement_id, 'replayed', true
    );
  end if;

  select * into partner from public.partner_profiles
  where id = p_partner_profile_id and status = 'active' for update;
  if not found then raise exception 'Active delivery partner not found'; end if;

  if p_allocation_movement_id is not null then
    select * into allocation from public.partner_stock_movements
    where id = p_allocation_movement_id and inventory_scope = 'central'
      and movement_type = 'allocated' and recipient_partner_profile_id = p_partner_profile_id
    for update;
    if not found then raise exception 'The selected partner allocation was not found'; end if;
    select abs(allocation.quantity) - coalesce((
      select sum(h.quantity) from public.partner_stock_handovers h
      where h.allocation_movement_id = allocation.id
    ), 0) - coalesce((
      select sum(reversal.quantity) from public.partner_stock_movements reversal
      where reversal.related_movement_id = allocation.id and reversal.movement_type = 'allocation_reversal'
    ), 0) into remaining_quantity;
    if remaining_quantity < p_quantity then
      raise exception 'The selected allocation does not contain enough unhanded cards';
    end if;
    allocation_id := allocation.id;
  else
    select movement.* into allocation
    from public.partner_stock_movements movement
    where movement.inventory_scope = 'central' and movement.movement_type = 'allocated'
      and movement.recipient_partner_profile_id = p_partner_profile_id
      and abs(movement.quantity) - coalesce((
        select sum(h.quantity) from public.partner_stock_handovers h
        where h.allocation_movement_id = movement.id
      ), 0) - coalesce((
        select sum(reversal.quantity) from public.partner_stock_movements reversal
        where reversal.related_movement_id = movement.id and reversal.movement_type = 'allocation_reversal'
      ), 0) >= p_quantity
    order by movement.created_at, movement.id
    limit 1
    for update of movement;
    if found then
      allocation_id := allocation.id;
    else
      select coalesce(sum(greatest(
        abs(movement.quantity) - coalesce((
          select sum(h.quantity) from public.partner_stock_handovers h
          where h.allocation_movement_id = movement.id
        ), 0) - coalesce((
          select sum(reversal.quantity) from public.partner_stock_movements reversal
          where reversal.related_movement_id = movement.id and reversal.movement_type = 'allocation_reversal'
        ), 0),
        0
      )), 0) into existing_unhanded_quantity
      from public.partner_stock_movements movement
      where movement.inventory_scope = 'central' and movement.movement_type = 'allocated'
        and movement.recipient_partner_profile_id = p_partner_profile_id;
      if existing_unhanded_quantity > 0 then
        raise exception 'Existing partner allocations contain unhanded cards; select an allocation or split the handover before creating additional stock';
      end if;
      perform pg_advisory_xact_lock(781923, 44117);
      select coalesce(sum(quantity), 0) into central_balance
      from public.partner_stock_movements where inventory_scope = 'central';
      if central_balance < p_quantity then raise exception 'Insufficient central WildCard stock'; end if;
      insert into public.partner_stock_movements (
        inventory_scope, movement_type, quantity, recipient_partner_profile_id, notes,
        administrator_id, previous_balance, resulting_balance, idempotency_key
      ) values (
        'central', 'allocated', -p_quantity, p_partner_profile_id,
        'Manual offline handover allocation: ' || btrim(p_note), p_admin_id,
        central_balance, central_balance - p_quantity, p_idempotency_key
      ) returning id into allocation_id;
    end if;
  end if;

  select coalesce(sum(quantity), 0) into partner_balance
  from public.partner_stock_movements
  where inventory_scope = 'partner' and partner_profile_id = p_partner_profile_id;
  select coalesce(username, email, 'Administrator') into admin_name
  from public.admin_users where id = p_admin_id;

  insert into public.partner_stock_handovers (
    allocation_movement_id, partner_profile_id, quantity, handed_over_at, recorded_by,
    note, idempotency_key, handover_source, proof_path,
    admin_confirmed_at, admin_confirmed_by, admin_confirmation_note
  ) values (
    allocation_id, p_partner_profile_id, p_quantity, p_handed_over_at, p_admin_id,
    btrim(p_note), p_idempotency_key, 'manual_offline', p_proof_path,
    case when p_acknowledgement = 'confirmed_offline' then now() end,
    case when p_acknowledgement = 'confirmed_offline' then p_admin_id end,
    case when p_acknowledgement = 'confirmed_offline' then btrim(p_admin_confirmation_note) end
  ) returning id into handover_id;

  resulting_balance := partner_balance;
  if p_acknowledgement = 'confirmed_offline' then
    resulting_balance := partner_balance + p_quantity;
    insert into public.partner_stock_movements (
      inventory_scope, partner_profile_id, movement_type, quantity, notes,
      confirmed_handover_id, administrator_id, previous_balance, resulting_balance
    ) values (
      'partner', p_partner_profile_id, 'issued', p_quantity,
      'Physical receipt confirmed offline by ' || admin_name || ': ' || btrim(p_admin_confirmation_note),
      handover_id, p_admin_id, partner_balance, resulting_balance
    );
  end if;

  insert into public.partner_stock_handover_events (
    handover_id, event_type, actor_type, actor_id, details, idempotency_key
  ) values (
    handover_id,
    case when p_acknowledgement = 'confirmed_offline'
      then 'admin_confirmed_offline' else 'manual_recorded' end,
    'admin', p_admin_id,
    jsonb_build_object(
      'source', 'manual_offline', 'quantity', p_quantity,
      'allocationId', allocation_id, 'handoverAt', p_handed_over_at,
      'acknowledgement', p_acknowledgement, 'administratorName', admin_name,
      'note', btrim(p_note), 'adminConfirmationNote', nullif(btrim(coalesce(p_admin_confirmation_note, '')), ''),
      'proofPath', p_proof_path, 'previousStock', partner_balance,
      'resultingStock', resulting_balance
    ), p_idempotency_key
  );
  insert into public.delivery_team_activity (
    activity_type, actor_id, partner_profile_id, partner_name, details, status
  ) values (
    'Manual offline WildCard handover', p_admin_id, partner.id, partner.full_name,
    jsonb_build_object(
      'transactionId', handover_id, 'partnerId', partner.id, 'quantity', p_quantity,
      'timestamp', now(), 'handedOverAt', p_handed_over_at, 'previousStock', partner_balance,
      'updatedStock', resulting_balance, 'acknowledgement', p_acknowledgement,
      'administratorName', admin_name, 'reason', btrim(p_note),
      'adminConfirmationNote', nullif(btrim(coalesce(p_admin_confirmation_note, '')), '')
    ),
    case when p_acknowledgement = 'confirmed_offline' then 'admin_confirmed' else 'awaiting_partner' end
  );

  return jsonb_build_object(
    'handoverId', handover_id, 'allocationId', allocation_id, 'replayed', false,
    'previousStock', partner_balance, 'updatedStock', resulting_balance,
    'acknowledgement', p_acknowledgement
  );
end;
$$;

create or replace function public.partner_acknowledge_stock_handover(
  p_partner_profile_id uuid, p_handover_id uuid
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  handover public.partner_stock_handovers%rowtype;
  prior_balance bigint;
  received_quantity integer;
begin
  perform 1 from public.partner_profiles
  where id = p_partner_profile_id and status = 'active' for update;
  if not found then raise exception 'Active delivery partner not found'; end if;
  select * into handover from public.partner_stock_handovers
  where id = p_handover_id and partner_profile_id = p_partner_profile_id for update;
  if not found then raise exception 'Stock handover not found'; end if;
  if handover.reversed_at is not null then raise exception 'This handover was reversed'; end if;
  if handover.acknowledged_at is not null then return 'acknowledged'; end if;
  if handover.admin_confirmed_at is not null then return 'confirmed_offline'; end if;
  if handover.partner_discrepancy_reported_at is not null then
    raise exception 'Your quantity discrepancy is awaiting administrator review';
  end if;
  received_quantity := public.get_effective_partner_handover_quantity(handover.id)::integer;
  update public.partner_stock_handovers
  set acknowledged_at = now(), acknowledged_by = p_partner_profile_id
  where id = handover.id;
  select coalesce(sum(quantity), 0) into prior_balance
  from public.partner_stock_movements
  where partner_profile_id = p_partner_profile_id and inventory_scope = 'partner';
  if received_quantity = handover.quantity then
    insert into public.partner_stock_movements (
      inventory_scope, partner_profile_id, movement_type, quantity, notes, handover_id,
      administrator_id, previous_balance, resulting_balance
    ) values (
      'partner', p_partner_profile_id, 'issued', received_quantity,
      'WildCard receipt acknowledged by partner', handover.id, handover.recorded_by,
      prior_balance, prior_balance + received_quantity
    );
  else
    insert into public.partner_stock_movements (
      inventory_scope, partner_profile_id, movement_type, quantity, notes, confirmed_handover_id,
      administrator_id, previous_balance, resulting_balance
    ) values (
      'partner', p_partner_profile_id, 'issued', received_quantity,
      'WildCard receipt acknowledged by partner', handover.id, handover.recorded_by,
      prior_balance, prior_balance + received_quantity
    );
  end if;
  insert into public.partner_stock_handover_events (
    handover_id, event_type, actor_type, actor_id, details
  ) values (
    handover.id, 'partner_acknowledged', 'partner', p_partner_profile_id,
    jsonb_build_object(
      'quantity', received_quantity, 'acknowledgedAt', now(),
      'previousStock', prior_balance, 'resultingStock', prior_balance + received_quantity
    )
  );
  return 'acknowledged';
end;
$$;

create function public.partner_report_stock_handover_discrepancy(
  p_partner_profile_id uuid, p_handover_id uuid, p_received_quantity integer, p_note text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  handover public.partner_stock_handovers%rowtype;
  expected_quantity integer;
begin
  perform 1 from public.partner_profiles
  where id = p_partner_profile_id and status = 'active' for update;
  if not found then raise exception 'Active delivery partner not found'; end if;
  select * into handover from public.partner_stock_handovers
  where id = p_handover_id and partner_profile_id = p_partner_profile_id for update;
  if not found then raise exception 'Stock handover not found'; end if;
  if handover.reversed_at is not null or handover.acknowledged_at is not null or
    handover.admin_confirmed_at is not null then
    raise exception 'This handover is no longer awaiting partner confirmation';
  end if;
  if handover.partner_discrepancy_reported_at is not null then
    if handover.partner_received_quantity = p_received_quantity and
      handover.partner_discrepancy_note = btrim(p_note) then
      return 'discrepancy_reported';
    end if;
    raise exception 'A quantity discrepancy has already been submitted for administrator review';
  end if;
  expected_quantity := public.get_effective_partner_handover_quantity(handover.id)::integer;
  if p_received_quantity is null or p_received_quantity not between 1 and 100 or p_received_quantity = expected_quantity or
    char_length(btrim(coalesce(p_note, ''))) not between 3 and 500 then
    raise exception 'Report a different whole-card quantity and provide a note';
  end if;
  update public.partner_stock_handovers
  set partner_received_quantity = p_received_quantity,
      partner_discrepancy_note = btrim(p_note),
      partner_discrepancy_reported_at = now(),
      partner_discrepancy_reported_by = p_partner_profile_id
  where id = handover.id;
  insert into public.partner_stock_handover_events (
    handover_id, event_type, actor_type, actor_id, details
  ) values (
    handover.id, 'partner_discrepancy_reported', 'partner', p_partner_profile_id,
    jsonb_build_object(
      'expectedQuantity', expected_quantity, 'reportedQuantity', p_received_quantity,
      'note', btrim(p_note)
    )
  );
  return 'discrepancy_reported';
end;
$$;

create function public.admin_correct_partner_stock_handover(
  p_admin_id uuid, p_handover_id uuid, p_corrected_quantity integer,
  p_reason text, p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  handover public.partner_stock_handovers%rowtype;
  allocation public.partner_stock_movements%rowtype;
  prior public.partner_stock_handover_corrections%rowtype;
  issued_movement public.partner_stock_movements%rowtype;
  admin_name text;
  current_quantity integer;
  quantity_delta integer;
  partner_balance bigint;
  resulting_balance bigint;
  central_balance bigint;
  correction_id uuid;
  correction_status text;
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'edit');
  if p_corrected_quantity is null or p_corrected_quantity not between 0 and 100 or
    char_length(btrim(coalesce(p_reason, ''))) not between 3 and 500 or
    p_idempotency_key is null then
    raise exception 'Enter a corrected quantity between zero and 100 and a correction reason';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_idempotency_key::text));
  select * into prior from public.partner_stock_handover_corrections
  where idempotency_key = p_idempotency_key;
  if found then
    if prior.handover_id <> p_handover_id or
      prior.corrected_quantity <> p_corrected_quantity or prior.reason <> btrim(p_reason) or
      prior.administrator_id <> p_admin_id then
      raise exception 'Idempotency key was reused with different correction details';
    end if;
    return jsonb_build_object('correctionId', prior.id, 'replayed', true);
  end if;
  select * into handover from public.partner_stock_handovers
  where id = p_handover_id;
  if not found then raise exception 'Stock handover not found'; end if;
  perform 1 from public.partner_profiles
  where id = handover.partner_profile_id for update;
  select * into handover from public.partner_stock_handovers
  where id = p_handover_id for update;
  if not found then raise exception 'Stock handover not found'; end if;
  if handover.reversed_at is not null then raise exception 'This handover was already reversed'; end if;
  current_quantity := public.get_effective_partner_handover_quantity(handover.id)::integer;
  if p_corrected_quantity >= current_quantity then
    raise exception 'A correction must reduce the recorded quantity; record additional cards as a new handover';
  end if;
  select * into allocation from public.partner_stock_movements
  where id = handover.allocation_movement_id and inventory_scope = 'central'
    and movement_type = 'allocated' and recipient_partner_profile_id = handover.partner_profile_id
  for update;
  if not found then raise exception 'The source card allocation could not be verified'; end if;
  perform pg_advisory_xact_lock(781923, 44117);
  quantity_delta := p_corrected_quantity - current_quantity;
  select * into issued_movement from public.partner_stock_movements
  where partner_profile_id = handover.partner_profile_id and inventory_scope = 'partner'
    and movement_type = 'issued'
    and (confirmed_handover_id = handover.id or handover_id = handover.id)
  for update;
  select coalesce(sum(quantity), 0) into partner_balance
  from public.partner_stock_movements
  where partner_profile_id = handover.partner_profile_id and inventory_scope = 'partner';
  resulting_balance := partner_balance;

  insert into public.partner_stock_handover_corrections (
    handover_id, allocation_movement_id, previous_quantity, corrected_quantity,
    quantity_delta, reason, administrator_id, idempotency_key
  ) values (
    handover.id, allocation.id, current_quantity, p_corrected_quantity,
    quantity_delta, btrim(p_reason), p_admin_id, p_idempotency_key
  ) returning id into correction_id;

  if issued_movement.id is not null then
    resulting_balance := partner_balance + quantity_delta;
    insert into public.partner_stock_movements (
      inventory_scope, partner_profile_id, movement_type, quantity, notes,
      handover_correction_id, administrator_id, previous_balance, resulting_balance
    ) values (
      'partner', handover.partner_profile_id, 'adjusted', quantity_delta,
      'Handover ' || handover.id::text || ' correction: ' || btrim(p_reason),
      correction_id, p_admin_id, partner_balance, resulting_balance
    );
  end if;

  select coalesce(sum(quantity), 0) into central_balance
  from public.partner_stock_movements where inventory_scope = 'central';
  insert into public.partner_stock_movements (
    inventory_scope, movement_type, quantity, recipient_partner_profile_id, notes,
    related_movement_id, handover_correction_id, administrator_id,
    previous_balance, resulting_balance
  ) values (
    'central', 'allocation_correction', -quantity_delta, handover.partner_profile_id,
    'Return unhanded cards from handover ' || handover.id::text || ': ' || btrim(p_reason),
    allocation.id, correction_id, p_admin_id, central_balance, central_balance - quantity_delta
  );

  select coalesce(username, email, 'Administrator') into admin_name
  from public.admin_users where id = p_admin_id;
  if p_corrected_quantity = 0 then
    update public.partner_stock_handovers
    set reversed_at = now(), reversed_by = p_admin_id, reversal_note = btrim(p_reason)
    where id = handover.id;
    correction_status := 'reversed';
  elsif handover.partner_discrepancy_reported_at is not null then
    update public.partner_stock_handovers
    set admin_confirmed_at = now(), admin_confirmed_by = p_admin_id,
        admin_confirmation_note = btrim(p_reason)
    where id = handover.id;
    if issued_movement.id is null then
      select coalesce(sum(quantity), 0) into partner_balance
      from public.partner_stock_movements
      where partner_profile_id = handover.partner_profile_id and inventory_scope = 'partner';
      resulting_balance := partner_balance + p_corrected_quantity;
      insert into public.partner_stock_movements (
        inventory_scope, partner_profile_id, movement_type, quantity, notes,
        confirmed_handover_id, administrator_id, previous_balance, resulting_balance
      ) values (
        'partner', handover.partner_profile_id, 'issued', p_corrected_quantity,
        'Discrepancy reconciled and receipt confirmed offline by ' || admin_name || ': ' || btrim(p_reason),
        handover.id, p_admin_id, partner_balance, resulting_balance
      );
    end if;
    correction_status := 'admin_confirmed_offline';
  else
    correction_status := case when issued_movement.id is null
      then 'awaiting_partner' else 'corrected' end;
  end if;

  insert into public.partner_stock_handover_events (
    handover_id, event_type, actor_type, actor_id, details, idempotency_key
  ) values (
    handover.id,
    case when p_corrected_quantity = 0 then 'reversed'
      when handover.partner_discrepancy_reported_at is not null then 'admin_confirmed_offline'
      else 'quantity_corrected' end,
    'admin', p_admin_id,
    jsonb_build_object(
      'previousQuantity', current_quantity, 'correctedQuantity', p_corrected_quantity,
      'quantityDelta', quantity_delta, 'reason', btrim(p_reason),
      'administratorName', admin_name, 'status', correction_status,
      'transactionId', handover.id, 'previousStock', partner_balance,
      'updatedStock', coalesce(resulting_balance, partner_balance)
    ), p_idempotency_key
  );
  insert into public.delivery_team_activity (
    activity_type, actor_id, partner_profile_id, partner_name, details, status
  )
  select 'WildCard manual handover corrected', p_admin_id, partner.id, partner.full_name,
    jsonb_build_object(
      'transactionId', handover.id, 'partnerId', partner.id,
      'previousQuantity', current_quantity, 'correctedQuantity', p_corrected_quantity,
      'quantityDelta', quantity_delta, 'previousStock', coalesce(partner_balance, 0),
      'updatedStock', coalesce(resulting_balance, partner_balance, 0),
      'acknowledgement', correction_status, 'administratorName', admin_name,
      'reason', btrim(p_reason), 'timestamp', now()
    ), correction_status
  from public.partner_profiles partner where partner.id = handover.partner_profile_id;

  return jsonb_build_object(
    'correctionId', correction_id, 'handoverId', handover.id,
    'correctedQuantity', p_corrected_quantity, 'status', correction_status, 'replayed', false
  );
end;
$$;

create or replace function public.get_delivery_team_partner_detail(
  p_admin_id uuid, p_partner_profile_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  result jsonb;
  partner_row public.partner_profiles%rowtype;
  inventory jsonb;
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'view');
  select * into partner_row from public.partner_profiles where id = p_partner_profile_id;
  if not found then raise exception 'Delivery partner not found'; end if;
  inventory := public.get_partner_inventory_summary(partner_row.id);
  select jsonb_build_object(
    'partner', to_jsonb(partner_row) || jsonb_build_object(
      'available_coins', public.delivery_team_available_coins(partner_row.id),
      'remaining_stock', inventory->'available', 'reserved_stock', inventory->'reserved',
      'pending_requests',
        (select count(*) from public.partner_campaign_requests
          where partner_profile_id = partner_row.id and status in ('pending', 'approved')) +
        (select count(*) from public.partner_damage_reports
          where partner_profile_id = partner_row.id and status = 'pending') +
        (select count(*) from public.partner_withdrawal_requests
          where partner_profile_id = partner_row.id and status = 'requested')
    ),
    'coinSummary', public.get_partner_coin_summary(partner_row.id),
    'coinHistory', coalesce((
      select jsonb_agg(to_jsonb(l) order by l.created_at desc, l.id desc)
      from public.partner_coin_ledger l where l.partner_profile_id = partner_row.id
    ), '[]'::jsonb),
    'stockSummary', inventory,
    'stockHistory', coalesce((
      select jsonb_agg(to_jsonb(m) order by m.created_at desc, m.id desc)
      from public.partner_stock_movements m
      where m.partner_profile_id = partner_row.id and m.inventory_scope = 'partner'
    ), '[]'::jsonb),
    'handovers', coalesce((
      select jsonb_agg(
        to_jsonb(h) || jsonb_build_object(
          'effective_quantity', public.get_effective_partner_handover_quantity(h.id),
          'acknowledgement_status', case
            when h.reversed_at is not null then 'reversed'
            when h.acknowledged_at is not null then 'partner_confirmed'
            when h.admin_confirmed_at is not null then 'admin_confirmed_offline'
            when h.partner_discrepancy_reported_at is not null then 'discrepancy_reported'
            else 'awaiting_partner'
          end,
          'administrator_name', coalesce(admin.username, admin.email, 'Administrator'),
          'stock_before', coalesce(
            (select nullif(event.details->>'previousStock', '')::bigint
              from public.partner_stock_handover_events event
              where event.handover_id = h.id
              order by event.created_at, event.id limit 1),
            (select movement.previous_balance from public.partner_stock_movements movement
              where movement.partner_profile_id = h.partner_profile_id
                and (movement.handover_id = h.id or movement.confirmed_handover_id = h.id)
              order by movement.created_at, movement.id limit 1)
          ),
          'stock_after', coalesce(
            (select nullif(event.details->>'resultingStock', '')::bigint
              from public.partner_stock_handover_events event
              where event.handover_id = h.id
              order by event.created_at desc, event.id desc limit 1),
            (select movement.resulting_balance from public.partner_stock_movements movement
              where movement.partner_profile_id = h.partner_profile_id
                and (movement.handover_id = h.id or movement.confirmed_handover_id = h.id)
              order by movement.created_at desc, movement.id desc limit 1)
          ),
          'corrections', coalesce((
            select jsonb_agg(
              to_jsonb(c) || jsonb_build_object(
                'administrator_name', coalesce(correction_admin.username, correction_admin.email, 'Administrator'),
                'stock_before', nullif(correction_event.details->>'previousStock', '')::bigint,
                'stock_after', nullif(correction_event.details->>'updatedStock', '')::bigint
              ) order by c.created_at, c.id
            )
            from public.partner_stock_handover_corrections c
            left join public.admin_users correction_admin on correction_admin.id = c.administrator_id
            left join public.partner_stock_handover_events correction_event
              on correction_event.idempotency_key = c.idempotency_key
            where c.handover_id = h.id
          ), '[]'::jsonb)
        ) order by h.handed_over_at desc, h.id desc
      )
      from public.partner_stock_handovers h
      left join public.admin_users admin on admin.id = h.recorded_by
      where h.partner_profile_id = partner_row.id
    ), '[]'::jsonb),
    'allocationHistory', coalesce((
      select jsonb_agg(to_jsonb(m) || jsonb_build_object(
        'administrator_name', coalesce(admin.username, admin.email, 'Administrator')
      ) order by m.created_at desc, m.id desc)
      from public.partner_stock_movements m
      left join public.admin_users admin on admin.id = m.administrator_id
      where m.inventory_scope = 'central' and m.recipient_partner_profile_id = partner_row.id
        and m.movement_type in ('allocated', 'allocation_reversal', 'allocation_correction')
    ), '[]'::jsonb),
    'assignments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'campaign_id', c.id, 'campaign_name', c.name,
        'campaign_status', c.status, 'area', c.area
      ) order by a.created_at desc)
      from public.partner_campaign_assignments a
      join public.partner_campaigns c on c.id = a.campaign_id
      where a.partner_profile_id = partner_row.id
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

revoke all on function public.admin_record_manual_partner_stock_handover(uuid,uuid,integer,timestamptz,text,text,text,uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.admin_record_manual_partner_stock_handover(uuid,uuid,integer,timestamptz,text,text,text,uuid,text,uuid) to service_role;
revoke all on function public.partner_report_stock_handover_discrepancy(uuid,uuid,integer,text) from public, anon, authenticated;
grant execute on function public.partner_report_stock_handover_discrepancy(uuid,uuid,integer,text) to service_role;
revoke all on function public.admin_correct_partner_stock_handover(uuid,uuid,integer,text,uuid) from public, anon, authenticated;
grant execute on function public.admin_correct_partner_stock_handover(uuid,uuid,integer,text,uuid) to service_role;
revoke all on function public.guard_partner_stock_handover_update() from public, anon, authenticated, service_role;
revoke all on function public.partner_acknowledge_stock_handover(uuid,uuid) from public, anon, authenticated;
grant execute on function public.partner_acknowledge_stock_handover(uuid,uuid) to service_role;

notify pgrst, 'reload schema';
