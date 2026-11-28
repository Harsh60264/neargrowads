BEGIN;

DO $guard$
BEGIN
  IF current_database() !~ '^partner_restore_verified_' OR inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'Delivery Team Cards & History tests require the disposable, network-isolated Supabase restore database';
  END IF;
END;
$guard$;

DO $tests$
DECLARE
  v_admin_id uuid;
  v_partner_id uuid := gen_random_uuid();
  v_receipt_id uuid;
  v_allocation_id uuid;
  v_handover_id uuid;
  v_return_id uuid;
  v_damage_id uuid;
  v_partner_reversal_id uuid;
  v_central_receipt_id uuid;
  v_central_reversal_id uuid;
  v_receipt_key uuid := gen_random_uuid();
  v_allocation_key uuid := gen_random_uuid();
  v_handover_key uuid := gen_random_uuid();
  v_allocation_reversal_key uuid := gen_random_uuid();
  v_return_key uuid := gen_random_uuid();
  v_damage_key uuid := gen_random_uuid();
  v_return_reversal_key uuid := gen_random_uuid();
  v_damage_reversal_key uuid := gen_random_uuid();
  v_central_receipt_key uuid := gen_random_uuid();
  v_central_reversal_key uuid := gen_random_uuid();
  v_legacy_key uuid := gen_random_uuid();
  v_handed_over_at timestamptz := now() - interval '1 minute';
  v_ack_status text;
  v_ack_retry_status text;
  v_ack_count bigint;
  v_available bigint;
  v_summary jsonb;
  v_cards jsonb;
  v_partner_list jsonb;
  v_row jsonb;
  v_partner_count bigint;
  v_proof_count bigint;
  v_stock_count bigint;
