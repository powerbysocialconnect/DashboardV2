-- Custom storefront content (Driptonia first). ADDITIVE ONLY. NOT APPLIED: needs founder approval.
-- Dry-run with the supabase-live-migration-safety steps before applying (storefront reads + owner saves must still work).

BEGIN;

-- 1. Per-product overrides. Existing products policies (owner ALL + public read via is_store_publicly_accessible)
--    are whole-row, so they already cover this column; verified against pg_policies on 2026-12-06 (read-only).
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS custom_content jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_custom_content_size;
ALTER TABLE public.products
  ADD CONSTRAINT products_custom_content_size CHECK (pg_column_size(custom_content) < 65536);

-- 2. Store-wide content (global defaults, header/footer/trust row).
CREATE TABLE IF NOT EXISTS public.store_custom_content (
  store_id   uuid PRIMARY KEY REFERENCES public.stores(id) ON DELETE CASCADE,
  schema_key text NOT NULL,
  content    jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NULL,
  CONSTRAINT store_custom_content_size CHECK (pg_column_size(content) < 65536)
);

ALTER TABLE public.store_custom_content ENABLE ROW LEVEL SECURITY;

-- Browser roles can only read. Writes go through the dashboard API (service role).
REVOKE ALL ON public.store_custom_content FROM anon, authenticated;
GRANT SELECT ON public.store_custom_content TO anon, authenticated;
GRANT ALL ON public.store_custom_content TO service_role;

-- Owner or admin: SELECT only. There is deliberately NO insert/update/delete policy: owners must not write
-- from the browser (that would skip server-side validation). The dashboard API writes with the service role,
-- which bypasses RLS. Rows go with the store via ON DELETE CASCADE.
DROP POLICY IF EXISTS "store_custom_content_owner_select" ON public.store_custom_content;
CREATE POLICY "store_custom_content_owner_select" ON public.store_custom_content
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_custom_content.store_id AND s.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );
DROP POLICY IF EXISTS "store_custom_content_owner_insert" ON public.store_custom_content;
DROP POLICY IF EXISTS "store_custom_content_owner_update" ON public.store_custom_content;

-- Public (storefront) read: same gate the products table uses.
DROP POLICY IF EXISTS "store_custom_content_public_select" ON public.store_custom_content;
CREATE POLICY "store_custom_content_public_select" ON public.store_custom_content
  FOR SELECT USING (public.is_store_publicly_accessible(store_id));

-- 3. products.custom_content is writable by the service role only. Live grants give anon/authenticated
--    INSERT/UPDATE on products and the owner policies cover every column, so a trigger enforces it (a column
--    REVOKE would not survive table-level grants). SECURITY INVOKER: current_user is the calling role.
CREATE OR REPLACE FUNCTION public.guard_products_custom_content()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF current_user IN ('service_role', 'postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.custom_content IS DISTINCT FROM '{}'::jsonb THEN
      RAISE EXCEPTION 'products.custom_content can only be set through the dashboard API' USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.custom_content IS DISTINCT FROM OLD.custom_content THEN
    RAISE EXCEPTION 'products.custom_content can only be changed through the dashboard API' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS products_guard_custom_content ON public.products;
CREATE TRIGGER products_guard_custom_content
  BEFORE INSERT OR UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.guard_products_custom_content();

COMMIT;

-- Rollback (manual): DROP TRIGGER products_guard_custom_content ON public.products; DROP FUNCTION public.guard_products_custom_content(); DROP TABLE public.store_custom_content; ALTER TABLE public.products DROP COLUMN custom_content;
