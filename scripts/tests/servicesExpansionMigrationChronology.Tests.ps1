$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

. (Join-Path $PSScriptRoot '..\servicesExpansionProduction.Common.ps1')

function Assert-Equal {
  param(
    [Parameter(Mandatory = $true)][string]$Expected,
    [Parameter(Mandatory = $true)][string]$Actual,
    [Parameter(Mandatory = $true)][string]$Message
  )

  if ($Expected -cne $Actual) {
    throw $Message
  }
}

function Assert-ThrowsMatching {
  param(
    [Parameter(Mandatory = $true)][scriptblock]$Action,
    [Parameter(Mandatory = $true)][string]$ExpectedPattern,
    [Parameter(Mandatory = $true)][string]$Message
  )

  $failureMessage = $null
  try {
    & $Action
  } catch {
    $failureMessage = $_.Exception.Message
  }
  if ($failureMessage -notmatch $ExpectedPattern) {
    throw "$Message Actual failure: $failureMessage"
  }
}

$model = Get-ServicesExpansionMigrationModel
Assert-Equal `
  -Expected '20261218153000' `
  -Actual $model.MigrationIdentifier `
  -Message 'The pinned migration identifier was not retained as a logical ordering key.'
if ($model.PSObject.Properties['MigrationTimeUtc'] -or
  $model.PSObject.Properties['IsFutureMigration']) {
  throw 'Migration identifiers must not be interpreted as actual UTC execution timestamps.'
}

$sortedIdentifier = Get-ServicesExpansionLogicalMigrationIdentifier `
  -MigrationFileName '20261218153000_expand_website_service_portfolio.sql' `
  -ExistingMigrationFileNames @(
    '20261212120000_security_ops_dashboard_v2.sql',
    '20261214120000_add_first_touch_lead_attribution.sql'
  )
Assert-Equal `
  -Expected '20261218153000' `
  -Actual $sortedIdentifier `
  -Message 'A valid pending logical identifier was rejected based on wall-clock time.'

Assert-ThrowsMatching `
  -Action {
    Get-ServicesExpansionLogicalMigrationIdentifier `
      -MigrationFileName '20261218153000_expand_website_service_portfolio.sql' `
      -ExistingMigrationFileNames @('20261218153000_duplicate.sql')
  } `
  -ExpectedPattern 'already exists' `
  -Message 'A duplicate migration identifier was accepted.'

Assert-ThrowsMatching `
  -Action {
    Get-ServicesExpansionLogicalMigrationIdentifier `
      -MigrationFileName '20261213120000_expand_website_service_portfolio.sql' `
      -ExistingMigrationFileNames @('20261214120000_add_first_touch_lead_attribution.sql')
  } `
  -ExpectedPattern 'must sort after' `
  -Message 'A pending migration ordered before an existing migration was accepted.'

Assert-ThrowsMatching `
  -Action {
    Get-ServicesExpansionLogicalMigrationIdentifier `
      -MigrationFileName '20261332120000_expand_website_service_portfolio.sql' `
      -ExistingMigrationFileNames @()
  } `
  -ExpectedPattern 'valid calendar value' `
  -Message 'An invalid calendar-shaped migration identifier was accepted.'

Assert-ThrowsMatching `
  -Action {
    Get-ServicesExpansionLogicalMigrationIdentifier `
      -MigrationFileName '20261218153000_expand_website_service_portfolio.sql' `
      -ExistingMigrationFileNames @(
        '20261214120000_first.sql',
        '20261214120000_second.sql'
      )
  } `
  -ExpectedPattern 'Existing migration identifiers are duplicated' `
  -Message 'Duplicate identifiers in the existing migration set were accepted.'

Write-Output 'SERVICES EXPANSION MIGRATION CHRONOLOGY TESTS PASS'
