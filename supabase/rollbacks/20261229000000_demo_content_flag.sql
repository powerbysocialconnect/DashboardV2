-- Rollback for supabase/migrations/20261229000000_demo_content_flag.sql
--
-- ORDER: put the old code back FIRST, then run this file straight away. The new code reads these
-- columns, so running the SQL first would break every store page.
-- The old code does not know what a sample is and would sell it. To leave no gap, also run STEP 1 by
-- itself just before the old code goes back. STEP 1 is safe to run more than once.
--
-- Only rows still marked as untouched samples are removed or hidden. An owner's own products, and
-- samples the owner edited (is_demo = false), are never touched. Sample pages, categories, posts and
-- menus stay as ordinary content.

BEGIN;

-- STEP 1. Deal with the sample products while the flag still says which ones they are.
DO $$
DECLARE
  v_id uuid;
BEGIN
  FOR v_id IN SELECT id FROM public.products WHERE is_demo IS TRUE LOOP
    BEGIN
      DELETE FROM public.products WHERE id = v_id AND is_demo IS TRUE;
    EXCEPTION WHEN foreign_key_violation OR restrict_violation THEN
      -- Something still points at it, so it stays, hidden and with nothing to sell.
      UPDATE public.product_variants SET stock = 0, active = false WHERE product_id = v_id;
      UPDATE public.products
        SET status = 'draft', active = false, visibility = 'hidden', stock = 0
        WHERE id = v_id AND is_demo IS TRUE;
    END;
  END LOOP;
END $$;

-- STEP 2. Remove the flag and put the old plan checks back.

DROP TRIGGER IF EXISTS trg_clear_demo_flag_categories ON public.categories;
DROP TRIGGER IF EXISTS trg_clear_demo_flag_store_pages ON public.store_pages;
DROP TRIGGER IF EXISTS trg_clear_demo_flag_blog_posts ON public.blog_posts;
DROP FUNCTION IF EXISTS public.clear_demo_flag_on_edit();

CREATE OR REPLACE FUNCTION public.enforce_store_product_quota() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
DECLARE
  v_ent RECORD;
BEGIN
  PERFORM 1 FROM public.stores s WHERE s.id = NEW.store_id FOR UPDATE;
  SELECT * INTO v_ent FROM public.get_store_entitlements(NEW.store_id);

  IF v_ent.max_products IS NOT NULL AND v_ent.current_products >= v_ent.max_products THEN
    RAISE EXCEPTION 'QUOTA_EXCEEDED:products: limit % reached for plan %', v_ent.max_products, v_ent.plan_slug
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_store_product_quota ON public.products;
CREATE TRIGGER trg_enforce_store_product_quota
  BEFORE INSERT ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_store_product_quota();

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

  -- Keep the 75-item limit rule from 20261229_stall_pro_keeps_75.sql.
  IF v_slug = 'starter-store' AND v_max IS NOT NULL AND v_lane IS DISTINCT FROM 'stall'
     AND jsonb_typeof(v_upgrade->'keptItemLimit') = 'number' THEN
    v_max := GREATEST(v_max, (v_upgrade->>'keptItemLimit')::integer);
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

ALTER TABLE public.store_menus DROP COLUMN IF EXISTS is_demo;
ALTER TABLE public.blog_posts DROP COLUMN IF EXISTS demo_seed_key, DROP COLUMN IF EXISTS is_demo;
ALTER TABLE public.store_pages DROP COLUMN IF EXISTS demo_seed_key, DROP COLUMN IF EXISTS is_demo;
ALTER TABLE public.categories DROP COLUMN IF EXISTS demo_seed_key, DROP COLUMN IF EXISTS is_demo;
ALTER TABLE public.products DROP COLUMN IF EXISTS demo_seed_key, DROP COLUMN IF EXISTS is_demo;

COMMIT;
