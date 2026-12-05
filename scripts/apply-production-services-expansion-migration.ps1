[CmdletBinding()]
param(
  [string]$ProjectRef = 'axbjzmdokfoftzfgwiql',
  [string]$PasswordFilePath = (Join-Path $env:APPDATA 'NearGrowAds\pgpass\production.pgpass'),
  [string]$PsqlPath = 'C:\Program Files\PostgreSQL\18\bin\psql.exe',
  [string]$PgRestorePath = 'C:\Program Files\PostgreSQL\18\bin\pg_restore.exe',
  [Parameter(Mandatory = $true)][string]$BaselinePath,
  [Parameter(Mandatory = $true)][string]$ExpectedBaselineSha256,
  [Parameter(Mandatory = $true)][string]$BackupEvidencePath,
  [switch]$Apply,
  [string]$ConfirmedProjectRef,
  [string]$ConfirmedMigrationSha256
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'servicesExpansionProduction.Common.ps1')

if ($ProjectRef -cne $script:ServicesExpansionProjectRef) {
  throw 'ProjectRef does not match the pinned Production project.'
}
$model = Get-ServicesExpansionMigrationModel -PsqlPath $PsqlPath
if (-not $Apply) {
  Write-Output 'NO Production write attempted. Logical migration ordering and dependency checks passed.'
  Write-Output "Migration SHA-256: $($model.MigrationSha256)"
  Write-Output "Migration identifier (logical ordering key): $($model.MigrationIdentifier)"
  return
}
if ($ConfirmedProjectRef -cne $script:ServicesExpansionProjectRef -or
  $ConfirmedMigrationSha256 -cne $script:ServicesExpansionMigrationSha256) {
  throw 'Production apply requires explicit confirmation of the pinned project ref and migration SHA-256.'
}
$baseline = Read-ServicesExpansionBaseline `
  -BaselinePath $BaselinePath `
  -ExpectedBaselineSha256 $ExpectedBaselineSha256
if ($baseline.formatVersion -ne 1 -or
  $baseline.projectRef -cne $script:ServicesExpansionProjectRef -or
  $baseline.migrationFile -cne $script:ServicesExpansionMigrationFile -or
  $baseline.migrationSha256 -cne $model.MigrationSha256 -or
  [int]$baseline.serviceCount -ne 8) {
  throw 'The protected pre-migration baseline does not attest the pinned project, migration, and existing service count.'
}
if (-not (Test-Path -LiteralPath $BackupEvidencePath -PathType Leaf)) {
  throw 'A fresh verified full-restore Production backup is required before migration.'
}
$backupVerifier = Join-Path $PSScriptRoot 'verify-production-partner-backup-evidence.ps1'
if (-not (Test-Path -LiteralPath $backupVerifier -PathType Leaf) -or
  -not (Test-Path -LiteralPath $PgRestorePath -PathType Leaf)) {
  throw 'The established independent backup verifier or PostgreSQL restore client is missing.'
}
$backupOutput = @(& (Get-Command pwsh -ErrorAction Stop).Source -NoProfile -File $backupVerifier `
  -EvidencePath $BackupEvidencePath -PgRestorePath $PgRestorePath 2>&1)
$backupExitCode = $LASTEXITCODE
if ($backupExitCode -ne 0 -or
  @($backupOutput | ForEach-Object { [string]$_ }) -notcontains 'BACKUP EVIDENCE PASS') {
  throw 'The independent fresh Production backup and restore verification failed; no migration was applied.'
}
$backup = Get-Content -LiteralPath $BackupEvidencePath -Raw | ConvertFrom-Json -Depth 40 -DateKind String
if ($backup.projectRef -cne $script:ServicesExpansionProjectRef -or
  $backup.sourceHost -cne $script:ServicesExpansionDatabaseHost -or
  $backup.formatVersion -ne 2 -or
  $backup.encryptionAlgorithm -cne 'AES-256-GCM' -or
  $backup.keyProtection -cne 'Windows DPAPI CurrentUser' -or
  $backup.restoreDrill.status -cne 'PASS' -or
  $backup.restoreDrill.target -cne 'disposable Supabase PostgreSQL 17 container with disabled networking and an authenticated encrypted-archive stream') {
  throw 'A fresh encrypted backup and successful isolated Supabase PostgreSQL 17 restore are required before Production migration.'
}

$before = Get-ProductionServicesExpansionSnapshot `
  -PsqlPath $PsqlPath `
  -PasswordFilePath $PasswordFilePath `
  -MigrationModel $model
Assert-ServicesExpansionPreflightSnapshot -Snapshot $before -MigrationModel $model
if ((ConvertTo-Json -InputObject @($before.existingServices | Sort-Object slug) -Depth 20 -Compress) -cne
  (ConvertTo-Json -InputObject @($baseline.existingServices | Sort-Object slug) -Depth 20 -Compress) -or
  (ConvertTo-Json -InputObject $before.history -Depth 20 -Compress) -cne
  (ConvertTo-Json -InputObject $baseline.history -Depth 20 -Compress)) {
  throw 'Production existing service content or migration-history state changed after the preflight baseline.'
}

$migrationOutput = @(Invoke-PinnedProductionPsql `
  -PsqlPath $PsqlPath `
  -PasswordFilePath $PasswordFilePath `
  -FilePath $model.MigrationPath `
  -SingleTransaction)
if ($LASTEXITCODE -ne 0) {
  throw 'The migration did not return a confirmed successful commit. Do not retry; run the read-only post-migration verifier.'
}

$postVerifier = Join-Path $PSScriptRoot 'verify-production-services-expansion-post-migration.ps1'
$postOutput = @(& (Get-Command pwsh -ErrorAction Stop).Source -NoProfile -File $postVerifier `
  -ProjectRef $ProjectRef `
  -PasswordFilePath $PasswordFilePath `
  -PsqlPath $PsqlPath `
  -BaselinePath $BaselinePath `
  -ExpectedBaselineSha256 $ExpectedBaselineSha256 2>&1)
if ($LASTEXITCODE -ne 0 -or
  @($postOutput | ForEach-Object { [string]$_ }) -notcontains 'SERVICES_EXPANSION_POST_MIGRATION_PASS') {
  throw 'Production migration returned without a passing independent post-migration verification. Preserve the additive schema and investigate; do not retry.'
}

Write-Output 'SERVICES_EXPANSION_MIGRATION_APPLIED_AND_VERIFIED'
Write-Output "Project: $($script:ServicesExpansionProjectRef)"
Write-Output "Migration SHA-256: $($model.MigrationSha256)"
Write-Output 'No migration-ledger rows were fabricated or changed.'
Write-Output 'All proposed service rows remain drafts; no service was published.'
