$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$script:ServicesExpansionProjectRef = 'axbjzmdokfoftzfgwiql'
$script:ServicesExpansionDatabaseHost = 'aws-0-ap-northeast-2.pooler.supabase.com'
$script:ServicesExpansionMigrationFile = '20261218153000_expand_website_service_portfolio.sql'
$script:ServicesExpansionMigrationSha256 = 'E4CF2E4B69BEB28B2D3F8F7CB8843810F939D33C14984CE79C03A092B0E8684C'
$script:ServicesExpansionExistingSlugs = @(
  'google-business-profile',
  'local-seo',
  'google-ads',
  'social-media-marketing',
  'website-development',
  'seo-content-marketing',
  'ai-automation',
  'marketing-consultation'
)
$script:ServicesExpansionExpectedCategoryCounts = [ordered]@{
  'digital-marketing-advertising' = 12
  'software-engineering-development' = 12
  'ai-business-automation' = 2
  'cybersecurity-data-protection' = 8
  'managed-it-services-support' = 8
  'business-consulting-digital-transformation' = 9
  'wildcard-advertising-network' = 8
}

. (Join-Path $PSScriptRoot 'psqlEnvironment.ps1')

function Get-ServicesExpansionLogicalMigrationIdentifier {
  param(
    [Parameter(Mandatory = $true)][string]$MigrationFileName,
    [Parameter(Mandatory = $true)][AllowEmptyCollection()][string[]]$ExistingMigrationFileNames
  )

  $migrationMatch = [regex]::Match($MigrationFileName, '^(?<identifier>\d{14})_.+\.sql$')
  if (-not $migrationMatch.Success) {
    throw "Migration filename does not contain a 14-digit logical ordering identifier: $MigrationFileName"
  }
  $identifier = $migrationMatch.Groups['identifier'].Value
  try {
    [void][DateTime]::ParseExact(
      $identifier,
      'yyyyMMddHHmmss',
      [Globalization.CultureInfo]::InvariantCulture,
      [Globalization.DateTimeStyles]::None
    )
  } catch {
    throw "Migration ordering identifier is not a valid calendar value: $identifier"
  }

  $identifiersByFile = @{}
  foreach ($fileName in $ExistingMigrationFileNames) {
    if ($fileName -ceq $MigrationFileName) {
      continue
    }
    $existingMatch = [regex]::Match([string]$fileName, '^(?<identifier>\d{14})_.+\.sql$')
    if (-not $existingMatch.Success) {
      throw "Existing migration filename has an invalid logical ordering identifier: $fileName"
    }
    $existingIdentifier = $existingMatch.Groups['identifier'].Value
    try {
      [void][DateTime]::ParseExact(
        $existingIdentifier,
        'yyyyMMddHHmmss',
        [Globalization.CultureInfo]::InvariantCulture,
        [Globalization.DateTimeStyles]::None
      )
    } catch {
      throw "Existing migration ordering identifier is not a valid calendar value: $existingIdentifier"
    }
    if ($identifiersByFile.ContainsKey($existingIdentifier)) {
      throw "Existing migration identifiers are duplicated: $existingIdentifier"
    }
    $identifiersByFile[$existingIdentifier] = [string]$fileName
  }

  if ($identifiersByFile.ContainsKey($identifier)) {
    throw "Migration ordering identifier already exists: $identifier"
  }
  if ($identifiersByFile.Count -gt 0) {
    $latestExistingIdentifier = [string](@($identifiersByFile.Keys | Sort-Object -Descending)[0])
    if ([string]::CompareOrdinal($identifier, $latestExistingIdentifier) -le 0) {
      throw "Pending migration identifier $identifier must sort after the latest repository migration $latestExistingIdentifier."
    }
  }

  return $identifier
}

