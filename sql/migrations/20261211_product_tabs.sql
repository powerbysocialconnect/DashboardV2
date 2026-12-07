-- Product tabs (commerce parity, Phase 4). Additive.
--
-- * store_product_tabs: store-level tabs (Details, Materials, Size & Fit, Shipping & Returns, plus
--   any the merchant adds) with a default body, order and on/off.
-- * product_tab_overrides: per product, rename / replace body / hide / reorder a store tab, or add a
--   product-only tab (tab_key 'custom-<uuid>').
-- Bodies are HTML. They are sanitised when rendered (lib/products/sanitizeProductHtml.ts); the
-- dashboard also sanitises before saving. Existing custom_content tab text keeps working as a fallback.

BEGIN;

CREATE TABLE IF NOT EXISTS public.store_product_tabs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  key text NOT NULL CHECK (key ~ '^[a-z0-9][a-z0-9_-]{0,63}$' AND key NOT LIKE 'custom-%'),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 60),
  body_html text NOT NULL DEFAULT '' CHECK (octet_length(body_html) <= 102400),
  position integer NOT NULL DEFAULT 0,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, key)
);

CREATE TABLE IF NOT EXISTS public.product_tab_overrides (
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  tab_key text NOT NULL CHECK (tab_key ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  title text CHECK (title IS NULL OR length(trim(title)) BETWEEN 1 AND 60),
  body_html text CHECK (body_html IS NULL OR octet_length(body_html) <= 102400),
  hidden boolean NOT NULL DEFAULT false,
  position integer,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (product_id, tab_key),
  -- A product-only tab needs its own title.
  CHECK (tab_key NOT LIKE 'custom-%' OR title IS NOT NULL)
);

-- Seed the four standard tabs for every store, and for new stores.
CREATE OR REPLACE FUNCTION public.seed_store_product_tabs(p_store_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  INSERT INTO public.store_product_tabs (store_id, key, title, position, enabled)
  VALUES (p_store_id, 'details', 'Details', 0, true),
         (p_store_id, 'materials', 'Materials', 1, true),
         (p_store_id, 'size_fit', 'Size & Fit', 2, true),
         (p_store_id, 'shipping_returns', 'Shipping & Returns', 3, true)
  ON CONFLICT (store_id, key) DO NOTHING;
$$;
REVOKE ALL ON FUNCTION public.seed_store_product_tabs(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.stores_seed_product_tabs()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  PERFORM public.seed_store_product_tabs(NEW.id);
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS stores_seed_product_tabs ON public.stores;
CREATE TRIGGER stores_seed_product_tabs AFTER INSERT ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.stores_seed_product_tabs();

SELECT public.seed_store_product_tabs(s.id) FROM public.stores s;

-- owns_store() also lives in 20261209/20261210; repeated so this file stands alone.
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

ALTER TABLE public.store_product_tabs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_tab_overrides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS store_product_tabs_owner_all ON public.store_product_tabs;
CREATE POLICY store_product_tabs_owner_all ON public.store_product_tabs FOR ALL TO authenticated
  USING (public.owns_store(store_id)) WITH CHECK (public.owns_store(store_id));
DROP POLICY IF EXISTS store_product_tabs_public_read ON public.store_product_tabs;
CREATE POLICY store_product_tabs_public_read ON public.store_product_tabs FOR SELECT
  USING (enabled AND public.is_store_publicly_accessible(store_id));

DROP POLICY IF EXISTS product_tab_overrides_owner_all ON public.product_tab_overrides;
CREATE POLICY product_tab_overrides_owner_all ON public.product_tab_overrides FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND public.owns_store(p.store_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND public.owns_store(p.store_id)));
-- Public sees overrides of products it can see (products RLS applies inside the subquery).
DROP POLICY IF EXISTS product_tab_overrides_public_read ON public.product_tab_overrides;
CREATE POLICY product_tab_overrides_public_read ON public.product_tab_overrides FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id));

GRANT SELECT ON public.store_product_tabs, public.product_tab_overrides TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.store_product_tabs, public.product_tab_overrides TO authenticated;
GRANT ALL ON public.store_product_tabs, public.product_tab_overrides TO service_role;

COMMIT;
