begin;

alter table public.partner_stock_movements
  add column inventory_scope text not null default 'partner'
    check (inventory_scope in ('central', 'partner')),
  add column recipient_partner_profile_id uuid references public.partner_profiles(id) on delete restrict,
  add column related_movement_id uuid references public.partner_stock_movements(id) on delete restrict,
  add column handover_id uuid;

alter table public.partner_stock_movements
  alter column partner_profile_id drop not null,
  drop constraint if exists partner_stock_movements_movement_type_check,
  add constraint partner_stock_movements_movement_type_check
    check (movement_type in (
      'issued', 'restocked', 'distributed', 'adjusted', 'returned', 'damaged',
      'central_received', 'allocated', 'central_adjusted', 'allocation_reversal'
    )),
  add constraint partner_stock_movements_scope_check check (
    (inventory_scope = 'partner' and partner_profile_id is not null and
      recipient_partner_profile_id is null and movement_type in
        ('issued', 'restocked', 'distributed', 'adjusted', 'returned', 'damaged')) or
    (inventory_scope = 'central' and partner_profile_id is null and assignment_id is null and
      proof_id is null and movement_type in
        ('central_received', 'allocated', 'central_adjusted', 'allocation_reversal'))
  ),
  add constraint partner_stock_movements_central_direction_check check (
    inventory_scope <> 'central' or
    (movement_type = 'central_received' and quantity > 0 and recipient_partner_profile_id is null) or
    (movement_type = 'allocated' and quantity < 0 and recipient_partner_profile_id is not null) or
    (movement_type = 'allocation_reversal' and quantity > 0 and recipient_partner_profile_id is not null) or
    (movement_type = 'central_adjusted' and quantity <> 0 and recipient_partner_profile_id is null)
  );