function Get-ServicesExpansionMigrationModel {
  param(
    [string]$PsqlPath = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
  )

  $repoRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
  $migrationPath = Join-Path $repoRoot "supabase\migrations\$script:ServicesExpansionMigrationFile"
  if (-not (Test-Path -LiteralPath $migrationPath -PathType Leaf)) {
    throw 'The pinned Services expansion migration is missing.'
  }
  $migrationDirectory = Split-Path -Parent $migrationPath
  $migrationFiles = @(Get-ChildItem -LiteralPath $migrationDirectory -Filter '*.sql' -File)
  $migrationIdentifier = Get-ServicesExpansionLogicalMigrationIdentifier `
    -MigrationFileName $script:ServicesExpansionMigrationFile `
    -ExistingMigrationFileNames @($migrationFiles | ForEach-Object { $_.Name })

  $servicesFoundationFile = '20261025100000_create_website_services_cms.sql'
  if (-not (Test-Path -LiteralPath (Join-Path $migrationDirectory $servicesFoundationFile) -PathType Leaf) -or
    [string]::CompareOrdinal($migrationIdentifier, $servicesFoundationFile.Substring(0, 14)) -le 0) {
    throw 'The pending Services migration must follow the existing website-services CMS foundation migration.'
  }

  $actualHash = (Get-FileHash -LiteralPath $migrationPath -Algorithm SHA256).Hash
  if ($actualHash -cne $script:ServicesExpansionMigrationSha256) {
    throw 'The Services expansion migration changed after its release checks.'
  }

  $sql = Get-Content -LiteralPath $migrationPath -Raw
  if ($sql -match '(?i)\b(?:DROP\s+TABLE|TRUNCATE|DELETE\s+FROM)\b' -or
    $sql -notmatch "(?is)SELECT\s+slug,\s*display_order,\s*'draft',\s*draft_content,\s*NULL\s+FROM\s+drafts") {
    throw 'The migration is destructive or does not preserve unpublished draft-only inserts.'
  }

  $portfolioSection = [regex]::Match(
    $sql,
    '(?s)WITH portfolio\s*\([^)]*\)\s+AS\s*\(\s*VALUES(.*?)\n\),\s*category_service_orders'
  )
  if (-not $portfolioSection.Success) {
    throw 'The migration portfolio rows could not be parsed.'
  }
  $portfolioRows = @(
    [regex]::Matches($portfolioSection.Groups[1].Value, "^\s*\('([^']+)',\s*'([^']+)',\s*'([^']+)'", 'Multiline') |
      ForEach-Object {
        [pscustomobject]@{
          Slug = $_.Groups[1].Value
          CategoryId = $_.Groups[2].Value
          Title = $_.Groups[3].Value
        }
      }
  )
  if ($portfolioRows.Count -ne 51 -or
    @($portfolioRows | Select-Object -ExpandProperty Slug -Unique).Count -ne 51) {
    throw 'The migration must contain exactly 51 unique proposed service slugs.'
  }

  $categoryOrderMatch = [regex]::Match(
    $sql,
    '(?s)category_service_orders\(category_id,\s*slugs\)\s+AS\s*\(\s*([\s\S]*?)\n\),\s*category_service_ranks'
  )
  if (-not $categoryOrderMatch.Success) {
    throw 'The persisted category service ordering could not be parsed.'
  }
  $categoryOrders = [ordered]@{}
  foreach ($match in [regex]::Matches(
      $categoryOrderMatch.Groups[1].Value,
      "\('([^']+)',\s*ARRAY\[([\s\S]*?)\]::text\[\]\)"
    )) {
    $slugs = @([regex]::Matches($match.Groups[2].Value, "'([^']+)'") |
      ForEach-Object { $_.Groups[1].Value })
    $categoryOrders[$match.Groups[1].Value] = $slugs
  }
  if ($categoryOrders.Count -ne 7 -or
    @($categoryOrders.Values | ForEach-Object { $_ }).Count -ne 59 -or
    @($categoryOrders.Values | ForEach-Object { $_ } | Select-Object -Unique).Count -ne 59) {
    throw 'The migration must define a unique approved order for all 59 services across seven categories.'
  }

  $priorityMatch = [regex]::Match(
    $sql,
    '(?s)priority_order\(slug,\s*display_order\)\s+AS\s*\(\s*(.*?)\n\),\s*prepared\s+AS'
  )
  if (-not $priorityMatch.Success) {
    throw 'The persisted commercial service priorities could not be parsed.'
  }
  $priorities = @{}
  foreach ($match in [regex]::Matches($priorityMatch.Groups[1].Value, "\('([^']+)',\s*(\d+)\)")) {
    $priorities[$match.Groups[1].Value] = [int]$match.Groups[2].Value
  }
  if ($priorities.Count -ne 7) {
    throw 'The migration must persist all seven new top-priority service positions.'
  }

  $legacyMatch = [regex]::Match(
    $sql,
    '(?s)WITH legacy_categories\([\s\S]*?display_order\)\s+AS\s*\(\s*VALUES(.*?)\)\s*UPDATE public\.website_services'
  )
  if (-not $legacyMatch.Success) {
    throw 'The existing-service metadata and ordering rows could not be parsed.'
  }
  $legacyRows = @{}
  foreach ($match in [regex]::Matches(
      $legacyMatch.Groups[1].Value,
      "^\s*\('([^']+)',.*,\s*(\d+)\),?\r?$",
      'Multiline'
    )) {
    $legacyRows[$match.Groups[1].Value] = [int]$match.Groups[2].Value
  }
  if ($legacyRows.Count -ne 8 -or
    @($script:ServicesExpansionExistingSlugs | Where-Object { -not $legacyRows.ContainsKey($_) }).Count -ne 0) {
    throw 'The migration must preserve and order the eight existing Production service rows.'
  }

  $categoryRanks = @{}
  $serviceRanks = @{}
  $categoryIndex = 0
  foreach ($categoryId in $categoryOrders.Keys) {
    $categoryRanks[$categoryId] = $categoryIndex
    $serviceIndex = 0
    foreach ($slug in $categoryOrders[$categoryId]) {
      $serviceRanks["$categoryId`:$slug"] = $serviceIndex
      $serviceIndex += 1
    }
    $categoryIndex += 1
  }

  $orderedProposals = @($portfolioRows | Sort-Object `
    @{ Expression = { $categoryRanks[$_.CategoryId] } }, `
    @{ Expression = { $serviceRanks["$($_.CategoryId):$($_.Slug)"] } })
  $displayOrders = @{}
  foreach ($slug in $legacyRows.Keys) {
    $displayOrders[$slug] = $legacyRows[$slug]
  }
  $priorityCount = 0
  for ($index = 0; $index -lt $orderedProposals.Count; $index++) {
    $proposal = $orderedProposals[$index]
    if ($priorities.ContainsKey($proposal.Slug)) {
      $displayOrders[$proposal.Slug] = $priorities[$proposal.Slug]
      $priorityCount += 1
    } else {
      $displayOrders[$proposal.Slug] = 14 + $index + 1 - $priorityCount
    }
  }
  if ($displayOrders.Count -ne 59 -or
    @($displayOrders.Values | Select-Object -Unique).Count -ne 59 -or
    @($displayOrders.Values | Where-Object { $_ -lt 0 -or $_ -ge 59 }).Count -ne 0) {
    throw 'The persisted service ordering does not produce 59 unique positions from 0 through 58.'
  }

  $portfolioCounts = @{}
  foreach ($row in $portfolioRows) {
    if (-not $portfolioCounts.ContainsKey($row.CategoryId)) {
      $portfolioCounts[$row.CategoryId] = 0
    }
    $portfolioCounts[$row.CategoryId] += 1
  }
  foreach ($categoryId in $script:ServicesExpansionExpectedCategoryCounts.Keys) {
    $existingCategoryCount = @(
      $legacyMatch.Groups[1].Value -split '\r?\n' |
        Where-Object { $_ -match "^\s*\('[^']+',\s*'$([regex]::Escape($categoryId))'," }
    ).Count
    if (($portfolioCounts[$categoryId] + $existingCategoryCount) -ne
      $script:ServicesExpansionExpectedCategoryCounts[$categoryId]) {
      throw "The migration category total is incompatible for $categoryId."
    }
  }

  return [pscustomobject]@{
    MigrationPath = $migrationPath
    MigrationSha256 = $actualHash
    MigrationIdentifier = $migrationIdentifier
    PortfolioRows = $portfolioRows
    PortfolioCounts = $portfolioCounts
    LegacyRows = $legacyRows
    CategoryOrders = $categoryOrders
    DisplayOrders = $displayOrders
  }
}

