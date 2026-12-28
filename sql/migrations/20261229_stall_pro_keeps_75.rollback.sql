-- Rollback of 20261229_stall_pro_keeps_75.sql. Removes the kept 75 limit and restores get_store_entitlements
-- exactly as the demo_content_flag migration defines it (sample products do not count). Not the older
-- 20261220280000 version. Recorded stall_upgrade.keptItemLimit values stay and are simply ignored.

BEGIN;

DROP TRIGGER IF EXISTS record_stall_pro_item_limit ON public.stores;
DROP FUNCTION IF EXISTS public.record_stall_pro_item_limit();

CREATE OR REPLACE FUNCTION public.get_store_entitlements(p_store_id uuid)
 RETURNS TABLE(store_id uuid, plan_slug text, max_products integer, current_products integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_owner uuid;
  v_plan_raw text;
  v_unlimited boolean;
  v_slug text;
  v_max integer;
  v_count integer;
BEGIN
  SELECT s.owner_id, s.current_plan_name, s.unlimited_items
  INTO v_owner, v_plan_raw, v_unlimited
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

  IF v_unlimited IS TRUE THEN
    v_max := NULL;
  END IF;

  SELECT COUNT(*)::integer
  INTO v_count
  FROM public.products pr
  WHERE pr.store_id = p_store_id
    AND pr.is_demo IS NOT TRUE;

  RETURN QUERY SELECT p_store_id, v_slug, v_max, v_count;
END;
$function$;

COMMIT;