create table public.partner_stock_handovers (
  id uuid primary key default gen_random_uuid(),
  allocation_movement_id uuid not null references public.partner_stock_movements(id) on delete restrict,
  partner_profile_id uuid not null references public.partner_profiles(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  handed_over_at timestamptz not null,
  recorded_by uuid not null references public.admin_users(id) on delete restrict,
  note text not null check (char_length(btrim(note)) between 3 and 500),
  idempotency_key uuid not null unique,
  acknowledged_at timestamptz,
  acknowledged_by uuid references public.partner_profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  check ((acknowledged_at is null) = (acknowledged_by is null))
);

alter table public.partner_stock_handovers enable row level security;
revoke all on public.partner_stock_handovers from public, anon, authenticated, service_role;
grant select on public.partner_stock_handovers to service_role;

create function public.guard_partner_stock_handover_update()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if old.acknowledged_at is not null or new.acknowledged_at is null or
    new.acknowledged_by is distinct from old.partner_profile_id or
    row(new.id, new.allocation_movement_id, new.partner_profile_id, new.quantity,
      new.handed_over_at, new.recorded_by, new.note, new.idempotency_key, new.created_at)
      is distinct from
    row(old.id, old.allocation_movement_id, old.partner_profile_id, old.quantity,
      old.handed_over_at, old.recorded_by, old.note, old.idempotency_key, old.created_at) then
    raise exception 'A stock handover is immutable except for its one-time partner acknowledgement';
  end if;
  return new;
end;
$$;
create trigger partner_stock_handovers_immutable_update
  before update on public.partner_stock_handovers
  for each row execute function public.guard_partner_stock_handover_update();
revoke all on function public.guard_partner_stock_handover_update() from public, anon, authenticated, service_role;

alter table public.partner_stock_movements
  add constraint partner_stock_movements_handover_fk
    foreign key (handover_id) references public.partner_stock_handovers(id) on delete restrict;
create unique index partner_stock_movements_handover_unique
  on public.partner_stock_movements (handover_id) where handover_id is not null;
create index partner_stock_movements_scope_recent
  on public.partner_stock_movements (inventory_scope, created_at desc);
create unique index partner_stock_movements_single_partner_reversal
  on public.partner_stock_movements (related_movement_id)
  where inventory_scope = 'partner' and movement_type = 'adjusted' and related_movement_id is not null;
create unique index partner_stock_movements_single_central_reversal
  on public.partner_stock_movements (related_movement_id)
  where inventory_scope = 'central' and movement_type in ('central_adjusted', 'allocation_reversal')
    and related_movement_id is not null;
create unique index partner_stock_movements_return_receipt_link
  on public.partner_stock_movements (related_movement_id)
  where inventory_scope = 'central' and movement_type = 'central_received' and related_movement_id is not null;
create index partner_stock_handovers_partner_recent
  on public.partner_stock_handovers (partner_profile_id, created_at desc);

alter table public.partner_proofs add column submission_ip inet;
alter table public.partner_proof_revisions add column submission_ip inet;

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
  if new.inventory_scope = 'central' then
    perform pg_advisory_xact_lock(781923, 44117);
    if new.movement_type = 'central_received' and new.related_movement_id is not null and not exists (
      select 1 from public.partner_stock_movements returned
      where returned.id = new.related_movement_id and returned.inventory_scope = 'partner'
        and returned.movement_type = 'returned' and returned.quantity = -new.quantity
    ) then
      raise exception 'A linked central receipt must match one partner return';
    end if;
    select coalesce(sum(quantity), 0) into current_balance
    from public.partner_stock_movements where inventory_scope = 'central';
    if new.movement_type in ('allocated', 'central_adjusted') and current_balance + new.quantity < 0 then
      raise exception 'Central WildCard stock cannot become negative';
    end if;
    if new.movement_type = 'allocated' and not exists (
      select 1 from public.partner_profiles
      where id = new.recipient_partner_profile_id and status = 'active'
    ) then
      raise exception 'Active delivery partner not found';
    end if;
    if new.movement_type = 'allocation_reversal' then
      if new.related_movement_id is null or not exists (
        select 1 from public.partner_stock_movements original
        where original.id = new.related_movement_id and original.inventory_scope = 'central'
          and original.movement_type = 'allocated'
          and original.recipient_partner_profile_id = new.recipient_partner_profile_id
      ) then
        raise exception 'An allocation reversal must link to the same partner allocation';
      end if;
      if new.quantity <> (
        select abs(original.quantity) - coalesce((
          select sum(h.quantity) from public.partner_stock_handovers h
          where h.allocation_movement_id = original.id
        ), 0) - coalesce((
          select sum(reversal.quantity) from public.partner_stock_movements reversal
          where reversal.related_movement_id = original.id
            and reversal.movement_type = 'allocation_reversal'
        ), 0)
        from public.partner_stock_movements original where original.id = new.related_movement_id
      ) then
        raise exception 'An allocation reversal must cancel exactly the unhanded quantity';
      end if;
    end if;
    return new;
  end if;

  perform 1 from public.partner_profiles where id = new.partner_profile_id for update;
  if not found then raise exception 'Delivery partner not found'; end if;
  if new.assignment_id is not null then
    select partner_profile_id into assignment_partner_id
    from public.partner_campaign_assignments where id = new.assignment_id;
    if assignment_partner_id is distinct from new.partner_profile_id then
      raise exception 'Campaign assignment does not belong to this partner';
    end if;
  end if;
  if new.movement_type in ('issued', 'restocked') and new.quantity not between 1 and 100 then
    raise exception 'An issue or restock transaction must contain between 1 and 100 WildCards';
  end if;
  if new.movement_type = 'distributed' and
    (new.quantity <> -1 or new.proof_id is null or not exists (
      select 1 from public.partner_proofs
      where id = new.proof_id and partner_profile_id = new.partner_profile_id
        and assignment_id is not distinct from new.assignment_id and status = 'pending'
    )) then
    raise exception 'A delivery movement must consume one reserved pending proof';
  end if;
  if new.movement_type = 'damaged' and new.quantity >= 0 then
    raise exception 'A damage movement must remove physical stock';
  end if;
  if new.handover_id is not null and (new.movement_type <> 'issued' or new.quantity <= 0 or not exists (
    select 1 from public.partner_stock_handovers h
    where h.id = new.handover_id and h.partner_profile_id = new.partner_profile_id
      and h.quantity = new.quantity and h.acknowledged_by = new.partner_profile_id
  )) then
    raise exception 'A received stock movement must match an acknowledged handover';
  end if;
  select coalesce(sum(quantity), 0) into current_balance
  from public.partner_stock_movements
  where partner_profile_id = new.partner_profile_id and inventory_scope = 'partner';
  select public.delivery_team_reserved_proof_count(new.partner_profile_id) into reserved_count;
  if new.quantity < 0 and new.movement_type <> 'distributed' and
    current_balance + new.quantity < reserved_count then
    raise exception 'This movement would consume stock reserved for pending proofs';
  end if;
  if new.movement_type = 'distributed' and current_balance < reserved_count then
    raise exception 'A reserved WildCard is not backed by physical stock';
  end if;
  return new;
end;
$$;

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

create or replace function public.admin_allocate_partner_stock(
  p_admin_id uuid, p_partner_profile_id uuid, p_quantity integer, p_reason text, p_idempotency_key uuid
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  prior public.partner_stock_movements%rowtype;
  central_balance bigint;
  movement_id uuid;
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'edit');
  if p_quantity not between 1 and 1000 or char_length(btrim(coalesce(p_reason, ''))) not between 3 and 500
    or p_idempotency_key is null then raise exception 'Invalid stock allocation'; end if;
  perform pg_advisory_xact_lock(781923, 44117);
  select * into prior from public.partner_stock_movements where idempotency_key = p_idempotency_key;
  if found then
    if prior.inventory_scope <> 'central' or prior.movement_type <> 'allocated' or
      prior.recipient_partner_profile_id <> p_partner_profile_id or prior.quantity <> -p_quantity or
      prior.notes <> btrim(p_reason) or prior.administrator_id <> p_admin_id then
      raise exception 'Idempotency key was reused with different details';
    end if;
    return prior.id;
  end if;
  if not exists (select 1 from public.partner_profiles where id = p_partner_profile_id and status = 'active')
    then raise exception 'Active delivery partner not found'; end if;
  select coalesce(sum(quantity), 0) into central_balance
  from public.partner_stock_movements where inventory_scope = 'central';
  if central_balance < p_quantity then raise exception 'Insufficient central WildCard stock'; end if;
  insert into public.partner_stock_movements (
    inventory_scope, movement_type, quantity, recipient_partner_profile_id, notes,
    administrator_id, previous_balance, resulting_balance, idempotency_key
  ) values (
    'central', 'allocated', -p_quantity, p_partner_profile_id, btrim(p_reason),
    p_admin_id, central_balance, central_balance - p_quantity, p_idempotency_key
  ) returning id into movement_id;
  return movement_id;
end;
$$;

create or replace function public.admin_record_partner_stock_handover(
  p_admin_id uuid, p_allocation_movement_id uuid, p_quantity integer, p_handed_over_at timestamptz,
  p_note text, p_idempotency_key uuid
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  allocation public.partner_stock_movements%rowtype;
  prior public.partner_stock_handovers%rowtype;
  handed_quantity bigint;
  handover_id uuid;
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'edit');
  if p_quantity < 1 or p_handed_over_at is null or p_handed_over_at > now() + interval '5 minutes'
    or char_length(btrim(coalesce(p_note, ''))) not between 3 and 500 or p_idempotency_key is null
    then raise exception 'Invalid stock handover'; end if;
  select * into allocation from public.partner_stock_movements
  where id = p_allocation_movement_id and inventory_scope = 'central' and movement_type = 'allocated'
  for update;
  if not found then raise exception 'Stock allocation not found'; end if;
  select * into prior from public.partner_stock_handovers where idempotency_key = p_idempotency_key;
  if found then
    if prior.allocation_movement_id <> allocation.id or
      prior.partner_profile_id <> allocation.recipient_partner_profile_id or
      prior.quantity <> p_quantity or prior.handed_over_at <> p_handed_over_at or
      prior.note <> btrim(p_note) or prior.recorded_by <> p_admin_id then
      raise exception 'Idempotency key was reused with different handover details';
    end if;
    return prior.id;
  end if;
  select coalesce(sum(h.quantity), 0) + coalesce((
    select sum(reversal.quantity) from public.partner_stock_movements reversal
    where reversal.related_movement_id = allocation.id and reversal.movement_type = 'allocation_reversal'
  ), 0) into handed_quantity
  from public.partner_stock_handovers h where h.allocation_movement_id = allocation.id;
  if handed_quantity + p_quantity > abs(allocation.quantity) then
    raise exception 'Handover quantity exceeds the unhanded allocation';
  end if;
  insert into public.partner_stock_handovers (
    allocation_movement_id, partner_profile_id, quantity, handed_over_at, recorded_by, note, idempotency_key
  ) values (
    allocation.id, allocation.recipient_partner_profile_id, p_quantity, p_handed_over_at,
    p_admin_id, btrim(p_note), p_idempotency_key
  ) returning id into handover_id;
  return handover_id;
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
begin
  perform 1 from public.partner_profiles
  where id = p_partner_profile_id and status = 'active' for update;
  if not found then raise exception 'Active delivery partner not found'; end if;
  select * into handover from public.partner_stock_handovers
  where id = p_handover_id and partner_profile_id = p_partner_profile_id for update;
  if not found then raise exception 'Stock handover not found'; end if;
  if handover.acknowledged_at is not null then return 'acknowledged'; end if;
  update public.partner_stock_handovers
  set acknowledged_at = now(), acknowledged_by = p_partner_profile_id
  where id = handover.id;
  select coalesce(sum(quantity), 0) into prior_balance
  from public.partner_stock_movements
  where partner_profile_id = p_partner_profile_id and inventory_scope = 'partner';
  insert into public.partner_stock_movements (
    inventory_scope, partner_profile_id, movement_type, quantity, notes, handover_id,
    administrator_id, previous_balance, resulting_balance
  ) values (
    'partner', p_partner_profile_id, 'issued', handover.quantity,
    'WildCard receipt acknowledged by partner', handover.id, handover.recorded_by,
    prior_balance, prior_balance + handover.quantity
  );
  return 'acknowledged';
end;
$$;

create function public.admin_reverse_partner_stock_allocation(
  p_admin_id uuid, p_allocation_movement_id uuid, p_reason text, p_idempotency_key uuid
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  allocation public.partner_stock_movements%rowtype;
  prior public.partner_stock_movements%rowtype;
  remaining_quantity bigint;
  central_balance bigint;
  movement_id uuid;
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'edit');
  if char_length(btrim(coalesce(p_reason, ''))) not between 3 and 500 or p_idempotency_key is null then
    raise exception 'A reason and idempotency key are required';
  end if;
  select * into allocation from public.partner_stock_movements
  where id = p_allocation_movement_id and inventory_scope = 'central' and movement_type = 'allocated'
  for update;
  if not found then raise exception 'Stock allocation not found'; end if;
  perform pg_advisory_xact_lock(hashtext(p_idempotency_key::text));
  select * into prior from public.partner_stock_movements where idempotency_key = p_idempotency_key;
  if found then
    if prior.inventory_scope <> 'central' or prior.movement_type <> 'allocation_reversal' or
      prior.related_movement_id <> allocation.id or prior.notes <> btrim(p_reason) or
      prior.administrator_id <> p_admin_id then
      raise exception 'Idempotency key was reused with different allocation-reversal details';
    end if;
    return prior.id;
  end if;
  if exists (select 1 from public.partner_stock_movements
    where related_movement_id = allocation.id and movement_type = 'allocation_reversal') then
    raise exception 'This allocation has already been reversed';
  end if;
  select abs(allocation.quantity) - coalesce((
    select sum(h.quantity) from public.partner_stock_handovers h where h.allocation_movement_id = allocation.id
  ), 0) into remaining_quantity;
  if remaining_quantity <= 0 then raise exception 'No unhanded allocation remains to reverse'; end if;
  perform pg_advisory_xact_lock(781923, 44117);
  select coalesce(sum(quantity), 0) into central_balance
  from public.partner_stock_movements where inventory_scope = 'central';
  insert into public.partner_stock_movements (
    inventory_scope, movement_type, quantity, recipient_partner_profile_id, notes,
    administrator_id, previous_balance, resulting_balance, related_movement_id, idempotency_key
  ) values (
    'central', 'allocation_reversal', remaining_quantity, allocation.recipient_partner_profile_id,
    btrim(p_reason), p_admin_id, central_balance, central_balance + remaining_quantity,
    allocation.id, p_idempotency_key
  ) returning id into movement_id;
  return movement_id;
end;
$$;

create or replace function public.admin_adjust_partner_stock(
  p_admin_id uuid, p_partner_profile_id uuid, p_quantity integer, p_reason text,
  p_related_movement_id uuid, p_idempotency_key uuid
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  prior public.partner_stock_movements%rowtype;
  original public.partner_stock_movements%rowtype;
  previous_balance bigint;
  movement_id uuid;
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'edit');
  if p_quantity = 0 or abs(p_quantity) > 10000 or p_related_movement_id is null or
    char_length(btrim(coalesce(p_reason, ''))) not between 3 and 500 or p_idempotency_key is null
    then raise exception 'A linked adjustment, bounded quantity, and reason are required'; end if;
  perform 1 from public.partner_profiles where id = p_partner_profile_id for update;
  if not found then raise exception 'Delivery partner not found'; end if;
  perform pg_advisory_xact_lock(hashtext(p_idempotency_key::text));
  select * into prior from public.partner_stock_movements where idempotency_key = p_idempotency_key;
  if found then
    if prior.inventory_scope <> 'partner' or prior.partner_profile_id <> p_partner_profile_id or
      prior.movement_type <> 'adjusted' or prior.quantity <> p_quantity or
      prior.notes <> btrim(p_reason) or prior.related_movement_id <> p_related_movement_id or
      prior.administrator_id <> p_admin_id then
      raise exception 'Idempotency key was reused with different adjustment details';
    end if;
    return prior.id;
  end if;
  select * into original from public.partner_stock_movements
  where id = p_related_movement_id and inventory_scope = 'partner'
    and partner_profile_id = p_partner_profile_id
    and movement_type not in ('distributed', 'returned')
  for update;
  if not found or p_quantity <> -original.quantity then
    raise exception 'A stock correction must exactly reverse one movement for the same partner';
  end if;
  select coalesce(sum(quantity), 0) into previous_balance from public.partner_stock_movements
  where inventory_scope = 'partner' and partner_profile_id = p_partner_profile_id;
  if previous_balance + p_quantity < public.delivery_team_reserved_proof_count(p_partner_profile_id) then
    raise exception 'Adjustment would consume stock reserved for pending proofs'; end if;
  insert into public.partner_stock_movements (
    inventory_scope, partner_profile_id, movement_type, quantity, notes, related_movement_id,
    administrator_id, previous_balance, resulting_balance, idempotency_key
  ) values (
    'partner', p_partner_profile_id, 'adjusted', p_quantity, btrim(p_reason), p_related_movement_id,
    p_admin_id, previous_balance, previous_balance + p_quantity, p_idempotency_key
  ) returning id into movement_id;
  return movement_id;
end;
$$;

create function public.admin_record_partner_stock_movement(
  p_admin_id uuid, p_partner_profile_id uuid, p_assignment_id uuid,
  p_movement_type text, p_quantity integer, p_notes text, p_idempotency_key uuid
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  prior public.partner_stock_movements%rowtype;
  previous_balance bigint;
  central_balance bigint;
  movement_id uuid;
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'edit');
  if p_movement_type not in ('returned', 'damaged') or p_quantity not between -10000 and -1 or
    char_length(btrim(coalesce(p_notes, ''))) not between 3 and 500 or p_idempotency_key is null then
    raise exception 'Enter a valid partner return or damage movement with a reason';
  end if;
  if p_movement_type = 'returned' then
    perform pg_advisory_xact_lock(781923, 44117);
  end if;
  perform 1 from public.partner_profiles where id = p_partner_profile_id for update;
  if not found then raise exception 'Delivery partner not found'; end if;
  select * into prior from public.partner_stock_movements where idempotency_key = p_idempotency_key;
  if found then
    if prior.inventory_scope <> 'partner' or prior.partner_profile_id <> p_partner_profile_id or
      prior.assignment_id is distinct from p_assignment_id or prior.movement_type <> p_movement_type or
      prior.quantity <> p_quantity or prior.notes <> btrim(p_notes) or prior.administrator_id <> p_admin_id then
      raise exception 'Idempotency key was reused with different stock movement details';
    end if;
    return prior.id;
  end if;
  select coalesce(sum(quantity), 0) into previous_balance
  from public.partner_stock_movements
  where partner_profile_id = p_partner_profile_id and inventory_scope = 'partner';
  insert into public.partner_stock_movements (
    inventory_scope, partner_profile_id, assignment_id, movement_type, quantity, notes,
    administrator_id, previous_balance, resulting_balance, idempotency_key
  ) values (
    'partner', p_partner_profile_id, p_assignment_id, p_movement_type, p_quantity, btrim(p_notes),
    p_admin_id, previous_balance, previous_balance + p_quantity, p_idempotency_key
  ) returning id into movement_id;
  if p_movement_type = 'returned' then
    select coalesce(sum(quantity), 0) into central_balance
    from public.partner_stock_movements where inventory_scope = 'central';
    insert into public.partner_stock_movements (
      inventory_scope, movement_type, quantity, notes, related_movement_id,
      administrator_id, previous_balance, resulting_balance
    ) values (
      'central', 'central_received', -p_quantity,
      'Partner return ' || movement_id::text || ': ' || btrim(p_notes), movement_id,
      p_admin_id, central_balance, central_balance - p_quantity
    );
  end if;
  return movement_id;
end;
$$;

create function public.admin_reverse_partner_stock_return(
  p_admin_id uuid, p_return_movement_id uuid, p_reason text, p_idempotency_key uuid
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  original public.partner_stock_movements%rowtype;
  central_receipt public.partner_stock_movements%rowtype;
  prior public.partner_stock_movements%rowtype;
  partner_balance bigint;
  central_balance bigint;
  movement_id uuid;
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'edit');
  if char_length(btrim(coalesce(p_reason, ''))) not between 3 and 500 or p_idempotency_key is null then
    raise exception 'A reason and idempotency key are required';
  end if;
  perform pg_advisory_xact_lock(781923, 44117);
  select * into prior from public.partner_stock_movements where idempotency_key = p_idempotency_key;
  if found then
    if prior.inventory_scope <> 'partner' or prior.movement_type <> 'adjusted' or
      prior.related_movement_id <> p_return_movement_id or prior.notes <> btrim(p_reason) or
      prior.administrator_id <> p_admin_id then
      raise exception 'Idempotency key was reused with different return-correction details';
    end if;
    return prior.id;
  end if;
  select * into original from public.partner_stock_movements
  where id = p_return_movement_id and inventory_scope = 'partner'
    and movement_type = 'returned' and quantity < 0
  for update;
  if not found then raise exception 'Partner return movement not found'; end if;
  if exists (
    select 1 from public.partner_stock_movements
    where inventory_scope = 'partner' and movement_type = 'adjusted'
      and related_movement_id = original.id
  ) then raise exception 'This partner return has already been reversed'; end if;
  select * into central_receipt from public.partner_stock_movements
  where inventory_scope = 'central' and movement_type = 'central_received'
    and related_movement_id = original.id
  for update;
  if not found then raise exception 'This legacy return has no linked central receipt to reverse'; end if;
  perform 1 from public.partner_profiles where id = original.partner_profile_id for update;
  select coalesce(sum(quantity), 0) into partner_balance
  from public.partner_stock_movements
  where inventory_scope = 'partner' and partner_profile_id = original.partner_profile_id;
  select coalesce(sum(quantity), 0) into central_balance
  from public.partner_stock_movements where inventory_scope = 'central';
  if central_balance + original.quantity < 0 then
    raise exception 'Central stock no longer contains enough returned cards to reverse this return';
  end if;
  insert into public.partner_stock_movements (
    inventory_scope, partner_profile_id, movement_type, quantity, notes, related_movement_id,
    administrator_id, previous_balance, resulting_balance, idempotency_key
  ) values (
    'partner', original.partner_profile_id, 'adjusted', -original.quantity, btrim(p_reason), original.id,
    p_admin_id, partner_balance, partner_balance - original.quantity, p_idempotency_key
  ) returning id into movement_id;
  insert into public.partner_stock_movements (
    inventory_scope, movement_type, quantity, notes, related_movement_id,
    administrator_id, previous_balance, resulting_balance
  ) values (
    'central', 'central_adjusted', original.quantity,
    'Reversal of partner return ' || original.id::text || ': ' || btrim(p_reason), central_receipt.id,
    p_admin_id, central_balance, central_balance + original.quantity
  );
  return movement_id;
end;
$$;

create or replace function public.admin_record_central_stock(
  p_admin_id uuid, p_quantity integer, p_reason text, p_idempotency_key uuid,
  p_related_movement_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  prior public.partner_stock_movements%rowtype;
  original public.partner_stock_movements%rowtype;
  central_balance bigint;
  movement_id uuid;
  movement_type text;
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'edit');
  if p_quantity = 0 or abs(p_quantity) > 10000 or
    char_length(btrim(coalesce(p_reason, ''))) not between 3 and 500 or p_idempotency_key is null then
    raise exception 'Enter a bounded central stock quantity and reason';
  end if;
  if p_related_movement_id is null then
    if p_quantity < 1 then raise exception 'A central stock decrease must reference the movement being corrected'; end if;
    movement_type := 'central_received';
  else
    select source_movement.* into original from public.partner_stock_movements source_movement
    where source_movement.id = p_related_movement_id and source_movement.inventory_scope = 'central'
      and source_movement.movement_type in ('central_received', 'central_adjusted')
      and source_movement.quantity = -p_quantity
    for update;
    if not found then
      raise exception 'A central correction must exactly reverse one central receipt or adjustment';
    end if;
    if original.movement_type = 'central_received' and original.related_movement_id is not null then
      raise exception 'A receipt paired with a partner return must be reversed through the partner return workflow';
    end if;
    movement_type := 'central_adjusted';
  end if;
  perform pg_advisory_xact_lock(781923, 44117);
  select * into prior from public.partner_stock_movements where idempotency_key = p_idempotency_key;
  if found then
    if prior.inventory_scope <> 'central' or prior.movement_type <> movement_type or
      prior.quantity <> p_quantity or prior.notes <> btrim(p_reason) or
      prior.related_movement_id is distinct from p_related_movement_id or prior.administrator_id <> p_admin_id then
      raise exception 'Idempotency key was reused with different details';
    end if;
    return prior.id;
  end if;
  select coalesce(sum(quantity), 0) into central_balance
  from public.partner_stock_movements where inventory_scope = 'central';
  if central_balance + p_quantity < 0 then raise exception 'Central WildCard stock cannot become negative'; end if;
  insert into public.partner_stock_movements (
    inventory_scope, movement_type, quantity, notes, related_movement_id,
    administrator_id, previous_balance, resulting_balance, idempotency_key
  ) values (
    'central', movement_type, p_quantity, btrim(p_reason), p_related_movement_id,
    p_admin_id, central_balance, central_balance + p_quantity, p_idempotency_key
  ) returning id into movement_id;
  return movement_id;
end;
$$;

create or replace function public.get_delivery_team_cards_operations(
  p_admin_id uuid, p_search text default '', p_page integer default 1, p_page_size integer default 25
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare result jsonb;
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'view');
  if p_page < 1 or p_page_size not between 1 and 100 then raise exception 'Invalid stock page'; end if;
  with partners as (
    select p.id, p.full_name, p.status, public.get_partner_inventory_summary(p.id) as inventory
    from public.partner_profiles p
    where coalesce(p_search, '') = '' or p.full_name ilike '%' || p_search || '%' or p.id::text ilike '%' || p_search || '%'
  ),
  rows as (
    select *, count(*) over () as full_count from partners
    order by full_name, id limit p_page_size offset (p_page - 1) * p_page_size
  ),
  handovers as (
    select h.id, h.partner_profile_id, p.full_name as partner_name, h.quantity,
      h.handed_over_at, h.note, h.recorded_by, h.acknowledged_at, h.allocation_movement_id
    from public.partner_stock_handovers h
    join public.partner_profiles p on p.id = h.partner_profile_id
    where h.acknowledged_at is null
    order by h.handed_over_at desc, h.id
    limit 100
  ),
  allocations as (
    select m.id, m.recipient_partner_profile_id as partner_profile_id,
      p.full_name as partner_name, abs(m.quantity)::bigint as allocated,
      coalesce(sum(h.quantity), 0)::bigint as handed_over,
      (abs(m.quantity) - coalesce(sum(h.quantity), 0) - coalesce((
        select sum(reversal.quantity) from public.partner_stock_movements reversal
        where reversal.related_movement_id = m.id and reversal.movement_type = 'allocation_reversal'
      ), 0))::bigint as remaining,
      m.created_at
    from public.partner_stock_movements m
    join public.partner_profiles p on p.id = m.recipient_partner_profile_id
    left join public.partner_stock_handovers h on h.allocation_movement_id = m.id
    where m.inventory_scope = 'central' and m.movement_type = 'allocated'
    group by m.id, p.full_name
    having abs(m.quantity) > coalesce(sum(h.quantity), 0) + coalesce((
      select sum(reversal.quantity) from public.partner_stock_movements reversal
      where reversal.related_movement_id = m.id and reversal.movement_type = 'allocation_reversal'
    ), 0)
    order by m.created_at desc, m.id
    limit 100
  )
  select jsonb_build_object(
    'centralAvailable', coalesce((select sum(quantity) from public.partner_stock_movements where inventory_scope = 'central'), 0),
    'centralStockRecorded', exists (
      select 1 from public.partner_stock_movements where inventory_scope = 'central'
    ),
    'allocatedPendingHandover', coalesce((
      select sum(abs(m.quantity) - coalesce((
        select sum(h.quantity) from public.partner_stock_handovers h where h.allocation_movement_id = m.id
      ), 0) - coalesce((
        select sum(reversal.quantity) from public.partner_stock_movements reversal
        where reversal.related_movement_id = m.id and reversal.movement_type = 'allocation_reversal'
      ), 0)) from public.partner_stock_movements m
      where m.inventory_scope = 'central' and m.movement_type = 'allocated'
    ), 0),
    'pendingAcknowledgements', (select count(*) from public.partner_stock_handovers where acknowledged_at is null),
    'partnersTotal', (select count(*) from partners),
    'partners', coalesce((select jsonb_agg(
      jsonb_build_object(
        'id', r.id, 'name', r.full_name, 'status', r.status,
        'available', r.inventory->'available', 'reserved', r.inventory->'reserved',
        'delivered', r.inventory->'delivered', 'returned', r.inventory->'returned',
        'damaged', r.inventory->'damaged',
        'legacyHandoverUnknown', (
          select coalesce(sum(m.quantity + coalesce((
            select sum(adjustment.quantity) from public.partner_stock_movements adjustment
            where adjustment.inventory_scope = 'partner' and adjustment.movement_type = 'adjusted'
              and adjustment.related_movement_id = m.id
          ), 0)), 0) from public.partner_stock_movements m
          where m.partner_profile_id = r.id and m.inventory_scope = 'partner'
            and m.movement_type in ('issued', 'restocked') and m.handover_id is null
        )
      ) order by r.full_name, r.id
    ) from rows r), '[]'::jsonb),
    'partnerOptions', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name, 'status', p.status) order by p.full_name, p.id)
      from public.partner_profiles p), '[]'::jsonb),
    'allocations', coalesce((select jsonb_agg(to_jsonb(a)) from allocations a), '[]'::jsonb),
    'handovers', coalesce((select jsonb_agg(to_jsonb(h)) from handovers h), '[]'::jsonb),
    'centralMovements', coalesce((
      select jsonb_agg(to_jsonb(m) order by m.created_at desc, m.id desc)
      from (
        select id, movement_type, quantity, notes, related_movement_id, created_at
        from public.partner_stock_movements
        where inventory_scope = 'central'
        order by created_at desc, id desc
        limit 100
      ) m
    ), '[]'::jsonb),
    'total', coalesce((select max(full_count) from rows), (select count(*) from partners))
  ) into result;
  return result;
