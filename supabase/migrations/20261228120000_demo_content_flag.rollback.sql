-- Rollback for 20261228120000_demo_content_flag.sql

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
  WHERE pr.store_id = p_store_id;

  RETURN QUERY SELECT p_store_id, v_slug, v_max, v_count;
END;
$function$;

DROP INDEX IF EXISTS public.products_store_is_demo_idx;
DROP INDEX IF EXISTS public.products_store_demo_seed_key_uidx;
DROP INDEX IF EXISTS public.categories_store_demo_seed_key_uidx;
DROP INDEX IF EXISTS public.store_pages_store_demo_seed_key_uidx;
DROP INDEX IF EXISTS public.blog_posts_store_demo_seed_key_uidx;

ALTER TABLE public.blog_posts DROP COLUMN IF EXISTS demo_seed_key, DROP COLUMN IF EXISTS is_demo;
ALTER TABLE public.store_pages DROP COLUMN IF EXISTS demo_seed_key, DROP COLUMN IF EXISTS is_demo;
ALTER TABLE public.categories DROP COLUMN IF EXISTS demo_seed_key, DROP COLUMN IF EXISTS is_demo;
ALTER TABLE public.products DROP COLUMN IF EXISTS demo_seed_key, DROP COLUMN IF EXISTS is_demo;
