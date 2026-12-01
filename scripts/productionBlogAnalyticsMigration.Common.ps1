$script:BlogAnalyticsProjectRef = 'axbjzmdokfoftzfgwiql'
$script:BlogAnalyticsDatabaseHost = 'aws-0-ap-northeast-2.pooler.supabase.com'
$script:BlogAnalyticsDatabaseName = 'postgres'
$script:BlogAnalyticsDatabaseUser = "postgres.$($script:BlogAnalyticsProjectRef)"
$script:BlogAnalyticsMigrationFileName = '20261201100000_add_blog_article_analytics.sql'
$script:BlogAnalyticsMigrationHash = 'A44E9AD7C49A748AC818EE2AB9A13240F574438FBE9D6C3CA4556E9B7BEA92FC'
$script:BlogAnalyticsMigrationPath = Join-Path (Split-Path -Parent $PSScriptRoot) `
  "supabase\migrations\$($script:BlogAnalyticsMigrationFileName)"
$script:BlogAnalyticsEmptyCountMigrationFileName = '20261201160000_fix_blog_analytics_empty_view_counts.sql'
$script:BlogAnalyticsEmptyCountMigrationHash = '8B40DE3E7D19196CE1898DD2AE48F4805686EB292688118E2A75B6991C2B66DE'
$script:BlogAnalyticsEmptyCountMigrationPath = Join-Path (Split-Path -Parent $PSScriptRoot) `
  "supabase\migrations\$($script:BlogAnalyticsEmptyCountMigrationFileName)"

function Assert-BlogAnalyticsProjectRef {
  param([Parameter(Mandatory = $true)][string]$ProjectRef)

  if ($ProjectRef -cne $script:BlogAnalyticsProjectRef) {
    throw "ProjectRef must exactly match the pinned Production project ref $($script:BlogAnalyticsProjectRef)."
  }
}

function Assert-BlogAnalyticsMigrationHash {
  if (-not (Test-Path -LiteralPath $script:BlogAnalyticsMigrationPath -PathType Leaf)) {
    throw "The pinned blog analytics migration is missing: $($script:BlogAnalyticsMigrationFileName)"
  }
  $actualHash = (Get-FileHash -LiteralPath $script:BlogAnalyticsMigrationPath -Algorithm SHA256).Hash
  if ($actualHash -cne $script:BlogAnalyticsMigrationHash) {
    throw "Blog analytics migration hash mismatch. Expected $($script:BlogAnalyticsMigrationHash). No Production write was attempted."
  }
  $migrationSql = Get-Content -LiteralPath $script:BlogAnalyticsMigrationPath -Raw
  if ($migrationSql -match '(?im)^\s*(?:BEGIN|COMMIT|ROLLBACK)\s*;' -or
    $migrationSql -match '(?im)^\s*(?:INSERT\s+INTO|CREATE\s+SCHEMA)\s+supabase_migrations') {
    throw 'The migration must not manage transaction boundaries or fabricate migration history.'
  }
  if ($migrationSql -match '(?im)^\s*(?:DROP\s+TABLE|TRUNCATE|UPDATE\s+public\.(?!blog_)|DELETE\s+FROM\s+public\.(?!blog_view_rate_limits))\b') {
    throw 'The migration contains an operation outside the additive blog analytics scope.'
  }
}

function Assert-BlogAnalyticsEmptyCountMigrationHash {
  if (-not (Test-Path -LiteralPath $script:BlogAnalyticsEmptyCountMigrationPath -PathType Leaf)) {
    throw "The pinned analytics count correction is missing: $($script:BlogAnalyticsEmptyCountMigrationFileName)"
  }
  $actualHash = (Get-FileHash -LiteralPath $script:BlogAnalyticsEmptyCountMigrationPath -Algorithm SHA256).Hash
  if ($actualHash -cne $script:BlogAnalyticsEmptyCountMigrationHash) {
    throw "Analytics count correction hash mismatch. No Production write was attempted."
  }
  $migrationSql = Get-Content -LiteralPath $script:BlogAnalyticsEmptyCountMigrationPath -Raw
  if ($migrationSql -notmatch '(?is)CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.get_blog_article_view_analytics' -or
    $migrationSql -notmatch '(?is)COUNT\s*\(\s*article_event\.viewed_at\s*\)\s+AS\s+total_views' -or
    $migrationSql -match '(?im)^\s*(?:BEGIN|COMMIT|ROLLBACK)\s*;' -or
    $migrationSql -match '(?im)^\s*(?:DROP\s+TABLE|TRUNCATE|UPDATE|DELETE\s+FROM)\b') {
    throw 'The correction must only replace the article analytics function and preserve data.'
  }
}

