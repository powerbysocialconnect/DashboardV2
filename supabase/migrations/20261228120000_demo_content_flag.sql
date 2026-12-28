-- Migration: Add is_demo and demo_seed_key columns for Ready-out-of-the-box demo content seeding
-- Rollback: supabase/migrations/20261228120000_demo_content_flag.rollback.sql

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS demo_seed_key text;

ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS demo_seed_key text;

ALTER TABLE public.store_pages
  ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS demo_seed_key text;

ALTER TABLE public.blog_posts
  ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS demo_seed_key text;

-- Unique indexes (standard, non-partial: Postgres allows multiple NULLs and PostgREST ON CONFLICT matches them)
-- guarantee retry-safe, duplicate-free seeding per store
CREATE UNIQUE INDEX IF NOT EXISTS products_store_demo_seed_key_uidx
  ON public.products (store_id, demo_seed_key);

CREATE UNIQUE INDEX IF NOT EXISTS categories_store_demo_seed_key_uidx
  ON public.categories (store_id, demo_seed_key);

CREATE UNIQUE INDEX IF NOT EXISTS store_pages_store_demo_seed_key_uidx
  ON public.store_pages (store_id, demo_seed_key);

CREATE UNIQUE INDEX IF NOT EXISTS blog_posts_store_demo_seed_key_uidx
  ON public.blog_posts (store_id, demo_seed_key);

-- Fast lookup for filtering / removing demo products per store
CREATE INDEX IF NOT EXISTS products_store_is_demo_idx
  ON public.products (store_id, is_demo)
  WHERE is_demo = true;

-- Exclude untouched demo products from plan product limits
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