function Invoke-PinnedProductionPsql {
  param(
    [Parameter(Mandatory = $true)][string]$PsqlPath,
    [Parameter(Mandatory = $true)][string]$PasswordFilePath,
    [string]$Sql,
    [string]$FilePath,
    [switch]$SingleTransaction
  )

  if (-not (Test-Path -LiteralPath $PsqlPath -PathType Leaf)) {
    throw 'The pinned PostgreSQL 18 psql executable is missing.'
  }
  if ([string]::IsNullOrWhiteSpace($Sql) -eq [string]::IsNullOrWhiteSpace($FilePath)) {
    throw 'Provide exactly one SQL string or SQL file.'
  }
  $versionOutput = (& $PsqlPath --version 2>&1 | Out-String).Trim()
  if ($LASTEXITCODE -ne 0 -or $versionOutput -notmatch '^psql \(PostgreSQL\) 18(?:\.|\s|$)') {
    throw "PostgreSQL 18 psql is required. Detected: $versionOutput"
  }

  $savedEnvironment = $null
  try {
    $savedEnvironment = Enter-StagingPsqlEnvironment -PasswordFilePath $PasswordFilePath
    $arguments = @(
      '--no-psqlrc', '--no-password', '--quiet',
      '--host', $script:ServicesExpansionDatabaseHost,
      '--port', '5432',
      '--username', "postgres.$($script:ServicesExpansionProjectRef)",
      '--dbname', 'postgres',
      '--set', 'ON_ERROR_STOP=1',
      '--no-align', '--tuples-only'
    )
    if ($SingleTransaction) {
      $arguments += '--single-transaction'
    }
    if (-not [string]::IsNullOrWhiteSpace($FilePath)) {
      $arguments += @('--file', $FilePath)
    } else {
      $arguments += @('--command', $Sql)
    }
    $output = @(& $PsqlPath @arguments 2>&1)
    $exitCode = $LASTEXITCODE
    if ($exitCode -ne 0) {
      throw "Pinned Production PostgreSQL operation failed (exit code $exitCode); raw database diagnostics were withheld."
    }
    return @($output | ForEach-Object { [string]$_ } | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
  } finally {
    if ($null -ne $savedEnvironment) {
      Exit-StagingPsqlEnvironment -SavedEnvironment $savedEnvironment
    }
  }
}

function Get-ProductionServicesExpansionSnapshot {
  param(
    [Parameter(Mandatory = $true)][string]$PsqlPath,
    [Parameter(Mandatory = $true)][string]$PasswordFilePath,
    [Parameter(Mandatory = $true)]$MigrationModel
  )

  $legacyValues = ($script:ServicesExpansionExistingSlugs | ForEach-Object {
    "('$($_)')"
  }) -join ",`n  "
  $proposedValues = ($MigrationModel.PortfolioRows | ForEach-Object {
    "('$($_.Slug)')"
  }) -join ",`n  "
  $sql = @"
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
WITH expected_existing(slug) AS (
  VALUES $legacyValues
),
expected_proposed(slug) AS (
  VALUES $proposedValues
)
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
  'categoriesTableExists', to_regclass('public.website_service_categories') IS NOT NULL,
  'serviceTableExists', to_regclass('public.website_services') IS NOT NULL,
  'serviceCount', (SELECT count(*) FROM public.website_services),
  'duplicateSlugCount', (
    SELECT count(*) - count(DISTINCT slug) FROM public.website_services
  ),
  'serviceRlsEnabled', (
    SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.website_services')
  ),
  'serviceGrants', jsonb_build_object(
    'anonSelect', has_table_privilege('anon', 'public.website_services', 'SELECT'),
    'anonInsert', has_table_privilege('anon', 'public.website_services', 'INSERT'),
    'anonUpdate', has_table_privilege('anon', 'public.website_services', 'UPDATE'),
    'anonDelete', has_table_privilege('anon', 'public.website_services', 'DELETE'),
    'authenticatedSelect', has_table_privilege('authenticated', 'public.website_services', 'SELECT'),
    'authenticatedInsert', has_table_privilege('authenticated', 'public.website_services', 'INSERT'),
    'authenticatedUpdate', has_table_privilege('authenticated', 'public.website_services', 'UPDATE'),
    'authenticatedDelete', has_table_privilege('authenticated', 'public.website_services', 'DELETE'),
    'serviceRoleSelect', has_table_privilege('service_role', 'public.website_services', 'SELECT'),
    'serviceRoleInsert', has_table_privilege('service_role', 'public.website_services', 'INSERT'),
    'serviceRoleUpdate', has_table_privilege('service_role', 'public.website_services', 'UPDATE'),
    'serviceRoleDelete', has_table_privilege('service_role', 'public.website_services', 'DELETE')
  ),
  'servicePolicies', (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'name', policyname,
      'roles', roles,
      'command', cmd,
      'using', COALESCE(qual, ''),
      'withCheck', COALESCE(with_check, '')
    ) ORDER BY policyname), '[]'::jsonb)
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'website_services'
  ),
  'existingServices', (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'slug', service.slug,
      'status', service.status,
      'publishedAt', service.published_at,
      'publishedSlug', service.published_content->>'slug',
      'publishedContentPresent', service.published_content IS NOT NULL,
      'visibleContentHash', md5((COALESCE(service.published_content, '{}'::jsonb) -
        ARRAY['categoryId','businessTypes','searchKeywords','displayOrder','featured','megaMenuVisible']::text[])::text)
    ) ORDER BY service.slug), '[]'::jsonb)
    FROM expected_existing expected
    LEFT JOIN public.website_services service ON service.slug = expected.slug
  ),
  'proposedServices', (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'slug', expected.slug,
      'exists', service.slug IS NOT NULL,
      'status', service.status,
      'publishedContentPresent', service.published_content IS NOT NULL
    ) ORDER BY expected.slug), '[]'::jsonb)
    FROM expected_proposed expected
    LEFT JOIN public.website_services service ON service.slug = expected.slug
  )
)::text;
ROLLBACK;
"@
  $output = @(Invoke-PinnedProductionPsql -PsqlPath $PsqlPath -PasswordFilePath $PasswordFilePath -Sql $sql)
  $jsonLine = @($output | Where-Object { $_.TrimStart().StartsWith('{') -and $_.TrimEnd().EndsWith('}') })
  if ($jsonLine.Count -ne 1) {
    throw 'Read-only Production preflight did not return exactly one structured snapshot.'
  }
  try {
    return $jsonLine[0] | ConvertFrom-Json -Depth 40
  } catch {
    throw 'Read-only Production preflight returned an invalid structured snapshot.'
  }
}