end;
$$;

create or replace function public.get_delivery_team_partners_by_state(
  p_admin_id uuid, p_state text, p_search text, p_status text, p_page integer, p_page_size integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare result jsonb;
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'view');
  if p_state is null or length(p_state) > 100 or p_status not in ('all','active','pending','disabled')
    or p_page not between 1 and 100000 or p_page_size not between 1 and 100 then
    raise exception 'Invalid Delivery Team partner filters';
  end if;
  with filtered as (
    select p.*, u.email authenticated_email from public.partner_profiles p
    join auth.users u on u.id = p.id
    where (p_status = 'all' or p.status = p_status)
      and (p_state = 'all' or (p_state = 'unselected' and p.state is null) or p.state = p_state)
      and (coalesce(p_search, '') = '' or p.full_name ilike '%' || p_search || '%'
        or coalesce(u.email, '') ilike '%' || p_search || '%'
        or p.mobile_number ilike '%' || p_search || '%' or p.id::text ilike '%' || p_search || '%'
        or coalesce(p.state, '') ilike '%' || p_search || '%'
        or exists (select 1 from unnest(p.preferred_delivery_areas) a where a ilike '%' || p_search || '%'))
  ),
  page_rows as (
    select p.*, count(*) over () full_count, public.delivery_team_available_coins(p.id) available_coins,
      (inventory.summary->>'available')::bigint remaining_stock,
      (inventory.summary->>'reserved')::bigint reserved_stock,
      (inventory.summary->>'totalReceived')::bigint total_received_stock,
      (inventory.summary->>'delivered')::bigint delivered_stock,
      (inventory.summary->>'damaged')::bigint damaged_stock,
      (inventory.summary->>'returned')::bigint returned_stock,
      (select count(*) from public.partner_campaign_requests r where r.partner_profile_id=p.id and r.status in ('pending','approved'))
        + (select count(*) from public.partner_damage_reports d where d.partner_profile_id=p.id and d.status='pending')
        + (select count(*) from public.partner_withdrawal_requests w where w.partner_profile_id=p.id and w.status='requested') pending_requests,
      ca.id assignment_id, c.id campaign_id, c.name campaign_name, c.area campaign_area, c.status campaign_status,
      greatest(p.last_login_at,
        (select max(pr.submitted_at) from public.partner_proofs pr where pr.partner_profile_id=p.id),
        (select max(sm.created_at) from public.partner_stock_movements sm where sm.partner_profile_id=p.id),
        (select max(cl.created_at) from public.partner_coin_ledger cl where cl.partner_profile_id=p.id),
        (select max(cr.created_at) from public.partner_campaign_requests cr where cr.partner_profile_id=p.id),
        (select max(dr.created_at) from public.partner_damage_reports dr where dr.partner_profile_id=p.id),
        (select max(wr.created_at) from public.partner_withdrawal_requests wr where wr.partner_profile_id=p.id)) last_activity
    from filtered p
    left join lateral (select a.id,a.campaign_id from public.partner_campaign_assignments a
      where a.partner_profile_id=p.id and a.active=true order by a.created_at desc limit 1) ca on true
    left join public.partner_campaigns c on c.id=ca.campaign_id
    cross join lateral (select public.get_partner_inventory_summary(p.id) summary) inventory
    order by p.created_at desc,p.id limit p_page_size offset (p_page-1)*p_page_size
  )
  select jsonb_build_object(
    'total',coalesce((select max(full_count) from page_rows),(select count(*) from filtered)),
    'partners',coalesce((select jsonb_agg(to_jsonb(r)-'full_count' order by r.created_at desc,r.id) from page_rows r),'[]'::jsonb)
  ) into result;
  return result;
