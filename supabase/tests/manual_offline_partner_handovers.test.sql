begin;

do $guard$
begin
  if current_database() !~ '^partner_restore_verified_' or inet_server_addr() is not null then
    raise exception 'Manual handover tests require the disposable, network-isolated Supabase restore database';
  end if;
end;
$guard$;

do $tests$
declare
  v_admin_id uuid;
  v_partner_id uuid := gen_random_uuid();
  v_empty_partner_id uuid := gen_random_uuid();
  v_handover_id uuid;
  v_allocation_id uuid;
  v_split_allocation_one uuid;
  v_split_allocation_two uuid;
  v_correction_id uuid;
  v_request_id uuid;
  v_handover_key uuid := gen_random_uuid();
  v_second_key uuid := gen_random_uuid();
  v_allocated_key uuid := gen_random_uuid();
  v_split_test_key uuid := gen_random_uuid();
  v_split_handover_one_key uuid := gen_random_uuid();
  v_split_handover_two_key uuid := gen_random_uuid();
  v_discrepancy_key uuid := gen_random_uuid();
  v_correction_key uuid := gen_random_uuid();
  v_received_correction_key uuid := gen_random_uuid();
  v_received_handover_key uuid := gen_random_uuid();
  v_handed_over_at timestamptz := now() - interval '1 minute';
  v_ack_status text;
  v_available bigint;
  v_detail_audit boolean;
  v_activity_audit boolean;
  v_central_before bigint;
  v_central_after bigint;
  v_batch integer;
  v_partner_before bigint;
  v_summary jsonb;
  v_detail jsonb;
