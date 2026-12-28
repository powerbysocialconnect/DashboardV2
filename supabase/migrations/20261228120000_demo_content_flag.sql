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

ALTER TABLE public.store_menus
  ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false;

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

-- 1. Enforce product quota on BOTH INSERT (non-demo) and UPDATE (is_demo true -> false),
--    and restrict setting is_demo = true to service_role / postgres only.
CREATE OR REPLACE FUNCTION public.enforce_store_product_quota() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
DECLARE
  v_ent RECORD;
  v_jwt_role text := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_is_service boolean := (
    current_user IN ('service_role', 'postgres', 'supabase_admin')
    OR v_jwt_role = 'service_role'
  );
BEGIN
  -- Prevent non-service callers from inserting is_demo = true or flipping false -> true
  -- (An unchanged UPDATE on an existing OLD.is_demo = true row keeps NEW.is_demo = true.)
  IF NEW.is_demo IS TRUE AND NOT v_is_service AND (TG_OP = 'INSERT' OR OLD.is_demo IS NOT TRUE) THEN
    NEW.is_demo := false;
    NEW.demo_seed_key := NULL;
  END IF;

  -- Service-role demo seed inserts bypass plan product quota (even on max_products = 0 plans)
  IF TG_OP = 'INSERT' AND NEW.is_demo IS TRUE THEN
    RETURN NEW;
  END IF;

  -- On UPDATE, only enforce quota when graduating a demo product (true -> false)
  IF TG_OP = 'UPDATE' THEN
    IF NOT (OLD.is_demo IS TRUE AND NEW.is_demo IS NOT TRUE) THEN
      RETURN NEW;
    END IF;
  END IF;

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
  BEFORE INSERT OR UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_store_product_quota();

-- 2. Auto-clear is_demo = false when an owner edits a demo category, page, or blog post,
--    so edited demo records are never deleted on theme switch and appear in sitemap.
CREATE OR REPLACE FUNCTION public.clear_demo_flag_on_edit() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
DECLARE
  v_jwt_role text := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_is_service boolean := (
    current_user IN ('service_role', 'postgres', 'supabase_admin')
    OR v_jwt_role = 'service_role'
  );
  v_changed boolean := false;
BEGIN
  IF NEW.is_demo IS TRUE AND NOT v_is_service AND (TG_OP = 'INSERT' OR OLD.is_demo IS NOT TRUE) THEN
    NEW.is_demo := false;
    NEW.demo_seed_key := NULL;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.is_demo IS TRUE AND NEW.is_demo IS TRUE THEN
    IF TG_TABLE_NAME = 'categories' THEN
      v_changed := (NEW.name IS DISTINCT FROM OLD.name)
        OR (NEW.slug IS DISTINCT FROM OLD.slug)
        OR (NEW.image_url IS DISTINCT FROM OLD.image_url);
    ELSIF TG_TABLE_NAME = 'store_pages' THEN
      v_changed := (NEW.title IS DISTINCT FROM OLD.title)
        OR (NEW.slug IS DISTINCT FROM OLD.slug)
        OR (NEW.content_json IS DISTINCT FROM OLD.content_json);
    ELSIF TG_TABLE_NAME = 'blog_posts' THEN
      v_changed := (NEW.title IS DISTINCT FROM OLD.title)
        OR (NEW.slug IS DISTINCT FROM OLD.slug)
        OR (NEW.summary IS DISTINCT FROM OLD.summary)
        OR (NEW.body_html IS DISTINCT FROM OLD.body_html)
        OR (NEW.cover_url IS DISTINCT FROM OLD.cover_url);
    END IF;

    IF v_changed THEN
      NEW.is_demo := false;
      NEW.demo_seed_key := NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_clear_demo_flag_categories ON public.categories;
CREATE TRIGGER trg_clear_demo_flag_categories
  BEFORE INSERT OR UPDATE ON public.categories
  FOR EACH ROW
  EXECUTE FUNCTION public.clear_demo_flag_on_edit();

DROP TRIGGER IF EXISTS trg_clear_demo_flag_store_pages ON public.store_pages;
CREATE TRIGGER trg_clear_demo_flag_store_pages
  BEFORE INSERT OR UPDATE ON public.store_pages
  FOR EACH ROW
  EXECUTE FUNCTION public.clear_demo_flag_on_edit();

DROP TRIGGER IF EXISTS trg_clear_demo_flag_blog_posts ON public.blog_posts;
CREATE TRIGGER trg_clear_demo_flag_blog_posts
  BEFORE INSERT OR UPDATE ON public.blog_posts
  FOR EACH ROW
  EXECUTE FUNCTION public.clear_demo_flag_on_edit();
