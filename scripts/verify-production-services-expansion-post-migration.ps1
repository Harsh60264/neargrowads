[CmdletBinding()]
param(
  [string]$ProjectRef = 'axbjzmdokfoftzfgwiql',
  [string]$PasswordFilePath = (Join-Path $env:APPDATA 'NearGrowAds\pgpass\production.pgpass'),
  [string]$PsqlPath = 'C:\Program Files\PostgreSQL\18\bin\psql.exe',
  [Parameter(Mandatory = $true)][string]$BaselinePath,
  [Parameter(Mandatory = $true)][string]$ExpectedBaselineSha256
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'servicesExpansionProduction.Common.ps1')

if ($ProjectRef -cne $script:ServicesExpansionProjectRef) {
  throw 'ProjectRef does not match the pinned Production project.'
}
$model = Get-ServicesExpansionMigrationModel -PsqlPath $PsqlPath
$baseline = Read-ServicesExpansionBaseline `
  -BaselinePath $BaselinePath `
  -ExpectedBaselineSha256 $ExpectedBaselineSha256
if ($baseline.projectRef -cne $script:ServicesExpansionProjectRef -or
  $baseline.migrationSha256 -cne $model.MigrationSha256 -or
  [int]$baseline.serviceCount -ne 8) {
  throw 'The post-migration baseline does not attest the pinned project and migration.'
}

$sql = @'
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT jsonb_build_object(
  'target', jsonb_build_object(
    'database', current_database(),
    'user', current_user,
    'readOnly', current_setting('transaction_read_only'),
    'primary', NOT pg_is_in_recovery(),
    'serverVersionNumber', current_setting('server_version_num')
  ),
  'history', jsonb_build_object(
    'standardLedgerExists', to_regclass('supabase_migrations.schema_migrations') IS NOT NULL,
    'candidateRelations', (
      SELECT COALESCE(jsonb_agg(format('%I.%I', n.nspname, c.relname) ORDER BY n.nspname, c.relname), '[]'::jsonb)
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind IN ('r', 'p')
        AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'auth', 'storage', 'realtime', 'vault', 'extensions')
        AND (c.relname ILIKE '%migrat%' OR c.relname ILIKE '%schema_history%' OR c.relname ILIKE '%version%')
    )
  ),
  'serviceCount', (SELECT count(*) FROM public.website_services),
  'duplicateSlugCount', (
    SELECT count(*) - count(DISTINCT slug) FROM public.website_services
  ),
  'duplicateDisplayOrderCount', (
    SELECT count(*) FROM (
      SELECT display_order FROM public.website_services
      GROUP BY display_order HAVING count(*) > 1
    ) duplicates
  ),
  'serviceRlsEnabled', (
    SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.website_services')
  ),
  'serviceGrants', jsonb_build_object(
    'anonInsert', has_table_privilege('anon', 'public.website_services', 'INSERT'),
    'anonUpdate', has_table_privilege('anon', 'public.website_services', 'UPDATE'),
    'anonDelete', has_table_privilege('anon', 'public.website_services', 'DELETE'),
    'authenticatedInsert', has_table_privilege('authenticated', 'public.website_services', 'INSERT'),
    'authenticatedUpdate', has_table_privilege('authenticated', 'public.website_services', 'UPDATE'),
    'authenticatedDelete', has_table_privilege('authenticated', 'public.website_services', 'DELETE'),
    'serviceRoleSelect', has_table_privilege('service_role', 'public.website_services', 'SELECT'),
    'serviceRoleInsert', has_table_privilege('service_role', 'public.website_services', 'INSERT'),
    'serviceRoleUpdate', has_table_privilege('service_role', 'public.website_services', 'UPDATE'),
    'serviceRoleDelete', has_table_privilege('service_role', 'public.website_services', 'DELETE')
  ),
  'categoryRlsEnabled', (
    SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.website_service_categories')
  ),
  'categoryGrants', jsonb_build_object(
    'anonSelect', has_table_privilege('anon', 'public.website_service_categories', 'SELECT'),
    'anonInsert', has_table_privilege('anon', 'public.website_service_categories', 'INSERT'),
    'anonUpdate', has_table_privilege('anon', 'public.website_service_categories', 'UPDATE'),
    'anonDelete', has_table_privilege('anon', 'public.website_service_categories', 'DELETE'),
    'authenticatedSelect', has_table_privilege('authenticated', 'public.website_service_categories', 'SELECT'),
    'authenticatedInsert', has_table_privilege('authenticated', 'public.website_service_categories', 'INSERT'),
    'authenticatedUpdate', has_table_privilege('authenticated', 'public.website_service_categories', 'UPDATE'),
    'authenticatedDelete', has_table_privilege('authenticated', 'public.website_service_categories', 'DELETE'),
    'serviceRoleSelect', has_table_privilege('service_role', 'public.website_service_categories', 'SELECT'),
    'serviceRoleInsert', has_table_privilege('service_role', 'public.website_service_categories', 'INSERT'),
    'serviceRoleUpdate', has_table_privilege('service_role', 'public.website_service_categories', 'UPDATE'),
    'serviceRoleDelete', has_table_privilege('service_role', 'public.website_service_categories', 'DELETE')
  ),
  'categories', (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'slug', slug, 'title', title, 'icon', icon,
      'displayOrder', display_order,
      'showInMegaMenu', show_in_mega_menu,
      'active', active
    ) ORDER BY display_order), '[]'::jsonb)
    FROM public.website_service_categories
  ),
  'services', (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'slug', slug,
      'status', status,
      'displayOrder', display_order,
      'categoryId', draft_content->>'categoryId',
      'draftDisplayOrder', draft_content->>'displayOrder',
      'draftFeatured', draft_content->>'featured',
      'draftMegaMenuVisible', draft_content->>'megaMenuVisible',
      'publishedContentPresent', published_content IS NOT NULL,
      'publishedSlug', published_content->>'slug',
      'publishedAt', published_at,
      'visibleContentHash', md5((COALESCE(published_content, '{}'::jsonb) -
        ARRAY['categoryId','businessTypes','searchKeywords','displayOrder','featured','megaMenuVisible']::text[])::text)
    ) ORDER BY display_order), '[]'::jsonb)
    FROM public.website_services
  )
)::text;
ROLLBACK;
'@

