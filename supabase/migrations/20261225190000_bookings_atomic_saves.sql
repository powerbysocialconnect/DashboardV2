-- Needs: 20261225120000_bookings_core.sql
-- =============================================================================
-- Atomic Replace RPCs for Bookings Owner Dashboard Saves
-- Replaces delete-then-insert sequences with single-transaction functions
-- scoped by store_id so a rejected insert never wipes existing owner data.
-- Execute rights are restricted to service_role only.
-- =============================================================================

-- 1. Replace booking_service_addons for a service
CREATE OR REPLACE FUNCTION public.replace_booking_service_addons_atomic(
  p_store_id uuid,
  p_service_id uuid,
  p_addons jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF p_addons IS NOT NULL AND jsonb_typeof(p_addons) <> 'array' THEN
    RAISE EXCEPTION 'INVALID_ADDONS_PAYLOAD' USING ERRCODE = '22023';
  END IF;

  PERFORM 1
  FROM public.booking_services
  WHERE id = p_service_id AND store_id = p_store_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SERVICE_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM public.booking_service_addons
  WHERE store_id = p_store_id AND service_id = p_service_id;

  INSERT INTO public.booking_service_addons (
    store_id,
    service_id,
    name,
    extra_duration_mins,
    extra_price_minor,
    is_active,
    sort_order
  )
  SELECT
    p_store_id,
    p_service_id,
    NULLIF(btrim(COALESCE(t.elem->>'name', '')), ''),
    COALESCE((t.elem->>'extra_duration_mins')::integer, 0),
    COALESCE((t.elem->>'extra_price_minor')::integer, 0),
    COALESCE((t.elem->>'is_active')::boolean, true),
    COALESCE((t.elem->>'sort_order')::integer, (t.ord - 1)::integer)
  FROM jsonb_array_elements(COALESCE(p_addons, '[]'::jsonb)) WITH ORDINALITY AS t(elem, ord);
END;
$$;

REVOKE ALL ON FUNCTION public.replace_booking_service_addons_atomic(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_booking_service_addons_atomic(uuid, uuid, jsonb) TO service_role;

-- 2. Replace booking_staff_services (team price/length overrides) for a service
CREATE OR REPLACE FUNCTION public.replace_booking_service_staff_overrides_atomic(
  p_store_id uuid,
  p_service_id uuid,
  p_overrides jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF p_overrides IS NOT NULL AND jsonb_typeof(p_overrides) <> 'array' THEN
    RAISE EXCEPTION 'INVALID_STAFF_OVERRIDES_PAYLOAD' USING ERRCODE = '22023';
  END IF;

  PERFORM 1
  FROM public.booking_services
  WHERE id = p_service_id AND store_id = p_store_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SERVICE_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  -- Verify every supplied staff_id belongs to this store (even if enabled = false)
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(COALESCE(p_overrides, '[]'::jsonb)) AS elem
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.booking_staff s
      WHERE s.id = (elem->>'staff_id')::uuid
        AND s.store_id = p_store_id
    )
  ) THEN
    RAISE EXCEPTION 'INVALID_STAFF_ID' USING ERRCODE = '23503';
  END IF;

  DELETE FROM public.booking_staff_services
  WHERE store_id = p_store_id AND service_id = p_service_id;

  INSERT INTO public.booking_staff_services (
    store_id,
    staff_id,
    service_id,
    price_minor_override,
    duration_mins_override
  )
  SELECT
    p_store_id,
    (elem->>'staff_id')::uuid,
    p_service_id,
    CASE
      WHEN elem ? 'price_minor_override' AND elem->>'price_minor_override' IS NOT NULL
        THEN (elem->>'price_minor_override')::integer
      ELSE NULL
    END,
    CASE
      WHEN elem ? 'duration_mins_override' AND elem->>'duration_mins_override' IS NOT NULL
        THEN (elem->>'duration_mins_override')::integer
      ELSE NULL
    END
  FROM jsonb_array_elements(COALESCE(p_overrides, '[]'::jsonb)) AS elem
  WHERE COALESCE((elem->>'enabled')::boolean, true) = true;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_booking_service_staff_overrides_atomic(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_booking_service_staff_overrides_atomic(uuid, uuid, jsonb) TO service_role;

-- 3. Replace booking_staff_hours for a team member
CREATE OR REPLACE FUNCTION public.replace_booking_staff_hours_atomic(
  p_store_id uuid,
  p_staff_id uuid,
  p_hours jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF p_hours IS NOT NULL AND jsonb_typeof(p_hours) <> 'array' THEN
    RAISE EXCEPTION 'INVALID_HOURS_PAYLOAD' USING ERRCODE = '22023';
  END IF;

  PERFORM 1
  FROM public.booking_staff
  WHERE id = p_staff_id AND store_id = p_store_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'STAFF_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM public.booking_staff_hours
  WHERE store_id = p_store_id AND staff_id = p_staff_id;

  INSERT INTO public.booking_staff_hours (
    store_id,
    staff_id,
    day_of_week,
    start_minute,
    end_minute
  )
  SELECT
    p_store_id,
    p_staff_id,
    (elem->>'day_of_week')::smallint,
    (elem->>'start_minute')::smallint,
    (elem->>'end_minute')::smallint
  FROM jsonb_array_elements(COALESCE(p_hours, '[]'::jsonb)) AS elem;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_booking_staff_hours_atomic(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_booking_staff_hours_atomic(uuid, uuid, jsonb) TO service_role;

-- 4. Replace booking_staff_overrides (days off / extra hours) for a team member
CREATE OR REPLACE FUNCTION public.replace_booking_staff_overrides_atomic(
  p_store_id uuid,
  p_staff_id uuid,
  p_overrides jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF p_overrides IS NOT NULL AND jsonb_typeof(p_overrides) <> 'array' THEN
    RAISE EXCEPTION 'INVALID_OVERRIDES_PAYLOAD' USING ERRCODE = '22023';
  END IF;

  PERFORM 1
  FROM public.booking_staff
  WHERE id = p_staff_id AND store_id = p_store_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'STAFF_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM public.booking_staff_overrides
  WHERE store_id = p_store_id AND staff_id = p_staff_id;

  INSERT INTO public.booking_staff_overrides (
    store_id,
    staff_id,
    override_date,
    kind,
    start_minute,
    end_minute,
    note
  )
  SELECT
    p_store_id,
    p_staff_id,
    (elem->>'override_date')::date,
    (elem->>'kind')::text,
    CASE
      WHEN (elem->>'kind') = 'day_off' THEN NULL
      WHEN elem ? 'start_minute' AND elem->>'start_minute' IS NOT NULL
        THEN (elem->>'start_minute')::smallint
      ELSE NULL
    END,
    CASE
      WHEN (elem->>'kind') = 'day_off' THEN NULL
      WHEN elem ? 'end_minute' AND elem->>'end_minute' IS NOT NULL
        THEN (elem->>'end_minute')::smallint
      ELSE NULL
    END,
    COALESCE(elem->>'note', '')
  FROM jsonb_array_elements(COALESCE(p_overrides, '[]'::jsonb)) AS elem;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_booking_staff_overrides_atomic(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_booking_staff_overrides_atomic(uuid, uuid, jsonb) TO service_role;

-- 5. Replace booking_business_closures for a store
CREATE OR REPLACE FUNCTION public.replace_booking_business_closures_atomic(
  p_store_id uuid,
  p_closures jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
BEGIN
  IF p_closures IS NOT NULL AND jsonb_typeof(p_closures) <> 'array' THEN
    RAISE EXCEPTION 'INVALID_CLOSURES_PAYLOAD' USING ERRCODE = '22023';
  END IF;

  PERFORM 1
  FROM public.stores
  WHERE id = p_store_id
  FOR NO KEY UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'STORE_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM public.booking_business_closures
  WHERE store_id = p_store_id;

  INSERT INTO public.booking_business_closures (
    store_id,
    closure_date,
    reason
  )
  SELECT
    p_store_id,
    (elem->>'closure_date')::date,
    COALESCE(elem->>'reason', '')
  FROM jsonb_array_elements(COALESCE(p_closures, '[]'::jsonb)) AS elem;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_booking_business_closures_atomic(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_booking_business_closures_atomic(uuid, jsonb) TO service_role;
