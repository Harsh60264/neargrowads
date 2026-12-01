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
Assert-BlogAnalyticsEmptyCountMigrationHash

$sql = @'
BEGIN TRANSACTION READ ONLY;
SELECT 'TARGET|' || CASE
  WHEN current_database() = 'postgres'
    AND current_user = 'postgres'
    AND NOT pg_is_in_recovery()
    AND current_setting('transaction_read_only') = 'on'
  THEN 'PASS' ELSE 'FAIL' END;
SELECT 'ANALYTICS_TABLES_RLS|' || CASE
  WHEN (
    SELECT count(*) = 3 AND bool_and(relation.relrowsecurity)
    FROM pg_class relation
    JOIN pg_namespace namespace ON namespace.oid = relation.relnamespace
    WHERE namespace.nspname = 'public'
      AND relation.relname IN (
        'blog_analytics_settings',
        'blog_article_view_events',
        'blog_view_rate_limits'
      )
      AND relation.relkind = 'r'
  )
  THEN 'PASS' ELSE 'FAIL' END;
SELECT 'ANALYTICS_RPC_SECURITY|' || CASE
  WHEN (
    SELECT count(*) = 3
    FROM pg_proc procedure
    JOIN pg_namespace namespace ON namespace.oid = procedure.pronamespace
    WHERE namespace.nspname = 'public'
      AND (
        (procedure.proname = 'record_blog_article_view'
          AND oidvectortypes(procedure.proargtypes) = 'text, uuid, text')
        OR (procedure.proname = 'get_blog_view_summary'
          AND oidvectortypes(procedure.proargtypes) = '')
        OR (procedure.proname = 'get_blog_article_view_analytics'
          AND oidvectortypes(procedure.proargtypes) = 'text')
      )
      AND procedure.prosecdef
      AND procedure.proconfig @> ARRAY['search_path=pg_catalog, public']
      AND has_function_privilege('service_role', procedure.oid, 'EXECUTE')
      AND NOT has_function_privilege('anon', procedure.oid, 'EXECUTE')
      AND NOT has_function_privilege('authenticated', procedure.oid, 'EXECUTE')
  )
  THEN 'PASS' ELSE 'FAIL' END;
SELECT 'EMPTY_COUNT_BUG_REPRODUCED|' || CASE
  WHEN NOT EXISTS (
    SELECT 1
    FROM public.blog_article_view_events
    WHERE article_id = 'blog-empty-count-probe-20261201160000'
  )
    AND EXISTS (
      SELECT 1
      FROM public.get_blog_article_view_analytics('blog-empty-count-probe-20261201160000') detail
      WHERE detail.total_views = 1
        AND detail.views_today = 0
        AND detail.views_last_7_days = 0
        AND detail.views_last_30_days = 0
    )
  THEN 'PASS' ELSE 'FAIL' END;
ROLLBACK;
'@

$checks = @(Invoke-BlogAnalyticsProductionPsql -Sql $sql -PsqlPath $PsqlPath)
$expectedNames = @(
  'TARGET',
  'ANALYTICS_TABLES_RLS',
  'ANALYTICS_RPC_SECURITY',
  'EMPTY_COUNT_BUG_REPRODUCED'
)
$markers = @($checks | Where-Object { $_ -match '^[A-Z_]+\|PASS$' })
$failures = @($checks | Where-Object { $_ -match '^[A-Z_]+\|FAIL$' })
if ($markers.Count -ne $expectedNames.Count -or $failures.Count -gt 0 -or
  @($expectedNames | Where-Object { $checks -notcontains "$_|PASS" }).Count -gt 0) {
  throw 'The read-only production preflight did not verify the pinned target, schema, RPC security, and defect.'
}

Write-Output "Project ref: $ProjectRef"
Write-Output "Migration:   $($script:BlogAnalyticsEmptyCountMigrationFileName)"
Write-Output 'EMPTY-COUNT PRE-FLIGHT PASS - pinned Production target, existing analytics schema, and empty-event defect verified.'
