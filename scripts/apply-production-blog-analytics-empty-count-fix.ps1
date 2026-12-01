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
Assert-BlogAnalyticsEmptyCountMigrationHash

$preflightPath = Join-Path $PSScriptRoot 'verify-production-blog-analytics-empty-count-preflight.ps1'
$postVerifierPath = Join-Path $PSScriptRoot 'verify-production-blog-analytics-post-migration.ps1'
$backupVerifierPath = Join-Path $PSScriptRoot 'verify-production-partner-backup-evidence.ps1'
$probeArticleId = 'blog-empty-count-probe-20261201160000'

Invoke-BlogAnalyticsVerifier `
  -VerifierPath $preflightPath `
  -ProjectRef $ProjectRef `
  -PsqlPath $PsqlPath `
  -ExpectedMarker 'EMPTY-COUNT PRE-FLIGHT PASS - pinned Production target, existing analytics schema, and empty-event defect verified.'

if (-not $Apply) {
  Write-Output 'PREFLIGHT ONLY - no Production SQL write was attempted.'
  Write-Output 'A separate -Apply run requires valid backup evidence and exact Production confirmations.'
  return
}

if ([string]::IsNullOrWhiteSpace($BackupEvidencePath) -or
  -not (Test-Path -LiteralPath $BackupEvidencePath -PathType Leaf)) {
  throw 'A previously verified full-restore backup manifest is required before Production apply.'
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
  throw 'Independent full-restore backup evidence verification failed; no Production migration was applied.'
}

$backupEvidence = Get-Content -LiteralPath $BackupEvidencePath -Raw | ConvertFrom-Json -DateKind String
$confirmation = Read-Host "Type the exact Production project ref to authorize: $($script:BlogAnalyticsProjectRef)"
if ($confirmation -cne $script:BlogAnalyticsProjectRef) {
  throw 'Production project confirmation did not match; no migration was applied.'
}
$applyConfirmation = "APPLY MIGRATION 20261201160000 SHA256=$($script:BlogAnalyticsEmptyCountMigrationHash) TO PRODUCTION $($script:BlogAnalyticsProjectRef)"
if ((Read-Host "Type exactly: $applyConfirmation") -cne $applyConfirmation) {
  throw 'Migration confirmation did not match; no Production write was attempted.'
}
if ($backupEvidence.projectRef -cne $script:BlogAnalyticsProjectRef -or
  $backupEvidence.restoreDrill.status -cne 'PASS') {
  throw 'The backup target or full-restore drill did not pass; no Production write was attempted.'
}

Write-Output 'Executing the pinned function-only correction in one PostgreSQL transaction.'
try {
  [void](Invoke-BlogAnalyticsProductionPsql `
      -Sql (Get-Content -LiteralPath $script:BlogAnalyticsEmptyCountMigrationPath -Raw) `
      -PsqlPath $PsqlPath `
      -SingleTransaction)
} catch {
  throw "The correction did not return a confirmed successful COMMIT. Do not retry; run the independent read-only post-verifier to resolve the database state. $($_.Exception.Message)"
}

Invoke-BlogAnalyticsVerifier `
  -VerifierPath $postVerifierPath `
  -ProjectRef $ProjectRef `
  -PsqlPath $PsqlPath `
  -ExpectedMarker 'POST-VERIFICATION PASS - analytics schema is secure, RPCs are callable by service_role, and no CMS/blog data was changed.'

Write-Output 'The correction changes only empty-result counting; event data and CMS/blog content remain unchanged.'
