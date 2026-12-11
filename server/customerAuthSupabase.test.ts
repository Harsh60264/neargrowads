import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CUSTOMER_AUTH_PREVIEW_BRANCH,
  CUSTOMER_AUTH_PRODUCTION_PROJECT_REF,
  resolveCustomerAuthSupabaseConfiguration,
  customerAuthSupabaseRequest,
} from './customerAuthSupabase.ts';

function fakeSupabaseJwt(ref: string, role: 'anon' | 'service_role'): string {
  const payload = Buffer.from(JSON.stringify({ ref, role }), 'utf8').toString('base64url');
  return `header.${payload}.signature`;
}

test('uses the Production Auth project only for the approved Preview branch', () => {
  const anonKey = fakeSupabaseJwt(CUSTOMER_AUTH_PRODUCTION_PROJECT_REF, 'anon');
  const configuration = resolveCustomerAuthSupabaseConfiguration({
    VERCEL_ENV: 'preview',
    CUSTOMER_AUTH_PREVIEW_BRANCH,
    CUSTOMER_AUTH_PREVIEW_SUPABASE_URL: `https://${CUSTOMER_AUTH_PRODUCTION_PROJECT_REF}.supabase.co`,
    CUSTOMER_AUTH_PREVIEW_SUPABASE_ANON_KEY: anonKey,
    SUPABASE_URL: 'https://kdaixomygsuxadofoieb.supabase.co',
    SUPABASE_ANON_KEY: fakeSupabaseJwt('kdaixomygsuxadofoieb', 'anon'),
  });

  assert.equal(configuration.url, `https://${CUSTOMER_AUTH_PRODUCTION_PROJECT_REF}.supabase.co`);
  assert.equal(configuration.anonKey, anonKey);
  assert.equal(configuration.usesProductionPreview, true);
});

test('keeps other Preview deployments on the configured staging Auth project', () => {
  const configuration = resolveCustomerAuthSupabaseConfiguration({
    VERCEL_ENV: 'preview',
    SUPABASE_URL: 'https://kdaixomygsuxadofoieb.supabase.co',
    SUPABASE_ANON_KEY: 'staging-anon-key',
  });

  assert.equal(configuration.url, 'https://kdaixomygsuxadofoieb.supabase.co');
  assert.equal(configuration.anonKey, 'staging-anon-key');
  assert.equal(configuration.usesProductionPreview, false);
});

test('allows Google start URL resolution without a key but fails Auth requests closed', async () => {
  const environment = {
    VERCEL_ENV: 'preview',
    CUSTOMER_AUTH_PREVIEW_BRANCH,
    CUSTOMER_AUTH_PREVIEW_SUPABASE_URL: `https://${CUSTOMER_AUTH_PRODUCTION_PROJECT_REF}.supabase.co`,
  };

  assert.equal(
    resolveCustomerAuthSupabaseConfiguration(environment).url,
    `https://${CUSTOMER_AUTH_PRODUCTION_PROJECT_REF}.supabase.co`,
  );
  await assert.rejects(
    customerAuthSupabaseRequest('token?grant_type=pkce', {}, undefined, environment),
    /anon key is not configured/i,
  );
});

test('rejects Production Auth configuration outside the exact Preview branch and project', () => {
  const valid = {
    VERCEL_ENV: 'preview',
    CUSTOMER_AUTH_PREVIEW_BRANCH,
    CUSTOMER_AUTH_PREVIEW_SUPABASE_URL: `https://${CUSTOMER_AUTH_PRODUCTION_PROJECT_REF}.supabase.co`,
    CUSTOMER_AUTH_PREVIEW_SUPABASE_ANON_KEY:
      fakeSupabaseJwt(CUSTOMER_AUTH_PRODUCTION_PROJECT_REF, 'anon'),
  };

  for (const environment of [
    { ...valid, VERCEL_ENV: 'production' },
    { ...valid, CUSTOMER_AUTH_PREVIEW_BRANCH: 'another-branch' },
    { ...valid, VERCEL_GIT_COMMIT_REF: 'another-branch' },
    { ...valid, CUSTOMER_AUTH_PREVIEW_SUPABASE_URL: 'https://another-project.supabase.co' },
    {
      ...valid,
      CUSTOMER_AUTH_PREVIEW_SUPABASE_ANON_KEY:
        fakeSupabaseJwt(CUSTOMER_AUTH_PRODUCTION_PROJECT_REF, 'service_role'),
    },
    {
      ...valid,
      CUSTOMER_AUTH_PREVIEW_SUPABASE_ANON_KEY: fakeSupabaseJwt('kdaixomygsuxadofoieb', 'anon'),
    },
  ]) {
    assert.throws(() => resolveCustomerAuthSupabaseConfiguration(environment));
  }
});
