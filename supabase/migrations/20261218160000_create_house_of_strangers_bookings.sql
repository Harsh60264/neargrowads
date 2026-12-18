BEGIN;

CREATE TABLE IF NOT EXISTS public.house_of_strangers_pass_inventory (
  pass_id text PRIMARY KEY CHECK (pass_id IN ('early', 'regular', 'duo', 'squad')),
  price_paise integer NOT NULL CHECK (price_paise > 0),
  capacity integer CHECK (capacity IS NULL OR capacity >= 0),
  sales_open boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.house_of_strangers_pass_inventory (pass_id, price_paise, capacity, sales_open)
VALUES
  ('early', 49900, NULL, false),
  ('regular', 69900, NULL, false),
  ('duo', 119900, NULL, false),
  ('squad', 199900, NULL, false)
ON CONFLICT (pass_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.house_of_strangers_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_order_id uuid NOT NULL UNIQUE
    REFERENCES public.service_orders(id) ON DELETE RESTRICT,
  pass_id text NOT NULL
    REFERENCES public.house_of_strangers_pass_inventory(pass_id) ON DELETE RESTRICT,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  age_confirmed boolean NOT NULL CHECK (age_confirmed),
  duo_confirmed boolean NOT NULL DEFAULT false,
  duo_women_count integer NOT NULL DEFAULT 0 CHECK (duo_women_count >= 0),
  duo_men_count integer NOT NULL DEFAULT 0 CHECK (duo_men_count >= 0),
  booking_status text NOT NULL DEFAULT 'reserved'
    CHECK (booking_status IN ('reserved', 'paid', 'failed', 'refunded')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (pass_id = 'duo' AND duo_confirmed AND duo_women_count = quantity AND duo_men_count = quantity)
    OR
    (pass_id <> 'duo' AND NOT duo_confirmed AND duo_women_count = 0 AND duo_men_count = 0)
  )
);

CREATE INDEX IF NOT EXISTS house_of_strangers_bookings_stock_idx
  ON public.house_of_strangers_bookings (pass_id, booking_status);

ALTER TABLE public.house_of_strangers_pass_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.house_of_strangers_bookings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.house_of_strangers_pass_inventory FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.house_of_strangers_bookings FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.house_of_strangers_pass_inventory FROM service_role;
REVOKE ALL ON TABLE public.house_of_strangers_bookings FROM service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.house_of_strangers_pass_inventory TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.house_of_strangers_bookings TO service_role;

CREATE OR REPLACE FUNCTION public.read_house_of_strangers_pass_availability()
RETURNS TABLE (
  pass_id text,
  price_paise integer,
  capacity integer,
  reserved_passes bigint,
  remaining_passes integer,
  sales_open boolean
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    inventory.pass_id,
    inventory.price_paise,
    inventory.capacity,
    COALESCE(SUM(bookings.quantity) FILTER (
      WHERE bookings.booking_status IN ('reserved', 'paid')
    ), 0)::bigint AS reserved_passes,
    CASE
      WHEN inventory.capacity IS NULL THEN NULL
      ELSE GREATEST(
        inventory.capacity - COALESCE(SUM(bookings.quantity) FILTER (
          WHERE bookings.booking_status IN ('reserved', 'paid')
        ), 0)::integer,
        0
      )
    END AS remaining_passes,
    inventory.sales_open
  FROM public.house_of_strangers_pass_inventory AS inventory
  LEFT JOIN public.house_of_strangers_bookings AS bookings
    ON bookings.pass_id = inventory.pass_id
  GROUP BY inventory.pass_id, inventory.price_paise, inventory.capacity, inventory.sales_open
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
  reserved_count integer;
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

  IF NOT FOUND OR NOT inventory_row.sales_open OR inventory_row.capacity IS NULL THEN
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

  SELECT COALESCE(SUM(quantity), 0)::integer INTO reserved_count
  FROM public.house_of_strangers_bookings
  WHERE pass_id = p_pass_id AND booking_status IN ('reserved', 'paid');

  IF inventory_row.capacity - reserved_count < p_quantity THEN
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

CREATE OR REPLACE FUNCTION public.update_house_of_strangers_pass_inventory(
  p_pass_id text,
  p_capacity integer,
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
     p_sales_open IS NULL OR (p_sales_open AND p_capacity IS NULL) THEN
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

  IF p_capacity IS NOT NULL AND p_capacity < reserved_count THEN
    RETURN false;
  END IF;

  UPDATE public.house_of_strangers_pass_inventory
  SET capacity = p_capacity,
      sales_open = p_sales_open,
      updated_at = now()
  WHERE pass_id = p_pass_id;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_house_of_strangers_booking_payment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
    UPDATE public.house_of_strangers_bookings
    SET booking_status = CASE NEW.payment_status
          WHEN 'paid' THEN 'paid'
          WHEN 'failed' THEN 'failed'
          WHEN 'refunded' THEN 'refunded'
          ELSE booking_status
        END,
        updated_at = now()
    WHERE service_order_id = NEW.id
      AND NEW.payment_status IN ('paid', 'failed', 'refunded')
      AND booking_status IN ('reserved', 'paid');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS house_of_strangers_booking_payment_status
  ON public.service_orders;
CREATE TRIGGER house_of_strangers_booking_payment_status
AFTER UPDATE OF payment_status ON public.service_orders
FOR EACH ROW
EXECUTE FUNCTION public.sync_house_of_strangers_booking_payment();

REVOKE ALL ON FUNCTION public.read_house_of_strangers_pass_availability()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.read_house_of_strangers_pass_availability() TO service_role;
REVOKE ALL ON FUNCTION public.reserve_house_of_strangers_pass_booking(
  uuid, text, integer, boolean, boolean, integer, integer, text, bigint
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_house_of_strangers_pass_booking(
  uuid, text, integer, boolean, boolean, integer, integer, text, bigint
) TO service_role;
REVOKE ALL ON FUNCTION public.update_house_of_strangers_pass_inventory(text, integer, boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_house_of_strangers_pass_inventory(text, integer, boolean)
  TO service_role;
REVOKE ALL ON FUNCTION public.sync_house_of_strangers_booking_payment()
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
