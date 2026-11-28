DO $test$
DECLARE
  v_admin_id constant uuid := 'a1000000-0000-4000-8000-000000000001';
  v_partner_id constant uuid := 'a3000000-0000-4000-8000-000000000001';
  v_other_partner_id constant uuid := 'a3000000-0000-4000-8000-000000000002';
  v_initial_key constant uuid := 'a3000000-0000-4000-8000-000000000101';
  v_resubmit_key constant uuid := 'a3000000-0000-4000-8000-000000000102';
  v_rejected_key constant uuid := 'a3000000-0000-4000-8000-000000000103';
  v_insufficient_key constant uuid := 'a3000000-0000-4000-8000-000000000104';
  v_proof_id uuid;
  v_rejected_proof_id uuid;
  v_insufficient_proof_id uuid;
  v_legacy_proof_id uuid;
  v_retry_proof_id uuid;
  v_retry_revision_id uuid;
  v_available bigint;
  v_reserved bigint;
  v_delivered bigint;
  v_overview jsonb;
BEGIN
  IF has_table_privilege('authenticated', 'public.partner_proof_revisions', 'SELECT') OR
     has_table_privilege('authenticated', 'public.partner_proof_events', 'SELECT') OR
     has_table_privilege('service_role', 'public.partner_proof_events', 'UPDATE') OR
     has_table_privilege('service_role', 'public.partner_proof_events', 'DELETE') OR
     has_function_privilege(
       'authenticated',
       'public.admin_review_partner_proof_v2(uuid,uuid,text,text,boolean)',
       'EXECUTE'
     ) OR NOT has_function_privilege(
       'service_role',
       'public.admin_review_partner_proof_v2(uuid,uuid,text,text,boolean)',
       'EXECUTE'
     ) OR has_function_privilege(
       'authenticated',
       'public.partner_resubmit_proof(uuid,uuid,text,text,text,text,text,text,double precision,double precision,double precision,timestamptz,text,uuid,text)',
       'EXECUTE'
     ) THEN
    RAISE EXCEPTION 'Proof audit storage or mutation RPC privileges are not restricted to the service role';
  END IF;
  IF to_regprocedure(
       'public.submit_independent_partner_proof(uuid,text,text,text,text,text,text,double precision,double precision,double precision,timestamptz,text)'
     ) IS NULL OR
     has_function_privilege(
       'authenticated',
       'public.submit_independent_partner_proof(uuid,text,text,text,text,text,text,double precision,double precision,double precision,timestamptz,text)',
       'EXECUTE'
     ) OR NOT has_function_privilege(
       'service_role',
       'public.submit_independent_partner_proof(uuid,text,text,text,text,text,text,double precision,double precision,double precision,timestamptz,text)',
       'EXECUTE'
     ) THEN
    RAISE EXCEPTION 'The legacy proof submission RPC must remain available only to the service role during deployment';
  END IF;

  INSERT INTO auth.users (id, email) VALUES
    (v_partner_id, 'proof-workflow-partner@example.test'),
    (v_other_partner_id, 'proof-workflow-other@example.test');
  INSERT INTO public.partner_profiles (id, email, full_name, mobile_number, status) VALUES
    (v_partner_id, 'proof-workflow-partner@example.test', 'Proof Workflow Fixture', '+10000000301', 'active'),
    (v_other_partner_id, 'proof-workflow-other@example.test', 'Proof Workflow Other Fixture', '+10000000302', 'active');

  BEGIN
    PERFORM public.submit_independent_partner_proof(
      v_other_partner_id, v_other_partner_id::text || '/no-stock.webp', 'No stock fixture', 'Retail',
      '20 Test Road, Noida', '', '', NULL, NULL, NULL, NULL, 'manual_no_gps',
      'a3000000-0000-4000-8000-000000000106', repeat('9', 64)
    );
    RAISE EXCEPTION 'TEST_SENTINEL: submission without stock unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'TEST_SENTINEL: submission without stock unexpectedly succeeded' OR
       position('No unreserved WildCard stock is available' IN SQLERRM) = 0 THEN RAISE; END IF;
  END;
  IF EXISTS (SELECT 1 FROM public.partner_proofs WHERE partner_profile_id = v_other_partner_id) OR
     EXISTS (SELECT 1 FROM public.partner_coin_ledger WHERE partner_profile_id = v_other_partner_id) THEN
    RAISE EXCEPTION 'Failed proof submission created evidence or a coin reservation';
  END IF;

  PERFORM public.admin_manage_partner_stock(
    v_admin_id, v_partner_id, NULL, 'issued', 3, 'Proof workflow isolated stock fixture',
    'a3000000-0000-4000-8000-000000000201'
  );

  v_proof_id := (public.submit_independent_partner_proof(
    v_partner_id, v_partner_id::text || '/initial.webp', 'Fixture shop', 'Retail',
    '12 Test Road, Noida', 'Near test marker', 'Initial evidence', NULL, NULL,
    NULL, NULL, 'manual_no_gps', v_initial_key, repeat('a', 64)
  )->>'proofId')::uuid;

  v_retry_proof_id := (public.submit_independent_partner_proof(
    v_partner_id, v_partner_id::text || '/retry.webp', 'Fixture shop', 'Retail',
    '12 Test Road, Noida', 'Near test marker', 'Initial evidence', NULL, NULL,
    NULL, NULL, 'manual_no_gps', v_initial_key, repeat('a', 64)
  )->>'proofId')::uuid;
  IF v_retry_proof_id <> v_proof_id OR
     (SELECT count(*) FROM public.partner_proofs WHERE partner_profile_id = v_partner_id) <> 1 OR
     (SELECT count(*) FROM public.partner_coin_ledger WHERE proof_id = v_proof_id AND entry_type = 'earning') <> 1 OR
     (public.get_partner_inventory_summary(v_partner_id)->>'reserved')::bigint <> 1 THEN
    RAISE EXCEPTION 'Initial proof retries were not idempotent or did not reserve exactly one card';
  END IF;

  BEGIN
    PERFORM public.submit_independent_partner_proof(
      v_partner_id, v_partner_id::text || '/different.webp', 'Fixture shop', 'Retail',
      'Different address, Noida', 'Near test marker', 'Initial evidence', NULL, NULL,
      NULL, NULL, 'manual_no_gps', v_initial_key, repeat('b', 64)
    );
    RAISE EXCEPTION 'TEST_SENTINEL: idempotency key reuse unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'TEST_SENTINEL: idempotency key reuse unexpectedly succeeded' OR
       position('idempotency key was reused with different evidence' IN SQLERRM) = 0 THEN RAISE; END IF;
  END;

  PERFORM public.admin_review_partner_proof_v2(v_admin_id, v_proof_id, 'approved', '', false);
  IF (SELECT status FROM public.partner_proofs WHERE id = v_proof_id) <> 'approved' OR
     (SELECT count(*) FROM public.partner_stock_movements
      WHERE proof_id = v_proof_id AND movement_type = 'distributed') <> 1 OR
     (SELECT status FROM public.partner_coin_ledger
      WHERE proof_id = v_proof_id AND entry_type = 'earning' AND proof_revision_id =
        (SELECT current_revision_id FROM public.partner_proofs WHERE id = v_proof_id)) <> 'approved' THEN
    RAISE EXCEPTION 'Approval did not atomically consume one card and approve the reward';
  END IF;

  BEGIN
    PERFORM public.partner_request_proof_correction(v_other_partner_id, v_proof_id, 'Not my proof');
    RAISE EXCEPTION 'TEST_SENTINEL: another partner requested correction on a proof they do not own';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'TEST_SENTINEL: another partner requested correction on a proof they do not own' OR
       position('Partner proof not found' IN SQLERRM) = 0 THEN RAISE; END IF;
  END;

  PERFORM public.partner_request_proof_correction(v_partner_id, v_proof_id, 'Correct the submitted location');
  PERFORM public.admin_review_partner_proof_v2(
    v_admin_id, v_proof_id, 'reopen_for_correction', 'Location needs correction', true
  );
  IF (SELECT status FROM public.partner_proofs WHERE id = v_proof_id) <> 'needs_correction' OR
     (SELECT count(*) FROM public.partner_coin_ledger
      WHERE related_proof_id = v_proof_id AND compensates_ledger_entry_id IS NOT NULL AND amount = -1000) <> 1 OR
     (SELECT count(*) FROM public.partner_proof_events
      WHERE proof_id = v_proof_id AND event_type = 'reopened_for_correction') <> 1 OR
     public.delivery_team_available_coins(v_partner_id) <> 0 THEN
    RAISE EXCEPTION 'Reopening did not preserve the audit trail and compensate the approved reward exactly once';
  END IF;

  v_retry_proof_id := (public.partner_resubmit_proof(
    v_partner_id, v_proof_id, v_partner_id::text || '/corrected.webp', 'Fixture shop', 'Retail',
    '12 Corrected Road, Noida', 'Corrected marker', 'Corrected evidence', NULL, NULL,
    NULL, NULL, 'manual_no_gps', v_resubmit_key, repeat('c', 64)
  )->>'proofId')::uuid;
  v_retry_revision_id := (public.partner_resubmit_proof(
    v_partner_id, v_proof_id, v_partner_id::text || '/duplicate.webp', 'Fixture shop', 'Retail',
    '12 Corrected Road, Noida', 'Corrected marker', 'Corrected evidence', NULL, NULL,
    NULL, NULL, 'manual_no_gps', v_resubmit_key, repeat('c', 64)
  )->>'revisionId')::uuid;
  IF v_retry_proof_id <> v_proof_id OR
     (SELECT count(*) FROM public.partner_proof_revisions WHERE proof_id = v_proof_id) <> 2 OR
     (SELECT count(*) FROM public.partner_coin_ledger
      WHERE proof_id = v_proof_id AND entry_type = 'earning') <> 2 OR
     (SELECT status FROM public.partner_proofs WHERE id = v_proof_id) <> 'pending' OR
     (SELECT current_revision_id FROM public.partner_proofs WHERE id = v_proof_id) <> v_retry_revision_id OR
     (public.get_partner_inventory_summary(v_partner_id)->>'reserved')::bigint <> 0 THEN
    RAISE EXCEPTION 'Correction resubmission was duplicated, failed to become pending, or reserved a second card';
  END IF;
  PERFORM public.admin_review_partner_proof_v2(v_admin_id, v_proof_id, 'approved', '', false);
  IF public.delivery_team_available_coins(v_partner_id) <> 1000 OR
     (public.get_partner_inventory_summary(v_partner_id)->>'delivered')::bigint <> 1 OR
     (SELECT count(*) FROM public.partner_stock_movements
      WHERE proof_id = v_proof_id AND movement_type = 'distributed') <> 1 THEN
    RAISE EXCEPTION 'Resubmission approval duplicated its reward or physical stock consumption';
  END IF;

  PERFORM public.partner_request_proof_correction(v_partner_id, v_proof_id, 'Please verify the updated record');
  PERFORM public.admin_review_partner_proof_v2(
    v_admin_id, v_proof_id, 'deny_correction_request', 'The approved record is correct', false
  );
  IF (SELECT status FROM public.partner_proofs WHERE id = v_proof_id) <> 'approved' OR
     (SELECT count(*) FROM public.partner_coin_ledger WHERE related_proof_id = v_proof_id) <> 1 THEN
    RAISE EXCEPTION 'Declining a correction request changed the approved reward or status';
  END IF;

  v_rejected_proof_id := (public.submit_independent_partner_proof(
    v_partner_id, v_partner_id::text || '/rejected.webp', 'Rejected fixture shop', 'Retail',
    '14 Test Road, Noida', '', 'Rejected evidence', NULL, NULL, NULL, NULL, 'manual_no_gps',
    v_rejected_key, repeat('d', 64)
  )->>'proofId')::uuid;
  PERFORM public.admin_review_partner_proof_v2(
    v_admin_id, v_rejected_proof_id, 'rejected', 'Photo does not show the delivery', false
  );
  SELECT
    (summary->>'available')::bigint,
    (summary->>'reserved')::bigint,
    (summary->>'delivered')::bigint
  INTO v_available, v_reserved, v_delivered
  FROM (SELECT public.get_partner_inventory_summary(v_partner_id) AS summary) stock;
  IF (SELECT status FROM public.partner_proofs WHERE id = v_rejected_proof_id) <> 'rejected' OR
     v_available <> 1 OR v_reserved <> 0 OR v_delivered <> 2 OR
     (SELECT status FROM public.partner_coin_ledger WHERE proof_id = v_rejected_proof_id AND entry_type = 'earning') <> 'rejected' THEN
    RAISE EXCEPTION 'Rejected proof did not keep its physical card consumed and reward uncredited';
  END IF;
  PERFORM public.partner_resubmit_proof(
    v_partner_id, v_rejected_proof_id, v_partner_id::text || '/rejected-corrected.webp',
    'Rejected fixture shop', 'Retail', '14 Corrected Road, Noida', '', 'Corrected evidence',
    NULL, NULL, NULL, NULL, 'manual_no_gps', v_insufficient_key, repeat('e', 64)
  );
  IF (public.get_partner_inventory_summary(v_partner_id)->>'reserved')::bigint <> 0 OR
     (SELECT count(*) FROM public.partner_stock_movements
      WHERE proof_id = v_rejected_proof_id AND movement_type = 'distributed') <> 1 THEN
    RAISE EXCEPTION 'Resubmitting a rejected delivery reserved or consumed another card';
  END IF;

  v_insufficient_proof_id := (public.submit_independent_partner_proof(
    v_partner_id, v_partner_id::text || '/insufficient.webp', 'Insufficient balance fixture', 'Retail',
    '16 Test Road, Noida', '', '', NULL, NULL, NULL, NULL, 'manual_no_gps',
    'a3000000-0000-4000-8000-000000000105', repeat('f', 64)
  )->>'proofId')::uuid;
  PERFORM public.admin_review_partner_proof_v2(v_admin_id, v_insufficient_proof_id, 'approved', '', false);
  PERFORM public.admin_adjust_partner_coins(
    v_admin_id, v_partner_id, -1500, 'Isolated insufficient balance fixture',
    'a3000000-0000-4000-8000-000000000202', false
  );
  BEGIN
    PERFORM public.admin_review_partner_proof_v2(
      v_admin_id, v_insufficient_proof_id, 'reopen_for_correction',
      'Insufficient balance correction check', true
    );
    RAISE EXCEPTION 'TEST_SENTINEL: reopening with insufficient coins unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'TEST_SENTINEL: reopening with insufficient coins unexpectedly succeeded' OR
       position('Insufficient available NGA Coins' IN SQLERRM) = 0 THEN RAISE; END IF;
  END;
  IF (SELECT status FROM public.partner_proofs WHERE id = v_insufficient_proof_id) <> 'approved' OR
     EXISTS (SELECT 1 FROM public.partner_coin_ledger
       WHERE related_proof_id = v_insufficient_proof_id AND compensates_ledger_entry_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Insufficient-balance correction partially changed proof or ledger state';
  END IF;

  v_overview := public.get_delivery_team_overview(v_admin_id);
  IF (v_overview->>'totalPartners')::bigint <> (SELECT count(*) FROM public.partner_profiles) OR
     (v_overview->>'activePartners')::bigint <>
       (SELECT count(*) FROM public.partner_profiles WHERE status = 'active') OR
     (v_overview->>'totalAvailableCoins')::bigint <>
       (SELECT coalesce(sum(public.delivery_team_available_coins(id)), 0) FROM public.partner_profiles) OR
     (v_overview->>'totalIssuedStock')::bigint <>
       (SELECT coalesce(sum(quantity), 0) FROM public.partner_stock_movements
        WHERE movement_type IN ('issued', 'restocked') AND quantity > 0) OR
     (v_overview->>'pendingProofs')::bigint <>
       (SELECT count(*) FROM public.partner_proofs WHERE status IN ('pending', 'correction_requested')) THEN
    RAISE EXCEPTION 'Delivery Team overview cards do not match authoritative global records';
  END IF;

  PERFORM public.admin_manage_partner_stock(
    v_admin_id, v_partner_id, NULL, 'issued', 1, 'Legacy RPC compatibility fixture',
    'a3000000-0000-4000-8000-000000000203'
  );
  v_legacy_proof_id := public.submit_independent_partner_proof(
    v_partner_id, v_partner_id::text || '/legacy-compat.webp', '',
    'Retail', '18 Test Road, Noida', '', 'Legacy client payload', NULL, NULL,
    NULL, NULL, 'manual_no_gps'
  );
  IF (SELECT status FROM public.partner_proofs WHERE id = v_legacy_proof_id) <> 'pending' OR
     (SELECT business_name FROM public.partner_proofs WHERE id = v_legacy_proof_id) IS DISTINCT FROM '' OR
     (SELECT current_revision_id IS NULL FROM public.partner_proofs WHERE id = v_legacy_proof_id) OR
     (SELECT count(*) FROM public.partner_proof_revisions
      WHERE proof_id = v_legacy_proof_id AND revision_number = 1) <> 1 OR
     (SELECT count(*) FROM public.partner_proof_events
      WHERE proof_id = v_legacy_proof_id AND event_type = 'submitted') <> 1 OR
     (SELECT count(*) FROM public.partner_coin_ledger
      WHERE proof_id = v_legacy_proof_id AND entry_type = 'earning'
        AND status = 'pending' AND proof_revision_id IS NULL
        AND reference = 'Independent delivery') <> 1 OR
     (public.get_partner_inventory_summary(v_partner_id)->>'reserved')::bigint <> 1 THEN
    RAISE EXCEPTION 'The legacy proof submission RPC did not remain compatible with revision and reservation triggers';
  END IF;

  PERFORM public.review_partner_proof(
    v_legacy_proof_id, v_admin_id, 'approved', 'Legacy client compatibility approval'
  );
  IF (SELECT status FROM public.partner_proofs WHERE id = v_legacy_proof_id) <> 'approved' OR
     (SELECT count(*) FROM public.partner_coin_ledger
      WHERE proof_id = v_legacy_proof_id AND entry_type = 'earning' AND status = 'approved') <> 1 OR
     (SELECT count(*) FROM public.partner_stock_movements
      WHERE proof_id = v_legacy_proof_id AND movement_type = 'distributed') <> 1 THEN
    RAISE EXCEPTION 'The legacy review flow did not remain compatible with the new proof ledger and stock rules';
  END IF;

END;
$test$;
