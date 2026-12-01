$ErrorActionPreference = 'Stop'

function Assert-True {
  param([bool]$Condition, [string]$Message)
  if (-not $Condition) {
    throw "FAIL: $Message"
  }
}

$repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$migrationPath = Join-Path $repoRoot 'supabase\migrations\20261201100000_add_blog_article_analytics.sql'
$commonPath = Join-Path $repoRoot 'scripts\productionBlogAnalyticsMigration.Common.ps1'
$preflightPath = Join-Path $repoRoot 'scripts\verify-production-blog-analytics-preflight.ps1'
$applyPath = Join-Path $repoRoot 'scripts\apply-production-blog-analytics-migration.ps1'
$postPath = Join-Path $repoRoot 'scripts\verify-production-blog-analytics-post-migration.ps1'
$backupPath = Join-Path $repoRoot 'scripts\backup-production-partner-workspace.ps1'
$backupVerifierPath = Join-Path $repoRoot 'scripts\verify-production-partner-backup-evidence.ps1'

Assert-True (Test-Path -LiteralPath $migrationPath -PathType Leaf) 'The additive analytics migration exists.'
foreach ($path in @(
    $commonPath, $preflightPath, $applyPath, $postPath,
    $backupPath, $backupVerifierPath
  )) {
  Assert-True (Test-Path -LiteralPath $path -PathType Leaf) "Required analytics production workflow file exists: $path"
  $tokens = $null
  $parseErrors = $null
  [void][System.Management.Automation.Language.Parser]::ParseFile(
    $path, [ref]$tokens, [ref]$parseErrors
  )
  Assert-True ($parseErrors.Count -eq 0) "PowerShell file parses: $path"
}

$migration = Get-Content -LiteralPath $migrationPath -Raw
$common = Get-Content -LiteralPath $commonPath -Raw
$preflight = Get-Content -LiteralPath $preflightPath -Raw
$apply = Get-Content -LiteralPath $applyPath -Raw
$post = Get-Content -LiteralPath $postPath -Raw
$expectedHash = 'A44E9AD7C49A748AC818EE2AB9A13240F574438FBE9D6C3CA4556E9B7BEA92FC'

Assert-True ((Get-FileHash -LiteralPath $migrationPath -Algorithm SHA256).Hash -ceq $expectedHash) `
  'The approved analytics migration hash remains pinned.'
Assert-True ($common.Contains($expectedHash) -and $common.Contains('axbjzmdokfoftzfgwiql')) `
  'The migration runner pins both the migration hash and existing Production project.'
Assert-True ($migration -match '(?im)^\s*CREATE TABLE IF NOT EXISTS public\.blog_article_view_events\b' -and
  $migration -match '(?im)^\s*ALTER TABLE public\.blog_article_view_events ENABLE ROW LEVEL SECURITY;') `
  'Analytics event storage is additive and RLS-enabled.'
Assert-True ($migration -notmatch '(?im)^\s*(?:DROP\s+TABLE|TRUNCATE|UPDATE\s+public\.(?!blog_)|DELETE\s+FROM\s+public\.(?!blog_view_rate_limits))\b') `
  'The migration cannot delete or rewrite existing CMS, partner, delivery, or security data.'
Assert-True ($migration -match '(?im)^\s*REVOKE ALL ON FUNCTION public\.record_blog_article_view' -and
  $migration -match '(?im)^\s*GRANT EXECUTE ON FUNCTION public\.record_blog_article_view') `
  'View recording is exposed only through its explicitly granted server-side RPC.'
Assert-True ($preflight.Contains('BEGIN TRANSACTION READ ONLY;') -and
  $preflight.Contains('ROLLBACK;') -and
  $preflight.Contains('CMS_SCHEMA')) `
  'Preflight checks the live CMS schema in a rolled-back read-only transaction.'
Assert-True ($apply.Contains('if (-not $Apply)') -and
  $apply.Contains('BACKUP EVIDENCE PASS') -and
  $apply.Contains('APPLY MIGRATION 20261201100000 SHA256=') -and
  $apply.Contains('-SingleTransaction')) `
  'Production execution requires a fresh backup, exact confirmation, and one transaction.'
Assert-True ($apply.Contains('verify-production-blog-analytics-post-migration.ps1')) `
  'A successful migration is followed by independent read-only verification.'
Assert-True ($post.Contains('ANALYTICS_DIRECT_ACCESS_REVOKED') -and
  $post.Contains('ANALYTICS_RPC_GRANTS') -and
  $post.Contains('NO_RAW_VISITOR_DATA') -and
  $post.Contains('RPC_RESPONSE_SHAPES')) `
  'Post-verification checks permissions, pseudonymous data scope, and RPC response shapes.'

Write-Output 'BLOG ANALYTICS PRODUCTION MIGRATION TESTS PASS'
