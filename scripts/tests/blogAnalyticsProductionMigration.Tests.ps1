$ErrorActionPreference = 'Stop'

function Assert-True {
  param([bool]$Condition, [string]$Message)
  if (-not $Condition) {
    throw "FAIL: $Message"
  }
}

$repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$migrationPath = Join-Path $repoRoot 'supabase\migrations\20261201100000_add_blog_article_analytics.sql'
$correctionPath = Join-Path $repoRoot 'supabase\migrations\20261201160000_fix_blog_analytics_empty_view_counts.sql'
$commonPath = Join-Path $repoRoot 'scripts\productionBlogAnalyticsMigration.Common.ps1'
$correctionPreflightPath = Join-Path $repoRoot 'scripts\verify-production-blog-analytics-empty-count-preflight.ps1'
$preflightPath = Join-Path $repoRoot 'scripts\verify-production-blog-analytics-preflight.ps1'
$applyPath = Join-Path $repoRoot 'scripts\apply-production-blog-analytics-migration.ps1'
$correctionApplyPath = Join-Path $repoRoot 'scripts\apply-production-blog-analytics-empty-count-fix.ps1'
$postPath = Join-Path $repoRoot 'scripts\verify-production-blog-analytics-post-migration.ps1'
$backupPath = Join-Path $repoRoot 'scripts\backup-production-partner-workspace.ps1'
$backupVerifierPath = Join-Path $repoRoot 'scripts\verify-production-partner-backup-evidence.ps1'

Assert-True (Test-Path -LiteralPath $migrationPath -PathType Leaf) 'The additive analytics migration exists.'
Assert-True (Test-Path -LiteralPath $correctionPath -PathType Leaf) 'The additive zero-view correction exists.'
foreach ($path in @(
    $commonPath, $correctionPreflightPath, $preflightPath, $applyPath, $correctionApplyPath, $postPath,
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
$correction = Get-Content -LiteralPath $correctionPath -Raw
$common = Get-Content -LiteralPath $commonPath -Raw
$correctionPreflight = Get-Content -LiteralPath $correctionPreflightPath -Raw
$preflight = Get-Content -LiteralPath $preflightPath -Raw
$apply = Get-Content -LiteralPath $applyPath -Raw
$correctionApply = Get-Content -LiteralPath $correctionApplyPath -Raw
$post = Get-Content -LiteralPath $postPath -Raw
$expectedHash = 'A44E9AD7C49A748AC818EE2AB9A13240F574438FBE9D6C3CA4556E9B7BEA92FC'
$expectedCorrectionHash = '8B40DE3E7D19196CE1898DD2AE48F4805686EB292688118E2A75B6991C2B66DE'

Assert-True ((Get-FileHash -LiteralPath $migrationPath -Algorithm SHA256).Hash -ceq $expectedHash) `
  'The approved analytics migration hash remains pinned.'
Assert-True ((Get-FileHash -LiteralPath $correctionPath -Algorithm SHA256).Hash -ceq $expectedCorrectionHash) `
  'The additive zero-view correction hash is pinned.'
Assert-True ($common.Contains($expectedHash) -and $common.Contains('axbjzmdokfoftzfgwiql')) `
  'The migration runner pins both the migration hash and existing Production project.'
Assert-True ($common.Contains($expectedCorrectionHash) -and $common.Contains('20261201160000_fix_blog_analytics_empty_view_counts.sql')) `
  'The correction runner pins its migration hash and filename.'
Assert-True ($migration -match '(?im)^\s*CREATE TABLE IF NOT EXISTS public\.blog_article_view_events\b' -and
  $migration -match '(?im)^\s*ALTER TABLE public\.blog_article_view_events ENABLE ROW LEVEL SECURITY;') `
  'Analytics event storage is additive and RLS-enabled.'
Assert-True ($migration -notmatch '(?im)^\s*(?:DROP\s+TABLE|TRUNCATE|UPDATE\s+public\.(?!blog_)|DELETE\s+FROM\s+public\.(?!blog_view_rate_limits))\b') `
  'The migration cannot delete or rewrite existing CMS, partner, delivery, or security data.'
Assert-True ($migration -match '(?im)^\s*REVOKE ALL ON FUNCTION public\.record_blog_article_view' -and
  $migration -match '(?im)^\s*GRANT EXECUTE ON FUNCTION public\.record_blog_article_view') `
  'View recording is exposed only through its explicitly granted server-side RPC.'
Assert-True ($correction -match '(?is)COUNT\s*\(\s*article_event\.viewed_at\s*\)\s+AS\s+total_views' -and
  $correction -match '(?im)^\s*REVOKE ALL ON FUNCTION public\.get_blog_article_view_analytics' -and
  $correction -match '(?im)^\s*GRANT EXECUTE ON FUNCTION public\.get_blog_article_view_analytics' -and
  $correction -notmatch '(?im)^\s*(?:DROP\s+TABLE|TRUNCATE|UPDATE|DELETE\s+FROM)\b') `
  'The correction fixes empty-result counting without changing stored data or RPC permissions.'
Assert-True ($preflight.Contains('BEGIN TRANSACTION READ ONLY;') -and
  $preflight.Contains('ROLLBACK;') -and
  $preflight.Contains('CMS_SCHEMA')) `
  'Preflight checks the live CMS schema in a rolled-back read-only transaction.'
Assert-True ($apply.Contains('if (-not $Apply)') -and
  $apply.Contains('BACKUP EVIDENCE PASS') -and
  $apply.Contains('APPLY MIGRATION 20261201100000 SHA256=') -and
  $apply.Contains('-SingleTransaction')) `
  'Production execution requires a fresh backup, exact confirmation, and one transaction.'
Assert-True ($correctionApply.Contains('if (-not $Apply)') -and
  $correctionApply.Contains('BACKUP EVIDENCE PASS') -and
  $correctionApply.Contains('APPLY MIGRATION 20261201160000 SHA256=') -and
  $correctionApply.Contains('verify-production-blog-analytics-empty-count-preflight.ps1') -and
  $correctionApply.Contains('-SingleTransaction')) `
  'The correction requires a reproducible defect, verified backup, exact confirmation, and one transaction.'
Assert-True ($correctionPreflight.Contains('BEGIN TRANSACTION READ ONLY;') -and
  $correctionPreflight.Contains('ROLLBACK;') -and
  $correctionPreflight.Contains('EMPTY_COUNT_BUG_REPRODUCED')) `
  'Correction preflight proves the live defect without changing Production.'
Assert-True ($apply.Contains('verify-production-blog-analytics-post-migration.ps1')) `
  'A successful migration is followed by independent read-only verification.'
Assert-True ($post.Contains('ANALYTICS_DIRECT_ACCESS_REVOKED') -and
  $post.Contains('ANALYTICS_RPC_GRANTS') -and
  $post.Contains('NO_RAW_VISITOR_DATA') -and
  $post.Contains('RPC_RESPONSE_SHAPES') -and
  $post.Contains('detail.total_views = 0')) `
  'Post-verification checks permissions, pseudonymous data scope, RPC shapes, and zero-view accuracy.'

Write-Output 'BLOG ANALYTICS PRODUCTION MIGRATION TESTS PASS'