function Assert-ServicesExpansionProductionTarget {
  param([Parameter(Mandatory = $true)]$Snapshot)

  if ($Snapshot.target.database -cne 'postgres' -or
    $Snapshot.target.user -cne 'postgres' -or
    $Snapshot.target.readOnly -cne 'on' -or
    $Snapshot.target.primary -ne $true -or
    [string]$Snapshot.target.serverVersionNumber -notmatch '^17') {
    throw 'The verification query did not run read-only against the pinned PostgreSQL 17 Production primary.'
  }
}

function Assert-ServicesExpansionPreflightSnapshot {
  param(
    [Parameter(Mandatory = $true)]$Snapshot,
    [Parameter(Mandatory = $true)]$MigrationModel
  )

  Assert-ServicesExpansionProductionTarget -Snapshot $Snapshot
  if ($Snapshot.serviceTableExists -ne $true -or
    [int]$Snapshot.serviceCount -ne 8 -or
    [int]$Snapshot.duplicateSlugCount -ne 0 -or
    $Snapshot.categoriesTableExists -ne $false -or
    $Snapshot.serviceRlsEnabled -ne $true) {
    throw 'Production service schema does not match the verified eight-service pre-migration shape.'
  }

  $existing = @($Snapshot.existingServices)
  if ($existing.Count -ne 8 -or
    @($existing | Where-Object {
      $_.status -cne 'published' -or
      $_.publishedContentPresent -ne $true -or
      $_.publishedSlug -cne $_.slug
    }).Count -gt 0 -or
    @($existing | Where-Object { [string]::IsNullOrWhiteSpace([string]$_.visibleContentHash) }).Count -gt 0) {
    throw 'The eight existing published services or their self-referencing slugs are not intact.'
  }

  $proposed = @($Snapshot.proposedServices)
  if ($proposed.Count -ne 51 -or @($proposed | Where-Object { $_.exists -ne $false }).Count -gt 0) {
    throw 'A proposed service already exists in Production; investigate before applying the migration.'
  }

  foreach ($property in @(
      'anonInsert', 'anonUpdate', 'anonDelete',
      'authenticatedInsert', 'authenticatedUpdate', 'authenticatedDelete'
    )) {
    if ($Snapshot.serviceGrants.$property -ne $false) {
      throw "Production website_services grants unexpected direct write access: $property."
    }
  }
  if ($Snapshot.serviceGrants.serviceRoleSelect -ne $true -or
    $Snapshot.serviceGrants.serviceRoleInsert -ne $true -or
    $Snapshot.serviceGrants.serviceRoleUpdate -ne $true -or
    $Snapshot.serviceGrants.serviceRoleDelete -ne $true) {
    throw 'Production service_role grants do not match the expected admin API access.'
  }

  foreach ($policy in @($Snapshot.servicePolicies)) {
    $publicRole = @($policy.roles | Where-Object { $_ -in @('anon', 'authenticated', 'public') }).Count -gt 0
    if ($publicRole -and $policy.command -in @('INSERT', 'UPDATE', 'DELETE', 'ALL')) {
      throw "Production website_services has a public write policy: $($policy.name)."
    }
    if ($publicRole -and $policy.command -eq 'SELECT' -and
      ($policy.using -notmatch '(?i)status.{0,30}published' -or
        $policy.using -notmatch '(?i)published_content')) {
      throw "Production website_services has a public read policy that does not restrict to published snapshots: $($policy.name)."
    }
  }
}