function Invoke-BlogAnalyticsProductionPsql {
  param(
    [Parameter(Mandatory = $true)][string]$Sql,
    [Parameter(Mandatory = $true)][string]$PsqlPath,
    [switch]$SingleTransaction
  )

  if (-not (Test-Path -LiteralPath $PsqlPath -PathType Leaf)) {
    throw "PostgreSQL 18 psql.exe was not found at: $PsqlPath"
  }
  $versionOutput = (& $PsqlPath --version 2>&1 | Out-String).Trim()
  if ($LASTEXITCODE -ne 0 -or $versionOutput -notmatch '^psql \(PostgreSQL\) 18(?:\.|\s|$)') {
    throw "PostgreSQL 18 psql is required. Detected: $versionOutput"
  }

  $environmentHelper = Join-Path $PSScriptRoot 'psqlEnvironment.ps1'
  if (-not (Test-Path -LiteralPath $environmentHelper -PathType Leaf)) {
    throw 'The PostgreSQL TLS environment helper is missing.'
  }
  . $environmentHelper

  $passwordFilePath = Join-Path $env:APPDATA 'NearGrowAds\pgpass\production.pgpass'
  Assert-ProductionPsqlPasswordFile -Path $passwordFilePath

  $temporarySqlPath = Join-Path $env:TEMP ("neargrow-blog-analytics-" + [guid]::NewGuid().ToString('N') + '.sql')
  $temporaryOutputPath = Join-Path $env:TEMP ("neargrow-blog-analytics-" + [guid]::NewGuid().ToString('N') + '.txt')
  $savedEnvironment = $null
  try {
    [System.IO.File]::WriteAllText($temporarySqlPath, $Sql, [System.Text.UTF8Encoding]::new($false))
    $savedEnvironment = Enter-StagingPsqlEnvironment -PasswordFilePath $passwordFilePath
    $arguments = @(
      '--no-psqlrc', '--no-password',
      '--host', $script:BlogAnalyticsDatabaseHost,
      '--port', '5432',
      '--username', $script:BlogAnalyticsDatabaseUser,
      '--dbname', $script:BlogAnalyticsDatabaseName,
      '--set', 'ON_ERROR_STOP=1',
      '--no-align', '--tuples-only',
      '--field-separator', '|',
      '--output', $temporaryOutputPath
    )
    if ($SingleTransaction) {
      $arguments += '--single-transaction'
    }
    $arguments += @('--file', $temporarySqlPath)
    $diagnostics = @(& $PsqlPath @arguments 2>&1)
    $exitCode = $LASTEXITCODE
    if ($exitCode -ne 0) {
      $diagnosticText = ($diagnostics | ForEach-Object { [string]$_ }) -join "`n"
      $sqlStateMatch = [regex]::Match($diagnosticText, '(?im)\bERROR:\s*([0-9A-Z]{5}):')
      $sqlState = if ($sqlStateMatch.Success) { $sqlStateMatch.Groups[1].Value } else { 'unavailable' }
      throw "Pinned Production psql operation failed (exit code $exitCode, SQLSTATE $sqlState); raw diagnostics were withheld."
    }
    if (-not (Test-Path -LiteralPath $temporaryOutputPath -PathType Leaf)) {
      throw 'Pinned Production psql returned no output file.'
    }
    return @(Get-Content -LiteralPath $temporaryOutputPath -ErrorAction Stop)
  } finally {
    if ($null -ne $savedEnvironment) {
      Exit-StagingPsqlEnvironment -SavedEnvironment $savedEnvironment
    }
    foreach ($temporaryPath in @($temporarySqlPath, $temporaryOutputPath)) {
      if (Test-Path -LiteralPath $temporaryPath -PathType Leaf) {
        Remove-Item -LiteralPath $temporaryPath -Force
      }
    }
  }
}

function Invoke-BlogAnalyticsVerifier {
  param(
    [Parameter(Mandatory = $true)][string]$VerifierPath,
    [Parameter(Mandatory = $true)][string]$ProjectRef,
    [Parameter(Mandatory = $true)][string]$PsqlPath,
    [Parameter(Mandatory = $true)][string]$ExpectedMarker
  )

  if (-not (Test-Path -LiteralPath $VerifierPath -PathType Leaf)) {
    throw "Required read-only Production verifier is missing: $VerifierPath"
  }
  $powerShell = (Get-Command pwsh -ErrorAction Stop).Source
  $output = @(& $powerShell -NoProfile -File $VerifierPath -ProjectRef $ProjectRef -PsqlPath $PsqlPath 2>&1)
  $exitCode = $LASTEXITCODE
  foreach ($line in $output) {
    Write-Output ([string]$line)
  }
  if ($exitCode -ne 0 -or
    -not (@($output | ForEach-Object { [string]$_ }) -contains $ExpectedMarker)) {
    throw "Production verification failed or omitted the required marker: $ExpectedMarker"
  }
}
