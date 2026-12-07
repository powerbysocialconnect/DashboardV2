-- Variants v2 (commerce parity, Phase 2). Additive.
--
-- * Reusable store attributes (Colour, Size…) with values and swatches; product options can link to them.
-- * Variant overrides: sale price, barcode, weight; variant cost in an owner-only table.
-- * Product modifiers: non-SKU add-ons (personalisation text, gift note, checkbox, select) with price deltas.
-- * order_items.modifiers: snapshot of what the shopper chose.
-- * save_product_variants(): one atomic save for options + variants that keeps variant ids stable
--   and never deletes a variant that has orders (it is deactivated instead).

BEGIN;

-- 1. Store attributes ------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_attributes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 60),
  display text NOT NULL DEFAULT 'buttons' CHECK (display IN ('buttons', 'dropdown', 'swatch')),
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS store_attributes_store_name_key ON public.store_attributes (store_id, lower(name));

CREATE TABLE IF NOT EXISTS public.store_attribute_values (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attribute_id uuid NOT NULL REFERENCES public.store_attributes(id) ON DELETE CASCADE,
  value text NOT NULL CHECK (length(trim(value)) BETWEEN 1 AND 60),
  swatch_hex text CHECK (swatch_hex IS NULL OR swatch_hex ~ '^#[0-9A-Fa-f]{6}$'),
  image_url text CHECK (image_url IS NULL OR image_url ~ '^https://'),
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS store_attribute_values_attr_value_key ON public.store_attribute_values (attribute_id, lower(value));

ALTER TABLE public.product_option_groups
  ADD COLUMN IF NOT EXISTS attribute_id uuid REFERENCES public.store_attributes(id) ON DELETE SET NULL;
ALTER TABLE public.product_option_values
  ADD COLUMN IF NOT EXISTS attribute_value_id uuid REFERENCES public.store_attribute_values(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS position integer NOT NULL DEFAULT 0;

-- 2. Variant overrides ---------------------------------------------------------------------
ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS sale_price numeric(12,2) CHECK (sale_price IS NULL OR sale_price >= 0),
  ADD COLUMN IF NOT EXISTS barcode text,
  ADD COLUMN IF NOT EXISTS weight numeric(10,3) CHECK (weight IS NULL OR weight >= 0),
  ADD COLUMN IF NOT EXISTS position integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.product_variant_costs (
  variant_id uuid PRIMARY KEY REFERENCES public.product_variants(id) ON DELETE CASCADE,
  cost numeric(12,2) CHECK (cost IS NULL OR cost >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Modifiers -------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_modifiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('text', 'textarea', 'checkbox', 'select')),
  label text NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 80),
  help_text text CHECK (help_text IS NULL OR length(help_text) <= 200),
  required boolean NOT NULL DEFAULT false,
  max_length integer NOT NULL DEFAULT 100 CHECK (max_length BETWEEN 1 AND 500),
  price_delta numeric(12,2) NOT NULL DEFAULT 0 CHECK (price_delta >= 0),
  options jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(options) = 'array' AND jsonb_array_length(options) <= 30),
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_product_modifiers_product ON public.product_modifiers (product_id);

ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS modifiers jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 4. RLS -------------------------------------------------------------------------------------
-- owns_store() is created by 20261210_shipping_v2; define here too so this file stands alone.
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

ALTER TABLE public.store_attributes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_attribute_values ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variant_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_modifiers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS store_attributes_owner_all ON public.store_attributes;
CREATE POLICY store_attributes_owner_all ON public.store_attributes FOR ALL TO authenticated
  USING (public.owns_store(store_id)) WITH CHECK (public.owns_store(store_id));
DROP POLICY IF EXISTS store_attributes_public_read ON public.store_attributes;
CREATE POLICY store_attributes_public_read ON public.store_attributes FOR SELECT
  USING (public.is_store_publicly_accessible(store_id));

DROP POLICY IF EXISTS store_attribute_values_owner_all ON public.store_attribute_values;
CREATE POLICY store_attribute_values_owner_all ON public.store_attribute_values FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.store_attributes a WHERE a.id = attribute_id AND public.owns_store(a.store_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.store_attributes a WHERE a.id = attribute_id AND public.owns_store(a.store_id)));
DROP POLICY IF EXISTS store_attribute_values_public_read ON public.store_attribute_values;
CREATE POLICY store_attribute_values_public_read ON public.store_attribute_values FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.store_attributes a WHERE a.id = attribute_id AND public.is_store_publicly_accessible(a.store_id)));

