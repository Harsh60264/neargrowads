[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$ProjectRef,
[string]$ConfirmedProjectRef,
[string]$HistoryFallbackApproval,
[string]$ConfirmedMigration,
[switch]$Apply,
[switch]$PreflightOnly,
[switch]$GuardOnly,
  [string]$BackupEvidencePath,
  [string]$PasswordFilePath = (Join-Path $env:APPDATA 'NearGrowAds\pgpass\production.pgpass'),
  [string]$PsqlPath = 'C:\Program Files\PostgreSQL\18\bin\psql.exe',
  [string]$PgRestorePath = 'C:\Program Files\PostgreSQL\18\bin\pg_restore.exe'
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$expectedProjectRef = 'axbjzmdokfoftzfgwiql'
$databaseHost = 'aws-0-ap-northeast-2.pooler.supabase.com'
$migrationVersion = '20261211120000'
$migrationFile = '20261211120000_manual_offline_partner_handovers.sql'
$migrationHash = '337AF5E41D5CF6C741FC80C972B34422B9CAB3591590224FB6A42B07A3F16F6D'
$historyApprovalText = "APPROVE SCHEMA-ONLY HISTORY FALLBACK FOR $migrationVersion ON PRODUCTION $expectedProjectRef; LEAVE MIGRATION HISTORY UNCHANGED"
$applyConfirmationText = "APPLY MIGRATION $migrationVersion SHA256=$migrationHash TO PRODUCTION $expectedProjectRef"
$repoRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$migrationPath = Join-Path $repoRoot "supabase\migrations\$migrationFile"
$backupVerifier = Join-Path $PSScriptRoot 'verify-production-partner-backup-evidence.ps1'
$environmentHelper = Join-Path $PSScriptRoot 'psqlEnvironment.ps1'

if ($ProjectRef -cne $expectedProjectRef) { throw 'Production target does not match the pinned project.' }
$selectedModes = @(@($Apply, $PreflightOnly, $GuardOnly) | Where-Object { $_.IsPresent })
if ($selectedModes.Count -ne 1) {
  throw 'Choose exactly one of -Apply, -PreflightOnly, or -GuardOnly.'
}
if ($Apply -and $ConfirmedProjectRef -cne $expectedProjectRef) {
  throw 'Production target confirmation does not match the pinned project.'
}
if ($Apply -and $HistoryFallbackApproval -cne $historyApprovalText) {
  throw "Production migration is blocked. Exact schema-only history fallback approval required: $historyApprovalText"
}
if ($Apply -and $ConfirmedMigration -cne $applyConfirmationText) {
  throw "Production migration is blocked. Exact migration confirmation required: $applyConfirmationText"
}
foreach ($tool in @(@{ Path = $PsqlPath; Name = 'psql' }, @{ Path = $PgRestorePath; Name = 'pg_restore' })) {
  if (-not (Test-Path -LiteralPath $tool.Path -PathType Leaf)) {
    throw "Required PostgreSQL 18 tool was not found: $($tool.Path)"
  }
  $toolVersion = (& $tool.Path --version 2>&1 | Out-String).Trim()
  if ($LASTEXITCODE -ne 0 -or $toolVersion -notmatch (
      '^' + [regex]::Escape($tool.Name) + ' \(PostgreSQL\) 18(?:\.|\s|$)'
    )) {
    throw "PostgreSQL 18 is required for $($tool.Path)."
  }
}
foreach ($path in @($migrationPath, $backupVerifier, $environmentHelper)) {
  if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
    throw "Required migration safety file is missing: $path"
  }
}
if ((Get-FileHash -LiteralPath $migrationPath -Algorithm SHA256).Hash -cne $migrationHash) {
  throw 'Pinned migration SHA-256 mismatch; no Production connection was opened.'
}
$migrationSql = Get-Content -LiteralPath $migrationPath -Raw
$transactionProbe = [regex]::Replace($migrationSql, '(?s)\$\$.*?\$\$', ' ')
if ($transactionProbe -match '(?im)^\s*(?:BEGIN|COMMIT|ROLLBACK)\s*;' -or
  $transactionProbe -match '(?im)^\s*(?:INSERT|UPDATE|DELETE)\s+.*supabase_migrations' -or
  $transactionProbe -match '(?i)\b(?:DROP\s+TABLE|TRUNCATE|CREATE\s+(?:UNIQUE\s+)?INDEX\s+CONCURRENTLY|ALTER\s+SYSTEM)\b') {
  throw 'Pinned migration contains a prohibited transaction, history, or irreversible operation.'
}
$migrationVersions = @(Get-ChildItem -LiteralPath (Join-Path $repoRoot 'supabase\migrations') -Filter '*.sql' |
  ForEach-Object { if ($_.BaseName -match '^(\d{14})_') { $Matches[1] } } |
  Sort-Object -Descending)
