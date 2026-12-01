$ErrorActionPreference = 'Stop'

function Assert-True {
  param([bool]$Condition, [string]$Message)
  if (-not $Condition) {
    throw "FAIL: $Message"
  }
}

$repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$runnerPath = Join-Path $repoRoot 'scripts\apply-production-manual-offline-handover-migration.ps1'
$tokens = $null
$parseErrors = $null
$runnerAst = [System.Management.Automation.Language.Parser]::ParseFile(
  $runnerPath, [ref]$tokens, [ref]$parseErrors
)
Assert-True ($parseErrors.Count -eq 0) 'The production migration runner must parse.'

$runner = Get-Content -LiteralPath $runnerPath -Raw
foreach ($tag in @('manual_handover_prestate_guard', 'manual_handover_poststate_guard')) {
  $openToken = 'DO `$' + $tag + '`$'
  $closeToken = '`$' + $tag + '`$;'
  Assert-True ($runner.Contains($openToken) -and $runner.Contains($closeToken)) `
    "The $tag dollar-quoted block must escape both opening and closing delimiters."
}
Assert-True ($runner.Contains("IF current_database() <> 'postgres'") -and
  $runner.Contains("RAISE EXCEPTION 'PRESTATE_MISMATCH:database'")) `
  'The write guard must continue to reject a database other than the pinned postgres target.'

$errorParserAst = $runnerAst.Find({
  param($node)
  $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and
    $node.Name -eq 'Get-PinnedPsqlErrorClassification'
}, $true)
Assert-True ($null -ne $errorParserAst) 'The runner must classify the primary PostgreSQL error line.'
. ([scriptblock]::Create($errorParserAst.Extent.Text))

$syntaxFailure = Get-PinnedPsqlErrorClassification -Diagnostics @(
  'psql:guard.sql:1: ERROR:  42601: unterminated dollar-quoted string at or near "$manual_handover_prestate_guard$"',
  'CONTEXT: SQL source includes PRESTATE_MISMATCH:database but it is not the primary error.'
)
Assert-True ($syntaxFailure.SqlState -ceq '42601' -and
  [string]::IsNullOrWhiteSpace($syntaxFailure.Mismatch)) `
  'A mismatch token in SQL context must not override a primary syntax error.'

$targetFailure = Get-PinnedPsqlErrorClassification -Diagnostics @(
  'psql:guard.sql:4: ERROR:  P0001: PRESTATE_MISMATCH:database',
  'DETAIL: expected_database=postgres actual_database=otherdb'
)
Assert-True ($targetFailure.Mismatch -ceq 'PRESTATE_MISMATCH:database') `
  'A real target guard error must remain classified as a database mismatch.'

Write-Output 'MANUAL OFFLINE HANDOVER MIGRATION RUNNER TESTS PASS'
