[CmdletBinding()]
param(
  [string]$ProjectRef = 'axbjzmdokfoftzfgwiql',
  [string]$PsqlPath = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'productionBlogAnalyticsMigration.Common.ps1')

Assert-BlogAnalyticsProjectRef -ProjectRef $ProjectRef
Assert-BlogAnalyticsMigrationHash

$sql = @'
BEGIN TRANSACTION READ ONLY;
SELECT 'TARGET|' || CASE
  WHEN current_database() = 'postgres'
    AND current_user = 'postgres'
    AND NOT pg_is_in_recovery()
    AND current_setting('transaction_read_only') = 'on'
  THEN 'PASS' ELSE 'FAIL' END;
SELECT 'SUPABASE_ROLES|' || CASE
  WHEN (SELECT count(*) = 3 FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role'))
  THEN 'PASS' ELSE 'FAIL' END;
SELECT 'CMS_SCHEMA|' || CASE
  WHEN EXISTS (
    SELECT 1
    FROM pg_class relation
    JOIN pg_namespace namespace ON namespace.oid = relation.relnamespace
    WHERE namespace.nspname = 'public'
      AND relation.relname = 'serverless_cms_documents'
      AND relation.relkind IN ('r', 'p')
      AND relation.relrowsecurity
      AND (
        SELECT count(*) = 3
        FROM pg_attribute attribute
        WHERE attribute.attrelid = relation.oid
          AND attribute.attname IN ('document_key', 'document_value', 'version')
          AND attribute.attnum > 0
          AND NOT attribute.attisdropped
      )
      AND EXISTS (
        SELECT 1 FROM pg_constraint constraint_row
        WHERE constraint_row.conrelid = relation.oid
          AND constraint_row.contype = 'c'
          AND pg_get_constraintdef(constraint_row.oid) LIKE '%blog-posts%'
      )
  )
  THEN 'PASS' ELSE 'FAIL' END;
SELECT 'ANALYTICS_NAMES_CLEAR|' || CASE
  WHEN NOT EXISTS (
    SELECT 1
    FROM pg_class relation
    JOIN pg_namespace namespace ON namespace.oid = relation.relnamespace
    WHERE namespace.nspname = 'public'
      AND relation.relname IN (
        'blog_analytics_settings',
        'blog_article_view_events',
        'blog_view_rate_limits',
        'blog_article_view_events_article_time',
        'blog_view_rate_limits_bucket'
      )
  )
    AND to_regprocedure('public.record_blog_article_view(text,uuid,text)') IS NULL
    AND to_regprocedure('public.get_blog_view_summary()') IS NULL
    AND to_regprocedure('public.get_blog_article_view_analytics(text)') IS NULL
  THEN 'PASS' ELSE 'FAIL' END;
ROLLBACK;
'@

$checks = @(Invoke-BlogAnalyticsProductionPsql -Sql $sql -PsqlPath $PsqlPath)
$markers = @($checks | Where-Object { $_ -match '^(TARGET|SUPABASE_ROLES|CMS_SCHEMA|ANALYTICS_NAMES_CLEAR)\|PASS$' })
$failures = @($checks | Where-Object { $_ -match '^(TARGET|SUPABASE_ROLES|CMS_SCHEMA|ANALYTICS_NAMES_CLEAR)\|FAIL$' })
if ($markers.Count -ne 4 -or $failures.Count -gt 0) {
  throw 'Production preflight did not pass all target, Supabase, CMS, and additive-scope checks.'
}

Write-Output "Project ref: $ProjectRef"
Write-Output "Host:        $($script:BlogAnalyticsDatabaseHost)"
Write-Output "Database:    $($script:BlogAnalyticsDatabaseName)"
Write-Output "Migration:   $($script:BlogAnalyticsMigrationFileName)"
Write-Output 'PRE-FLIGHT PASS - pinned Production target, existing CMS schema, and clean additive migration scope verified.'
