import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildPartnerAuthRedirect,
  normalizePartnerLocationSubmission,
  normalizePartnerEmail,
  normalizePartnerMobile,
  normalizePartnerName,
  normalizePreferredDeliveryAreas,
  parsePartnerAuthSignupUser,
  partnerPasswordIsStrong,
  validatePartnerRegistration,
  validatePartnerLocation,
} from './partnerAuth';
import {
  INDIAN_STATES_AND_UNION_TERRITORIES,
  normalizeDetectedIndianState,
} from '../shared/indianStates';

test('partner registration validation requires isolated profile fields and a strong password', () => {
  assert.equal(normalizePartnerEmail('  Partner@Example.COM  '), 'partner@example.com');
  assert.equal(normalizePartnerMobile('+91 (98765) 43210'), '+919876543210');
  assert.equal(normalizePartnerName('  Delivery   Partner  '), 'Delivery Partner');
  assert.equal(partnerPasswordIsStrong('Password123!'), true);
  assert.equal(partnerPasswordIsStrong('password123'), false);

  assert.deepEqual(validatePartnerRegistration({
    email: 'partner@example.com',
    password: 'Password123!',
    mobileNumber: '+91 98765 43210',
    fullName: 'Delivery Partner',
    state: 'Rajasthan',
    preferredDeliveryAreas: 'Jaipur, Vaishali Nagar',
  }), {
    valid: true,
    email: 'partner@example.com',
    password: 'Password123!',
    mobileNumber: '+919876543210',
    fullName: 'Delivery Partner',
    state: 'Rajasthan',
    preferredDeliveryAreas: ['Jaipur', 'Vaishali Nagar'],
  });
});

test('partner registration permits only the alphabetized Indian states and union territories', () => {
  assert.equal(INDIAN_STATES_AND_UNION_TERRITORIES.length, 36);
  assert.deepEqual(
    [...INDIAN_STATES_AND_UNION_TERRITORIES].sort((left, right) => left.localeCompare(right, 'en-IN')),
    INDIAN_STATES_AND_UNION_TERRITORIES,
  );
  assert.equal(normalizePreferredDeliveryAreas(' Tilak Nagar, Janakpuri, tilak nagar ')?.length, 2);
  assert.equal(normalizePreferredDeliveryAreas(Array.from({ length: 26 }, () => 'A'.repeat(80))), undefined);
  assert.equal(validatePartnerRegistration({
    email: 'partner@example.com',
    password: 'Password123!',
    mobileNumber: '+91 98765 43210',
    fullName: 'Delivery Partner',
    state: 'California',
    preferredDeliveryAreas: '',
  }).valid, false);
  assert.equal(normalizeDetectedIndianState('Delhi'), 'National Capital Territory of Delhi');
  assert.equal(normalizeDetectedIndianState('Pondicherry'), 'Puducherry');
  assert.equal(normalizeDetectedIndianState('California'), undefined);
  assert.equal(validatePartnerRegistration({
    email: 'partner@example.com',
    password: 'Password123!',
    mobileNumber: '+91 98765 43210',
    fullName: 'Delivery Partner',
    preferredDeliveryAreas: '',
  }).valid, false);
});