BEGIN
  SELECT id INTO v_admin_id
  FROM public.admin_users
  WHERE status = 'active' AND is_primary_owner
  ORDER BY created_at
  LIMIT 1;
  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'The isolated database has no active primary owner fixture';
  END IF;

  SELECT count(*) INTO v_partner_count FROM public.partner_profiles;
  SELECT count(*) INTO v_proof_count FROM public.partner_proofs;
  SELECT count(*) INTO v_stock_count FROM public.partner_stock_movements;
  IF v_partner_count <> 6 OR v_proof_count <> 4 OR v_stock_count <> 10 THEN
    RAISE EXCEPTION 'Migration changed restored partner, proof, or stock records before test fixtures were added';
  END IF;
  IF EXISTS (SELECT 1 FROM public.partner_proofs WHERE submission_ip IS NOT NULL) OR
     EXISTS (SELECT 1 FROM public.partner_proof_revisions WHERE submission_ip IS NOT NULL) THEN
    RAISE EXCEPTION 'Historical submission IP was fabricated during migration';
  END IF;
  IF has_table_privilege('anon', 'public.partner_stock_handovers', 'SELECT') OR
     has_table_privilege('authenticated', 'public.partner_stock_handovers', 'SELECT') OR
     has_table_privilege('service_role', 'public.partner_stock_handovers', 'INSERT') OR
     has_table_privilege('service_role', 'public.partner_stock_handovers', 'UPDATE') OR
     has_function_privilege(
       'anon',
       'public.admin_record_partner_stock_movement(uuid,uuid,uuid,text,integer,text,uuid)',
       'EXECUTE'
     ) OR NOT has_function_privilege(
       'service_role',
       'public.admin_record_partner_stock_movement(uuid,uuid,uuid,text,integer,text,uuid)',
       'EXECUTE'
     ) THEN
    RAISE EXCEPTION 'Stock handover storage or mutation permissions are not restricted to server-side functions';
  END IF;
  IF to_regprocedure(
       'public.submit_independent_partner_proof(uuid,text,text,text,text,text,text,double precision,double precision,double precision,timestamptz,text)'
     ) IS NULL OR
     to_regprocedure(
       'public.submit_independent_partner_proof(uuid,text,text,text,text,text,text,double precision,double precision,double precision,timestamptz,text,uuid,text)'
     ) IS NULL OR
     to_regprocedure(
       'public.submit_independent_partner_proof(uuid,text,text,text,text,text,text,double precision,double precision,double precision,timestamptz,text,uuid,text,inet)'
     ) IS NULL THEN
    RAISE EXCEPTION 'A legacy proof submission RPC signature was removed or the IP-aware RPC was not added';
  END IF;

  INSERT INTO auth.users (id, email)
  VALUES (v_partner_id, 'cards-history-' || v_partner_id::text || '@example.test');
  INSERT INTO public.partner_profiles (id, email, full_name, mobile_number, status)
  VALUES (
    v_partner_id, 'cards-history-' || v_partner_id::text || '@example.test',
    'Cards History Test Fixture', '+10000000999', 'active'
  );

  v_receipt_id := public.admin_record_central_stock(
    v_admin_id, 100, 'Isolated test stock receipt', v_receipt_key, NULL
  );
  IF public.admin_record_central_stock(
    v_admin_id, 100, 'Isolated test stock receipt', v_receipt_key, NULL
  ) <> v_receipt_id THEN
    RAISE EXCEPTION 'Central receipt retry was not idempotent';
  END IF;
  v_allocation_id := public.admin_allocate_partner_stock(
    v_admin_id, v_partner_id, 20, 'Isolated partner allocation', v_allocation_key
  );
  IF public.admin_allocate_partner_stock(
    v_admin_id, v_partner_id, 20, 'Isolated partner allocation', v_allocation_key
  ) <> v_allocation_id THEN
    RAISE EXCEPTION 'Allocation retry was not idempotent';
  END IF;
  IF (SELECT count(*) FROM public.partner_stock_movements
      WHERE inventory_scope = 'partner' AND partner_profile_id = v_partner_id) <> 0 OR
     (SELECT sum(quantity) FROM public.partner_stock_movements WHERE inventory_scope = 'central') <> 80 THEN
    RAISE EXCEPTION 'Allocation incorrectly became usable partner stock or was counted twice';
  END IF;

  v_handover_id := public.admin_record_partner_stock_handover(
    v_admin_id, v_allocation_id, 12, v_handed_over_at,
    'Physical handover fixture', v_handover_key
  );
  IF public.admin_record_partner_stock_handover(
    v_admin_id, v_allocation_id, 12, v_handed_over_at,
    'Physical handover fixture', v_handover_key
  ) <> v_handover_id THEN
    RAISE EXCEPTION 'Handover retry was not idempotent';
  END IF;
  IF (public.get_partner_inventory_summary(v_partner_id)->>'available')::bigint <> 0 OR
     (SELECT count(*) FROM public.partner_stock_handovers
      WHERE partner_profile_id = v_partner_id AND acknowledged_at IS NULL) <> 1 THEN
    RAISE EXCEPTION 'Unacknowledged handover became usable stock';
  END IF;
  v_ack_status := public.partner_acknowledge_stock_handover(v_partner_id, v_handover_id);
  v_ack_retry_status := public.partner_acknowledge_stock_handover(v_partner_id, v_handover_id);
  SELECT count(*) INTO v_ack_count FROM public.partner_stock_movements
  WHERE handover_id = v_handover_id AND movement_type = 'issued';
  v_available := (public.get_partner_inventory_summary(v_partner_id)->>'available')::bigint;
  IF v_ack_status <> 'acknowledged' OR v_ack_retry_status <> 'acknowledged' OR
     v_ack_count <> 1 OR v_available <> 12 THEN
    RAISE EXCEPTION 'Partner acknowledgement mismatch: status %, retry %, receipts %, available %',
      v_ack_status, v_ack_retry_status, v_ack_count, v_available;
  END IF;
  BEGIN
    UPDATE public.partner_stock_handovers SET note = 'Changed after acknowledgement'
    WHERE id = v_handover_id;
    RAISE EXCEPTION 'TEST_SENTINEL: acknowledged handover history was mutable';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'TEST_SENTINEL: acknowledged handover history was mutable' OR
       position('immutable' IN SQLERRM) = 0 THEN RAISE; END IF;
  END;

  PERFORM public.admin_reverse_partner_stock_allocation(
    v_admin_id, v_allocation_id, 'Return unhanded allocation', v_allocation_reversal_key
  );
  IF (SELECT sum(quantity) FROM public.partner_stock_movements WHERE inventory_scope = 'central') <> 88 THEN
    RAISE EXCEPTION 'Allocation reversal did not restore exactly the unhanded quantity';
  END IF;
  BEGIN
    PERFORM public.admin_allocate_partner_stock(
      v_admin_id, v_partner_id, 1000, 'Must exceed central stock', gen_random_uuid()
    );
    RAISE EXCEPTION 'TEST_SENTINEL: allocation exceeded central stock';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'TEST_SENTINEL: allocation exceeded central stock' OR
       position('Insufficient central WildCard stock' IN SQLERRM) = 0 THEN RAISE; END IF;
  END;

  v_return_id := public.admin_record_partner_stock_movement(
    v_admin_id, v_partner_id, NULL, 'returned', -3, 'Isolated physical return', v_return_key
  );
  IF public.admin_record_partner_stock_movement(
    v_admin_id, v_partner_id, NULL, 'returned', -3, 'Isolated physical return', v_return_key
  ) <> v_return_id OR
     (SELECT count(*) FROM public.partner_stock_movements
      WHERE inventory_scope = 'central' AND movement_type = 'central_received'
        AND related_movement_id = v_return_id) <> 1 THEN
    RAISE EXCEPTION 'Partner return retry duplicated its paired central receipt';
  END IF;
  v_damage_id := public.admin_record_partner_stock_movement(
    v_admin_id, v_partner_id, NULL, 'damaged', -2, 'Isolated damage record', v_damage_key
  );
  v_partner_reversal_id := public.admin_reverse_partner_stock_return(
    v_admin_id, v_return_id, 'Correct recorded physical return', v_return_reversal_key
  );
  IF public.admin_reverse_partner_stock_return(
    v_admin_id, v_return_id, 'Correct recorded physical return', v_return_reversal_key
  ) <> v_partner_reversal_id THEN
    RAISE EXCEPTION 'Partner return correction retry was not idempotent';
  END IF;
  v_central_reversal_id := public.admin_adjust_partner_stock(
    v_admin_id, v_partner_id, 2, 'Correct isolated damage record', v_damage_id, v_damage_reversal_key
  );
  IF (public.get_partner_inventory_summary(v_partner_id)->>'available')::bigint <> 12 OR
     (public.get_partner_inventory_summary(v_partner_id)->>'returned')::bigint <> 0 OR
     (public.get_partner_inventory_summary(v_partner_id)->>'damaged')::bigint <> 0 OR
     (SELECT sum(quantity) FROM public.partner_stock_movements WHERE inventory_scope = 'central') <> 88 OR
     NOT EXISTS (SELECT 1 FROM public.partner_stock_movements
       WHERE id = v_partner_reversal_id AND related_movement_id = v_return_id) OR
     NOT EXISTS (SELECT 1 FROM public.partner_stock_movements
       WHERE movement_type = 'central_adjusted' AND related_movement_id = (
         SELECT id FROM public.partner_stock_movements
         WHERE inventory_scope = 'central' AND movement_type = 'central_received'
           AND related_movement_id = v_return_id
       ) AND quantity = -3) THEN
    RAISE EXCEPTION 'Return/damage corrections did not preserve linked partner and central ledgers';
  END IF;
  BEGIN
    PERFORM public.admin_reverse_partner_stock_return(
      v_admin_id, v_return_id, 'Duplicate return correction', gen_random_uuid()
    );
    RAISE EXCEPTION 'TEST_SENTINEL: partner return was reversed twice';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'TEST_SENTINEL: partner return was reversed twice' OR
       position('already been reversed' IN SQLERRM) = 0 THEN RAISE; END IF;
  END;

  v_central_receipt_id := public.admin_record_central_stock(
    v_admin_id, 5, 'Isolated correction receipt', v_central_receipt_key, NULL
  );
  v_central_reversal_id := public.admin_record_central_stock(
    v_admin_id, -5, 'Correct isolated central receipt', v_central_reversal_key, v_central_receipt_id
  );
  IF (SELECT sum(quantity) FROM public.partner_stock_movements WHERE inventory_scope = 'central') <> 88 OR
     NOT EXISTS (SELECT 1 FROM public.partner_stock_movements
       WHERE id = v_central_reversal_id AND movement_type = 'central_adjusted'
         AND related_movement_id = v_central_receipt_id) THEN
    RAISE EXCEPTION 'Central stock correction was not linked or applied atomically';
  END IF;
  BEGIN
    PERFORM public.admin_record_central_stock(
      v_admin_id, -100, 'Must not create negative central stock',
      gen_random_uuid(), v_receipt_id
    );
    RAISE EXCEPTION 'TEST_SENTINEL: central stock became negative';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'TEST_SENTINEL: central stock became negative' OR
       position('Central WildCard stock cannot become negative' IN SQLERRM) = 0 THEN RAISE; END IF;
  END;

  PERFORM public.admin_manage_partner_stock(
    v_admin_id, v_partner_id, NULL, 'issued', 2, 'Legacy issue compatibility fixture', v_legacy_key
  );
  v_summary := public.get_partner_inventory_summary(v_partner_id);
  IF (v_summary->>'available')::bigint <> 14 THEN
    RAISE EXCEPTION 'Legacy stock compatibility changed a persisted partner balance';
  END IF;
  v_cards := public.get_delivery_team_cards_operations(v_admin_id, 'Cards History Test Fixture', 1, 25);
  SELECT value INTO v_row
  FROM jsonb_array_elements(v_cards->'partners') AS entry(value)
  WHERE value->>'id' = v_partner_id::text;
  IF v_row IS NULL OR (v_row->>'legacyHandoverUnknown')::bigint <> 2 OR
     (v_cards->>'centralAvailable')::bigint <> 88 THEN
    RAISE EXCEPTION 'Legacy handover evidence or central stock summary was misreported';
  END IF;

  v_partner_list := public.get_delivery_team_partners_by_state(v_admin_id, 'all', '', 'all', 1, 100);
  IF jsonb_array_length(v_partner_list->'partners') <> v_partner_count + 1 THEN
    RAISE EXCEPTION 'The global partner list did not include every persisted partner';
  END IF;
  FOR v_row IN SELECT value FROM jsonb_array_elements(v_partner_list->'partners') AS rows(value)
  LOOP
    IF jsonb_typeof(v_row->'remaining_stock') <> 'number' OR
       jsonb_typeof(v_row->'reserved_stock') <> 'number' OR
       jsonb_typeof(v_row->'delivered_stock') <> 'number' OR
       jsonb_typeof(v_row->'returned_stock') <> 'number' OR
       jsonb_typeof(v_row->'damaged_stock') <> 'number' THEN
      RAISE EXCEPTION 'A partner-list stock field is missing or non-numeric';
    END IF;
  END LOOP;

  IF (public.get_delivery_team_delivery_history(
        v_admin_id, 'all', '', NULL, NULL, NULL, NULL, 1, 100
      )->>'total')::bigint <> v_proof_count THEN
    RAISE EXCEPTION 'Delivery history duplicated proof revisions or omitted persisted deliveries';
  END IF;