$output = @(Invoke-PinnedProductionPsql `
  -PsqlPath $PsqlPath `
  -PasswordFilePath $PasswordFilePath `
  -Sql $sql)
$jsonLine = @($output | Where-Object { $_.TrimStart().StartsWith('{') -and $_.TrimEnd().EndsWith('}') })
if ($jsonLine.Count -ne 1) {
  throw 'Read-only Production post-migration query did not return exactly one structured snapshot.'
}
try {
  $snapshot = $jsonLine[0] | ConvertFrom-Json -Depth 40
} catch {
  throw 'Read-only Production post-migration query returned an invalid structured snapshot.'
}
Assert-ServicesExpansionProductionTarget -Snapshot $snapshot

if ($snapshot.history.standardLedgerExists -ne $baseline.history.standardLedgerExists -or
  (ConvertTo-Json -InputObject @($snapshot.history.candidateRelations) -Depth 10 -Compress) -cne
  (ConvertTo-Json -InputObject @($baseline.history.candidateRelations) -Depth 10 -Compress)) {
  throw 'Production migration-history state changed; do not fabricate or modify migration-ledger entries.'
}
if ([int]$snapshot.serviceCount -ne 59 -or
  [int]$snapshot.duplicateSlugCount -ne 0 -or
  [int]$snapshot.duplicateDisplayOrderCount -ne 0 -or
  $snapshot.serviceRlsEnabled -ne $true -or
  $snapshot.categoryRlsEnabled -ne $true) {
  throw 'Production service row counts, ordering uniqueness, or row-level security are invalid.'
}

$categories = @($snapshot.categories)
if ($categories.Count -ne 7) {
  throw 'Production must contain exactly seven service categories.'
}
foreach ($category in $categories) {
  if (-not $script:ServicesExpansionExpectedCategoryCounts.Contains($category.slug) -or
    $category.displayOrder -lt 0 -or $category.displayOrder -ge 7 -or
    $category.active -ne $true -or $category.showInMegaMenu -ne $true) {
    throw "Production service category configuration is invalid: $($category.slug)."
  }
}
if (@($categories.displayOrder | Select-Object -Unique).Count -ne 7) {
  throw 'Production service category display orders must be unique.'
}

$services = @($snapshot.services)
if ($services.Count -ne 59) {
  throw 'Production service snapshot is incomplete.'
}
$serviceBySlug = @{}
foreach ($service in $services) {
  if ($serviceBySlug.ContainsKey([string]$service.slug)) {
    throw "Production contains a duplicate service slug: $($service.slug)."
  }
  $serviceBySlug[[string]$service.slug] = $service
  if (-not $model.DisplayOrders.ContainsKey([string]$service.slug) -or
    [int]$service.displayOrder -ne $model.DisplayOrders[[string]$service.slug] -or
    [int]$service.draftDisplayOrder -ne [int]$service.displayOrder) {
    throw "Production display order does not match the approved preview for $($service.slug)."
  }
}

$proposedSlugs = @($model.PortfolioRows | ForEach-Object { $_.Slug })
foreach ($slug in $proposedSlugs) {
  $service = $serviceBySlug[$slug]
  if ($null -eq $service -or $service.status -cne 'draft' -or
    $service.publishedContentPresent -ne $false -or
    $service.draftFeatured -cne 'false' -or
    $service.draftMegaMenuVisible -cne 'true') {
    throw "A proposed service is published, missing, or has unsafe public-placement defaults: $slug."
  }
}

$existing = @($snapshot.services | Where-Object { $_.slug -in $script:ServicesExpansionExistingSlugs })
$baselineExisting = @($baseline.existingServices)
if ($existing.Count -ne 8 -or $baselineExisting.Count -ne 8) {
  throw 'The existing eight Production services are not all present.'
}
foreach ($prior in $baselineExisting) {
  $current = $serviceBySlug[[string]$prior.slug]
  if ($null -eq $current -or $current.status -cne 'published' -or
    $current.publishedContentPresent -ne $true -or
    $current.publishedSlug -cne $prior.slug -or
    $current.publishedAt -cne $prior.publishedAt -or
    $current.visibleContentHash -cne $prior.visibleContentHash) {
    throw "Existing published service content or URL changed: $($prior.slug)."
  }
}

foreach ($categoryId in $script:ServicesExpansionExpectedCategoryCounts.Keys) {
  $category = @($categories | Where-Object { $_.slug -ceq $categoryId })
  $categoryServices = @($services | Where-Object { $_.categoryId -ceq $categoryId })
  if ($category.Count -ne 1 -or
    $categoryServices.Count -ne $script:ServicesExpansionExpectedCategoryCounts[$categoryId]) {
    throw "Production category count is incorrect for $categoryId."
  }
}

foreach ($property in @(
    'anonInsert', 'anonUpdate', 'anonDelete',
    'authenticatedInsert', 'authenticatedUpdate', 'authenticatedDelete'
  )) {
  if ($snapshot.serviceGrants.$property -ne $false -or
    $snapshot.categoryGrants.$property -ne $false) {
    throw "Production grants permit direct public writes: $property."
  }
}
foreach ($property in @('anonSelect', 'authenticatedSelect')) {
  if ($snapshot.categoryGrants.$property -ne $false) {
    throw "Production service categories are directly readable by an unauthenticated database role: $property."
  }
}
foreach ($property in @('serviceRoleSelect', 'serviceRoleInsert', 'serviceRoleUpdate', 'serviceRoleDelete')) {
  if ($snapshot.serviceGrants.$property -ne $true -or
    $snapshot.categoryGrants.$property -ne $true) {
    throw "Production service_role access is incomplete: $property."
  }
}

Write-Output 'SERVICES_EXPANSION_POST_MIGRATION_PASS'
Write-Output "Published services preserved: $($existing.Count)"
Write-Output "New services retained as drafts: $($proposedSlugs.Count)"
Write-Output "Categories: $($categories.Count)"
Write-Output 'Persisted display order: matches all 59 approved preview positions.'
Write-Output 'Draft exposure: no proposed service has a published snapshot; RLS and grants verified.'
Write-Output 'Migration history: unchanged; no ledger entries fabricated.'