end;
$$;

create or replace function public.get_delivery_team_partner_detail(p_admin_id uuid,p_partner_profile_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare result jsonb; partner_row public.partner_profiles%rowtype; inventory jsonb;
begin
  perform public.assert_delivery_team_admin(p_admin_id,'view');
  select * into partner_row from public.partner_profiles where id=p_partner_profile_id;
  if not found then raise exception 'Delivery partner not found'; end if;
  inventory := public.get_partner_inventory_summary(partner_row.id);
  select jsonb_build_object(
    'partner',to_jsonb(partner_row)||jsonb_build_object(
      'available_coins',public.delivery_team_available_coins(partner_row.id),
      'remaining_stock',inventory->'available','reserved_stock',inventory->'reserved',
      'pending_requests',(select count(*) from public.partner_campaign_requests where partner_profile_id=partner_row.id and status in ('pending','approved'))
        +(select count(*) from public.partner_damage_reports where partner_profile_id=partner_row.id and status='pending')
        +(select count(*) from public.partner_withdrawal_requests where partner_profile_id=partner_row.id and status='requested')),
    'coinSummary',public.get_partner_coin_summary(partner_row.id),
    'coinHistory',coalesce((select jsonb_agg(to_jsonb(l) order by l.created_at desc,l.id desc) from public.partner_coin_ledger l where l.partner_profile_id=partner_row.id),'[]'::jsonb),
    'stockSummary',inventory,
    'stockHistory',coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at desc,m.id desc)
      from public.partner_stock_movements m where m.partner_profile_id=partner_row.id and m.inventory_scope='partner'),'[]'::jsonb),
    'handovers',coalesce((select jsonb_agg(to_jsonb(h) order by h.handed_over_at desc,h.id desc)
      from public.partner_stock_handovers h where h.partner_profile_id=partner_row.id),'[]'::jsonb),
    'assignments',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'campaign_id',c.id,'campaign_name',c.name,'campaign_status',c.status,'area',c.area) order by a.created_at desc)
      from public.partner_campaign_assignments a join public.partner_campaigns c on c.id=a.campaign_id where a.partner_profile_id=partner_row.id),'[]'::jsonb)
  ) into result;
  return result;
