BEGIN;

ALTER TABLE public.client_businesses
  ADD COLUMN IF NOT EXISTS owner_email text;

ALTER TABLE public.client_business_services
  ADD COLUMN IF NOT EXISTS assignment_source text NOT NULL DEFAULT 'manual';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.client_business_services'::regclass
      AND conname = 'client_business_services_assignment_source_check'
  ) THEN
    ALTER TABLE public.client_business_services
      ADD CONSTRAINT client_business_services_assignment_source_check
      CHECK (assignment_source IN ('manual', 'purchase'));
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS client_businesses_owner_email_name_uidx
  ON public.client_businesses (lower(owner_email), lower(btrim(name)))
  WHERE owner_email IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.client_workspace_orders (
  service_order_id uuid PRIMARY KEY
    CONSTRAINT client_workspace_orders_service_order_id_fkey
    REFERENCES public.service_orders(id) ON DELETE RESTRICT,
  business_id uuid NOT NULL
    CONSTRAINT client_workspace_orders_business_id_fkey
    REFERENCES public.client_businesses(id) ON DELETE RESTRICT,
  linked_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS client_workspace_orders_business_linked_idx
  ON public.client_workspace_orders (business_id, linked_at DESC);

ALTER TABLE public.client_workspace_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.client_workspace_orders FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT, UPDATE ON TABLE public.client_workspace_orders TO service_role;

CREATE OR REPLACE FUNCTION public.link_verified_service_order_to_client_workspace(
  p_service_order_id uuid,
  p_user_id uuid DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  order_row public.service_orders%ROWTYPE;
  line_item jsonb;
  v_business_id uuid;
  v_business_status text;
  v_existing_business_count integer;
  v_client_user_id uuid;
  v_verified_email text;
  v_customer_email text;
  v_requested_business_name text;
  v_business_name text;
  v_package_code text;
  v_service_slug text;
  v_service_name text;
BEGIN
  SELECT * INTO order_row
  FROM public.service_orders
  WHERE id = p_service_order_id
  FOR UPDATE;

  IF NOT FOUND OR order_row.payment_status <> 'paid' OR order_row.provider_mode <> 'live' THEN
    RETURN NULL;
  END IF;

  v_customer_email := lower(btrim(order_row.customer_email));
  IF v_customer_email = '' OR length(v_customer_email) > 254 THEN
    RAISE EXCEPTION 'Verified service order has an invalid customer email.';
  END IF;
  IF jsonb_array_length(order_row.line_items) = 0 THEN
    RAISE EXCEPTION 'Verified service order does not contain a purchased service.';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_customer_email));

  SELECT linked.business_id INTO v_business_id
  FROM public.client_workspace_orders AS linked
  WHERE linked.service_order_id = order_row.id;

  v_requested_business_name := nullif(btrim(order_row.customer_business_name), '');
  v_business_name := coalesce(v_requested_business_name, nullif(btrim(order_row.customer_name), ''));
  IF v_business_name IS NULL OR length(v_business_name) > 160 THEN
    RAISE EXCEPTION 'Verified service order has an invalid business name.';
  END IF;

  IF v_business_id IS NULL THEN
    SELECT business.id, business.status
    INTO v_business_id, v_business_status
    FROM public.client_businesses AS business
    WHERE lower(business.owner_email) = v_customer_email
      AND lower(btrim(business.name)) = lower(v_business_name)
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND AND v_requested_business_name IS NOT NULL THEN
      SELECT business.id, business.status
      INTO v_business_id, v_business_status
      FROM public.client_businesses AS business
      JOIN public.client_business_memberships AS membership
        ON membership.business_id = business.id
      WHERE lower(membership.user_email) = v_customer_email
        AND membership.status = 'active'
        AND lower(btrim(business.name)) = lower(v_requested_business_name)
      ORDER BY business.created_at, business.id
      LIMIT 1
      FOR UPDATE OF business;
    END IF;

    IF NOT FOUND AND v_requested_business_name IS NULL THEN
      SELECT count(DISTINCT business.id)
      INTO v_existing_business_count
      FROM public.client_businesses AS business
      JOIN public.client_business_memberships AS membership
        ON membership.business_id = business.id
      WHERE lower(membership.user_email) = v_customer_email
        AND membership.status = 'active'
        AND business.status = 'active';

      IF v_existing_business_count = 1 THEN
        SELECT business.id, business.status
        INTO v_business_id, v_business_status
        FROM public.client_businesses AS business
        JOIN public.client_business_memberships AS membership
          ON membership.business_id = business.id
        WHERE lower(membership.user_email) = v_customer_email
          AND membership.status = 'active'
          AND business.status = 'active'
        ORDER BY business.created_at, business.id
        LIMIT 1
        FOR UPDATE OF business;
      END IF;
    END IF;

    IF v_business_id IS NULL THEN
      INSERT INTO public.client_businesses (name, owner_email)
      VALUES (v_business_name, v_customer_email)
      ON CONFLICT (lower(owner_email), lower(btrim(name))) WHERE owner_email IS NOT NULL
      DO UPDATE SET updated_at = public.client_businesses.updated_at
      RETURNING id, status INTO v_business_id, v_business_status;
    ELSE
      UPDATE public.client_businesses
      SET owner_email = v_customer_email
      WHERE id = v_business_id
        AND owner_email IS NULL;
    END IF;
  ELSE
    SELECT business.status INTO v_business_status
    FROM public.client_businesses AS business
    WHERE business.id = v_business_id;
  END IF;

  FOR line_item IN
    SELECT value FROM jsonb_array_elements(order_row.line_items) AS item(value)
  LOOP
    v_package_code := nullif(btrim(line_item ->> 'packageCode'), '');
    v_service_name := nullif(btrim(line_item ->> 'title'), '');
    IF v_package_code IS NULL OR v_service_name IS NULL OR length(v_service_name) > 160 THEN
      RAISE EXCEPTION 'Verified service order contains an invalid purchased service.';
    END IF;

    v_service_slug := trim(both '-' FROM regexp_replace(lower(v_package_code), '[^a-z0-9]+', '-', 'g'));
    IF v_service_slug = '' THEN
      RAISE EXCEPTION 'Verified service order contains an invalid package code.';
    END IF;
    IF length(v_service_slug) > 120 THEN
      v_service_slug := left(v_service_slug, 107) || '-' || substr(md5(v_package_code), 1, 12);
    END IF;

    INSERT INTO public.client_business_services (
      business_id, service_slug, service_name, assignment_source
    ) VALUES (
      v_business_id, v_service_slug, v_service_name, 'purchase'
    )
    ON CONFLICT (business_id, service_slug)
    DO UPDATE SET service_name = EXCLUDED.service_name,
                  assignment_source = 'purchase';
  END LOOP;

  INSERT INTO public.client_workspace_orders (service_order_id, business_id)
  VALUES (order_row.id, v_business_id)
  ON CONFLICT (service_order_id) DO NOTHING;

  IF v_business_status = 'active' THEN
    IF p_user_id IS NOT NULL THEN
      SELECT lower(btrim(user_row.email))
      INTO v_verified_email
      FROM auth.users AS user_row
      WHERE user_row.id = p_user_id
        AND user_row.email_confirmed_at IS NOT NULL;

      IF v_verified_email IS NULL OR v_verified_email <> v_customer_email THEN
        RAISE EXCEPTION 'The verified client account does not match the service order.'
          USING ERRCODE = '42501';
      END IF;
      v_client_user_id := p_user_id;
    ELSE
      SELECT user_row.id
      INTO v_client_user_id
      FROM auth.users AS user_row
      WHERE lower(btrim(user_row.email)) = v_customer_email
        AND user_row.email_confirmed_at IS NOT NULL
      ORDER BY user_row.created_at
      LIMIT 1;
    END IF;

    IF v_client_user_id IS NOT NULL THEN
      INSERT INTO public.client_business_memberships (
        business_id, user_id, user_email, status
      ) VALUES (
        v_business_id, v_client_user_id, v_customer_email, 'active'
      )
      ON CONFLICT (business_id, user_id) DO NOTHING;
    END IF;
  END IF;

  RETURN v_business_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.link_verified_client_workspace_orders(
  p_user_id uuid,
  p_email text
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_verified_email text;
  v_order_id uuid;
  v_linked_count integer := 0;
BEGIN
  SELECT lower(btrim(user_row.email))
  INTO v_verified_email
  FROM auth.users AS user_row
  WHERE user_row.id = p_user_id
    AND user_row.email_confirmed_at IS NOT NULL;

  IF v_verified_email IS NULL OR v_verified_email <> lower(btrim(coalesce(p_email, ''))) THEN
    RAISE EXCEPTION 'A confirmed account matching this email is required.'
      USING ERRCODE = '42501';
  END IF;

  FOR v_order_id IN
    SELECT service_order.id
    FROM public.service_orders AS service_order
    WHERE lower(btrim(service_order.customer_email)) = v_verified_email
      AND service_order.payment_status = 'paid'
      AND service_order.provider_mode = 'live'
    ORDER BY service_order.created_at, service_order.id
  LOOP
    PERFORM public.link_verified_service_order_to_client_workspace(v_order_id, p_user_id);
    v_linked_count := v_linked_count + 1;
  END LOOP;

  RETURN v_linked_count;
END;
$$;

REVOKE ALL ON FUNCTION public.link_verified_service_order_to_client_workspace(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.link_verified_service_order_to_client_workspace(uuid, uuid)
  TO service_role;
REVOKE ALL ON FUNCTION public.link_verified_client_workspace_orders(uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.link_verified_client_workspace_orders(uuid, text)
  TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