test('partner email redirects preserve an existing query separator for Auth templates', () => {
  const signup = buildPartnerAuthRedirect('https://www.neargrowads.com', 'signup');
  const recovery = buildPartnerAuthRedirect('https://www.neargrowads.com', 'recovery');
  assert.equal(signup, 'https://www.neargrowads.com/partners/portal-preview?mode=signup&confirmed=1');
  assert.equal(recovery, 'https://www.neargrowads.com/partners/recovery?mode=recovery');
  assert.match(signup, /\?[^#]+&[^#]+/);
  assert.match(recovery, /\?[^#]+$/);
});

test('partner registration rejects malformed email, mobile, name and weak passwords', () => {
  assert.equal(validatePartnerRegistration({
    email: 'not-an-email',
    password: 'Password123!',
    mobileNumber: '+91 98765 43210',
    fullName: 'Delivery Partner',
  }).valid, false);
  assert.equal(validatePartnerRegistration({
    email: 'partner@example.com',
    password: 'weak',
    mobileNumber: '+91 98765 43210',
    fullName: 'Delivery Partner',
  }).valid, false);
  assert.equal(validatePartnerRegistration({
    email: 'partner@example.com',
    password: 'Password123!',
    mobileNumber: '12',
    fullName: 'Delivery Partner',
  }).valid, false);
});

test('partner locations allow explicit manual fallback and require fresh, bounded GPS evidence', () => {
  const manual = {
    address: 'Sector 5, Noida',
    latitude: null,
    longitude: null,
    accuracyMeters: null,
    capturedAt: null,
    source: 'manual_no_gps',
    components: null,
  };
  assert.deepEqual(validatePartnerLocation(manual), manual);
  assert.deepEqual(normalizePartnerLocationSubmission(manual), manual);

  const capturedAt = new Date().toISOString();
  const detected = {
    address: 'Main Road, Noida, Uttar Pradesh, India',
    latitude: 28.5,
    longitude: 77.3,
    accuracyMeters: 12.5,
    capturedAt,
    source: 'gps_reverse_geocoded',
    components: {
      locality: null,
      city: 'Noida',
      district: null,
      state: 'Uttar Pradesh',
      postalCode: null,
      country: 'India',
    },
    locationToken: 'a'.repeat(43),
  };
  assert.deepEqual(normalizePartnerLocationSubmission(detected), {
    ...detected,
    capturedAt: new Date(capturedAt).toISOString(),
  });
  assert.equal(normalizePartnerLocationSubmission({ ...detected, locationToken: undefined }), undefined);
  assert.equal(normalizePartnerLocationSubmission({
    ...detected,
    capturedAt: new Date(Date.now() - 31 * 60_000).toISOString(),
  }), undefined);
  assert.equal(validatePartnerLocation({ ...detected, accuracyMeters: 50_001 }), undefined);
  assert.equal(validatePartnerLocation({
    ...manual,
    latitude: 28.5,
  }), undefined);
});

test('partner signup accepts Supabase Auth user objects with top-level fields', () => {
  assert.deepEqual(parsePartnerAuthSignupUser({
    id: 'auth-user-id',
    email: 'partner@example.com',
    email_confirmed_at: null,
  }), {
    id: 'auth-user-id',
    email: 'partner@example.com',
    email_confirmed_at: null,
  });
});

test('partner signup continues to accept token responses with a nested user', () => {
  assert.deepEqual(parsePartnerAuthSignupUser({
    access_token: 'redacted',
    user: {
      id: 'auth-user-id',
      email: 'partner@example.com',
      email_confirmed_at: '2026-11-24T00:00:00Z',
    },
  }), {
    id: 'auth-user-id',
    email: 'partner@example.com',
    email_confirmed_at: '2026-11-24T00:00:00Z',
  });
});

test('partner SQL migration is isolated by separate tables, RLS and service-role-only grants', () => {
  const migration = readFileSync(new URL('../supabase/migrations/20261123120000_partner_identity_isolation.sql', import.meta.url), 'utf8');
  assert.match(migration, /create table if not exists public\.partner_profiles/i);
  assert.match(migration, /create table if not exists public\.partner_sessions/i);
  assert.match(migration, /references auth\.users\(id\) on delete cascade/i);
  assert.match(migration, /alter table public\.partner_profiles enable row level security/i);
  assert.match(migration, /alter table public\.partner_sessions enable row level security/i);
  assert.match(migration, /revoke all on public\.partner_profiles, public\.partner_sessions\s+from public, anon, authenticated/i);
  assert.match(migration, /grant all on public\.partner_profiles, public\.partner_sessions\s+to service_role/i);
  assert.match(migration, /partner_profiles_no_direct_access/i);
  assert.match(migration, /partner_sessions_no_direct_access/i);
  assert.match(migration, /to anon, authenticated[\s\S]*using \(false\)/i);
  assert.match(migration, /prevent_admin_partner_profile/i);
  assert.match(migration, /from public\.admin_users/i);
});

test('partner routes and authorization keep partner sessions separate from CMS admin middleware', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.match(server, /PARTNER_SESSION_COOKIE = 'neargrow_partner_session'/);
  assert.match(server, /app\.post\('\/api\/partners\/register'/);
  assert.match(server, /app\.post\('\/api\/partners\/login'/);
  assert.match(server, /app\.post\('\/api\/partners\/logout'/);
  assert.match(server, /app\.post\('\/api\/partners\/auth\/recovery'/);
  assert.match(server, /app\.post\('\/api\/partners\/auth\/confirm-signup'/);
  assert.match(server, /app\.post\('\/api\/partners\/auth\/complete'/);
  assert.match(server, /app\.get\('\/api\/partners\/dashboard'/);
  assert.match(server, /app_metadata: \{ account_type: 'partner' \}/);
  assert.match(server, /adminRows\.length/);
  assert.match(server, /readPartnerProfile\(userId\)/);
  assert.match(server, /partner_sessions/);
  assert.match(server, /isPartnerIdentity\(token\.userId, profile\.email\)/);
  assert.match(server, /app_metadata\?\.account_type !== 'partner'/);
  assert.match(server, /banned_until/);
  assert.match(server, /A-Za-z0-9\._~-.*43,128/);
  assert.match(server, /tokenHash = typeof req\.body\?\.tokenHash/);
  assert.match(server, /tokenType !== 'recovery'/);
  assert.match(server, /supabaseAuthRequest\('verify'/);
  assert.doesNotMatch(server, /res\.locals\.partnerIdentity\s*=\s*res\.locals\.adminIdentity/);
  assert.match(app, /\['\/partners\/portal-preview', '\/partners\/dashboard', '\/partners\/recovery', '\/partners\/register', '\/partners\/login'\]\.includes\(currentPath\)/);
});

test('profile updates require the authenticated partner and state filters require an authorized admin', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const profileRoute = server.slice(
    server.indexOf("app.patch('/api/partners/profile'"),
    server.indexOf("app.post('/api/partners/reverse-geocode'"),
  );
  const partnerListRoute = server.slice(
    server.indexOf("app.get('/api/admin/delivery-team/partners'"),
    server.indexOf("app.get('/api/admin/delivery-team/partners/:partnerId'"),
  );
  assert.match(profileRoute, /requirePartnerSession\(req, res\)/);
  assert.match(profileRoute, /preferred_delivery_areas/);
  assert.match(profileRoute, /partnerLocationTokenIsValid/);
  assert.match(profileRoute, /partnerLocationColumns\('current'/);
  assert.match(partnerListRoute, /currentAdmin\(res\)/);
  assert.match(partnerListRoute, /normalizeIndianState\(requestedState\)/);
  assert.match(partnerListRoute, /get_delivery_team_partners_by_state/);

  const registrationGeocodeStart = server.indexOf("app.post('/api/partners/registration-reverse-geocode'");
  const registrationGeocodeEnd = server.indexOf('\n  app.', registrationGeocodeStart + 1);
  const registrationGeocodeRoute = server.slice(registrationGeocodeStart, registrationGeocodeEnd);
  assert.match(registrationGeocodeRoute, /isSameOriginRequest\(req\)/);
  assert.match(registrationGeocodeRoute, /partnerReverseGeocodeRequestLimiter\.allow/);
  assert.match(registrationGeocodeRoute, /reverseDetailed/);
  assert.doesNotMatch(registrationGeocodeRoute, /requirePartnerSession/);

  const adminDetailRoute = server.slice(
    server.indexOf("app.get('/api/admin/delivery-team/partners/:partnerId'"),
    server.indexOf("app.post('/api/admin/delivery-team/partners/:partnerId/coins'"),
  );
  assert.match(adminDetailRoute, /currentAdmin\(res\)/);
  assert.match(adminDetailRoute, /readPartnerAuthStatus\(partnerId\)/);
  assert.match(adminDetailRoute, /email: authUser\.email/);
  assert.doesNotMatch(adminDetailRoute, /app_metadata|access_token|encrypted_password/);
});

test('partner photo uploads validate the image and bind storage and database paths to the active partner', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const photoRouteStart = server.indexOf("app.post('/api/partners/profile/photo'");
  const photoRoute = server.slice(photoRouteStart, server.indexOf("app.post('/api/partners/reverse-geocode'", photoRouteStart));
  assert.match(photoRoute, /isSameOriginRequest\(req\)/);
  assert.match(photoRoute, /requirePartnerSession\(req, res\)/);
  assert.match(photoRoute, /parsePartnerProofPhoto\(req\.body\?\.photoDataUrl\)/);
  assert.match(photoRoute, /createPartnerProofPhoto\(profile\.id/);
  assert.match(photoRoute, /subdirectory: 'avatars'/);
  assert.match(photoRoute, /partner_profiles\?id=eq\.\$\{encodeURIComponent\(profile\.id\)\}/);
  assert.match(photoRoute, /removePartnerProofPhoto\(newAvatarPath\)/);
  assert.doesNotMatch(photoRoute, /req\.body\?\.avatar_path/);
  assert.match(server, /const \{ avatarPath, \.\.\.safeProfile \} = profile/);

  const migration = readFileSync(new URL('../supabase/migrations/20261129190000_partner_profile_avatar.sql', import.meta.url), 'utf8');
  assert.match(migration, /add column if not exists avatar_path text/);
  assert.match(migration, /avatar_path like id::text \|\| '\/avatars\/%'/);
});

test('partner location migration keeps private data nullable and admin searches use authenticated email and areas', () => {
  const migration = readFileSync(new URL('../supabase/migrations/20261205120000_partner_registration_location_details.sql', import.meta.url), 'utf8');
  assert.match(migration, /add column registration_location_address text/);
  assert.match(migration, /add column current_location_address text/);
  assert.match(migration, /partner_profiles_registration_location_check/);
  assert.match(migration, /partner_profiles_current_location_check/);
  assert.match(migration, /join auth\.users u on u\.id = p\.id/);
  assert.match(migration, /coalesce\(u\.email, ''\) ilike/);
  assert.match(migration, /unnest\(p\.preferred_delivery_areas\)/);
  assert.match(migration, /revoke all on function public\.get_delivery_team_partners_by_state[\s\S]*from public, anon, authenticated/i);
  assert.match(migration, /grant execute on function public\.get_delivery_team_partners_by_state[\s\S]*to service_role/i);
  assert.doesNotMatch(migration, /^\s*(?:drop|truncate)\b/im);
});