end;
$$;

create or replace function public.get_delivery_team_delivery_history(
  p_admin_id uuid, p_status text default 'approved', p_search text default '',
  p_partner_profile_id uuid default null, p_campaign_id uuid default null,
  p_from_date date default null, p_to_date date default null,
  p_page integer default 1, p_page_size integer default 25
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare result jsonb;
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'view');
  if p_status not in ('approved','pending','rejected','needs_correction','correction_requested','all')
    or p_page not between 1 and 100000 or p_page_size not between 1 and 100
    or (p_from_date is not null and p_to_date is not null and p_from_date > p_to_date) then
    raise exception 'Invalid delivery history filters';
  end if;
  with filtered as (
    select proof.id, proof.partner_profile_id, profile.full_name as partner_name,
      proof.campaign_id, coalesce(campaign.name, 'Independent distribution') as campaign_name,
      proof.status, proof.submitted_at, proof.reviewed_at, proof.coins,
      coalesce(revision.delivery_address, proof.delivery_address) as delivery_address,
      coalesce(revision.photo_path, proof.photo_path) as photo_path,
      coalesce(reward.reward_amount, 0) as approved_reward,
      coalesce(reward.was_reversed, false) as reward_reversed
    from public.partner_proofs proof
    join public.partner_profiles profile on profile.id = proof.partner_profile_id
    left join public.partner_campaigns campaign on campaign.id = proof.campaign_id
    left join public.partner_proof_revisions revision on revision.id = proof.current_revision_id
    left join lateral (
      select coalesce(sum(ledger.amount) filter (
        where ledger.entry_type = 'earning' and ledger.status = 'approved'
      ), 0) as reward_amount,
      bool_or(reversal.id is not null) as was_reversed
      from public.partner_coin_ledger ledger
      left join public.partner_coin_ledger reversal
        on reversal.compensates_ledger_entry_id = ledger.id
      where ledger.proof_id = proof.id
    ) reward on true
    where (p_status = 'all' or proof.status = p_status or
      (p_status = 'correction_requested' and proof.status = 'needs_correction'))
      and (p_partner_profile_id is null or proof.partner_profile_id = p_partner_profile_id)
      and (p_campaign_id is null or proof.campaign_id = p_campaign_id)
      and (p_from_date is null or proof.submitted_at >=
        (p_from_date::timestamp at time zone 'Asia/Kolkata'))
      and (p_to_date is null or proof.submitted_at <
        ((p_to_date + 1)::timestamp at time zone 'Asia/Kolkata'))
      and (coalesce(p_search, '') = '' or proof.id::text ilike '%' || p_search || '%'
        or profile.full_name ilike '%' || p_search || '%'
        or coalesce(campaign.name, '') ilike '%' || p_search || '%'
        or coalesce(revision.delivery_address, proof.delivery_address) ilike '%' || p_search || '%')
  ),
  page_rows as (
    select *, count(*) over () as full_count
    from filtered order by submitted_at desc, id desc
    limit p_page_size offset (p_page - 1) * p_page_size
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered),
    'totals', (select jsonb_build_object(
      'totalDeliveries', count(*),
      'approved', count(*) filter (where status = 'approved'),
      'pending', count(*) filter (where status in ('pending','correction_requested')),
      'approvedReward', coalesce(sum(approved_reward),0)
    ) from filtered),
    'proofs', coalesce((select jsonb_agg(to_jsonb(item) - 'full_count') from page_rows item), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

create or replace function public.get_delivery_team_delivery_detail(p_admin_id uuid, p_proof_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare result jsonb;
begin
  perform public.assert_delivery_team_admin(p_admin_id, 'view');
  if not exists (select 1 from public.partner_proofs where id = p_proof_id) then
    raise exception 'Delivery proof not found';
  end if;
  select jsonb_build_object(
    'proof', to_jsonb(proof) || jsonb_build_object(
      'partner_name', profile.full_name, 'campaign_name', campaign.name,
      'submission_ip', coalesce(current_revision.submission_ip::text, proof.submission_ip::text)
    ),
    'revisions', coalesce((
      select jsonb_agg(to_jsonb(revision) order by revision.revision_number, revision.id)
      from public.partner_proof_revisions revision where revision.proof_id = proof.id
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(to_jsonb(event) order by event.created_at, event.id)
      from public.partner_proof_events event where event.proof_id = proof.id
    ), '[]'::jsonb),
    'coinLedger', coalesce((
      select jsonb_agg(to_jsonb(ledger) order by ledger.created_at, ledger.id)
      from public.partner_coin_ledger ledger
      where ledger.proof_id = proof.id or ledger.related_proof_id = proof.id
    ), '[]'::jsonb),
    'stockLedger', coalesce((
      select jsonb_agg(to_jsonb(movement) order by movement.created_at, movement.id)
      from public.partner_stock_movements movement where movement.proof_id = proof.id
    ), '[]'::jsonb)
  ) into result
  from public.partner_proofs proof
  join public.partner_profiles profile on profile.id = proof.partner_profile_id
  left join public.partner_campaigns campaign on campaign.id = proof.campaign_id
  left join public.partner_proof_revisions current_revision on current_revision.id = proof.current_revision_id
  where proof.id = p_proof_id;
  return result;
end;
$$;

create function public.submit_independent_partner_proof(
  p_partner_profile_id uuid, p_photo_path text, p_business_name text, p_business_category text,
  p_delivery_address text, p_address_detail text, p_note text, p_latitude double precision,
  p_longitude double precision, p_accuracy_meters double precision, p_captured_at timestamptz,
  p_address_source text, p_submission_key uuid, p_submission_fingerprint text, p_submission_ip inet
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare result jsonb;
begin
  result := public.submit_independent_partner_proof(
    p_partner_profile_id, p_photo_path, p_business_name, p_business_category,
    p_delivery_address, p_address_detail, p_note, p_latitude, p_longitude,
    p_accuracy_meters, p_captured_at, p_address_source, p_submission_key,
    p_submission_fingerprint
  );
  if coalesce((result->>'replayed')::boolean, false) = false then
    update public.partner_proof_revisions
    set submission_ip = p_submission_ip
    where id = (result->>'revisionId')::uuid and partner_profile_id = p_partner_profile_id;
  end if;
  return result;
end;
$$;

create function public.partner_resubmit_proof(
  p_partner_profile_id uuid, p_proof_id uuid, p_photo_path text, p_business_name text,
  p_business_category text, p_delivery_address text, p_address_detail text, p_note text,
  p_latitude double precision, p_longitude double precision, p_accuracy_meters double precision,
  p_captured_at timestamptz, p_address_source text, p_submission_key uuid,
  p_submission_fingerprint text, p_submission_ip inet
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare result jsonb;
begin
  result := public.partner_resubmit_proof(
    p_partner_profile_id, p_proof_id, p_photo_path, p_business_name, p_business_category,
    p_delivery_address, p_address_detail, p_note, p_latitude, p_longitude,
    p_accuracy_meters, p_captured_at, p_address_source, p_submission_key,
    p_submission_fingerprint
  );
  if coalesce((result->>'replayed')::boolean, false) = false then
    update public.partner_proof_revisions
    set submission_ip = p_submission_ip
    where id = (result->>'revisionId')::uuid and partner_profile_id = p_partner_profile_id
      and proof_id = p_proof_id;
  end if;
  return result;
end;
$$;

create function public.expire_delivery_submission_ips()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare expired_count integer;
begin
  update public.partner_proof_revisions
  set submission_ip = null
  where submission_ip is not null and submitted_at < now() - interval '90 days';
  get diagnostics expired_count = row_count;
  update public.partner_proofs
  set submission_ip = null
  where submission_ip is not null and submitted_at < now() - interval '90 days';
  expired_count := expired_count + row_count;
  return expired_count;
end;
$$;

revoke all on function public.admin_allocate_partner_stock(uuid,uuid,integer,text,uuid) from public,anon,authenticated;
grant execute on function public.admin_allocate_partner_stock(uuid,uuid,integer,text,uuid) to service_role;
revoke all on function public.admin_reverse_partner_stock_allocation(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.admin_reverse_partner_stock_allocation(uuid,uuid,text,uuid) to service_role;
revoke all on function public.admin_record_partner_stock_handover(uuid,uuid,integer,timestamptz,text,uuid) from public,anon,authenticated;
grant execute on function public.admin_record_partner_stock_handover(uuid,uuid,integer,timestamptz,text,uuid) to service_role;
revoke all on function public.partner_acknowledge_stock_handover(uuid,uuid) from public,anon,authenticated;
grant execute on function public.partner_acknowledge_stock_handover(uuid,uuid) to service_role;
revoke all on function public.admin_adjust_partner_stock(uuid,uuid,integer,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.admin_adjust_partner_stock(uuid,uuid,integer,text,uuid,uuid) to service_role;
revoke all on function public.admin_record_partner_stock_movement(uuid,uuid,uuid,text,integer,text,uuid) from public,anon,authenticated;
grant execute on function public.admin_record_partner_stock_movement(uuid,uuid,uuid,text,integer,text,uuid) to service_role;
revoke all on function public.admin_reverse_partner_stock_return(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.admin_reverse_partner_stock_return(uuid,uuid,text,uuid) to service_role;
revoke all on function public.admin_record_central_stock(uuid,integer,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.admin_record_central_stock(uuid,integer,text,uuid,uuid) to service_role;
revoke all on function public.get_delivery_team_cards_operations(uuid,text,integer,integer) from public,anon,authenticated;
grant execute on function public.get_delivery_team_cards_operations(uuid,text,integer,integer) to service_role;
revoke all on function public.get_delivery_team_delivery_history(uuid,text,text,uuid,uuid,date,date,integer,integer) from public,anon,authenticated;
grant execute on function public.get_delivery_team_delivery_history(uuid,text,text,uuid,uuid,date,date,integer,integer) to service_role;
revoke all on function public.get_delivery_team_delivery_detail(uuid,uuid) from public,anon,authenticated;
grant execute on function public.get_delivery_team_delivery_detail(uuid,uuid) to service_role;
revoke all on function public.submit_independent_partner_proof(uuid,text,text,text,text,text,text,double precision,double precision,double precision,timestamptz,text,uuid,text,inet) from public,anon,authenticated;
grant execute on function public.submit_independent_partner_proof(uuid,text,text,text,text,text,text,double precision,double precision,double precision,timestamptz,text,uuid,text,inet) to service_role;
revoke all on function public.partner_resubmit_proof(uuid,uuid,text,text,text,text,text,text,double precision,double precision,double precision,timestamptz,text,uuid,text,inet) from public,anon,authenticated;
grant execute on function public.partner_resubmit_proof(uuid,uuid,text,text,text,text,text,text,double precision,double precision,double precision,timestamptz,text,uuid,text,inet) to service_role;
revoke all on function public.get_partner_inventory_summary(uuid) from public,anon,authenticated;
grant execute on function public.get_partner_inventory_summary(uuid) to service_role;
revoke all on function public.get_delivery_team_partners_by_state(uuid,text,text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.get_delivery_team_partners_by_state(uuid,text,text,text,integer,integer) to service_role;
revoke all on function public.get_delivery_team_partner_detail(uuid,uuid) from public,anon,authenticated;
grant execute on function public.get_delivery_team_partner_detail(uuid,uuid) to service_role;
revoke all on function public.expire_delivery_submission_ips() from public,anon,authenticated;
grant execute on function public.expire_delivery_submission_ips() to service_role;

notify pgrst,'reload schema';

commit;
