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
SELECT 'ANALYTICS_TABLES_RLS|' || CASE
  WHEN (
    SELECT count(*) = 3
    FROM pg_class relation
    JOIN pg_namespace namespace ON namespace.oid = relation.relnamespace
    WHERE namespace.nspname = 'public'
      AND relation.relname IN (
        'blog_analytics_settings',
        'blog_article_view_events',
        'blog_view_rate_limits'
      )
      AND relation.relkind = 'r'
      AND relation.relrowsecurity
  )
  THEN 'PASS' ELSE 'FAIL' END;
SELECT 'ANALYTICS_DIRECT_ACCESS_REVOKED|' || CASE
  WHEN NOT EXISTS (
    SELECT 1
    FROM pg_class relation
    JOIN pg_namespace namespace ON namespace.oid = relation.relnamespace
    CROSS JOIN LATERAL aclexplode(
      COALESCE(relation.relacl, acldefault('r', relation.relowner))
    ) privilege
    WHERE namespace.nspname = 'public'
      AND relation.relname IN (
        'blog_analytics_settings',
        'blog_article_view_events',
        'blog_view_rate_limits'
      )
      AND privilege.grantee IN (
        0,
        (SELECT oid FROM pg_roles WHERE rolname = 'anon'),
        (SELECT oid FROM pg_roles WHERE rolname = 'authenticated'),
        (SELECT oid FROM pg_roles WHERE rolname = 'service_role')
      )
  )
  THEN 'PASS' ELSE 'FAIL' END;
SELECT 'ANALYTICS_INDEXES|' || CASE
  WHEN (
    SELECT count(*) = 2
    FROM pg_class index_relation
    JOIN pg_namespace namespace ON namespace.oid = index_relation.relnamespace
    JOIN pg_index index_definition ON index_definition.indexrelid = index_relation.oid
    WHERE namespace.nspname = 'public'
      AND index_relation.relname IN (
        'blog_article_view_events_article_time',
        'blog_view_rate_limits_bucket'
      )
      AND index_definition.indisvalid
      AND index_definition.indisready
  )
  THEN 'PASS' ELSE 'FAIL' END;
SELECT 'ANALYTICS_FUNCTION_SECURITY|' || CASE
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
  )
  THEN 'PASS' ELSE 'FAIL' END;
SELECT 'ANALYTICS_RPC_GRANTS|' || CASE
  WHEN (
    SELECT count(*) = 3
    FROM pg_proc procedure
    JOIN pg_namespace namespace ON namespace.oid = procedure.pronamespace
    WHERE namespace.nspname = 'public'
      AND procedure.proname IN (
        'record_blog_article_view',
        'get_blog_view_summary',
        'get_blog_article_view_analytics'
      )
      AND has_function_privilege('service_role', procedure.oid, 'EXECUTE')
      AND NOT has_function_privilege('anon', procedure.oid, 'EXECUTE')
      AND NOT has_function_privilege('authenticated', procedure.oid, 'EXECUTE')
      AND NOT EXISTS (
        SELECT 1
        FROM aclexplode(
          COALESCE(procedure.proacl, acldefault('f', procedure.proowner))
        ) privilege
        WHERE privilege.grantee = 0
          AND privilege.privilege_type = 'EXECUTE'
      )
  )
  THEN 'PASS' ELSE 'FAIL' END;
SELECT 'TRACKING_START|' || CASE
  WHEN (SELECT count(*) = 1 AND count(tracking_started_at) = 1
    FROM public.blog_analytics_settings WHERE singleton)
  THEN 'PASS' ELSE 'FAIL' END;
SELECT 'NO_RAW_VISITOR_DATA|' || CASE
  WHEN NOT EXISTS (
    SELECT 1
    FROM pg_attribute attribute
    WHERE attribute.attrelid IN (
      'public.blog_article_view_events'::regclass,
      'public.blog_view_rate_limits'::regclass
    )
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped
      AND attribute.attname ~* '(^ip$|visitor|user_agent|email|cookie)'
  )
  THEN 'PASS' ELSE 'FAIL' END;
SELECT 'RPC_RESPONSE_SHAPES|' || CASE
  WHEN (
    SELECT jsonb_typeof(summary -> 'trackingStartedAt') = 'string'
      AND jsonb_typeof(summary -> 'articles') = 'array'
    FROM public.get_blog_view_summary() summary
  )
    AND (
      SELECT count(*) = 1
        AND bool_and(jsonb_typeof(detail.daily_views) = 'array')
        AND bool_and(jsonb_array_length(detail.daily_views) = 30)
        AND bool_and(detail.total_views = 0)
        AND bool_and(detail.views_today = 0)
        AND bool_and(detail.views_last_7_days = 0)
        AND bool_and(detail.views_last_30_days = 0)
      FROM public.get_blog_article_view_analytics('blog-empty-count-probe-20261201160000') detail
    )
  THEN 'PASS' ELSE 'FAIL' END;
ROLLBACK;
'@

$checks = @(Invoke-BlogAnalyticsProductionPsql -Sql $sql -PsqlPath $PsqlPath)
$expectedNames = @(
  'TARGET',
  'ANALYTICS_TABLES_RLS',
  'ANALYTICS_DIRECT_ACCESS_REVOKED',
  'ANALYTICS_INDEXES',
  'ANALYTICS_FUNCTION_SECURITY',
  'ANALYTICS_RPC_GRANTS',
  'TRACKING_START',
  'NO_RAW_VISITOR_DATA',
  'RPC_RESPONSE_SHAPES'
)
$markers = @($checks | Where-Object { $_ -match '^[A-Z_]+\|PASS$' })
$failures = @($checks | Where-Object { $_ -match '^[A-Z_]+\|FAIL$' })
if ($markers.Count -ne $expectedNames.Count -or $failures.Count -gt 0 -or
  @($expectedNames | Where-Object { $checks -notcontains "$_|PASS" }).Count -gt 0) {
  throw 'Post-migration verification did not pass every schema, grant, privacy, and RPC-shape check.'
}

Write-Output "Project ref: $ProjectRef"
Write-Output "Migration:   $($script:BlogAnalyticsMigrationFileName)"
Write-Output 'POST-VERIFICATION PASS - analytics schema is secure, RPCs are callable by service_role, and no CMS/blog data was changed.'
Write-Output 'Migration history is not modified by this workflow.'
