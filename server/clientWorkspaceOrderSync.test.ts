import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { syncVerifiedServiceOrderToClientWorkspace } from './clientWorkspaceOrderSync.ts';

const serviceOrderId = '00000000-0000-4000-8000-000000000001';
const businessId = '00000000-0000-4000-8000-000000000002';

test('links only through the verified service-order RPC and validates its business result', async () => {
  let request: { path: string; init?: RequestInit } | undefined;
  const result = await syncVerifiedServiceOrderToClientWorkspace({
    databaseRequest: async (path, init) => {
      request = { path, init };
      return Response.json(businessId);
    },
  }, serviceOrderId);

  assert.equal(result, businessId);
  assert.equal(request?.path, 'rest/v1/rpc/link_verified_service_order_to_client_workspace');
  assert.equal(request?.init?.method, 'POST');
  assert.deepEqual(JSON.parse(String(request?.init?.body)), {
    p_service_order_id: serviceOrderId,
    p_user_id: null,
  });
});

test('rejects a paid-order sync response that did not create or link a business', async () => {
  await assert.rejects(() => syncVerifiedServiceOrderToClientWorkspace({
    databaseRequest: async () => Response.json(null),
  }, serviceOrderId), /could not be linked to Client Workspace/);
});

test('migration links only verified live purchases and keeps linkage server-only', () => {
  const migration = readFileSync(
    new URL('../supabase/migrations/20261220130000_link_verified_orders_to_client_workspace.sql', import.meta.url),
    'utf8',
  );
  assert.match(migration, /payment_status <> 'paid' OR order_row\.provider_mode <> 'live'/i);
  assert.match(migration, /user_row\.email_confirmed_at IS NOT NULL/i);
  assert.match(migration, /service_order_id uuid PRIMARY KEY/i);
  assert.match(migration, /ON CONFLICT \(business_id, service_slug\)/i);
  assert.match(migration, /REVOKE ALL ON TABLE public\.client_workspace_orders FROM anon, authenticated, PUBLIC/i);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.link_verified_client_workspace_orders\(uuid, text\)[\s\S]*?TO service_role/i);
  assert.match(migration, /ON CONFLICT \(business_id, user_id\) DO NOTHING/i);
});

test('forward migration replaces both RPCs without ambiguous colliding variables', () => {
  const migration = readFileSync(
    new URL('../supabase/migrations/20261220140000_fix_verified_order_client_workspace_rpc.sql', import.meta.url),
    'utf8',
  );

  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.link_verified_service_order_to_client_workspace/i);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.link_verified_client_workspace_orders/i);
  assert.match(migration, /SECURITY DEFINER[\s\S]*SET search_path = pg_catalog, public, auth/i);
  assert.match(migration, /(?:order_record|order_row)\.payment_status <> 'paid' OR (?:order_record|order_row)\.provider_mode <> 'live'/i);
  assert.match(migration, /order_record\.customer_email[\s\S]*order_record\.payment_status = 'paid'[\s\S]*order_record\.provider_mode = 'live'/i);
  assert.match(migration, /user_row\.email_confirmed_at IS NOT NULL/i);
  assert.match(migration, /PERFORM pg_catalog\.pg_advisory_xact_lock/i);
  assert.match(migration, /FOR UPDATE/i);
  assert.match(migration, /ON CONFLICT \(business_id, service_slug\)/i);
  assert.match(migration, /ON CONFLICT \(business_id, user_id\) DO NOTHING/i);

  for (const variable of [
    'v_business_id',
    'v_business_status',
    'v_customer_email',
    'v_requested_business_name',
    'v_business_name',
    'v_service_slug',
    'v_service_name',
    'v_verified_email',
    'v_order_id',
    'v_linked_count',
  ]) {
    assert.match(migration, new RegExp(`\\b${variable}\\b`));
  }

  const declareBlocks = [...migration.matchAll(/DECLARE([\s\S]*?)BEGIN/g)].map((match) => match[1]);
  for (const declarationBlock of declareBlocks) {
    assert.doesNotMatch(
      declarationBlock,
      /^\s*(business_id|business_status|customer_email|service_slug|service_name|verified_email|order_id|linked_count)\s+(uuid|text|integer)\b/m,
    );
  }
  assert.doesNotMatch(migration, /\bINSERT INTO public\.[a-z_]+\b[\s\S]*\bCREATE\s+TRIGGER\b/i);
  assert.doesNotMatch(migration, /\bBACKFILL\b/i);

  assert.match(migration, /REVOKE ALL ON FUNCTION public\.link_verified_service_order_to_client_workspace\(uuid, uuid\)[\s\S]*FROM PUBLIC, anon, authenticated/i);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.link_verified_service_order_to_client_workspace\(uuid, uuid\)[\s\S]*TO service_role/i);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.link_verified_client_workspace_orders\(uuid, text\)[\s\S]*FROM PUBLIC, anon, authenticated/i);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.link_verified_client_workspace_orders\(uuid, text\)[\s\S]*TO service_role/i);
});

test('later schema migration keeps the verified RPC variables unambiguous', () => {
  const migration = readFileSync(
    new URL('../supabase/migrations/20261220130000_link_verified_orders_to_client_workspace.sql', import.meta.url),
    'utf8',
  );
  const declareBlocks = [...migration.matchAll(/DECLARE([\s\S]*?)BEGIN/g)].map((match) => match[1]);

  assert.match(migration, /v_business_id uuid/i);
  assert.match(migration, /v_verified_email text/i);
  assert.match(migration, /v_order_id uuid/i);
  for (const declarationBlock of declareBlocks) {
    assert.doesNotMatch(
      declarationBlock,
      /^\s*(business_id|business_status|customer_email|verified_email|service_slug|service_name|order_id|linked_count)\s+(uuid|text|integer)\b/m,
    );
  }
});

const checkoutTargetMigration = new URL(
  '../supabase/migrations/20261223120000_bind_paid_workspace_order_to_selected_business.sql',
  import.meta.url,
);

test(
  'checkout target migration stores a selected business and links only after a live paid verification',
  {
    skip: !existsSync(checkoutTargetMigration)
      ? 'pending SQL migration is excluded from the source-only release'
      : false,
  },
  () => {
    const migration = readFileSync(checkoutTargetMigration, 'utf8');
    assert.match(migration, /ADD COLUMN IF NOT EXISTS client_workspace_target_business_id uuid/i);
    assert.match(migration, /REFERENCES public\.client_businesses\(id\) ON DELETE RESTRICT/i);
    assert.match(migration, /order_row\.payment_status <> 'paid' OR order_row\.provider_mode <> 'live'/i);
    assert.match(migration, /order_row\.client_workspace_target_business_id/i);
    assert.match(migration, /membership\.status = 'active'/i);
    assert.match(migration, /business\.status = 'active'/i);
    assert.match(migration, /user_row\.email_confirmed_at IS NOT NULL/i);
    assert.match(migration, /p_user_id IS NULL OR user_row\.id = p_user_id/i);
    assert.match(migration, /ON CONFLICT \(business_id, service_slug\)/i);
    assert.match(migration, /ON CONFLICT \(service_order_id\) DO NOTHING/i);
    assert.match(migration, /ON CONFLICT \(business_id, user_id\) DO NOTHING/i);
    assert.match(migration, /REVOKE ALL ON FUNCTION public\.link_verified_service_order_to_client_workspace\(uuid, uuid\)[\s\S]*FROM PUBLIC, anon, authenticated/i);
    assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.link_verified_service_order_to_client_workspace\(uuid, uuid\)[\s\S]*TO service_role/i);
  },
);