DROP POLICY IF EXISTS product_variant_costs_owner_all ON public.product_variant_costs;
CREATE POLICY product_variant_costs_owner_all ON public.product_variant_costs FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.product_variants v JOIN public.products p ON p.id = v.product_id
                  WHERE v.id = variant_id AND public.owns_store(p.store_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.product_variants v JOIN public.products p ON p.id = v.product_id
                  WHERE v.id = variant_id AND public.owns_store(p.store_id)));

DROP POLICY IF EXISTS product_modifiers_owner_all ON public.product_modifiers;
CREATE POLICY product_modifiers_owner_all ON public.product_modifiers FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND public.owns_store(p.store_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND public.owns_store(p.store_id)));
-- Public sees modifiers of products it can see (products RLS applies inside the subquery).
DROP POLICY IF EXISTS product_modifiers_public_read ON public.product_modifiers;
CREATE POLICY product_modifiers_public_read ON public.product_modifiers FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id));

REVOKE ALL ON public.product_variant_costs FROM anon;
GRANT SELECT ON public.store_attributes, public.store_attribute_values, public.product_modifiers TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.store_attributes, public.store_attribute_values,
  public.product_variant_costs, public.product_modifiers TO authenticated;
GRANT ALL ON public.store_attributes, public.store_attribute_values,
  public.product_variant_costs, public.product_modifiers TO service_role;

