import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  ADMIN_SECTION_ACTIONS,
  DEFAULT_SUPER_ADMIN_PERMISSIONS,
  hasAdminPermission,
  satisfiesAdminPermissionRule,
  validateAdminPermissions,
  type AdminPermissionRule,
} from '../shared/adminPermissions';

test('permission matrix matches supported actions and includes Page Content publishing', () => {
  assert.deepEqual(ADMIN_SECTION_ACTIONS.content, ['view', 'edit', 'publish']);
  assert.deepEqual(ADMIN_SECTION_ACTIONS.dashboard, ['view']);
  assert.deepEqual(ADMIN_SECTION_ACTIONS.securityMonitoring, ['view', 'edit']);
  assert.deepEqual(ADMIN_SECTION_ACTIONS.houseOfStrangers, ['view', 'edit']);
  assert.deepEqual(ADMIN_SECTION_ACTIONS.deliveryTeam, ['view', 'create', 'edit']);
  assert.deepEqual(ADMIN_SECTION_ACTIONS.nearbyListings, ['view', 'create', 'edit', 'publish']);
});

test('server permission validation accepts supported Page Content publishing and rejects invented actions', () => {
  assert.deepEqual(validateAdminPermissions({ content: { view: true, publish: true } }), {
    content: { view: true, publish: true },
  });
  assert.equal(validateAdminPermissions({ dashboard: { view: true, publish: true } }), undefined);
  assert.equal(validateAdminPermissions({ unknownSection: { view: true } }), undefined);
  assert.equal(validateAdminPermissions({ content: { publish: true } }), undefined);
});

test('Super Admin defaults include normal content actions but exclude Security Monitoring', () => {
  assert.equal(DEFAULT_SUPER_ADMIN_PERMISSIONS.content?.publish, true);
  assert.equal(DEFAULT_SUPER_ADMIN_PERMISSIONS.caseStudies?.delete, true);
  assert.equal(DEFAULT_SUPER_ADMIN_PERMISSIONS.blogs?.publish, true);
  assert.equal(DEFAULT_SUPER_ADMIN_PERMISSIONS.securityMonitoring, undefined);
  assert.equal(DEFAULT_SUPER_ADMIN_PERMISSIONS.deliveryTeam, undefined);
  assert.deepEqual(DEFAULT_SUPER_ADMIN_PERMISSIONS.nearbyListings, { view: true, create: true, edit: true, publish: true });
});

test('Page Content publishing is permission-gated and privileged routes remain protected', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const adminPage = readFileSync(new URL('../src/components/admin/AdminPage.tsx', import.meta.url), 'utf8');
  const permissionMapStart = server.indexOf('function requiredAdminPermission(');
  const permissionMapEnd = server.indexOf('async function writeAdminAudit(', permissionMapStart);
  const permissionMap = server.slice(permissionMapStart, permissionMapEnd);
  assert.match(permissionMap, /pathName === '\/site-content\/publish' && req\.method === 'POST'\) return \{ section: 'content', action: 'publish' \}/);
  assert.match(server, /function hasPermission\(identity: AdminIdentity[\s\S]*?if \(identity\.role === 'owner'\) return true;/);
  assert.match(adminPage, /user\.role === 'owner' \|\| user\.permissions\[key\]\?\.(?:view|\[action\])/);
  assert.match(server, /if \(req\.path === '\/security-monitoring\/rules' && !identity\.isPrimaryOwner\)/);
  assert.match(server, /app\.post\('\/api\/admin\/users\/:id\/permanent-delete'[\s\S]*?requireOwner\(req, res\)/);
  assert.match(server, /app\.put\('\/api\/admin\/payment-settings'[\s\S]*?requireOwner\(req, res\)/);
});

test('Delivery Team mutations require explicit permission and remain excluded from automatic Super Admin grants', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const adminPage = readFileSync(new URL('../src/components/admin/AdminPage.tsx', import.meta.url), 'utf8');
  const permissionMapStart = server.indexOf('function requiredAdminPermission(');
  const permissionMapEnd = server.indexOf('async function writeAdminAudit(', permissionMapStart);
  const permissionMap = server.slice(permissionMapStart, permissionMapEnd);
  assert.match(permissionMap, /pathName === '\/delivery-team\/overview' && req\.method === 'GET'\) return \{ section: 'deliveryTeam', action: 'view' \}/);
  assert.match(permissionMap, /pathName === '\/delivery-team\/stock' && req\.method === 'POST'\) return \{ section: 'deliveryTeam', action: 'edit' \}/);
  assert.match(server, /if \(section === 'deliveryTeam'\)[\s\S]*?canAccessDeliveryTeam\(identity, action\)/);
  assert.match(adminPage, /hasView\('deliveryTeam'\).*navigate\('\/admin\/delivery-team'\)/);
  assert.match(adminPage, /hasAction\('deliveryTeam', 'edit'\)/);
});