if ($migrationVersions.Count -eq 0 -or $migrationVersions[0] -cne $migrationVersion) {
  throw 'The pinned migration is not the newest repository migration; review migration ordering before applying.'
}

. $environmentHelper

if ([string]::IsNullOrWhiteSpace($BackupEvidencePath)) {
  $backupRoot = Join-Path $env:LOCALAPPDATA 'NearGrowAds\ProductionBackups'
  if (-not (Test-Path -LiteralPath $backupRoot -PathType Container)) {
    throw 'The verified Production backup directory is missing.'
  }
  $BackupEvidencePath = Get-ChildItem -LiteralPath $backupRoot -Directory -Filter 'partner-workspace-*' |
    Sort-Object -Property LastWriteTimeUtc -Descending |
    ForEach-Object { Join-Path $_.FullName 'backup-evidence.json' } |
    Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } |
    Select-Object -First 1
}
if ([string]::IsNullOrWhiteSpace($BackupEvidencePath) -or
  -not (Test-Path -LiteralPath $BackupEvidencePath -PathType Leaf)) {
  throw 'A recent verified Production backup evidence manifest is required.'
}
$backupManifest = Get-Content -LiteralPath $BackupEvidencePath -Raw | ConvertFrom-Json -Depth 30 -DateKind String
if ($backupManifest.projectRef -cne $expectedProjectRef -or
  $backupManifest.sourceHost -cne $databaseHost -or
  $backupManifest.restoreDrill.status -cne 'PASS') {
  throw 'Backup evidence does not attest the pinned Production target and successful restore drill.'
}
$backupOutput = @(& (Get-Command pwsh -ErrorAction Stop).Source -NoProfile -File $backupVerifier `
  -EvidencePath $BackupEvidencePath -PgRestorePath $PgRestorePath 2>&1)
if ($LASTEXITCODE -ne 0 -or
  @($backupOutput | ForEach-Object { [string]$_ }) -notcontains 'BACKUP EVIDENCE PASS') {
  throw 'Independent Production backup and restore evidence verification failed.'
}

$snapshotSql = @'
(
  SELECT jsonb_object_agg(table_name, jsonb_build_object('rows', row_count, 'digest', digest) ORDER BY table_name)
  FROM (
    SELECT 'admin_users'::text AS table_name, count(*)::bigint AS row_count,
      md5(coalesce(string_agg(md5(to_jsonb(t)::text), '' ORDER BY to_jsonb(t)::text), '')) AS digest
    FROM public.admin_users t
    UNION ALL SELECT 'partner_profiles', count(*)::bigint,
      md5(coalesce(string_agg(md5(to_jsonb(t)::text), '' ORDER BY to_jsonb(t)::text), '')) FROM public.partner_profiles t
    UNION ALL SELECT 'partner_campaigns', count(*)::bigint,
      md5(coalesce(string_agg(md5(to_jsonb(t)::text), '' ORDER BY to_jsonb(t)::text), '')) FROM public.partner_campaigns t
    UNION ALL SELECT 'partner_campaign_assignments', count(*)::bigint,
      md5(coalesce(string_agg(md5(to_jsonb(t)::text), '' ORDER BY to_jsonb(t)::text), '')) FROM public.partner_campaign_assignments t
    UNION ALL SELECT 'partner_campaign_sites', count(*)::bigint,
      md5(coalesce(string_agg(md5(to_jsonb(t)::text), '' ORDER BY to_jsonb(t)::text), '')) FROM public.partner_campaign_sites t
    UNION ALL SELECT 'partner_campaign_requests', count(*)::bigint,
      md5(coalesce(string_agg(md5(to_jsonb(t)::text), '' ORDER BY to_jsonb(t)::text), '')) FROM public.partner_campaign_requests t
    UNION ALL SELECT 'partner_damage_reports', count(*)::bigint,
      md5(coalesce(string_agg(md5(to_jsonb(t)::text), '' ORDER BY to_jsonb(t)::text), '')) FROM public.partner_damage_reports t
    UNION ALL SELECT 'partner_proofs', count(*)::bigint,
      md5(coalesce(string_agg(md5(to_jsonb(t)::text), '' ORDER BY to_jsonb(t)::text), '')) FROM public.partner_proofs t
    UNION ALL SELECT 'partner_coin_ledger', count(*)::bigint,
      md5(coalesce(string_agg(md5(to_jsonb(t)::text), '' ORDER BY to_jsonb(t)::text), '')) FROM public.partner_coin_ledger t
    UNION ALL SELECT 'partner_withdrawal_requests', count(*)::bigint,
      md5(coalesce(string_agg(md5(to_jsonb(t)::text), '' ORDER BY to_jsonb(t)::text), '')) FROM public.partner_withdrawal_requests t
    UNION ALL SELECT 'delivery_team_activity', count(*)::bigint,
      md5(coalesce(string_agg(md5(to_jsonb(t)::text), '' ORDER BY to_jsonb(t)::text), '')) FROM public.delivery_team_activity t
    UNION ALL SELECT 'partner_stock_handovers', count(*)::bigint,
      md5(coalesce(string_agg(md5((to_jsonb(t) - 'handover_source' - 'proof_path' - 'admin_confirmed_at' -
        'admin_confirmed_by' - 'admin_confirmation_note' - 'partner_received_quantity' -
        'partner_discrepancy_note' - 'partner_discrepancy_reported_at' - 'partner_discrepancy_reported_by' -
        'reversed_at' - 'reversed_by' - 'reversal_note')::text), ''
        ORDER BY (to_jsonb(t) - 'handover_source' - 'proof_path' - 'admin_confirmed_at' -
          'admin_confirmed_by' - 'admin_confirmation_note' - 'partner_received_quantity' -
          'partner_discrepancy_note' - 'partner_discrepancy_reported_at' - 'partner_discrepancy_reported_by' -
          'reversed_at' - 'reversed_by' - 'reversal_note')::text), '')) FROM public.partner_stock_handovers t
    UNION ALL SELECT 'partner_stock_movements', count(*)::bigint,
      md5(coalesce(string_agg(md5((to_jsonb(t) - 'confirmed_handover_id' - 'handover_correction_id')::text), ''
        ORDER BY (to_jsonb(t) - 'confirmed_handover_id' - 'handover_correction_id')::text), ''))
      FROM public.partner_stock_movements t
  ) snapshots
)
'@

$schemaSql = @'
jsonb_build_object(
  'missingColumns', (
    SELECT coalesce(jsonb_agg(required.table_name || '.' || required.column_name ORDER BY required.table_name, required.column_name), '[]'::jsonb)
    FROM (VALUES
      ('admin_users','id'),('admin_users','status'),('admin_users','is_primary_owner'),
      ('partner_profiles','id'),('partner_profiles','status'),('partner_profiles','full_name'),
      ('partner_stock_handovers','id'),('partner_stock_handovers','allocation_movement_id'),
      ('partner_stock_handovers','partner_profile_id'),('partner_stock_handovers','quantity'),
      ('partner_stock_handovers','handed_over_at'),('partner_stock_handovers','recorded_by'),
      ('partner_stock_handovers','note'),('partner_stock_handovers','idempotency_key'),
      ('partner_stock_handovers','acknowledged_at'),('partner_stock_handovers','acknowledged_by'),
      ('partner_stock_handovers','created_at'),
      ('partner_stock_movements','id'),('partner_stock_movements','inventory_scope'),
      ('partner_stock_movements','movement_type'),('partner_stock_movements','quantity'),
      ('partner_stock_movements','partner_profile_id'),('partner_stock_movements','recipient_partner_profile_id'),
      ('partner_stock_movements','assignment_id'),('partner_stock_movements','proof_id'),
      ('partner_stock_movements','handover_id'),('partner_stock_movements','related_movement_id'),
      ('partner_stock_movements','administrator_id'),('partner_stock_movements','previous_balance'),
      ('partner_stock_movements','resulting_balance'),('partner_stock_movements','idempotency_key'),
      ('partner_stock_movements','created_at'),
      ('delivery_team_activity','activity_type'),('delivery_team_activity','actor_id'),
      ('delivery_team_activity','partner_profile_id'),('delivery_team_activity','partner_name'),
      ('delivery_team_activity','details'),('delivery_team_activity','status')
    ) AS required(table_name, column_name)
    LEFT JOIN information_schema.columns column_info
      ON column_info.table_schema = 'public'
      AND column_info.table_name = required.table_name
      AND column_info.column_name = required.column_name
    WHERE column_info.column_name IS NULL
  ),
  'missingFunctions', (
    SELECT coalesce(jsonb_agg(signature ORDER BY signature), '[]'::jsonb)
    FROM (VALUES
      ('public.assert_delivery_team_admin(uuid,text)'),
      ('public.admin_record_central_stock(uuid,integer,text,uuid,uuid)'),
      ('public.admin_allocate_partner_stock(uuid,uuid,integer,text,uuid)'),
      ('public.delivery_team_reserved_proof_count(uuid)'),
      ('public.delivery_team_available_coins(uuid)'),
      ('public.get_partner_coin_summary(uuid)'),
      ('public.get_partner_inventory_summary(uuid)'),
      ('public.get_delivery_team_partner_detail(uuid,uuid)'),
      ('public.request_partner_restock(uuid,integer,text)'),
      ('public.admin_review_partner_campaign_request(uuid,uuid,text,text,integer)'),
      ('public.admin_handover_partner_restock(uuid,uuid,text)')
    ) AS required(signature)
    WHERE to_regprocedure(signature) IS NULL
  ),
  'missingConstraints', (
    SELECT coalesce(jsonb_agg(required.constraint_name ORDER BY required.constraint_name), '[]'::jsonb)
    FROM (VALUES
      ('partner_stock_movements_movement_type_check'),
      ('partner_stock_movements_scope_check'),
      ('partner_stock_movements_central_direction_check')
    ) AS required(constraint_name)
    LEFT JOIN pg_constraint c
      ON c.conrelid = 'public.partner_stock_movements'::regclass
      AND c.conname = required.constraint_name
    WHERE c.oid IS NULL
  ),
  'newTablesPresent', (
    to_regclass('public.partner_stock_handover_events') IS NOT NULL OR
    to_regclass('public.partner_stock_handover_corrections') IS NOT NULL
  ),
  'newColumnsPresent', EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND (
      (table_name = 'partner_stock_handovers' AND column_name IN (
        'handover_source','proof_path','admin_confirmed_at','admin_confirmed_by',
        'admin_confirmation_note','partner_received_quantity','partner_discrepancy_note',
        'partner_discrepancy_reported_at','partner_discrepancy_reported_by',
        'reversed_at','reversed_by','reversal_note'
      )) OR
      (table_name = 'partner_stock_movements' AND column_name IN (
        'confirmed_handover_id','handover_correction_id'
      ))
    )
  ),
  'historyCandidates', (
    SELECT coalesce(jsonb_agg(n.nspname || '.' || c.relname ORDER BY n.nspname, c.relname), '[]'::jsonb)
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind IN ('r','p')
      AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'auth', 'storage', 'realtime', 'vault', 'extensions')
      AND (c.relname ILIKE '%migrat%' OR c.relname ILIKE '%schema_history%' OR c.relname ILIKE '%version%')
  ),
  'ledgerExists', to_regclass('supabase_migrations.schema_migrations') IS NOT NULL
)
'@

$stateExpression = @"
jsonb_build_object(
  'database', current_database(),
  'role', current_user,
  'serverMajor', current_setting('server_version_num')::integer / 10000,
  'schema', $schemaSql,
  'snapshots', $snapshotSql
)
"@

function Get-PinnedPsqlErrorClassification {
  param([Parameter(Mandatory = $true)][string[]]$Diagnostics)

  $text = ($Diagnostics | ForEach-Object { [string]$_ }) -join "`n"
  $primaryError = [regex]::Match(
    $text,
    '(?im)\bERROR:\s*(?:[0-9A-Z]{5}:\s*)?([^\r\n]+)'
  )
  if (-not $primaryError.Success) {
    return [pscustomobject]@{
      Message = ''
      SqlState = 'unavailable'
      Mismatch = ''
    }
  }

  $errorLine = $primaryError.Value
  $sqlStateMatch = [regex]::Match($errorLine, '(?i)\bERROR:\s*([0-9A-Z]{5}):')
  $mismatch = [regex]::Match(
    $primaryError.Groups[1].Value,
    '(?i)\b(PRESTATE_MISMATCH|PRESERVATION_MISMATCH|POSTSTATE_MISMATCH):([A-Z0-9_]+)\b'
  )
  [pscustomobject]@{
    Message = $primaryError.Groups[1].Value.Trim()
    SqlState = if ($sqlStateMatch.Success) { $sqlStateMatch.Groups[1].Value } else { 'unavailable' }
    Mismatch = if ($mismatch.Success) { $mismatch.Value } else { '' }
  }
}

