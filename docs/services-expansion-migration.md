# Services expansion migration and rollback plan

The migration `20261218153000_expand_website_service_portfolio.sql` has been applied to Production through the custom PowerShell migration runner. Independent post-migration verification passed: all 59 service rows and seven categories are present, the eight existing published services are unchanged, and the 51 new services remain unpublished drafts. No migration-ledger rows were created.

## Local visual review

Run the development server with `NODE_ENV=development`, `NG_LOCAL_SERVICES_PREVIEW=1`, and a separate local `PERSISTENT_DATA_DIR`, then open `/services?servicePreview=1`. The preview API is enabled only in that mode, only for loopback requests, and the development server binds to `127.0.0.1`. It reads the 51 proposed records from this migration and combines them with the eight existing static website services; proposed entries retain `draft` status. It does not read or write Supabase and is not included in production API behavior.

The 14-digit filename prefix is a logical ordering identifier, not the migration's execution timestamp. Repository history shows `20261214120000_add_first_touch_lead_attribution.sql` was committed on December 3, 2026, and the read-only Production preflight confirms its nullable `TEXT` columns already exist. Its established custom PowerShell runner does not compare the identifier with the host clock. The Services runner validates the identifier's calendar-shaped format, uniqueness, ordering after the repository migrations, and position after the `website_services` foundation migration. It separately verifies the required live Production schema before applying the pending migration.

Production has no standard migration ledger or candidate history relation. The custom runner does not invent an execution timestamp or write migration-history records; its read-only preflight and pre-apply snapshots validate the actual schema, existing eight published services, RLS/grants, and absence of the proposed 51 slugs. The identifier `20261218153000` is retained because it is unique and sorts after the existing repository identifiers; the prefix is not asserted to be a UTC execution time.

## Encrypted Production backup

Create the release backup outside the repository with the existing PostgreSQL tooling and ACL-restricted `production.pgpass` file:

```powershell
$pgpass = Join-Path $env:APPDATA 'NearGrowAds\pgpass\production.pgpass'
pwsh -NoProfile -File .\scripts\backup-production-partner-workspace.ps1 `
  -ProjectRef axbjzmdokfoftzfgwiql -EncryptArchive -PasswordFilePath $pgpass
```

The archive uses AES-256-GCM with a random per-archive key protected by Windows DPAPI for the current Windows user. No encryption password is prompted for or stored; decryption requires that same user profile. The backup script performs the generic PostgreSQL 18 archive checks first. If the isolated restore fails because that image lacks `supabase_vault`, the encrypted archive and failure evidence are retained for the compatible Supabase PostgreSQL 17 restore:

```powershell
$evidence = '<backup-evidence.json path printed by the backup script>'
pwsh -NoProfile -File .\scripts\verify-production-partner-supabase-recovery.ps1 `
  -EvidencePath $evidence
pwsh -NoProfile -File .\scripts\verify-production-partner-backup-evidence.ps1 `
  -EvidencePath $evidence
```

The PostgreSQL 17 restore is network-disabled, streams authenticated plaintext directly to `pg_restore`, and keeps its temporary database in a 2 GiB tmpfs. The independent evidence verifier checks freshness, ciphertext and plaintext hashes, archive contents, restore metadata, and restrictive ACLs. This database archive does not include Storage object payloads, cluster-global roles/tablespaces, or Supabase project settings and secrets. Keep the original encrypted archive and evidence; do not remove historical backups without separate approval.

## Migration contents

- Adds `website_service_categories` with the seven fixed service categories and service-role-only access.
- Adds a service-role-only database function for atomic category reordering.
- Adds category, search, business-type, and approved display-order metadata to the existing eight service records without changing their status or visible service copy.
- Inserts 51 proposed service records as `draft`, with no published snapshot.
- Persists the approved preview ordering in `website_services.display_order`, including the existing services, priority services, category sequence, and per-category Mega Menu sequence.
- Does not alter Catalogue records, lead tables, authentication, security monitoring, or production infrastructure.

## Production migration status

The owner-approved migration was applied once through the established custom PowerShell workflow after the encrypted backup restore drill and live-schema preflight passed. Do not rerun it. Post-migration verification passed:

1. `website_service_categories` contains exactly seven active categories with display orders `0` through `6`.
2. The eight pre-existing service rows retain their prior `status` and published content.
3. The 51 portfolio entries have `status = 'draft'` and `published_content IS NULL`.
4. The 59 service rows have unique display orders matching the approved preview; the 51 new rows remain drafts until delivery capability and commercial content are individually verified.
5. No draft service appears in the tested public API or sitemap; public endpoints expose only published services.
6. Only the intended admin permissions can read or change service drafts and category settings.

## Rollback

If the application release needs to be reverted, deploy the prior application version. The migration is additive; leaving the new table, function, category rows, metadata, and still-draft service rows in place does not publish services or alter existing service status. Do not automatically delete rows or drop the new database objects: an owner may have edited a draft or changed publication state after migration. Any database cleanup must be separately approved, preceded by a verified backup, and limited to records confirmed to be unchanged and still unpublished.
