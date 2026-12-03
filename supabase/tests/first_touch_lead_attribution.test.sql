BEGIN;

DO $test$
DECLARE
  valid_columns integer;
BEGIN
  IF current_database() !~ '^partner_restore_verified_[0-9a-f]{32}$'
    OR inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'This regression test requires a verified isolated Unix-socket restore.';
  END IF;

  SELECT count(*) INTO valid_columns
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'leads'
    AND column_name IN ('first_landing_page', 'referrer_domain')
    AND data_type = 'text'
    AND is_nullable = 'YES'
    AND column_default IS NULL;

  IF valid_columns <> 2 THEN
    RAISE EXCEPTION 'First-touch attribution columns must be nullable TEXT with no defaults.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.leads
    WHERE first_landing_page IS NOT NULL OR referrer_domain IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Existing lead records must not be backfilled by the schema migration.';
  END IF;
END;
$test$;

ROLLBACK;