test('Explore Nearby has independent sidebar and API permissions from Client Workspace', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const adminPage = readFileSync(new URL('../src/components/admin/AdminPage.tsx', import.meta.url), 'utf8');
  const permissionMapStart = server.indexOf('function requiredAdminPermission(');
  const permissionMapEnd = server.indexOf('async function writeAdminAudit(', permissionMapStart);
  const permissionMap = server.slice(permissionMapStart, permissionMapEnd);
  const nearbyRouteStart = server.indexOf("app.use('/api/admin/nearby-listings'");
  const nearbyRouteEnd = server.indexOf("app.use('/api/app/client-workspace'", nearbyRouteStart);
  const nearbyRoute = server.slice(nearbyRouteStart, nearbyRouteEnd);

  assert.match(permissionMap, /pathName === '\/nearby-listings' && req\.method === 'GET'\) return \{ section: 'nearbyListings', action: 'view' \}/);
  assert.match(permissionMap, /pathName === '\/nearby-listings' && req\.method === 'POST'\)[\s\S]*?section: 'nearbyListings'/);
  const nearbyPatchStart = permissionMap.indexOf("if (/^\\/nearby-listings\\/[0-9a-f-]+$/i.test(pathName) && req.method === 'PATCH') {");
  assert.ok(nearbyPatchStart >= 0);
  assert.match(permissionMap.slice(nearbyPatchStart, nearbyPatchStart + 300), /section: 'nearbyListings'/);
  assert.match(nearbyRoute, /hasPermission\(identity, 'nearbyListings', action\)/);
  assert.match(nearbyRoute, /hasPermission\(identity, 'nearbyListings', contentAction\)[\s\S]*hasPermission\(identity, 'nearbyListings', 'publish'\)/);
  assert.match(nearbyRoute, /writeAdminAudit\(actorId, action, 'nearbyListings', undefined, \{ \.\.\.details, listingId: targetId \}\)/);
  assert.match(adminPage, /hasNearbyAction\('view'\).*navigate\('\/admin\/explore-nearby'\)/);
  assert.match(adminPage, /AdminNearbyListings canCreate=\{hasNearbyAction\('create'\)\}/);
  assert.equal(hasAdminPermission({
    role: 'custom_admin',
    permissions: { clientWorkspace: { view: true, create: true, edit: true, publish: true } },
  }, { section: 'nearbyListings', action: 'view' }), true);
  assert.equal(hasAdminPermission({
    role: 'custom_admin',
    permissions: {
      clientWorkspace: { view: true, create: true, edit: true, publish: true },
      nearbyListings: { view: false },
    },
  }, { section: 'nearbyListings', action: 'view' }), false);
});

test('Client Workspace order reads require view permission', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const permissionMapStart = server.indexOf('function requiredAdminPermission(');
  const permissionMapEnd = server.indexOf('async function writeAdminAudit(', permissionMapStart);
  const permissionMap = server.slice(permissionMapStart, permissionMapEnd);

  assert.match(permissionMap, /pathName === '\/client-workspace\/orders' && req\.method === 'GET'\) return \{ section: 'clientWorkspace', action: 'view' \}/);
  assert.match(server, /writeAdminAudit\(actorId, action, 'clientWorkspace', undefined, \{ \.\.\.details, workspaceRecordId: targetId \}\)/);
});

