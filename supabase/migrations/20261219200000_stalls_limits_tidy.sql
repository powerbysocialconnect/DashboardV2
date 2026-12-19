-- PixeoCommerce Stalls, Batch 1 follow-up (Sage non-blocking tidy-up):
-- Needs: 20261219190000_stalls_plans.sql
--
-- A) enforce_stall_product_limits keys on lane = 'stall' OR lower(trim(current_plan_name)) LIKE 'stall%'
--    (same rule as isStallStore), so self-inserted stall-basic rows with lane IS NULL are still gated.
-- B) protect_stores_stall_columns matches lower(trim(plan)) LIKE 'stall%' (covering 'Stall Pro' / 'stall pro').
-- C) enforce_stall_product_limits checks each limit on UPDATE only when its column changes (OLD vs NEW),
--    so a downgraded seller can still edit unrelated fields such as stock or description.

CREATE OR REPLACE FUNCTION public.protect_stores_stall_columns() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF auth.role() = 'service_role' OR (auth.role() IS NULL AND auth.uid() IS NULL AND session_user IN ('postgres','supabase_admin'))
     OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.lane = 'stall' THEN
      NEW.current_plan_name := 'stall-basic';
    ELSIF lower(trim(coalesce(NEW.current_plan_name, ''))) LIKE 'stall%' THEN
      NEW.current_plan_name := NULL;
    END IF;
    NEW.lane := NULL;
    NEW.plan_source := 'signup';
    NEW.gifted_until := NULL;
    NEW.gifted_by := NULL;
    RETURN NEW;
  END IF;
  IF NEW.lane IS DISTINCT FROM OLD.lane THEN
    RAISE EXCEPTION 'Cannot modify protected store column: lane';
  END IF;
  IF NEW.current_plan_name IS DISTINCT FROM OLD.current_plan_name
     AND (
       OLD.lane = 'stall'
       OR lower(trim(coalesce(OLD.current_plan_name, ''))) LIKE 'stall%'
       OR lower(trim(coalesce(NEW.current_plan_name, ''))) LIKE 'stall%'
     ) THEN
    RAISE EXCEPTION 'Cannot modify protected store column: current_plan_name';
  END IF;
  IF NEW.plan_source IS DISTINCT FROM OLD.plan_source THEN
    RAISE EXCEPTION 'Cannot modify protected store column: plan_source';
  END IF;
  IF NEW.gifted_until IS DISTINCT FROM OLD.gifted_until THEN
    RAISE EXCEPTION 'Cannot modify protected store column: gifted_until';
  END IF;
  -- The foreign key may clear gifted_by when the admin's profile is removed.
  IF NEW.gifted_by IS DISTINCT FROM OLD.gifted_by AND NEW.gifted_by IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot modify protected store column: gifted_by';
  END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.protect_stores_stall_columns() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.enforce_stall_product_limits() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_lane text;
  v_plan text;
  v_max_photos integer;
  v_max_pins integer;
  v_allow_digital boolean;
  v_allow_sale boolean;
  v_pinned_count integer;
BEGIN
  IF auth.role() = 'service_role' OR (auth.role() IS NULL AND auth.uid() IS NULL AND session_user IN ('postgres','supabase_admin'))
     OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true) THEN
    RETURN NEW;
  END IF;

  SELECT s.lane, s.current_plan_name INTO v_lane, v_plan
  FROM public.stores s WHERE s.id = NEW.store_id;

  IF v_lane IS DISTINCT FROM 'stall'
     AND lower(trim(coalesce(v_plan, ''))) NOT LIKE 'stall%' THEN
    RETURN NEW;
  END IF;

  IF lower(trim(coalesce(v_plan, ''))) LIKE '%pro%' THEN
    v_max_photos := 12; v_max_pins := 10; v_allow_digital := true; v_allow_sale := true;
  ELSIF lower(trim(coalesce(v_plan, ''))) LIKE '%plus%' THEN
    v_max_photos := 8; v_max_pins := 3; v_allow_digital := false; v_allow_sale := true;
  ELSE
    v_max_photos := 4; v_max_pins := 0; v_allow_digital := false; v_allow_sale := false;
  END IF;

  IF (TG_OP = 'INSERT' OR NEW.item_type IS DISTINCT FROM OLD.item_type)
     AND NEW.item_type = 'digital' AND NOT v_allow_digital THEN
    RAISE EXCEPTION 'STALL_PLAN_LIMIT:digital_requires_pro';
  END IF;

  IF (TG_OP = 'INSERT' OR NEW.image_urls IS DISTINCT FROM OLD.image_urls)
     AND coalesce(cardinality(NEW.image_urls), 0) > v_max_photos THEN
    RAISE EXCEPTION 'STALL_PLAN_LIMIT:photo_limit_exceeded';
  END IF;

  IF (
       TG_OP = 'INSERT'
       OR NEW.compare_at_price IS DISTINCT FROM OLD.compare_at_price
       OR NEW.sale_price IS DISTINCT FROM OLD.sale_price
     )
     AND (NEW.compare_at_price IS NOT NULL OR NEW.sale_price IS NOT NULL)
     AND NOT v_allow_sale THEN
    RAISE EXCEPTION 'STALL_PLAN_LIMIT:sale_price_requires_plus';
  END IF;

  IF (TG_OP = 'INSERT' OR NEW.pinned IS DISTINCT FROM OLD.pinned)
     AND NEW.pinned = true THEN
    IF v_max_pins = 0 THEN
      RAISE EXCEPTION 'STALL_PLAN_LIMIT:pin_requires_plus';
    END IF;
    SELECT count(*) INTO v_pinned_count
    FROM public.products
    WHERE store_id = NEW.store_id
      AND pinned = true
      AND (TG_OP = 'INSERT' OR id IS DISTINCT FROM NEW.id);
    IF v_pinned_count >= v_max_pins THEN
      RAISE EXCEPTION 'STALL_PLAN_LIMIT:pin_limit_exceeded';
    END IF;
  END IF;

  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.enforce_stall_product_limits() FROM PUBLIC, anon, authenticated;
