BEGIN;

ALTER TABLE public.house_of_strangers_pass_inventory
  ADD COLUMN IF NOT EXISTS unlimited_inventory boolean NOT NULL DEFAULT false;

ALTER TABLE public.house_of_strangers_pass_inventory
  DROP CONSTRAINT IF EXISTS house_of_strangers_pass_inventory_unlimited_capacity_check;
ALTER TABLE public.house_of_strangers_pass_inventory
  ADD CONSTRAINT house_of_strangers_pass_inventory_unlimited_capacity_check
  CHECK (NOT unlimited_inventory OR capacity IS NULL);

DO $$
BEGIN
  IF (SELECT count(*) FROM public.house_of_strangers_pass_inventory) <> 4 OR EXISTS (
    SELECT 1
    FROM (VALUES
      ('early', 49900),
      ('regular', 69900),
      ('duo', 119900),
      ('squad', 199900)
    ) AS expected(pass_id, price_paise)
    LEFT JOIN public.house_of_strangers_pass_inventory AS inventory
      ON inventory.pass_id = expected.pass_id
    WHERE inventory.pass_id IS NULL OR inventory.price_paise <> expected.price_paise
  ) THEN
    RAISE EXCEPTION 'House of Strangers pass inventory does not match the approved four-pass catalogue.';
  END IF;
END;
$$;

UPDATE public.house_of_strangers_pass_inventory
SET capacity = NULL,
    unlimited_inventory = true,
    sales_open = true,
    updated_at = now()
WHERE pass_id IN ('early', 'regular', 'duo', 'squad')
  AND (
    capacity IS NOT NULL OR
    unlimited_inventory IS DISTINCT FROM true OR
    sales_open IS DISTINCT FROM true
  );