$postconditionsExpression = @'
jsonb_build_object(
  'eventsRlsEnabled', coalesce((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.partner_stock_handover_events')), false),
  'correctionsRlsEnabled', coalesce((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.partner_stock_handover_corrections')), false),
  'eventsServiceReadOnly', has_table_privilege('service_role', 'public.partner_stock_handover_events', 'SELECT')
    AND NOT has_table_privilege('service_role', 'public.partner_stock_handover_events', 'INSERT')
    AND NOT has_table_privilege('anon', 'public.partner_stock_handover_events', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.partner_stock_handover_events', 'SELECT'),
  'correctionsServiceReadOnly', has_table_privilege('service_role', 'public.partner_stock_handover_corrections', 'SELECT')
    AND NOT has_table_privilege('service_role', 'public.partner_stock_handover_corrections', 'INSERT')
    AND NOT has_table_privilege('anon', 'public.partner_stock_handover_corrections', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.partner_stock_handover_corrections', 'SELECT'),
  'rpcPermissions', has_function_privilege('service_role',
      'public.admin_record_manual_partner_stock_handover(uuid,uuid,integer,timestamptz,text,text,text,uuid,text,uuid)', 'EXECUTE')
    AND NOT has_function_privilege('anon',
      'public.admin_record_manual_partner_stock_handover(uuid,uuid,integer,timestamptz,text,text,text,uuid,text,uuid)', 'EXECUTE')
    AND NOT has_function_privilege('authenticated',
      'public.admin_record_manual_partner_stock_handover(uuid,uuid,integer,timestamptz,text,text,text,uuid,text,uuid)', 'EXECUTE')
    AND has_function_privilege('service_role',
      'public.partner_acknowledge_stock_handover(uuid,uuid)', 'EXECUTE')
    AND has_function_privilege('service_role',
      'public.partner_report_stock_handover_discrepancy(uuid,uuid,integer,text)', 'EXECUTE')
    AND has_function_privilege('service_role',
      'public.admin_correct_partner_stock_handover(uuid,uuid,integer,text,uuid)', 'EXECUTE'),
  'auditIndexes', to_regclass('public.partner_stock_handover_events_recent') IS NOT NULL
    AND to_regclass('public.partner_stock_handover_corrections_recent') IS NOT NULL
    AND to_regclass('public.partner_stock_movements_confirmed_handover_unique') IS NOT NULL
    AND to_regclass('public.partner_stock_movements_handover_correction_scope_unique') IS NOT NULL,
  'auditTriggers', EXISTS (
      SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.partner_stock_handover_events'::regclass
        AND tgname = 'partner_stock_handover_events_immutable' AND NOT tgisinternal
    ) AND EXISTS (
      SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.partner_stock_handover_corrections'::regclass
        AND tgname = 'partner_stock_handover_corrections_immutable' AND NOT tgisinternal
    ) AND EXISTS (
      SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.partner_stock_movements'::regclass
        AND tgname = 'partner_stock_handover_movement_guard' AND NOT tgisinternal
    ),
  'handoverColumns', (
    SELECT count(*) = 12 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'partner_stock_handovers'
      AND column_name IN (
        'handover_source','proof_path','admin_confirmed_at','admin_confirmed_by',
        'admin_confirmation_note','partner_received_quantity','partner_discrepancy_note',
        'partner_discrepancy_reported_at','partner_discrepancy_reported_by',
        'reversed_at','reversed_by','reversal_note'
      )
  ),
  'movementColumns', (
    SELECT count(*) = 2 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'partner_stock_movements'
      AND column_name IN ('confirmed_handover_id','handover_correction_id')
  ),
  'requestFlowPreserved', to_regprocedure('public.request_partner_restock(uuid,integer,text)') IS NOT NULL
    AND to_regprocedure('public.admin_handover_partner_restock(uuid,uuid,text)') IS NOT NULL,
  'historyUnchanged', to_regclass('supabase_migrations.schema_migrations') IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind IN ('r','p')
        AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'auth', 'storage', 'realtime', 'vault', 'extensions')
        AND (c.relname ILIKE '%migrat%' OR c.relname ILIKE '%schema_history%' OR c.relname ILIKE '%version%')
    )
)
'@

function Invoke-PinnedProductionPsql {
  param(
    [Parameter(Mandatory = $true)][string]$Sql,
    [switch]$SingleTransaction
  )

  $sqlPath = Join-Path $env:TEMP ('neargrow-manual-handover-' + [guid]::NewGuid().ToString('N') + '.sql')
  $outputPath = Join-Path $env:TEMP ('neargrow-manual-handover-' + [guid]::NewGuid().ToString('N') + '.txt')
  $savedEnvironment = $null
  try {
    [System.IO.File]::WriteAllText($sqlPath, $Sql, [System.Text.UTF8Encoding]::new($false))
    $savedEnvironment = Enter-StagingPsqlEnvironment -PasswordFilePath $PasswordFilePath
    $arguments = @(
      '--no-psqlrc', '--no-password', '--quiet', '--set', 'ON_ERROR_STOP=1',
      '--set', 'VERBOSITY=verbose', '--set', 'SHOW_CONTEXT=always',
      '--host', $databaseHost, '--port', '5432', '--username', "postgres.$expectedProjectRef",
      '--dbname', 'postgres', '--no-align', '--tuples-only', '--output', $outputPath,
      '--file', $sqlPath
    )
    if ($SingleTransaction) {
      $arguments = @(
        '--no-psqlrc', '--no-password', '--quiet', '--set', 'ON_ERROR_STOP=1',
        '--set', 'VERBOSITY=verbose', '--set', 'SHOW_CONTEXT=always',
        '--host', $databaseHost, '--port', '5432', '--username', "postgres.$expectedProjectRef",
        '--dbname', 'postgres', '--no-align', '--tuples-only', '--output', $outputPath,
        '--single-transaction', '--file', $sqlPath
      )
    }
    $diagnostics = @(& $PsqlPath @arguments 2>&1)
    $exitCode = $LASTEXITCODE
    if ($exitCode -ne 0) {
      $text = ($diagnostics | ForEach-Object { [string]$_ }) -join "`n"
      $errorInfo = Get-PinnedPsqlErrorClassification -Diagnostics $diagnostics
      $databaseMismatch = $errorInfo.Mismatch -eq 'PRESTATE_MISMATCH:database'
      if ($databaseMismatch) {
        $identityOutput = if (Test-Path -LiteralPath $outputPath -PathType Leaf) {
          Get-Content -LiteralPath $outputPath -Raw
        } else {
          ''
        }
        $identityJsonMatch = [regex]::Match($identityOutput, '(?m)^\s*(\{.*\})\s*$')
        $actualDatabase = 'unavailable'
        $actualDatabaseLength = 'unavailable'
        $actualRole = 'unavailable'
        $readOnly = 'unavailable'
        $recovery = 'unavailable'
        if ($identityJsonMatch.Success) {
          $identity = $identityJsonMatch.Groups[1].Value | ConvertFrom-Json -AsHashtable -Depth 5
          $actualDatabase = ConvertTo-Json -InputObject ([string]$identity.database) -Compress
          $actualDatabaseLength = ([string]$identity.database).Length
          $actualRole = [string]$identity.role
          $readOnly = [string]$identity.readOnly
          $recovery = [string]$identity.recovery
        }
        throw "Pinned Production SQL stopped safely: expected_database=`"postgres`", actual_database=$actualDatabase (length=$actualDatabaseLength), role=$actualRole, transaction_read_only=$readOnly, recovery=$recovery."
      }
      if (-not [string]::IsNullOrWhiteSpace($errorInfo.Mismatch)) {
        throw "Pinned Production SQL stopped safely: $($errorInfo.Mismatch)."
      }
      $stateText = $errorInfo.SqlState
      if ($stateText -eq '42601') {
        $message = $errorInfo.Message -replace '[^A-Za-z0-9 _.$:?-]', '?'
        throw "Pinned Production SQL syntax error (SQLSTATE 42601): $message."
      }
      throw "Pinned Production psql operation failed (exit code $exitCode, SQLSTATE $stateText); raw diagnostics and credentials were omitted."
    }
    if (-not (Test-Path -LiteralPath $outputPath -PathType Leaf)) {
      throw 'Pinned Production psql completed without producing its expected verification output.'
    }
    return Get-Content -LiteralPath $outputPath -Raw
  } finally {
    if ($null -ne $savedEnvironment) {
      Exit-StagingPsqlEnvironment -SavedEnvironment $savedEnvironment
    }
    foreach ($path in @($sqlPath, $outputPath)) {
      if (Test-Path -LiteralPath $path -PathType Leaf) {
        Remove-Item -LiteralPath $path -Force
      }
    }
  }
}

$preflightSql = @"
BEGIN TRANSACTION READ ONLY;
SELECT jsonb_build_object(
  'readOnly', current_setting('transaction_read_only') = 'on',
  'inRecovery', pg_is_in_recovery(),
  'state', $stateExpression
)::text;
ROLLBACK;
"@
$preflightOutput = Invoke-PinnedProductionPsql -Sql $preflightSql
$preflightJson = ($preflightOutput -split "`r?`n" | Where-Object { $_.TrimStart().StartsWith('{') } | Select-Object -Last 1)
if ([string]::IsNullOrWhiteSpace($preflightJson)) {
  throw 'Production read-only preflight did not return its structured result.'
}
$preflight = $preflightJson | ConvertFrom-Json -Depth 40
$state = $preflight.state
if ($preflight.readOnly -ne $true -or $preflight.inRecovery -ne $false -or
  $state.database -cne 'postgres' -or $state.role -cne 'postgres' -or $state.serverMajor -ne 17) {
  throw 'Production identity, PostgreSQL version, primary state, or read-only preflight did not match.'
}
if ($state.schema.ledgerExists -ne $false -or @($state.schema.historyCandidates).Count -ne 0) {
  throw 'Production migration history candidates appeared; manual reconciliation is required.'
}
if (@($state.schema.missingColumns).Count -ne 0 -or
  @($state.schema.missingFunctions).Count -ne 0 -or
  @($state.schema.missingConstraints).Count -ne 0 -or
  $state.schema.newTablesPresent -ne $false -or
  $state.schema.newColumnsPresent -ne $false) {
  throw 'Production handover migration preconditions do not match the verified baseline.'
}
Write-Output 'Production target, prerequisite schema, and schema-only history fallback: PASS.'
Write-Output "Pinned project: $expectedProjectRef; PostgreSQL major: $($state.serverMajor)."
Write-Output "Verified backup archive: $($backupManifest.sha256); restore drill: PASS."
Write-Output "Existing handovers: $($state.snapshots.partner_stock_handovers.rows); central stock changes are not part of this migration."
if ($PreflightOnly) {
  Write-Output 'PREFLIGHT ONLY - no Production schema or data write was attempted.'
  return
}

$expectedState = ConvertTo-Json -InputObject $state -Depth 40 -Compress
$escapedExpectedState = $expectedState.Replace("'", "''")
$expectedSnapshots = ConvertTo-Json -InputObject $state.snapshots -Depth 40 -Compress
$escapedExpectedSnapshots = $expectedSnapshots.Replace("'", "''")
$preApplyGuard = @"
DO `$manual_handover_prestate_guard`$
DECLARE expected jsonb := '$escapedExpectedState'::jsonb; actual jsonb;
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'PRESTATE_MISMATCH:database' USING DETAIL = current_database();
  END IF;
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'PRESTATE_MISMATCH:role'; END IF;
  IF current_setting('transaction_read_only') <> 'off' THEN RAISE EXCEPTION 'PRESTATE_MISMATCH:read_only'; END IF;
  IF pg_is_in_recovery() THEN RAISE EXCEPTION 'PRESTATE_MISMATCH:recovery'; END IF;
  actual := $stateExpression;
  IF actual IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'PRESTATE_MISMATCH:schema_or_data';
  END IF;
END;
`$manual_handover_prestate_guard`$;
"@
if ($GuardOnly) {
  Write-Output 'Running the complete production prestate guard only; no migration SQL will be executed.'
  $identityProbeSql = @'
SELECT jsonb_build_object(
  'database', current_database(),
  'role', current_user,
  'readOnly', current_setting('transaction_read_only'),
  'recovery', pg_is_in_recovery()
)::text;
'@
  $invalidTargetTestSql = @'
DO $manual_handover_invalid_target_test$
DECLARE
  actual_database text := current_database();
  expected_database text := 'manual_handover_intentionally_invalid_target';
BEGIN
  BEGIN
    IF actual_database <> expected_database THEN
      RAISE EXCEPTION 'PRESTATE_MISMATCH:database';
    END IF;
    RAISE EXCEPTION 'INVALID_TARGET_ACCEPTED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'PRESTATE_MISMATCH:database' THEN RAISE; END IF;
  END;
END;
$manual_handover_invalid_target_test$;
'@
  $guardSql = $identityProbeSql + "`n" + $preApplyGuard + "`n" + $invalidTargetTestSql
  $null = Invoke-PinnedProductionPsql -Sql $guardSql -SingleTransaction
  Write-Output 'Production target guard valid-target and invalid-target cases: PASS.'
  Write-Output 'Serialized prestate guard: PASS; no schema or data write was attempted.'
  return
}
$postApplyGuard = @"
DO `$manual_handover_poststate_guard`$
DECLARE
  expected_snapshots jsonb := '$escapedExpectedSnapshots'::jsonb;
  actual_snapshots jsonb;
  conditions jsonb := $postconditionsExpression;
BEGIN
  actual_snapshots := $snapshotSql;
  IF conditions IS DISTINCT FROM jsonb_build_object(
    'eventsRlsEnabled', true, 'correctionsRlsEnabled', true,
    'eventsServiceReadOnly', true, 'correctionsServiceReadOnly', true,
    'rpcPermissions', true, 'auditIndexes', true, 'auditTriggers', true,
    'handoverColumns', true, 'movementColumns', true,
    'requestFlowPreserved', true, 'historyUnchanged', true
  ) THEN
    RAISE EXCEPTION 'POSTSTATE_MISMATCH:feature_security';
  END IF;
  IF actual_snapshots IS DISTINCT FROM expected_snapshots THEN
    RAISE EXCEPTION 'PRESERVATION_MISMATCH:application_data';
  END IF;
END;
`$manual_handover_poststate_guard`$;
"@
$applySql = $preApplyGuard + "`n" + $migrationSql + "`n" + $postApplyGuard
Write-Output "Applying migration $migrationVersion in one transaction; migration history will remain unchanged."
$null = Invoke-PinnedProductionPsql -Sql $applySql -SingleTransaction
Write-Output 'Transactional migration completed.'

$postVerificationSql = @"
BEGIN TRANSACTION READ ONLY;
SELECT jsonb_build_object(
  'targetValid', current_database() = 'postgres' AND current_user = 'postgres'
    AND current_setting('transaction_read_only') = 'on' AND NOT pg_is_in_recovery()
    AND current_setting('server_version_num')::integer / 10000 = 17,
  'conditions', $postconditionsExpression,
  'snapshots', $snapshotSql
)::text;
ROLLBACK;
"@
$postOutput = Invoke-PinnedProductionPsql -Sql $postVerificationSql
$postJson = ($postOutput -split "`r?`n" | Where-Object { $_.TrimStart().StartsWith('{') } | Select-Object -Last 1)
if ([string]::IsNullOrWhiteSpace($postJson)) {
  throw 'Independent Production post-migration verification did not return its structured result.'
}
$post = $postJson | ConvertFrom-Json -Depth 40
if ($post.targetValid -ne $true -or
  (ConvertTo-Json -InputObject $post.snapshots -Depth 40 -Compress) -cne $expectedSnapshots -or
  @($post.conditions.PSObject.Properties | Where-Object { $_.Value -ne $true }).Count -ne 0) {
  throw 'Independent Production post-migration verification failed; do not deploy the application.'
}
Write-Output 'Production migration and independent post-verification: PASS.'
Write-Output 'Application data fingerprints unchanged; admin and partner RPC permissions verified.'
Write-Output 'Migration history remains unchanged. Vercel deployment was not started by this script.'
