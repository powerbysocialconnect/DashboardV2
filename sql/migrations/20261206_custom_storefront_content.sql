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

-- Owner or admin: select / insert / update. No delete policy (rows go with the store via ON DELETE CASCADE).
DROP POLICY IF EXISTS "store_custom_content_owner_select" ON public.store_custom_content;
CREATE POLICY "store_custom_content_owner_select" ON public.store_custom_content
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_custom_content.store_id AND s.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );

DROP POLICY IF EXISTS "store_custom_content_owner_insert" ON public.store_custom_content;
CREATE POLICY "store_custom_content_owner_insert" ON public.store_custom_content
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_custom_content.store_id AND s.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );

DROP POLICY IF EXISTS "store_custom_content_owner_update" ON public.store_custom_content;
CREATE POLICY "store_custom_content_owner_update" ON public.store_custom_content
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_custom_content.store_id AND s.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_custom_content.store_id AND s.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );

-- Public (storefront) read: same gate the products table uses.
DROP POLICY IF EXISTS "store_custom_content_public_select" ON public.store_custom_content;
CREATE POLICY "store_custom_content_public_select" ON public.store_custom_content
  FOR SELECT USING (public.is_store_publicly_accessible(store_id));

COMMIT;

-- Rollback (manual): DROP TABLE public.store_custom_content; ALTER TABLE public.products DROP COLUMN custom_content;
