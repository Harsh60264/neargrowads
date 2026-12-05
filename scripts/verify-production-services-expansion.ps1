[CmdletBinding()]
param(
  [string]$ProjectRef = 'axbjzmdokfoftzfgwiql',
  [string]$PasswordFilePath = (Join-Path $env:APPDATA 'NearGrowAds\pgpass\production.pgpass'),
  [string]$PsqlPath = 'C:\Program Files\PostgreSQL\18\bin\psql.exe',
  [string]$BaselinePath
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'servicesExpansionProduction.Common.ps1')

if ($ProjectRef -cne $script:ServicesExpansionProjectRef) {
  throw 'ProjectRef does not match the pinned Production project.'
}
$model = Get-ServicesExpansionMigrationModel
$snapshot = Get-ProductionServicesExpansionSnapshot `
  -PsqlPath $PsqlPath `
  -PasswordFilePath $PasswordFilePath `
  -MigrationModel $model
Assert-ServicesExpansionPreflightSnapshot -Snapshot $snapshot -MigrationModel $model

if ($snapshot.history.standardLedgerExists -ne $false -or
  @($snapshot.history.candidateRelations).Count -ne 0) {
  throw 'Production migration history requires manual reconciliation; no ledger entries were created.'
}

$baselineFullPath = $null
if (-not [string]::IsNullOrWhiteSpace($BaselinePath)) {
  $baselineFullPath = [System.IO.Path]::GetFullPath($BaselinePath)
  $repoRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
  if ($baselineFullPath.StartsWith(
      $repoRoot.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar,
      [StringComparison]::OrdinalIgnoreCase
    ) -or $baselineFullPath.StartsWith('\\', [StringComparison]::OrdinalIgnoreCase)) {
    throw 'BaselinePath must be a local path outside the Git repository.'
  }
  $baselineDirectory = [System.IO.Path]::GetDirectoryName($baselineFullPath)
  if (-not (Test-Path -LiteralPath $baselineDirectory -PathType Container)) {
    New-Item -ItemType Directory -Path $baselineDirectory -ErrorAction Stop | Out-Null
  }
  Set-ServicesExpansionPrivateAcl -Path $baselineDirectory -Directory
  $baseline = [ordered]@{
    formatVersion = 1
    projectRef = $script:ServicesExpansionProjectRef
    migrationFile = $script:ServicesExpansionMigrationFile
    migrationSha256 = $model.MigrationSha256
    capturedAtUtc = [DateTimeOffset]::UtcNow.ToString('o')
    serviceCount = [int]$snapshot.serviceCount
    existingServices = @($snapshot.existingServices)
    history = $snapshot.history
  }
  [System.IO.File]::WriteAllText(
    $baselineFullPath,
    (ConvertTo-Json -InputObject $baseline -Depth 20) + [Environment]::NewLine,
    [System.Text.UTF8Encoding]::new($false)
  )
}

Write-Output 'SERVICES_EXPANSION_PREFLIGHT_PASS'
Write-Output "Production target: $($script:ServicesExpansionProjectRef) / postgres (PostgreSQL 17 primary, read-only)"
Write-Output "Existing published services: $($snapshot.existingServices.Count)"
Write-Output "Proposed services absent from Production: $($snapshot.proposedServices.Count)"
Write-Output "Categories table: absent; website_services RLS: enabled"
Write-Output "Standard migration ledger: unavailable; candidate history relations: $(@($snapshot.history.candidateRelations).Count)"
Write-Output "Migration SHA-256: $($model.MigrationSha256)"
Write-Output "Migration identifier (logical ordering key): $($model.MigrationIdentifier)"
Write-Output 'Migration ordering: identifier is unique, follows repository migration IDs, and is after the verified website-services foundation.'
if ($null -ne $baselineFullPath) {
  Write-Output "Protected baseline: $baselineFullPath"
  Write-Output "Baseline SHA-256: $((Get-FileHash -LiteralPath $baselineFullPath -Algorithm SHA256).Hash)"
}
Write-Output 'No Production write was attempted.'