begin
  select id into v_admin_id
  from public.admin_users
  where status = 'active' and is_primary_owner
  order by created_at
  limit 1;
  if v_admin_id is null then
    raise exception 'The isolated database has no active primary owner fixture';
  end if;

  insert into auth.users (id, email)
  values
    (v_partner_id, 'manual-handover-' || v_partner_id::text || '@example.test'),
    (v_empty_partner_id, 'manual-handover-empty-' || v_empty_partner_id::text || '@example.test');
  insert into public.partner_profiles (id, email, full_name, mobile_number, status)
  values
    (v_partner_id, 'manual-handover-' || v_partner_id::text || '@example.test',
      'Manual Handover Test Fixture', '+10000000991', 'active'),
    (v_empty_partner_id, 'manual-handover-empty-' || v_empty_partner_id::text || '@example.test',
      'Manual Handover Empty Fixture', '+10000000992', 'active');

  perform public.admin_record_central_stock(
    v_admin_id, 250, 'Manual handover isolated test stock', gen_random_uuid(), null
  );

  v_handover_id := (public.admin_record_manual_partner_stock_handover(
    v_admin_id, v_partner_id, 100, v_handed_over_at,
    'No-request physical delivery', 'awaiting_partner', null, null, null, v_handover_key
  )->>'handoverId')::uuid;
  if (public.admin_record_manual_partner_stock_handover(
      v_admin_id, v_partner_id, 100, v_handed_over_at,
      'No-request physical delivery', 'awaiting_partner', null, null, null, v_handover_key
    )->>'handoverId')::uuid <> v_handover_id or
    (select count(*) from public.partner_stock_handovers
      where partner_profile_id = v_partner_id and handover_source = 'manual_offline') <> 1 or
    (public.get_partner_inventory_summary(v_partner_id)->>'available')::bigint <> 0 then
    raise exception 'New manual handover retry duplicated allocation or exposed unacknowledged stock';
  end if;
  if not exists (
    select 1 from public.partner_stock_handover_events
    where handover_id = v_handover_id and event_type = 'manual_recorded' and actor_type = 'admin'
  ) then
    raise exception 'Manual handover was not permanently audited as an administrator action';
  end if;
  v_ack_status := public.partner_acknowledge_stock_handover(v_partner_id, v_handover_id);
  v_available := (public.get_partner_inventory_summary(v_partner_id)->>'available')::bigint;
  if v_ack_status <> 'acknowledged' or v_available <> 100 then
    raise exception 'Partner acknowledgement stock mismatch: status %, available %', v_ack_status, v_available;
  end if;
  v_detail := public.get_delivery_team_partner_detail(v_admin_id, v_partner_id);
  select exists (
    select 1
    from jsonb_array_elements(v_detail->'handovers') as item(value)
    where item.value->>'id' = v_handover_id::text
      and item.value->>'handover_source' = 'manual_offline'
      and item.value->>'stock_before' = '0'
      and item.value->>'stock_after' = '100'
      and item.value->>'acknowledgement_status' = 'partner_confirmed'
  ) into v_detail_audit;
  select exists (
    select 1 from public.delivery_team_activity
    where activity_type = 'Manual offline WildCard handover'
      and actor_id = v_admin_id and partner_profile_id = v_partner_id
      and details->>'transactionId' = v_handover_id::text
      and details->>'previousStock' = '0' and details->>'updatedStock' = '0'
      and details->>'quantity' = '100'
  ) into v_activity_audit;
  if not v_detail_audit or not v_activity_audit then
    raise exception 'Manual handover audit mismatch: partner detail %, administrator activity %',
      v_detail_audit, v_activity_audit;
  end if;

  v_handover_id := (public.admin_record_manual_partner_stock_handover(
    v_admin_id, v_partner_id, 50, now(), 'Second offline delivery',
    'confirmed_offline', 'Administrator witnessed receipt', null, null, v_second_key
  )->>'handoverId')::uuid;
  if (public.get_partner_inventory_summary(v_partner_id)->>'available')::bigint <> 150 or
    (select count(*) from public.partner_stock_movements
      where inventory_scope = 'partner' and confirmed_handover_id = v_handover_id
        and administrator_id = v_admin_id) <> 1 or
    (select acknowledged_at from public.partner_stock_handovers where id = v_handover_id) is not null then
    raise exception 'Offline administrator confirmation was not distinct from partner acknowledgement';
  end if;

  v_allocation_id := public.admin_allocate_partner_stock(
    v_admin_id, v_partner_id, 20, 'Existing allocation awaiting physical handover', v_allocated_key
  );
  select coalesce(sum(quantity), 0) into v_central_before
  from public.partner_stock_movements where inventory_scope = 'central';
  v_handover_id := (public.admin_record_manual_partner_stock_handover(
    v_admin_id, v_partner_id, 12, now(), 'Use existing card allocation',
    'awaiting_partner', null, v_allocation_id, null, v_allocated_key
  )->>'handoverId')::uuid;
  select coalesce(sum(quantity), 0) into v_central_after
  from public.partner_stock_movements where inventory_scope = 'central';
  if v_central_before <> v_central_after or
    (select count(*) from public.partner_stock_movements
      where id = v_allocation_id and movement_type = 'allocated') <> 1 or
    public.partner_acknowledge_stock_handover(v_partner_id, v_handover_id) <> 'acknowledged' then
    raise exception 'Using an existing allocation double-counted assigned stock or failed acknowledgement';
  end if;

  select coalesce(sum(quantity), 0) into v_central_before
  from public.partner_stock_movements where inventory_scope = 'central';
  v_handover_id := (public.admin_record_manual_partner_stock_handover(
    v_admin_id, v_partner_id, 8, now(), 'Use remaining existing allocation',
    'awaiting_partner', null, null, null, gen_random_uuid()
  )->>'handoverId')::uuid;
  if public.partner_acknowledge_stock_handover(v_partner_id, v_handover_id) <> 'acknowledged' then
    raise exception 'Automatic allocation selection failed to reuse the existing unhanded balance';
  end if;
  select coalesce(sum(quantity), 0) into v_central_after
  from public.partner_stock_movements where inventory_scope = 'central';
  if v_central_before <> v_central_after then
    raise exception 'Using the remaining existing allocation increased assigned stock';
  end if;

  v_split_allocation_one := public.admin_allocate_partner_stock(
    v_admin_id, v_partner_id, 6, 'First split allocation fixture', gen_random_uuid()
  );
  v_split_allocation_two := public.admin_allocate_partner_stock(
    v_admin_id, v_partner_id, 6, 'Second split allocation fixture', gen_random_uuid()
  );
  select coalesce(sum(quantity), 0) into v_central_before
  from public.partner_stock_movements where inventory_scope = 'central';
  begin
    perform public.admin_record_manual_partner_stock_handover(
      v_admin_id, v_partner_id, 10, now(), 'Do not double allocate split stock',
      'awaiting_partner', null, null, null, v_split_test_key
    );
    raise exception 'TEST_SENTINEL: split unhanded allocations created additional stock';
  exception when others then
    if sqlerrm = 'TEST_SENTINEL: split unhanded allocations created additional stock' or
      position('Existing partner allocations contain unhanded cards' in sqlerrm) = 0 then
      raise;
    end if;
  end;
  select coalesce(sum(quantity), 0) into v_central_after
  from public.partner_stock_movements where inventory_scope = 'central';
  if v_central_before <> v_central_after or
    exists (select 1 from public.partner_stock_handovers where idempotency_key = v_split_test_key) then
    raise exception 'A rejected split-allocation handover changed stock or created a ledger record';
  end if;
  v_handover_id := (public.admin_record_manual_partner_stock_handover(
    v_admin_id, v_partner_id, 6, now(), 'First split allocation handover',
    'awaiting_partner', null, v_split_allocation_one, null, v_split_handover_one_key
  )->>'handoverId')::uuid;
  perform public.partner_acknowledge_stock_handover(v_partner_id, v_handover_id);
  v_handover_id := (public.admin_record_manual_partner_stock_handover(
    v_admin_id, v_partner_id, 6, now(), 'Second split allocation handover',
    'awaiting_partner', null, v_split_allocation_two, null, v_split_handover_two_key
  )->>'handoverId')::uuid;
  perform public.partner_acknowledge_stock_handover(v_partner_id, v_handover_id);

  v_handover_id := (public.admin_record_manual_partner_stock_handover(
    v_admin_id, v_partner_id, 10, now(), 'Discrepancy test handover',
    'awaiting_partner', null, null, null, v_discrepancy_key
  )->>'handoverId')::uuid;
  if public.partner_report_stock_handover_discrepancy(
    v_partner_id, v_handover_id, 6, 'Only six cards were received'
  ) <> 'discrepancy_reported' then
    raise exception 'Partner discrepancy was not recorded';
  end if;
  v_correction_id := (public.admin_correct_partner_stock_handover(
    v_admin_id, v_handover_id, 6, 'Verified physical receipt of six cards', v_correction_key
  )->>'correctionId')::uuid;
  if (public.get_partner_inventory_summary(v_partner_id)->>'available')::bigint <> 188 or
    (select count(*) from public.partner_stock_handover_corrections
      where id = v_correction_id and corrected_quantity = 6 and quantity_delta = -4) <> 1 or
    (select count(*) from public.partner_stock_movements
      where confirmed_handover_id = v_handover_id and quantity = 6) <> 1 then
    raise exception 'Discrepancy correction failed to preserve the corrected receipt and stock';
  end if;

  v_handover_id := (public.admin_record_manual_partner_stock_handover(
    v_admin_id, v_partner_id, 10, now(), 'Incorrect quantity correction test',
    'confirmed_offline', 'Administrator verified physical receipt', null, null, v_received_correction_key
  )->>'handoverId')::uuid;
  v_partner_before := (public.get_partner_inventory_summary(v_partner_id)->>'available')::bigint;
  v_correction_id := (public.admin_correct_partner_stock_handover(
    v_admin_id, v_handover_id, 8, 'Two cards were not physically handed over', gen_random_uuid()
  )->>'correctionId')::uuid;
  if (public.get_partner_inventory_summary(v_partner_id)->>'available')::bigint <> v_partner_before - 2 or
    (select count(*) from public.partner_stock_handover_corrections
      where id = v_correction_id and corrected_quantity = 8) <> 1 then
    raise exception 'Confirmed handover correction did not adjust only the mistaken quantity';
  end if;

  v_handover_id := (public.admin_record_manual_partner_stock_handover(
    v_admin_id, v_partner_id, 9, now(), 'Partner acknowledgement retry test',
    'awaiting_partner', null, null, null, v_received_handover_key
  )->>'handoverId')::uuid;
  v_ack_status := public.partner_acknowledge_stock_handover(v_partner_id, v_handover_id);
  if v_ack_status <> 'acknowledged' or
    public.partner_acknowledge_stock_handover(v_partner_id, v_handover_id) <> 'acknowledged' or
    (select count(*) from public.partner_stock_movements
      where handover_id = v_handover_id and movement_type = 'issued') <> 1 then
    raise exception 'Repeated partner acknowledgement duplicated the stock receipt';
  end if;

  begin
    perform public.admin_record_manual_partner_stock_handover(
      v_admin_id, v_empty_partner_id, 0, now(), 'Invalid handover quantity',
      'awaiting_partner', null, null, null, gen_random_uuid()
    );
    raise exception 'TEST_SENTINEL: non-positive handover quantity was accepted';
  exception when others then
    if sqlerrm = 'TEST_SENTINEL: non-positive handover quantity was accepted' or
      position('Invalid manual offline handover details' in sqlerrm) = 0 then
      raise;
    end if;
  end;
  begin
    perform public.admin_record_manual_partner_stock_handover(
      v_admin_id, v_empty_partner_id, -1, now(), 'Negative handover quantity',
      'awaiting_partner', null, null, null, gen_random_uuid()
    );
    raise exception 'TEST_SENTINEL: negative handover quantity was accepted';
  exception when others then
    if sqlerrm = 'TEST_SENTINEL: negative handover quantity was accepted' or
      position('Invalid manual offline handover details' in sqlerrm) = 0 then
      raise;
    end if;
  end;

  if has_function_privilege(
       'anon',
       'public.admin_record_manual_partner_stock_handover(uuid,uuid,integer,timestamptz,text,text,text,uuid,text,uuid)',
       'EXECUTE'
     ) or has_function_privilege(
       'authenticated',
       'public.admin_record_manual_partner_stock_handover(uuid,uuid,integer,timestamptz,text,text,text,uuid,text,uuid)',
       'EXECUTE'
     ) or not has_function_privilege(
       'service_role',
       'public.admin_record_manual_partner_stock_handover(uuid,uuid,integer,timestamptz,text,text,text,uuid,text,uuid)',
       'EXECUTE'
     ) or has_table_privilege('authenticated', 'public.partner_stock_handover_events', 'SELECT') then
    raise exception 'Manual handover RPC or audit-table permissions are not restricted to the server role';
  end if;

  v_summary := public.get_partner_inventory_summary(v_partner_id);
  if v_summary->>'available' is null then
    raise exception 'Partner inventory summary did not remain queryable after handovers';
  end if;

  v_request_id := public.request_partner_restock(v_empty_partner_id, 10, 'Regular partner stock request');
  perform public.admin_review_partner_campaign_request(
    v_admin_id, v_request_id, 'approved', 'Approve isolated request fixture', 10
  );
  perform public.admin_handover_partner_restock(v_admin_id, v_request_id, 'Regular request handover fixture');
  if (public.get_partner_inventory_summary(v_empty_partner_id)->>'available')::bigint <> 10 or
    (select status from public.partner_campaign_requests where id = v_request_id) <> 'fulfilled' or
    (select count(*) from public.partner_stock_movements where campaign_request_id = v_request_id) <> 1 then
    raise exception 'Existing request-based partner handover was not preserved by the manual handover migration';
  end if;

  v_detail := public.get_delivery_team_partner_detail(v_admin_id, v_partner_id);
  if not exists (
    select 1 from jsonb_array_elements(v_detail->'handovers') as item(value)
    where item.value->>'id' = v_handover_id::text
  ) then
    raise exception 'The admin partner detail omitted a manual handover';
  end if;

  select coalesce(sum(quantity), 0) into v_central_before
  from public.partner_stock_movements where inventory_scope = 'central';
  while v_central_before > 0 loop
    v_batch := least(v_central_before, 1000)::integer;
    perform public.admin_allocate_partner_stock(
      v_admin_id, v_partner_id, v_batch, 'Isolated handover test stock drain', gen_random_uuid()
    );
    select coalesce(sum(quantity), 0) into v_central_before
    from public.partner_stock_movements where inventory_scope = 'central';
  end loop;
  begin
    perform public.admin_record_manual_partner_stock_handover(
      v_admin_id, v_empty_partner_id, 1, now(), 'Must reject unavailable stock',
      'awaiting_partner', null, null, null, gen_random_uuid()
    );
    raise exception 'TEST_SENTINEL: handover exceeded central stock';
  exception when others then
    if sqlerrm = 'TEST_SENTINEL: handover exceeded central stock' or
      position('Insufficient central WildCard stock' in sqlerrm) = 0 then
      raise;
    end if;
  end;
end;
$tests$;

rollback;
