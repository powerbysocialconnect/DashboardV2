-- Product fields v2 (commerce parity, Phase 1). Additive; nothing is dropped.
--
-- * Lifecycle: status draft | active | archived. `active` stays the column every storefront query
--   filters on and is kept in sync with `status` by a trigger, so existing code keeps working.
-- * Visibility: visible | catalog_hidden (direct link only) | hidden (nowhere, not buyable).
-- * Scheduled sale price, tax class (information only for now), inventory policy (backorders),
--   low-stock threshold, track-inventory flag, product type (physical | digital).
-- * Readable URLs: products.handle, unique per store, generated from the name on insert.
-- * Cost per item lives in an owner-only table (product_costs) so it can never reach the
--   storefront through `select *` or the public read policy.
-- * Public read of products is limited to status = 'active' and visibility <> 'hidden'.

BEGIN;

-- 1. Columns ---------------------------------------------------------------------------------
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS product_type text NOT NULL DEFAULT 'physical',
  ADD COLUMN IF NOT EXISTS sale_price numeric(12,2),
  ADD COLUMN IF NOT EXISTS sale_starts_at timestamptz,
  ADD COLUMN IF NOT EXISTS sale_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS tax_class text NOT NULL DEFAULT 'standard',
  ADD COLUMN IF NOT EXISTS inventory_policy text NOT NULL DEFAULT 'deny',
  ADD COLUMN IF NOT EXISTS low_stock_threshold integer,
  ADD COLUMN IF NOT EXISTS track_inventory boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS handle text;

-- 2. Back-fill status / visibility from today's data (`active` is the source of truth today) --
UPDATE public.products
   SET status = CASE
                  WHEN COALESCE(active, true) THEN 'active'
                  WHEN status = 'archived' THEN 'archived'
                  ELSE 'draft'
                END
 WHERE status IS NULL
    OR status NOT IN ('draft', 'active', 'archived')
    OR (status = 'active') IS DISTINCT FROM COALESCE(active, true);

UPDATE public.products
   SET visibility = 'visible'
 WHERE visibility IS NULL OR visibility NOT IN ('visible', 'catalog_hidden', 'hidden');

UPDATE public.products SET active = true WHERE active IS NULL;

ALTER TABLE public.products
  ALTER COLUMN status SET DEFAULT 'active',
  ALTER COLUMN status SET NOT NULL,
  ALTER COLUMN visibility SET DEFAULT 'visible',
  ALTER COLUMN visibility SET NOT NULL,
  ALTER COLUMN active SET DEFAULT true,
  ALTER COLUMN active SET NOT NULL;

