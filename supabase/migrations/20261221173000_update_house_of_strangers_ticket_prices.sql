BEGIN;

UPDATE public.house_of_strangers_pass_inventory
SET price_paise = CASE pass_id
      WHEN 'regular' THEN 99900
      WHEN 'duo' THEN 169900
      WHEN 'squad' THEN 249900
      ELSE price_paise
    END,
    capacity = CASE WHEN pass_id = 'early' THEN NULL ELSE capacity END,
    unlimited_inventory = CASE WHEN pass_id = 'early' THEN false ELSE unlimited_inventory END,
    sales_open = CASE WHEN pass_id = 'early' THEN false ELSE sales_open END,
    updated_at = now()
WHERE pass_id IN ('early', 'regular', 'duo', 'squad');

CREATE OR REPLACE FUNCTION public.update_house_of_strangers_pass_inventory(
  p_pass_id text,
  p_capacity integer,
  p_unlimited_inventory boolean,
  p_sales_open boolean
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  inventory_row public.house_of_strangers_pass_inventory%ROWTYPE;
  reserved_count bigint;
BEGIN
  IF p_pass_id NOT IN ('early', 'regular', 'duo', 'squad') OR
     p_sales_open IS NULL OR p_unlimited_inventory IS NULL OR
     (p_capacity IS NOT NULL AND p_capacity < 0) OR
     (p_unlimited_inventory AND p_capacity IS NOT NULL) OR
     (p_sales_open AND NOT p_unlimited_inventory AND p_capacity IS NULL) THEN
    RETURN false;
  END IF;

  IF p_pass_id = 'early' AND p_sales_open THEN
    RETURN false;
  END IF;

  SELECT * INTO inventory_row
  FROM public.house_of_strangers_pass_inventory
  WHERE pass_id = p_pass_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  SELECT COALESCE(SUM(quantity), 0)::bigint INTO reserved_count
  FROM public.house_of_strangers_bookings
  WHERE pass_id = p_pass_id AND booking_status IN ('reserved', 'paid');

  IF NOT p_unlimited_inventory AND p_capacity IS NOT NULL AND p_capacity < reserved_count THEN
    RETURN false;
  END IF;

  UPDATE public.house_of_strangers_pass_inventory
  SET capacity = CASE WHEN p_pass_id = 'early' THEN NULL ELSE p_capacity END,
      unlimited_inventory = CASE WHEN p_pass_id = 'early' THEN false ELSE p_unlimited_inventory END,
      sales_open = CASE WHEN p_pass_id = 'early' THEN false ELSE p_sales_open END,
      updated_at = now()
  WHERE pass_id = p_pass_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.update_house_of_strangers_pass_inventory(
  text, integer, boolean, boolean
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_house_of_strangers_pass_inventory(
  text, integer, boolean, boolean
) TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