DROP FUNCTION IF EXISTS public.read_house_of_strangers_pass_availability();
CREATE FUNCTION public.read_house_of_strangers_pass_availability()
RETURNS TABLE (
  pass_id text,
  price_paise integer,
  capacity integer,
  unlimited_inventory boolean,
  reserved_passes bigint,
  remaining_passes integer,
  sales_open boolean,
  paid_booking_count bigint,
  paid_guest_count bigint,
  paid_revenue_paise bigint
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    inventory.pass_id,
    inventory.price_paise,
    inventory.capacity,
    inventory.unlimited_inventory,
    COALESCE(SUM(bookings.quantity) FILTER (
      WHERE bookings.booking_status IN ('reserved', 'paid')
    ), 0)::bigint AS reserved_passes,
    CASE
      WHEN inventory.unlimited_inventory OR inventory.capacity IS NULL THEN NULL
      ELSE GREATEST(
        inventory.capacity::bigint - COALESCE(SUM(bookings.quantity) FILTER (
          WHERE bookings.booking_status IN ('reserved', 'paid')
        ), 0),
        0
      )::integer
    END AS remaining_passes,
    inventory.sales_open,
    COUNT(bookings.id) FILTER (WHERE bookings.booking_status = 'paid')::bigint AS paid_booking_count,
    COALESCE(SUM(
      bookings.quantity::bigint *
        CASE inventory.pass_id WHEN 'duo' THEN 2 WHEN 'squad' THEN 4 ELSE 1 END
    ) FILTER (WHERE bookings.booking_status = 'paid'), 0)::bigint AS paid_guest_count,
    COALESCE(SUM(bookings.amount_paise) FILTER (
      WHERE bookings.booking_status = 'paid'
    ), 0)::bigint AS paid_revenue_paise
  FROM public.house_of_strangers_pass_inventory AS inventory
  LEFT JOIN public.house_of_strangers_bookings AS bookings
    ON bookings.pass_id = inventory.pass_id
  GROUP BY
    inventory.pass_id,
    inventory.price_paise,
    inventory.capacity,
    inventory.unlimited_inventory,
    inventory.sales_open
  ORDER BY CASE inventory.pass_id
    WHEN 'early' THEN 1
    WHEN 'regular' THEN 2
    WHEN 'duo' THEN 3
    ELSE 4
  END
$$;

CREATE OR REPLACE FUNCTION public.reserve_house_of_strangers_pass_booking(
  p_service_order_id uuid,
  p_pass_id text,
  p_quantity integer,
  p_age_confirmed boolean,
  p_duo_confirmed boolean,
  p_duo_women_count integer,
  p_duo_men_count integer,
  p_provider_mode text,
  p_amount_paise bigint
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  inventory_row public.house_of_strangers_pass_inventory%ROWTYPE;
  order_row public.service_orders%ROWTYPE;
  booking_row public.house_of_strangers_bookings%ROWTYPE;
  reserved_count bigint;
  expected_code text;
BEGIN
  IF p_service_order_id IS NULL OR p_pass_id NOT IN ('early', 'regular', 'duo', 'squad') OR
     p_quantity IS NULL OR p_quantity NOT BETWEEN 1 AND 99 OR
     p_age_confirmed IS DISTINCT FROM true OR p_duo_confirmed IS NULL OR
     p_duo_women_count IS NULL OR p_duo_men_count IS NULL OR
     p_provider_mode IS NULL OR p_provider_mode NOT IN ('test', 'live') OR p_amount_paise IS NULL THEN
    RETURN false;
  END IF;

  IF (p_pass_id = 'duo' AND (
       p_duo_confirmed IS DISTINCT FROM true OR
       p_duo_women_count <> p_quantity OR p_duo_men_count <> p_quantity
     )) OR
     (p_pass_id <> 'duo' AND (
       p_duo_confirmed OR p_duo_women_count <> 0 OR p_duo_men_count <> 0
     )) THEN
    RETURN false;
  END IF;

  SELECT * INTO inventory_row
  FROM public.house_of_strangers_pass_inventory
  WHERE pass_id = p_pass_id
  FOR UPDATE;

  IF NOT FOUND OR NOT inventory_row.sales_open OR
     (NOT inventory_row.unlimited_inventory AND inventory_row.capacity IS NULL) THEN
    RETURN false;
  END IF;

  SELECT * INTO order_row
  FROM public.service_orders
  WHERE id = p_service_order_id
  FOR UPDATE;

  expected_code := CASE p_pass_id
    WHEN 'early' THEN 'HOS-EARLY'
    WHEN 'regular' THEN 'HOS-REGULAR'
    WHEN 'duo' THEN 'HOS-DUO'
    ELSE 'HOS-SQUAD'
  END;

  IF NOT FOUND OR order_row.provider <> 'cashfree' OR order_row.provider_mode <> p_provider_mode OR
     order_row.currency <> 'INR' OR order_row.payment_status <> 'pending' OR
     order_row.total_amount_paise <> p_amount_paise OR
     p_amount_paise <> inventory_row.price_paise::bigint * p_quantity OR
     jsonb_array_length(order_row.line_items) <> 1 OR
     order_row.line_items->0->>'packageCode' <> expected_code OR
     order_row.line_items->0->>'quantity' <> p_quantity::text OR
     (CASE
       WHEN jsonb_typeof(order_row.line_items->0->'unitPriceInr') = 'number'
       THEN (order_row.line_items->0->>'unitPriceInr')::numeric
       ELSE NULL
     END) IS DISTINCT FROM inventory_row.price_paise::numeric / 100 OR
     (CASE
       WHEN jsonb_typeof(order_row.line_items->0->'lineSubtotalInr') = 'number'
       THEN (order_row.line_items->0->>'lineSubtotalInr')::numeric
       ELSE NULL
     END) IS DISTINCT FROM p_amount_paise::numeric / 100 THEN
    RETURN false;
  END IF;

  SELECT * INTO booking_row
  FROM public.house_of_strangers_bookings
  WHERE service_order_id = p_service_order_id
  FOR UPDATE;

  IF FOUND THEN
    RETURN booking_row.pass_id = p_pass_id AND
      booking_row.quantity = p_quantity AND
      booking_row.amount_paise = p_amount_paise AND
      booking_row.age_confirmed = p_age_confirmed AND
      booking_row.duo_confirmed = p_duo_confirmed AND
      booking_row.duo_women_count = p_duo_women_count AND
      booking_row.duo_men_count = p_duo_men_count AND
      booking_row.booking_status IN ('reserved', 'paid');
  END IF;

  SELECT COALESCE(SUM(quantity), 0)::bigint INTO reserved_count
  FROM public.house_of_strangers_bookings
  WHERE pass_id = p_pass_id AND booking_status IN ('reserved', 'paid');

  IF NOT inventory_row.unlimited_inventory AND
     inventory_row.capacity::bigint - reserved_count < p_quantity THEN
    RETURN false;
  END IF;

  INSERT INTO public.house_of_strangers_bookings (
    service_order_id,
    pass_id,
    quantity,
    amount_paise,
    age_confirmed,
    duo_confirmed,
    duo_women_count,
    duo_men_count
  ) VALUES (
    p_service_order_id,
    p_pass_id,
    p_quantity,
    p_amount_paise,
    p_age_confirmed,
    p_duo_confirmed,
    p_duo_women_count,
    p_duo_men_count
  );

  RETURN true;
END;
$$;

DROP FUNCTION IF EXISTS public.update_house_of_strangers_pass_inventory(text, integer, boolean);
DROP FUNCTION IF EXISTS public.update_house_of_strangers_pass_inventory(text, integer, boolean, boolean);
CREATE FUNCTION public.update_house_of_strangers_pass_inventory(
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
  SET capacity = p_capacity,
      unlimited_inventory = p_unlimited_inventory,
      sales_open = p_sales_open,
      updated_at = now()
  WHERE pass_id = p_pass_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.read_house_of_strangers_pass_availability()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.read_house_of_strangers_pass_availability() TO service_role;

REVOKE ALL ON FUNCTION public.reserve_house_of_strangers_pass_booking(
  uuid, text, integer, boolean, boolean, integer, integer, text, bigint
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_house_of_strangers_pass_booking(
  uuid, text, integer, boolean, boolean, integer, integer, text, bigint
) TO service_role;

REVOKE ALL ON FUNCTION public.update_house_of_strangers_pass_inventory(
  text, integer, boolean, boolean
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_house_of_strangers_pass_inventory(
  text, integer, boolean, boolean
) TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