-- 5. Atomic options + variants save ----------------------------------------------------------
-- Order history check must not depend on the caller's order_items visibility.
CREATE OR REPLACE FUNCTION public.variant_has_orders(p_variant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.order_items oi WHERE oi.variant_id = p_variant_id);
$$;
REVOKE ALL ON FUNCTION public.variant_has_orders(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.variant_has_orders(uuid) TO authenticated, service_role;

-- p_groups:   [{ "name": "Colour", "attribute_id": uuid|null,
--                "values": [{ "value": "Clay", "attribute_value_id": uuid|null }] }]
-- p_variants: [{ "options": { "Colour": "Clay", "Size": "S" }, "sku", "price", "compare_at_price",
--                "sale_price", "stock", "image_url", "active", "is_default", "barcode", "weight",
--                "cost" (owner-only, optional; omit to leave unchanged, null to clear) }]
-- Runs as the caller (RLS applies): only the store owner/admin can save.
CREATE OR REPLACE FUNCTION public.save_product_variants(p_product_id uuid, p_groups jsonb, p_variants jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $$
DECLARE
  g jsonb;
  v jsonb;
  val jsonb;
  g_idx integer := 0;
  v_idx integer := 0;
  val_idx integer;
  v_group_id uuid;
  v_variant_id uuid;
  v_key text;
  v_created integer := 0;
  v_updated integer := 0;
  v_deactivated integer := 0;
  v_deleted integer := 0;
  r record;
BEGIN
  IF jsonb_typeof(COALESCE(p_groups, '[]'::jsonb)) <> 'array' OR jsonb_typeof(COALESCE(p_variants, '[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION 'groups and variants must be arrays' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(COALESCE(p_variants, '[]'::jsonb)) > 100 THEN
    RAISE EXCEPTION 'VARIANT_LIMIT: at most 100 variants per product' USING ERRCODE = '22023';
  END IF;

  -- Ownership: an owner can update their product; anyone else updates 0 rows.
  UPDATE public.products SET updated_at = now() WHERE id = p_product_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'product not found' USING ERRCODE = '42501';
  END IF;

  -- Key of every existing variant ("colour=Clay|size=S"), taken before options change.
  CREATE TEMP TABLE IF NOT EXISTS _spv_existing (id uuid, key text, matched boolean) ON COMMIT DROP;
  DELETE FROM _spv_existing WHERE true;
  INSERT INTO _spv_existing (id, key, matched)
    SELECT pv.id,
           COALESCE((SELECT string_agg(lower(og.name) || '=' || ov.value, '|' ORDER BY lower(og.name))
                       FROM public.product_variant_options pvo
                       JOIN public.product_option_values ov ON ov.id = pvo.option_value_id
                       JOIN public.product_option_groups og ON og.id = ov.option_group_id
                      WHERE pvo.variant_id = pv.id), ''),
           false
      FROM public.product_variants pv
     WHERE pv.product_id = p_product_id;

  -- Groups: keep by name, add new, drop missing (their values and variant links cascade).
  DELETE FROM public.product_option_groups og
   WHERE og.product_id = p_product_id
     AND lower(og.name) NOT IN (SELECT lower(x->>'name') FROM jsonb_array_elements(COALESCE(p_groups, '[]'::jsonb)) x);

  FOR g IN SELECT * FROM jsonb_array_elements(COALESCE(p_groups, '[]'::jsonb)) LOOP
    IF length(trim(COALESCE(g->>'name', ''))) = 0 THEN
      RAISE EXCEPTION 'option name is required' USING ERRCODE = '22023';
    END IF;
    SELECT id INTO v_group_id FROM public.product_option_groups
     WHERE product_id = p_product_id AND lower(name) = lower(g->>'name') LIMIT 1;
    IF v_group_id IS NULL THEN
      INSERT INTO public.product_option_groups (product_id, name, position, attribute_id)
        VALUES (p_product_id, trim(g->>'name'), g_idx, NULLIF(g->>'attribute_id', '')::uuid)
        RETURNING id INTO v_group_id;
    ELSE
      UPDATE public.product_option_groups
         SET name = trim(g->>'name'), position = g_idx, attribute_id = NULLIF(g->>'attribute_id', '')::uuid
       WHERE id = v_group_id;
    END IF;

    DELETE FROM public.product_option_values ov
     WHERE ov.option_group_id = v_group_id
       AND ov.value NOT IN (SELECT trim(x->>'value') FROM jsonb_array_elements(COALESCE(g->'values', '[]'::jsonb)) x);

    val_idx := 0;
    FOR val IN SELECT * FROM jsonb_array_elements(COALESCE(g->'values', '[]'::jsonb)) LOOP
      IF length(trim(COALESCE(val->>'value', ''))) = 0 THEN
        RAISE EXCEPTION 'option value is required' USING ERRCODE = '22023';
      END IF;
      UPDATE public.product_option_values
         SET position = val_idx, attribute_value_id = NULLIF(val->>'attribute_value_id', '')::uuid
       WHERE option_group_id = v_group_id AND value = trim(val->>'value');
      IF NOT FOUND THEN
        INSERT INTO public.product_option_values (option_group_id, value, position, attribute_value_id)
          VALUES (v_group_id, trim(val->>'value'), val_idx, NULLIF(val->>'attribute_value_id', '')::uuid);
      END IF;
      val_idx := val_idx + 1;
    END LOOP;
    g_idx := g_idx + 1;
    v_group_id := NULL;
  END LOOP;

  FOR v IN SELECT * FROM jsonb_array_elements(COALESCE(p_variants, '[]'::jsonb)) LOOP
    SELECT COALESCE(string_agg(lower(e.key) || '=' || trim(e.value), '|' ORDER BY lower(e.key)), '')
      INTO v_key FROM jsonb_each_text(COALESCE(v->'options', '{}'::jsonb)) e;

    SELECT id INTO v_variant_id FROM _spv_existing WHERE key = v_key AND NOT matched LIMIT 1;

    IF v_variant_id IS NULL THEN
      INSERT INTO public.product_variants
        (product_id, sku, price, compare_at_price, sale_price, stock, image_url, active, is_default, barcode, weight, position)
      VALUES (
        p_product_id,
        NULLIF(trim(v->>'sku'), ''),
        NULLIF(v->>'price', '')::numeric,
        NULLIF(v->>'compare_at_price', '')::numeric,
        NULLIF(v->>'sale_price', '')::numeric,
        COALESCE(NULLIF(v->>'stock', '')::integer, 0),
        NULLIF(v->>'image_url', ''),
        COALESCE((v->>'active')::boolean, true),
        COALESCE((v->>'is_default')::boolean, false),
        NULLIF(trim(v->>'barcode'), ''),
        NULLIF(v->>'weight', '')::numeric,
        v_idx
      ) RETURNING id INTO v_variant_id;
      INSERT INTO public.product_variant_options (variant_id, option_value_id)
        SELECT v_variant_id, ov.id
          FROM jsonb_each_text(COALESCE(v->'options', '{}'::jsonb)) e
          JOIN public.product_option_groups og ON og.product_id = p_product_id AND lower(og.name) = lower(e.key)
          JOIN public.product_option_values ov ON ov.option_group_id = og.id AND ov.value = trim(e.value);
      v_created := v_created + 1;
    ELSE
      UPDATE public.product_variants SET
        sku = NULLIF(trim(v->>'sku'), ''),
        price = NULLIF(v->>'price', '')::numeric,
        compare_at_price = NULLIF(v->>'compare_at_price', '')::numeric,
        sale_price = NULLIF(v->>'sale_price', '')::numeric,
        stock = COALESCE(NULLIF(v->>'stock', '')::integer, 0),
        image_url = NULLIF(v->>'image_url', ''),
        active = COALESCE((v->>'active')::boolean, true),
        is_default = COALESCE((v->>'is_default')::boolean, false),
        barcode = NULLIF(trim(v->>'barcode'), ''),
        weight = NULLIF(v->>'weight', '')::numeric,
        position = v_idx,
        updated_at = now()
      WHERE id = v_variant_id;
      UPDATE _spv_existing SET matched = true WHERE id = v_variant_id;
      v_updated := v_updated + 1;
    END IF;

    IF v ? 'cost' THEN
      IF v->>'cost' IS NULL OR v->>'cost' = '' THEN
        DELETE FROM public.product_variant_costs WHERE variant_id = v_variant_id;
      ELSE
        INSERT INTO public.product_variant_costs (variant_id, cost, updated_at)
          VALUES (v_variant_id, (v->>'cost')::numeric, now())
          ON CONFLICT (variant_id) DO UPDATE SET cost = EXCLUDED.cost, updated_at = now();
      END IF;
    END IF;

    v_variant_id := NULL;
    v_idx := v_idx + 1;
  END LOOP;

  -- Variants no longer in the matrix: keep (inactive) if any order references them, else delete.
  FOR r IN SELECT e.id FROM _spv_existing e WHERE NOT e.matched LOOP
    IF public.variant_has_orders(r.id) THEN
      UPDATE public.product_variants SET active = false, is_default = false, updated_at = now() WHERE id = r.id;
      v_deactivated := v_deactivated + 1;
    ELSE
      DELETE FROM public.product_variants WHERE id = r.id;
      v_deleted := v_deleted + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('created', v_created, 'updated', v_updated, 'deactivated', v_deactivated, 'deleted', v_deleted);
END;
$$;

REVOKE ALL ON FUNCTION public.save_product_variants(uuid, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_product_variants(uuid, jsonb, jsonb) TO authenticated, service_role;

COMMIT;
