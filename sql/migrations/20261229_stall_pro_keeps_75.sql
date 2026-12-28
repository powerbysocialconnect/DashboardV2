-- A stall on Pro at the moment it becomes a Store keeps a 75-product limit on the Entry Store plan.
-- Apply AFTER 20261228_stall_to_store_upgrade.sql and supabase/migrations/20261229000000_demo_content_flag.sql
-- (get_store_entitlements below keeps that file's "sample products do not count" rule and needs its
-- products.is_demo column), and before the dashboard code that reads it.
-- Roll back: DROP TRIGGER record_stall_pro_item_limit ON public.stores;
--   DROP FUNCTION public.record_stall_pro_item_limit();
--   and re-run get_store_entitlements from 20261229000000_demo_content_flag.sql.

BEGIN;

-- Decided from the row as it was at the upgrade, so nothing a caller sends can claim it. It lives in
-- stall_upgrade, which owners cannot write (protect_stores_stall_upgrade) and plan syncs never touch.
CREATE OR REPLACE FUNCTION public.record_stall_pro_item_limit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  NEW.stall_upgrade := NEW.stall_upgrade - 'keptItemLimit';
  IF lower(COALESCE(OLD.current_plan_name, '')) = 'stall-pro'
     AND NOT COALESCE(OLD.plan_source = 'admin_gift' AND OLD.gifted_until <= now(), false) THEN
    NEW.stall_upgrade := NEW.stall_upgrade || '{"keptItemLimit": 75}'::jsonb;
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.record_stall_pro_item_limit() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS record_stall_pro_item_limit ON public.stores;
CREATE TRIGGER record_stall_pro_item_limit
  BEFORE UPDATE ON public.stores
  FOR EACH ROW
  WHEN (OLD.lane = 'stall' AND NEW.lane IS DISTINCT FROM 'stall' AND NEW.stall_upgrade IS NOT NULL)
  EXECUTE FUNCTION public.record_stall_pro_item_limit();

-- Same function as before plus the kept limit. It raises the Entry plan only: the other Store plans
-- are already unlimited, and the admin "Unlimited items" grant stays unlimited.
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
  v_lane text;
  v_upgrade jsonb;
  v_slug text;
  v_max integer;
  v_count integer;
BEGIN
  SELECT s.owner_id, s.current_plan_name, s.unlimited_items, s.lane, s.stall_upgrade
  INTO v_owner, v_plan_raw, v_unlimited, v_lane, v_upgrade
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

  IF v_slug = 'starter-store' AND v_max IS NOT NULL AND v_lane IS DISTINCT FROM 'stall'
     AND jsonb_typeof(v_upgrade->'keptItemLimit') = 'number' THEN
    v_max := GREATEST(v_max, (v_upgrade->>'keptItemLimit')::integer);
  END IF;

  -- Admin override for this one stall: no item count cap.
  IF v_unlimited IS TRUE THEN
    v_max := NULL;
  END IF;

  -- Sample products do not count towards the plan limit (20261229000000_demo_content_flag).
  SELECT COUNT(*)::integer INTO v_count FROM public.products pr
  WHERE pr.store_id = p_store_id AND pr.is_demo IS NOT TRUE;
  RETURN QUERY SELECT p_store_id, v_slug, v_max, v_count;
END;
$function$;

COMMIT;