test('SEO analytics endpoints are explicitly primary-owner-gated without allowing unknown admin APIs', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const guardStart = server.indexOf('if (isGoogleSeoAnalyticsOwnerAction(req.method, req.path))');
  const genericGuard = server.indexOf('if (ownerManagedPath && !personalPath)', guardStart);
  const guard = server.slice(guardStart, genericGuard);

  assert.ok(guardStart >= 0);
  assert.ok(genericGuard > guardStart);
  assert.match(guard, /if \(identity\.isPrimaryOwner !== true\)/);
  assert.match(guard, /res\.status\(403\)\.json/);
  assert.match(guard, /next\(\);[\s\S]*?return;/);
  assert.match(server, /res\.status\(403\)\.json\(\{ message: 'This administrator API action is not available\.' \}\)/);
  assert.match(server, /app\.get\('\/api\/admin\/seo-analytics\/status', googleSeoAnalyticsHandlers\.status\)/);
  assert.match(server, /app\.get\('\/api\/admin\/seo-analytics\/report', googleSeoAnalyticsHandlers\.report\)/);
  assert.match(server, /app\.get\('\/api\/admin\/seo-analytics\/indexing', googleSeoAnalyticsHandlers\.indexing\)/);
  assert.match(server, /app\.post\('\/api\/admin\/seo-analytics\/check-urls'/);
  assert.match(server, /app\.get\('\/api\/admin\/seo-analytics\/lead-counts'/);
});

test('House of Strangers inventory endpoints pass the global guard only for the Primary Owner', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const ownerGuardStart = server.indexOf("if (req.path === '/houseofstrangers/inventory'");
  const permissionMapStart = server.indexOf('const permission = requiredAdminPermission(req);', ownerGuardStart);
  const ownerGuard = server.slice(ownerGuardStart, permissionMapStart);

  assert.ok(ownerGuardStart >= 0);
  assert.ok(permissionMapStart > ownerGuardStart);
  assert.match(ownerGuard, /identity\.isPrimaryOwner !== true/);
  assert.match(ownerGuard, /Only the Primary Owner can manage House of Strangers inventory/);
  assert.match(ownerGuard, /next\(\);[\s\S]*?return;/);
  assert.match(server, /app\.get\('\/api\/admin\/houseofstrangers\/inventory'[\s\S]*?createHouseOfStrangersInventoryReadHandler/);
  assert.match(server, /app\.put\('\/api\/admin\/houseofstrangers\/inventory'[\s\S]*?createHouseOfStrangersInventoryUpdateHandler/);
});

test('House of Strangers booking reads and check-in require explicitly assigned permissions', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const adminPage = readFileSync(new URL('../src/components/admin/AdminPage.tsx', import.meta.url), 'utf8');
  const permissionMapStart = server.indexOf('function requiredAdminPermission(');
  const permissionMapEnd = server.indexOf('async function writeAdminAudit(', permissionMapStart);
  const permissionMap = server.slice(permissionMapStart, permissionMapEnd);

  assert.match(permissionMap, /pathName === '\/houseofstrangers\/bookings' && req\.method === 'GET'\)[\s\S]*?section: 'houseOfStrangers', action: 'view'/);
  assert.match(permissionMap, /pathName === '\/houseofstrangers\/bookings\/check-in' && req\.method === 'POST'\)[\s\S]*?section: 'houseOfStrangers', action: 'edit'/);
  assert.match(adminPage, /canViewHouseOfStrangers=\{hasView\('houseOfStrangers'\)\}/);
  assert.match(adminPage, /canCheckInHouseOfStrangers=\{hasAction\('houseOfStrangers', 'edit'\)\}/);
  assert.equal(hasAdminPermission({
    role: 'custom_admin',
    permissions: { houseOfStrangers: { view: true } },
  }, { section: 'houseOfStrangers', action: 'edit' }), false);
  assert.equal(hasAdminPermission({
    role: 'custom_admin',
    permissions: { houseOfStrangers: { view: true, edit: true } },
  }, { section: 'houseOfStrangers', action: 'edit' }), true);
});