function Set-ServicesExpansionPrivateAcl {
  param(
    [Parameter(Mandatory = $true)][string]$Path,
    [switch]$Directory
  )

  $currentSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
  $systemSid = [System.Security.Principal.SecurityIdentifier]::new('S-1-5-18')
  $administratorsSid = [System.Security.Principal.SecurityIdentifier]::new('S-1-5-32-544')
  $allowedSids = @($currentSid.Value, $systemSid.Value, $administratorsSid.Value)
  if (Test-Path -LiteralPath $Path) {
    $existingAcl = Get-Acl -LiteralPath $Path
    if ($existingAcl.AreAccessRulesProtected) {
      $allowRules = @($existingAcl.Access | Where-Object {
        $_.AccessControlType -eq [System.Security.AccessControl.AccessControlType]::Allow
      })
      $hasOnlyApprovedAllowRules = @($allowRules | Where-Object {
        $allowedSids -notcontains $_.IdentityReference.Translate(
          [System.Security.Principal.SecurityIdentifier]
        ).Value
      }).Count -eq 0
      $hasFullControlForAll = @($allowedSids | Where-Object {
        $sid = $_
        @($allowRules | Where-Object {
          $_.IdentityReference.Translate(
            [System.Security.Principal.SecurityIdentifier]
          ).Value -ceq $sid -and
          ($_.FileSystemRights -band [System.Security.AccessControl.FileSystemRights]::FullControl) -eq
            [System.Security.AccessControl.FileSystemRights]::FullControl
        }).Count -eq 0
      }).Count -eq 0
      if ($hasOnlyApprovedAllowRules -and $hasFullControlForAll) {
        return
      }
    }
  }

  $acl = if ($Directory) {
    [System.Security.AccessControl.DirectorySecurity]::new()
  } else {
    [System.Security.AccessControl.FileSecurity]::new()
  }
  $acl.SetAccessRuleProtection($true, $false)
  $acl.SetOwner($currentSid)
  foreach ($sid in @($currentSid, $systemSid, $administratorsSid)) {
    $inheritance = if ($Directory) {
      [System.Security.AccessControl.InheritanceFlags]::ContainerInherit -bor
        [System.Security.AccessControl.InheritanceFlags]::ObjectInherit
    } else {
      [System.Security.AccessControl.InheritanceFlags]::None
    }
    $rule = [System.Security.AccessControl.FileSystemAccessRule]::new(
      $sid,
      [System.Security.AccessControl.FileSystemRights]::FullControl,
      $inheritance,
      [System.Security.AccessControl.PropagationFlags]::None,
      [System.Security.AccessControl.AccessControlType]::Allow
    )
    [void]$acl.AddAccessRule($rule)
  }
  Set-Acl -LiteralPath $Path -AclObject $acl
}

