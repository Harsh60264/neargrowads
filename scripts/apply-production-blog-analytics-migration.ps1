[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$ProjectRef,
  [string]$BackupEvidencePath,
  [string]$PsqlPath = 'C:\Program Files\PostgreSQL\18\bin\psql.exe',
  [string]$PgRestorePath = 'C:\Program Files\PostgreSQL\18\bin\pg_restore.exe',
  [switch]$Apply
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'productionBlogAnalyticsMigration.Common.ps1')

Assert-BlogAnalyticsProjectRef -ProjectRef $ProjectRef
Assert-BlogAnalyticsMigrationHash

$preflightPath = Join-Path $PSScriptRoot 'verify-production-blog-analytics-preflight.ps1'
$postVerifierPath = Join-Path $PSScriptRoot 'verify-production-blog-analytics-post-migration.ps1'
$backupVerifierPath = Join-Path $PSScriptRoot 'verify-production-partner-backup-evidence.ps1'

Invoke-BlogAnalyticsVerifier `
  -VerifierPath $preflightPath `
  -ProjectRef $ProjectRef `
  -PsqlPath $PsqlPath `
  -ExpectedMarker 'PRE-FLIGHT PASS - pinned Production target, existing CMS schema, and clean additive migration scope verified.'

if (-not $Apply) {
  Write-Output 'PREFLIGHT ONLY - no Production SQL write was attempted.'
  Write-Output 'A separate -Apply run requires a fresh verified backup and explicit Production confirmations.'
  return
}

if ([string]::IsNullOrWhiteSpace($BackupEvidencePath) -or
  -not (Test-Path -LiteralPath $BackupEvidencePath -PathType Leaf)) {
  throw "A verified full-restore backup manifest is required before Production apply. Run scripts\backup-production-partner-workspace.ps1 -ProjectRef '$ProjectRef' -PasswordFilePath `"$env:APPDATA\NearGrowAds\pgpass\production.pgpass`" and pass its backup-evidence.json."
}

$powerShell = (Get-Command pwsh -ErrorAction Stop).Source
$backupOutput = @(& $powerShell -NoProfile -File $backupVerifierPath `
    -EvidencePath $BackupEvidencePath `
    -PgRestorePath $PgRestorePath 2>&1)
$backupExitCode = $LASTEXITCODE
foreach ($line in $backupOutput) {
  Write-Output ([string]$line)
}
if ($backupExitCode -ne 0 -or
  -not (@($backupOutput | ForEach-Object { [string]$_ }) -contains 'BACKUP EVIDENCE PASS')) {
  throw 'Independent full-restore backup verification failed; no Production migration was applied.'
}

$backupEvidence = Get-Content -LiteralPath $BackupEvidencePath -Raw | ConvertFrom-Json -DateKind String
$confirmation = Read-Host "Type the exact Production project ref to authorize: $($script:BlogAnalyticsProjectRef)"
if ($confirmation -cne $script:BlogAnalyticsProjectRef) {
  throw 'Production project confirmation did not match; no migration was applied.'
}
$applyConfirmation = "APPLY MIGRATION 20261201100000 SHA256=$($script:BlogAnalyticsMigrationHash) TO PRODUCTION $($script:BlogAnalyticsProjectRef)"
if ((Read-Host "Type exactly: $applyConfirmation") -cne $applyConfirmation) {
  throw 'Migration confirmation did not match; no Production write was attempted.'
}
if ($backupEvidence.projectRef -cne $script:BlogAnalyticsProjectRef -or
  $backupEvidence.restoreDrill.status -cne 'PASS') {
  throw 'The backup target or full-restore drill did not pass; no Production write was attempted.'
}

Write-Output 'Executing the pinned additive migration in one PostgreSQL transaction.'
try {
  [void](Invoke-BlogAnalyticsProductionPsql `
      -Sql (Get-Content -LiteralPath $script:BlogAnalyticsMigrationPath -Raw) `
      -PsqlPath $PsqlPath `
      -SingleTransaction)
} catch {
  throw "The migration did not return a confirmed successful COMMIT. Do not retry; run the independent read-only post-verifier to resolve the database state. $($_.Exception.Message)"
}

Invoke-BlogAnalyticsVerifier `
  -VerifierPath $postVerifierPath `
  -ProjectRef $ProjectRef `
  -PsqlPath $PsqlPath `
  -ExpectedMarker 'POST-VERIFICATION PASS - analytics schema is secure, RPCs are callable by service_role, and no CMS/blog data was changed.'

Write-Output 'Migration history remains unchanged and is not asserted by this workflow.'
