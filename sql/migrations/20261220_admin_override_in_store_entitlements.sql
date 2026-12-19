-- Migration: 20261220_admin_override_in_store_entitlements.sql
-- Purpose: get_store_entitlements honours an active admin plan override for the store owner
--          first, then stores.current_plan_name. Before this, the override unlocked nothing.
--          A shop with neither keeps max_products 0 (it cannot add products).
-- The products insert trigger (enforce_store_product_quota) calls this function, so saving
-- follows the same rule. CREATE OR REPLACE keeps the existing grants.
--
-- Rollback: re-run the get_store_entitlements definition from
--           20261207_store_plan_single_source.sql.

CREATE OR REPLACE FUNCTION public.get_store_entitlements(p_store_id uuid)
RETURNS TABLE(store_id uuid, plan_slug text, max_products integer, current_products integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_owner uuid;
  v_plan_raw text;
  v_slug text;
  v_max integer;
  v_count integer;
BEGIN
  SELECT s.owner_id, s.current_plan_name
  INTO v_owner, v_plan_raw
  FROM public.stores s
  WHERE s.id = p_store_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store not found: %', p_store_id;
  END IF;

  SELECT p.slug, p.max_products
  INTO v_slug, v_max
  FROM public.get_active_admin_plan_override(v_owner) o
  JOIN public.plans p ON p.slug = public.normalize_entitlement_plan(o.plan_slug);

  IF v_slug IS NULL THEN
    SELECT p.slug, p.max_products
    INTO v_slug, v_max
    FROM public.plans p
    WHERE p.slug = public.normalize_entitlement_plan(v_plan_raw);
  END IF;

  IF v_slug IS NULL THEN
    v_max := 0;
  END IF;

  SELECT COUNT(*)::integer INTO v_count FROM public.products pr WHERE pr.store_id = p_store_id;
  RETURN QUERY SELECT p_store_id, v_slug, v_max, v_count;
END;
$function$;
