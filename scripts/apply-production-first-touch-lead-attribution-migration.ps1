[CmdletBinding()]
param(
  [string]$ProjectRef = 'axbjzmdokfoftzfgwiql',
  [string]$BackupEvidencePath,
  [string]$PasswordFilePath = (Join-Path $env:APPDATA 'NearGrowAds\pgpass\production.pgpass'),
  [string]$PsqlPath = 'C:\Program Files\PostgreSQL\18\bin\psql.exe',
  [string]$PgRestorePath = 'C:\Program Files\PostgreSQL\18\bin\pg_restore.exe',
  [switch]$Apply,
  [string]$ConfirmedProjectRef,
  [string]$ConfirmedMigrationSha256
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$expectedProjectRef = 'axbjzmdokfoftzfgwiql'
$databaseHost = 'aws-0-ap-northeast-2.pooler.supabase.com'
$databasePort = '5432'
$databaseName = 'postgres'
$databaseUser = "postgres.$expectedProjectRef"
$migrationFileName = '20261214120000_add_first_touch_lead_attribution.sql'
$expectedMigrationHash = '4E9DAFCEE4054342D20A6509C433D5097726CD3B39CE101E232A6FEFFCA2A3C5'
$repoRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$migrationPath = Join-Path $repoRoot "supabase\migrations\$migrationFileName"
$backupVerifierPath = Join-Path $PSScriptRoot 'verify-production-partner-backup-evidence.ps1'
. (Join-Path $PSScriptRoot 'psqlEnvironment.ps1')

if ($ProjectRef -cne $expectedProjectRef) {
  throw 'ProjectRef does not match the pinned Production project.'
}
if (-not (Test-Path -LiteralPath $migrationPath -PathType Leaf) -or
    (Get-FileHash -LiteralPath $migrationPath -Algorithm SHA256).Hash -cne $expectedMigrationHash) {
  throw 'The attribution migration is missing or does not match its pinned SHA-256.'
}
if (-not (Test-Path -LiteralPath $PsqlPath -PathType Leaf) -or
    -not (Test-Path -LiteralPath $PgRestorePath -PathType Leaf)) {
  throw 'The pinned PostgreSQL 18 tools are required.'
}
if (-not (Test-Path -LiteralPath $backupVerifierPath -PathType Leaf)) {
  throw 'The independent Production backup verifier is missing.'
}

$psqlVersion = (& $PsqlPath --version 2>&1 | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or $psqlVersion -notmatch '^psql \(PostgreSQL\) 18(?:\.|\s|$)') {
  throw "PostgreSQL 18 psql is required. Detected: $psqlVersion"
}

function Invoke-PinnedProductionPsql {
  param(
    [Parameter(Mandatory = $true)][string]$Sql,
    [switch]$SingleTransaction
  )

  $sqlPath = Join-Path $env:TEMP ("first-touch-attribution-" + [guid]::NewGuid().ToString('N') + '.sql')
  $outputPath = Join-Path $env:TEMP ("first-touch-attribution-" + [guid]::NewGuid().ToString('N') + '.txt')
  $savedEnvironment = $null
  try {
    [System.IO.File]::WriteAllText($sqlPath, $Sql, [System.Text.UTF8Encoding]::new($false))
    $savedEnvironment = Enter-StagingPsqlEnvironment -PasswordFilePath $PasswordFilePath
    $arguments = @(
      '--no-psqlrc', '--no-password',
      '--host', $databaseHost, '--port', $databasePort,
      '--username', $databaseUser, '--dbname', $databaseName,
      '--set', 'ON_ERROR_STOP=1', '--no-align', '--tuples-only',
      '--field-separator', '|', '--output', $outputPath
    )
    if ($SingleTransaction) { $arguments += '--single-transaction' }
    $arguments += @('--file', $sqlPath)
    $diagnostics = @(& $PsqlPath @arguments 2>&1)
    $exitCode = $LASTEXITCODE
    if ($exitCode -ne 0) {
      throw "Pinned Production psql operation failed (exit code $exitCode); raw diagnostics were omitted."
    }
    if (-not (Test-Path -LiteralPath $outputPath -PathType Leaf)) {
      throw 'Pinned Production psql returned no output file.'
    }
    return @(Get-Content -LiteralPath $outputPath)
  } finally {
    if ($null -ne $savedEnvironment) {
      Exit-StagingPsqlEnvironment -SavedEnvironment $savedEnvironment
    }
    foreach ($path in @($sqlPath, $outputPath)) {
      if (Test-Path -LiteralPath $path -PathType Leaf) {
        Remove-Item -LiteralPath $path -Force
      }
    }
  }
}

function Get-ProductionPreflight {
  $sql = @'
BEGIN TRANSACTION READ ONLY;
SELECT 'TARGET|' || CASE
  WHEN current_database() = 'postgres'
    AND current_user = 'postgres'
    AND NOT pg_is_in_recovery()
    AND current_setting('transaction_read_only') = 'on'
    AND to_regclass('public.leads') IS NOT NULL
  THEN 'PASS' ELSE 'FAIL' END;
WITH expected(column_name) AS (
  VALUES ('first_landing_page'), ('referrer_domain')
)
SELECT 'COLUMN|' || expected.column_name || '|' ||
  CASE
    WHEN actual.column_name IS NULL THEN 'ABSENT'
    WHEN actual.data_type = 'text'
      AND actual.is_nullable = 'YES'
      AND actual.column_default IS NULL THEN 'VALID'
    ELSE 'INVALID'
  END
FROM expected
LEFT JOIN information_schema.columns actual
  ON actual.table_schema = 'public'
  AND actual.table_name = 'leads'
  AND actual.column_name = expected.column_name
ORDER BY expected.column_name;
SELECT 'LEAD_COUNT|' || count(*)::text FROM public.leads;
ROLLBACK;
'@

  $rows = @(Invoke-PinnedProductionPsql -Sql $sql)
  if (@($rows | Where-Object { $_ -ceq 'TARGET|PASS' }).Count -ne 1) {
    throw 'Pinned Production target or read-only preflight verification failed.'
  }
  $columnRows = @($rows | Where-Object { $_ -like 'COLUMN|*' })
  if ($columnRows.Count -ne 2) {
    throw 'Production preflight did not return both attribution columns.'
  }
  $columnStates = @($columnRows | ForEach-Object { ([string]$_).Split('|')[-1] })
  $allAbsent = @($columnStates | Where-Object { $_ -ceq 'ABSENT' }).Count -eq 2
  $allValid = @($columnStates | Where-Object { $_ -ceq 'VALID' }).Count -eq 2
  if (-not $allAbsent -and -not $allValid) {
    throw 'Production schema contains a partial or incompatible attribution migration; no write is permitted.'
  }
  $leadCountRows = @($rows | Where-Object { $_ -like 'LEAD_COUNT|*' })
  $leadCount = 0L
  if ($leadCountRows.Count -ne 1 -or
      -not [long]::TryParse(([string]$leadCountRows[0]).Split('|')[-1], [ref]$leadCount) -or
      $leadCount -lt 0) {
    throw 'Production lead-count baseline could not be verified.'
  }
  return [pscustomobject]@{
    Columns = if ($allAbsent) { 'ABSENT' } else { 'VALID' }
    LeadCount = $leadCount
  }
}

$preflight = Get-ProductionPreflight
if ($preflight.Columns -ceq 'VALID') {
  Write-Output 'Attribution columns already exist with the expected nullable TEXT shape; no migration is needed.'
  return
}

if (-not $Apply) {
  Write-Output "PREFLIGHT PASS - pinned Production target verified; both attribution columns are absent; lead count=$($preflight.LeadCount)."
  Write-Output 'No Production write was attempted.'
  return
}

if ($ConfirmedProjectRef -cne $expectedProjectRef -or
    $ConfirmedMigrationSha256 -cne $expectedMigrationHash) {
  throw 'Production apply requires explicit confirmation of the pinned project and migration SHA-256.'
}
if (-not (Test-Path -LiteralPath $BackupEvidencePath -PathType Leaf)) {
  throw 'A fresh verified full-restore backup manifest is required before Production apply.'
}

$powerShell = (Get-Command pwsh -ErrorAction Stop).Source
$backupOutput = @(& $powerShell -NoProfile -File $backupVerifierPath `
    -EvidencePath $BackupEvidencePath -PgRestorePath $PgRestorePath 2>&1)
$backupExitCode = $LASTEXITCODE
$backupLines = @($backupOutput | ForEach-Object { [string]$_ })
if ($backupExitCode -ne 0 -or $backupLines -notcontains 'BACKUP EVIDENCE PASS') {
  throw 'Independent verification of the fresh Production backup failed; no migration was applied.'
}
$evidence = Get-Content -LiteralPath $BackupEvidencePath -Raw | ConvertFrom-Json -DateKind String
if ($evidence.projectRef -cne $expectedProjectRef -or
    $evidence.restoreDrill.status -cne 'PASS') {
  throw 'The backup evidence does not verify a restorable archive for the pinned Production project.'
}

$latestPreflight = Get-ProductionPreflight
if ($latestPreflight.Columns -cne 'ABSENT' -or
    $latestPreflight.LeadCount -ne $preflight.LeadCount) {
  throw 'Production schema or lead count changed since preflight; no migration was applied.'
}

$migrationSql = Get-Content -LiteralPath $migrationPath -Raw
if ($migrationSql -match '(?im)^\s*(?:BEGIN|COMMIT|ROLLBACK)\s*;' -or
    $migrationSql -match '(?i)\b(?:DROP\s+TABLE|TRUNCATE|UPDATE\s+public\.leads|DELETE\s+FROM\s+public\.leads)\b') {
  throw 'The pinned migration contains operations outside the approved additive schema change.'
}

try {
  [void](Invoke-PinnedProductionPsql -Sql $migrationSql -SingleTransaction)
} catch {
  throw "The migration did not return a confirmed successful commit. Do not retry; run the read-only post-verifier. $($_.Exception.Message)"
}

$postflight = Get-ProductionPreflight
if ($postflight.Columns -cne 'VALID' -or
    $postflight.LeadCount -ne $preflight.LeadCount) {
  throw 'Post-migration verification failed; preserve the additive schema and investigate before deployment.'
}

Write-Output "POST-VERIFICATION PASS - nullable TEXT attribution columns present; existing lead count preserved at $($postflight.LeadCount)."