END;
$tests$;

DO $ip_cleanup_tests$
DECLARE
  expired_proof_id uuid;
  expired_revision_id uuid;
  recent_proof_id uuid;
  recent_revision_id uuid;
  expired_proof_photo text;
  expired_revision_photo text;
  expired_count integer;
BEGIN
  SELECT proof.id, proof.current_revision_id, proof.photo_path, revision.photo_path
  INTO expired_proof_id, expired_revision_id, expired_proof_photo, expired_revision_photo
  FROM public.partner_proofs proof
  JOIN public.partner_proof_revisions revision ON revision.id = proof.current_revision_id
  ORDER BY proof.id
  LIMIT 1;
  SELECT proof.id, proof.current_revision_id
  INTO recent_proof_id, recent_revision_id
  FROM public.partner_proofs proof
  WHERE proof.id <> expired_proof_id AND proof.current_revision_id IS NOT NULL
  ORDER BY proof.id
  LIMIT 1;
  IF expired_proof_id IS NULL OR recent_proof_id IS NULL THEN
    RAISE EXCEPTION 'The isolated database needs two proof revisions for IP retention checks';
  END IF;

  UPDATE public.partner_proofs
  SET submission_ip = '192.0.2.10'::inet, submitted_at = now() - interval '91 days'
  WHERE id = expired_proof_id;
  UPDATE public.partner_proof_revisions
  SET submission_ip = '192.0.2.10'::inet, submitted_at = now() - interval '91 days'
  WHERE id = expired_revision_id;
  UPDATE public.partner_proofs
  SET submission_ip = '192.0.2.20'::inet, submitted_at = now() - interval '89 days'
  WHERE id = recent_proof_id;
  UPDATE public.partner_proof_revisions
  SET submission_ip = '192.0.2.20'::inet, submitted_at = now() - interval '89 days'
  WHERE id = recent_revision_id;

  SELECT public.expire_delivery_submission_ips() INTO expired_count;
  IF expired_count <> 2 OR
     EXISTS (SELECT 1 FROM public.partner_proofs WHERE id = expired_proof_id AND submission_ip IS NOT NULL) OR
     EXISTS (SELECT 1 FROM public.partner_proof_revisions WHERE id = expired_revision_id AND submission_ip IS NOT NULL) OR
     NOT EXISTS (SELECT 1 FROM public.partner_proofs WHERE id = recent_proof_id AND submission_ip = '192.0.2.20'::inet) OR
     NOT EXISTS (SELECT 1 FROM public.partner_proof_revisions WHERE id = recent_revision_id AND submission_ip = '192.0.2.20'::inet) OR
     (SELECT photo_path FROM public.partner_proofs WHERE id = expired_proof_id) IS DISTINCT FROM expired_proof_photo OR
     (SELECT photo_path FROM public.partner_proof_revisions WHERE id = expired_revision_id) IS DISTINCT FROM expired_revision_photo THEN
    RAISE EXCEPTION 'The 90-day cleanup did not clear only expired IP values while preserving evidence';
  END IF;
  IF public.expire_delivery_submission_ips() <> 0 THEN
    RAISE EXCEPTION 'The 90-day cleanup was not idempotent';
  END IF;
END;
$ip_cleanup_tests$;

ROLLBACK;
