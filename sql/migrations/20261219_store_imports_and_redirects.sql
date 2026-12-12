-- Store Import (Shopify / WooCommerce / Wix / CSV) + Store Redirects + Customer Marketing Consent.
-- Additive migration; TEST DB first; live apply requires explicit founder approval.

BEGIN;

-- 0. Ensure owns_store() exists so migration stands alone
CREATE OR REPLACE FUNCTION public.owns_store(p_store_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.stores s WHERE s.id = p_store_id AND s.owner_id = auth.uid())
         OR public.is_admin();
$$;
REVOKE ALL ON FUNCTION public.owns_store(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.owns_store(uuid) TO authenticated, service_role;

-- 1. store_imports ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('shopify', 'woocommerce', 'wix', 'csv')),
  method text NOT NULL CHECK (method IN ('link', 'csv')),
  status text NOT NULL DEFAULT 'ready'
    CHECK (status IN ('checking', 'ready', 'running', 'paused', 'completed', 'failed', 'undone')),
  source_url text NULL,
  file_name text NULL,
  duplicate_mode text NOT NULL DEFAULT 'skip' CHECK (duplicate_mode IN ('skip', 'update')),
  publish_immediately boolean NOT NULL DEFAULT false,
  total_items integer NOT NULL DEFAULT 0 CHECK (total_items >= 0),
  processed_items integer NOT NULL DEFAULT 0 CHECK (processed_items >= 0),
  created_count integer NOT NULL DEFAULT 0 CHECK (created_count >= 0),
  updated_count integer NOT NULL DEFAULT 0 CHECK (updated_count >= 0),
  skipped_count integer NOT NULL DEFAULT 0 CHECK (skipped_count >= 0),
  failed_count integer NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  images_uploaded integer NOT NULL DEFAULT 0 CHECK (images_uploaded >= 0),
  redirects_created integer NOT NULL DEFAULT 0 CHECK (redirects_created >= 0),
  warnings jsonb NOT NULL DEFAULT '[]'::jsonb,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  started_at timestamptz NULL,
  finished_at timestamptz NULL,
  undone_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_store_imports_store_status
  ON public.store_imports (store_id, status, created_at DESC);

-- 2. store_import_items ----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_import_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  import_id uuid NOT NULL REFERENCES public.store_imports(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  external_key text NOT NULL,
  item_type text NOT NULL DEFAULT 'product' CHECK (item_type IN ('product', 'customer', 'page')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'created', 'updated', 'skipped', 'failed')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_entity_id uuid NULL,
  error_message text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (import_id, item_type, external_key)
);

CREATE INDEX IF NOT EXISTS idx_store_import_items_pending
  ON public.store_import_items (import_id, status, position);

-- 3. store_redirects -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_redirects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  from_path text NOT NULL CHECK (from_path ~ '^/' AND length(from_path) <= 300),
  to_path text NOT NULL CHECK (to_path ~ '^/' AND length(to_path) <= 300),
  import_id uuid NULL REFERENCES public.store_imports(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, from_path)
);

CREATE INDEX IF NOT EXISTS idx_store_redirects_store_from
  ON public.store_redirects (store_id, from_path);

-- 4. Additive import_id + customer consent columns -------------------------------------------
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS import_id uuid NULL REFERENCES public.store_imports(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_products_import_id
  ON public.products (import_id) WHERE import_id IS NOT NULL;

ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS import_id uuid NULL REFERENCES public.store_imports(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS parent_id uuid NULL REFERENCES public.categories(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_categories_import_id
  ON public.categories (import_id) WHERE import_id IS NOT NULL;

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS marketing_consent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS marketing_consent_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS marketing_consent_source text NULL,
  ADD COLUMN IF NOT EXISTS import_id uuid NULL REFERENCES public.store_imports(id) ON DELETE SET NULL;

-- 5. updated_at trigger ----------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.touch_store_imports_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_store_imports_updated_at ON public.store_imports;
CREATE TRIGGER trg_store_imports_updated_at
  BEFORE UPDATE ON public.store_imports
  FOR EACH ROW EXECUTE FUNCTION public.touch_store_imports_updated_at();

DROP TRIGGER IF EXISTS trg_store_import_items_updated_at ON public.store_import_items;
CREATE TRIGGER trg_store_import_items_updated_at
  BEFORE UPDATE ON public.store_import_items
  FOR EACH ROW EXECUTE FUNCTION public.touch_store_imports_updated_at();

-- 6. RLS & Grants ----------------------------------------------------------------------------
ALTER TABLE public.store_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_import_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_redirects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS store_imports_owner_all ON public.store_imports;
CREATE POLICY store_imports_owner_all ON public.store_imports
  FOR ALL TO authenticated
  USING (public.owns_store(store_id))
  WITH CHECK (public.owns_store(store_id));

DROP POLICY IF EXISTS store_import_items_owner_all ON public.store_import_items;
CREATE POLICY store_import_items_owner_all ON public.store_import_items
  FOR ALL TO authenticated
  USING (public.owns_store(store_id))
  WITH CHECK (public.owns_store(store_id));

DROP POLICY IF EXISTS store_redirects_owner_all ON public.store_redirects;
CREATE POLICY store_redirects_owner_all ON public.store_redirects
  FOR ALL TO authenticated
  USING (public.owns_store(store_id))
  WITH CHECK (public.owns_store(store_id));

DROP POLICY IF EXISTS store_redirects_public_read ON public.store_redirects;
CREATE POLICY store_redirects_public_read ON public.store_redirects
  FOR SELECT
  USING (public.is_store_publicly_accessible(store_id));

REVOKE ALL ON public.store_imports, public.store_import_items, public.store_redirects FROM anon;
GRANT SELECT ON public.store_redirects TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.store_imports, public.store_import_items, public.store_redirects TO authenticated;
GRANT ALL ON public.store_imports, public.store_import_items, public.store_redirects TO service_role;

COMMIT;