function Read-ServicesExpansionBaseline {
  param(
    [Parameter(Mandatory = $true)][string]$BaselinePath,
    [Parameter(Mandatory = $true)][string]$ExpectedBaselineSha256
  )

  $fullPath = [System.IO.Path]::GetFullPath($BaselinePath)
  if (-not (Test-Path -LiteralPath $fullPath -PathType Leaf) -or
    (Get-FileHash -LiteralPath $fullPath -Algorithm SHA256).Hash -cne $ExpectedBaselineSha256.ToUpperInvariant()) {
    throw 'The protected Services expansion baseline is missing or its SHA-256 does not match.'
  }
  $repoRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
  if ($fullPath.StartsWith(
      $repoRoot.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar,
      [StringComparison]::OrdinalIgnoreCase
    ) -or $fullPath.StartsWith('\\', [StringComparison]::OrdinalIgnoreCase)) {
    throw 'The Production pre-migration baseline must be stored outside the repository on a local drive.'
  }
  $directoryPath = [System.IO.Path]::GetDirectoryName($fullPath)
  $directoryItem = Get-Item -LiteralPath $directoryPath -Force -ErrorAction Stop
  $fileItem = Get-Item -LiteralPath $fullPath -Force -ErrorAction Stop
  if (($directoryItem.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0 -or
    ($fileItem.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
    throw 'The pre-migration baseline and its directory must not be reparse points.'
  }
  $directoryAcl = Get-Acl -LiteralPath $directoryPath
  if (-not $directoryAcl.AreAccessRulesProtected) {
    throw 'The pre-migration baseline directory ACL is not protected from inherited access.'
  }
  $allowedSids = @(
    [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value,
    'S-1-5-18',
    'S-1-5-32-544'
  )
  foreach ($securedPath in @($directoryPath, $fullPath)) {
    $acl = Get-Acl -LiteralPath $securedPath
    foreach ($rule in $acl.Access) {
      if ($rule.AccessControlType -eq [System.Security.AccessControl.AccessControlType]::Allow -and
        $allowedSids -notcontains $rule.IdentityReference.Translate(
          [System.Security.Principal.SecurityIdentifier]
        ).Value) {
        throw 'The pre-migration baseline is accessible to an unapproved Windows identity.'
      }
    }
  }
  return Get-Content -LiteralPath $fullPath -Raw | ConvertFrom-Json -Depth 40 -DateKind String
}