-- 3. Checks ------------------------------------------------------------------------------------
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_status_check;
ALTER TABLE public.products ADD CONSTRAINT products_status_check
  CHECK (status IN ('draft', 'active', 'archived'));
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_visibility_check;
ALTER TABLE public.products ADD CONSTRAINT products_visibility_check
  CHECK (visibility IN ('visible', 'catalog_hidden', 'hidden'));
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_product_type_check;
ALTER TABLE public.products ADD CONSTRAINT products_product_type_check
  CHECK (product_type IN ('physical', 'digital'));
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_tax_class_check;
ALTER TABLE public.products ADD CONSTRAINT products_tax_class_check
  CHECK (tax_class IN ('standard', 'reduced', 'zero', 'exempt'));
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_inventory_policy_check;
ALTER TABLE public.products ADD CONSTRAINT products_inventory_policy_check
  CHECK (inventory_policy IN ('deny', 'continue'));
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_low_stock_threshold_check;
ALTER TABLE public.products ADD CONSTRAINT products_low_stock_threshold_check
  CHECK (low_stock_threshold IS NULL OR low_stock_threshold >= 0);
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_sale_price_check;
ALTER TABLE public.products ADD CONSTRAINT products_sale_price_check
  CHECK (sale_price IS NULL OR sale_price >= 0);
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_sale_window_check;
ALTER TABLE public.products ADD CONSTRAINT products_sale_window_check
  CHECK (sale_starts_at IS NULL OR sale_ends_at IS NULL OR sale_ends_at > sale_starts_at);
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_handle_format_check;
ALTER TABLE public.products ADD CONSTRAINT products_handle_format_check
  CHECK (handle IS NULL OR (handle ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(handle) <= 120
         AND handle !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'));

-- 4. Handles ---------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.product_handle_base(p_name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(
    NULLIF(
      left(
        trim(both '-' from regexp_replace(lower(COALESCE(p_name, '')), '[^a-z0-9]+', '-', 'g')),
        100
      ),
      ''
    ),
    'product'
  );
$$;

CREATE OR REPLACE FUNCTION public.unique_product_handle(p_store_id uuid, p_base text, p_exclude_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_base text := trim(both '-' from left(COALESCE(NULLIF(p_base, ''), 'product'), 100));
  v_candidate text := v_base;
  v_n integer := 1;
BEGIN
  WHILE EXISTS (
    SELECT 1 FROM public.products
     WHERE store_id IS NOT DISTINCT FROM p_store_id
       AND handle = v_candidate
       AND id IS DISTINCT FROM p_exclude_id
  ) LOOP
    v_n := v_n + 1;
    v_candidate := v_base || '-' || v_n;
  END LOOP;
  RETURN v_candidate;
END;
$$;

REVOKE ALL ON FUNCTION public.unique_product_handle(uuid, text, uuid) FROM PUBLIC;

-- Back-fill handles, oldest first so the original product keeps the plain handle.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT id, store_id, name FROM public.products WHERE handle IS NULL ORDER BY created_at NULLS FIRST, id LOOP
    UPDATE public.products
       SET handle = public.unique_product_handle(r.store_id, public.product_handle_base(r.name), r.id)
     WHERE id = r.id;
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS products_store_handle_key
  ON public.products (store_id, handle) WHERE handle IS NOT NULL;

-- 5. Trigger: keep active <-> status in sync, fill handle --------------------------------------
CREATE OR REPLACE FUNCTION public.products_v2_before_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Legacy values written by older code and seeds.
  IF NEW.visibility = 'public' THEN NEW.visibility := 'visible'; END IF;
  IF NEW.visibility = 'private' THEN NEW.visibility := 'hidden'; END IF;

  IF TG_OP = 'INSERT' THEN
    -- Older dashboard code inserts `active` only; the status default is 'active'.
    IF NEW.active IS FALSE AND NEW.status = 'active' THEN
      NEW.status := 'draft';
    END IF;
    NEW.active := (NEW.status = 'active');
  ELSE
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      NEW.active := (NEW.status = 'active');
    ELSIF NEW.active IS DISTINCT FROM OLD.active THEN
      NEW.status := CASE
                      WHEN NEW.active THEN 'active'
                      WHEN OLD.status = 'archived' THEN 'archived'
                      ELSE 'draft'
                    END;
    END IF;
  END IF;

  IF NEW.handle IS NULL OR NEW.handle = '' THEN
    NEW.handle := public.unique_product_handle(NEW.store_id, public.product_handle_base(NEW.name), NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS products_v2_before_write ON public.products;
CREATE TRIGGER products_v2_before_write
  BEFORE INSERT OR UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.products_v2_before_write();

-- 6. Owner-only cost per item --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_costs (
  product_id uuid PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  cost_per_item numeric(12,2) CHECK (cost_per_item IS NULL OR cost_per_item >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.product_costs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "product_costs_owner_all" ON public.product_costs;
CREATE POLICY "product_costs_owner_all" ON public.product_costs
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.products p JOIN public.stores s ON s.id = p.store_id
     WHERE p.id = product_costs.product_id
       AND (s.owner_id = auth.uid() OR public.is_admin())
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.products p JOIN public.stores s ON s.id = p.store_id
     WHERE p.id = product_costs.product_id
       AND (s.owner_id = auth.uid() OR public.is_admin())
  ));

REVOKE ALL ON public.product_costs FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_costs TO authenticated;
GRANT ALL ON public.product_costs TO service_role;

-- 7. Public read: only live, non-hidden products ----------------------------------------------
DROP POLICY IF EXISTS "Public can read products" ON public.products;
CREATE POLICY "Public can read products" ON public.products
  FOR SELECT TO public
  USING (
    public.is_store_publicly_accessible(store_id)
    AND status = 'active'
    AND visibility <> 'hidden'
  );

CREATE INDEX IF NOT EXISTS idx_products_store_status_visibility
  ON public.products (store_id, status, visibility);

COMMIT;