test('blog category assignments require both category-edit and blog-edit permissions', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const mapStart = server.indexOf('function requiredAdminPermission(');
  const mapEnd = server.indexOf('async function writeAdminAudit(', mapStart);
  const permissionMap = server.slice(mapStart, mapEnd);
  const rule: AdminPermissionRule = {
    allOf: [
      { section: 'categories', action: 'edit' },
      { section: 'blogs', action: 'edit' },
    ],
  };

  assert.equal(satisfiesAdminPermissionRule({
    role: 'custom_admin',
    permissions: { categories: { view: true }, blogs: { view: true } },
  }, rule), false);
  assert.equal(satisfiesAdminPermissionRule({
    role: 'custom_admin',
    permissions: { categories: { view: true }, blogs: { view: true, edit: true } },
  }, rule), false);
  assert.equal(satisfiesAdminPermissionRule({
    role: 'custom_admin',
    permissions: { categories: { view: true, edit: true }, blogs: { view: true } },
  }, rule), false);
  assert.equal(satisfiesAdminPermissionRule({
    role: 'custom_admin',
    permissions: { categories: { view: true, edit: true }, blogs: { view: true, edit: true } },
  }, rule), true);

  assert.match(permissionMap, /pathName === '\/blog-category-assignments' && req\.method === 'POST'[\s\S]*?allOf:[\s\S]*?section: 'categories', action: 'edit'[\s\S]*?section: 'blogs', action: 'edit'/);
  assert.match(server, /if \(!satisfiesAdminPermissionRule\(identity, permission\)\)/);
});

test('unmapped administrator actions remain denied by the default guard', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const guard = server.slice(server.indexOf('const permission = requiredAdminPermission(req);'));

  assert.match(guard, /if \(!permission\)[\s\S]*?This administrator API action is not available\./);
});

test('website-service category controls use a separate route namespace and Services Management permissions', () => {
  const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const component = readFileSync(
    new URL('../src/components/admin/AdminServicesManagement.tsx', import.meta.url),
    'utf8',
  );
  const permissionMapStart = server.indexOf('function requiredAdminPermission(');
  const permissionMapEnd = server.indexOf('async function writeAdminAudit(', permissionMapStart);
  const permissionMap = server.slice(permissionMapStart, permissionMapEnd);
  const serviceRouteStart = server.indexOf("app.get('/api/admin/services'");
  const serviceRouteEnd = server.indexOf("app.post('/api/admin/services'", serviceRouteStart);
  const serviceRoutes = server.slice(serviceRouteStart, serviceRouteEnd);

  assert.ok(serviceRouteStart >= 0);
  assert.ok(serviceRouteEnd > serviceRouteStart);
  assert.match(serviceRoutes, /app\.get\('\/api\/admin\/website-service-categories'/);
  assert.match(serviceRoutes, /app\.put\('\/api\/admin\/website-service-categories\/order'/);
  assert.match(serviceRoutes, /app\.put\('\/api\/admin\/website-service-categories\/:slug'/);
  assert.doesNotMatch(serviceRoutes, /app\.(?:get|put)\('\/api\/admin\/service-categories/);
  assert.match(server, /app\.get\('\/api\/admin\/service-categories'/);
  assert.match(permissionMap, /pathName === '\/service-categories'[\s\S]*?section: 'serviceStore'/);
  assert.match(permissionMap, /pathName === '\/website-service-categories' && req\.method === 'GET'\)[\s\S]*?section: 'servicesManagement', action: 'view'/);
  assert.match(permissionMap, /pathName === '\/website-service-categories\/order' && req\.method === 'PUT'\)[\s\S]*?section: 'servicesManagement', action: 'edit'/);
  assert.match(permissionMap, /\/website-service-categories\\\/\[\^\/\]\+\$\/\.test\(pathName\) && req\.method === 'PUT'[\s\S]*?section: 'servicesManagement', action: 'edit'/);
  assert.match(component, /\/api\/admin\/website-service-categories/);
  assert.doesNotMatch(component, /\/api\/admin\/service-categories/);
});
