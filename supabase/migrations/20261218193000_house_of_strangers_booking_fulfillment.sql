BEGIN;

ALTER TABLE public.house_of_strangers_bookings
  ADD COLUMN IF NOT EXISTS confirmation_email_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS checked_in_at timestamptz,
  ADD COLUMN IF NOT EXISTS checked_in_by uuid;

CREATE TABLE IF NOT EXISTS public.house_of_strangers_cashfree_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_order_id uuid NOT NULL
    REFERENCES public.service_orders(id) ON DELETE RESTRICT,
  provider_refund_id text NOT NULL,
  cashfree_refund_id text NOT NULL UNIQUE,
  provider_payment_id text NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  currency text NOT NULL CHECK (currency = 'INR'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (service_order_id, provider_refund_id)
);

ALTER TABLE public.house_of_strangers_cashfree_refunds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.house_of_strangers_cashfree_refunds FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.house_of_strangers_cashfree_refunds FROM service_role;
GRANT SELECT, INSERT ON TABLE public.house_of_strangers_cashfree_refunds TO service_role;

CREATE OR REPLACE FUNCTION public.record_house_of_strangers_cashfree_refund(
  p_order_reference text,
  p_provider_payment_id text,
  p_provider_refund_id text,
  p_cashfree_refund_id text,
  p_refund_amount_paise bigint,
  p_currency text
) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  order_row public.service_orders%ROWTYPE;
BEGIN
  IF p_order_reference IS NULL OR p_provider_payment_id IS NULL OR
     p_provider_refund_id IS NULL OR p_cashfree_refund_id IS NULL OR
     p_refund_amount_paise IS NULL OR p_refund_amount_paise <= 0 OR
     p_currency IS DISTINCT FROM 'INR' THEN
    RETURN 'invalid_request';
  END IF;

  SELECT * INTO order_row
  FROM public.service_orders AS orders
  WHERE orders.order_reference = p_order_reference
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;
  IF order_row.provider <> 'cashfree' OR order_row.provider_mode <> 'live' THEN
    RETURN 'not_live';
  END IF;
  IF jsonb_array_length(order_row.line_items) <> 1 OR
     order_row.line_items->0->>'packageCode' NOT IN ('HOS-EARLY', 'HOS-REGULAR', 'HOS-DUO', 'HOS-SQUAD') THEN
    RETURN 'not_house_of_strangers';
  END IF;
  IF order_row.provider_payment_id IS DISTINCT FROM p_provider_payment_id THEN
    RETURN 'payment_mismatch';
  END IF;
  IF p_refund_amount_paise > order_row.total_amount_paise THEN
    RETURN 'amount_mismatch';
  END IF;
  IF order_row.payment_status NOT IN ('paid', 'refunded') THEN
    RETURN 'payment_not_paid';
  END IF;

  INSERT INTO public.house_of_strangers_cashfree_refunds (
    service_order_id,
    provider_refund_id,
    cashfree_refund_id,
    provider_payment_id,
    amount_paise,
    currency
  ) VALUES (
    order_row.id,
    p_provider_refund_id,
    p_cashfree_refund_id,
    p_provider_payment_id,
    p_refund_amount_paise,
    p_currency
  )
  ON CONFLICT (service_order_id, provider_refund_id) DO NOTHING;

  IF order_row.payment_status = 'paid' THEN
    UPDATE public.service_orders
    SET payment_status = 'refunded',
        updated_at = now()
    WHERE id = order_row.id
      AND payment_status = 'paid';
    IF FOUND THEN
      RETURN 'refunded';
    END IF;
  END IF;
  RETURN 'already_refunded';
END;
$$;

REVOKE ALL ON FUNCTION public.record_house_of_strangers_cashfree_refund(
  text, text, text, text, bigint, text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_house_of_strangers_cashfree_refund(
  text, text, text, text, bigint, text
) TO service_role;

CREATE OR REPLACE FUNCTION public.check_in_house_of_strangers_booking(
  p_booking_id uuid,
  p_actor_id uuid
) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  service_order_id uuid;
  booking_row public.house_of_strangers_bookings%ROWTYPE;
  order_row public.service_orders%ROWTYPE;
BEGIN
  IF p_booking_id IS NULL OR p_actor_id IS NULL THEN
    RETURN 'invalid_request';
  END IF;

  SELECT bookings.service_order_id INTO service_order_id
  FROM public.house_of_strangers_bookings AS bookings
  WHERE bookings.id = p_booking_id;
  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;

  SELECT * INTO order_row
  FROM public.service_orders AS orders
  WHERE orders.id = service_order_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;

  SELECT * INTO booking_row
  FROM public.house_of_strangers_bookings AS bookings
  WHERE bookings.id = p_booking_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;

  IF order_row.payment_status = 'refunded' OR booking_row.booking_status = 'refunded' THEN
    RETURN 'refunded';
  END IF;
  IF order_row.provider <> 'cashfree' OR order_row.provider_mode <> 'live' THEN
    RETURN 'not_live';
  END IF;
  IF order_row.payment_status <> 'paid' OR booking_row.booking_status <> 'paid' THEN
    RETURN 'not_paid';
  END IF;
  IF booking_row.checked_in_at IS NOT NULL THEN
    RETURN 'already_checked_in';
  END IF;

  UPDATE public.house_of_strangers_bookings
  SET checked_in_at = now(),
      checked_in_by = p_actor_id,
      updated_at = now()
  WHERE id = p_booking_id;
  RETURN 'checked_in';
END;
$$;

REVOKE ALL ON FUNCTION public.check_in_house_of_strangers_booking(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_in_house_of_strangers_booking(uuid, uuid)
  TO service_role;

COMMIT;
