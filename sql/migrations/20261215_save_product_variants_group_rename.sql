-- save_product_variants: rename option groups by id, keep variants by id.
-- Builds on 20261214_save_product_variants_safeupdate.sql. Changes:
--  1. p_groups[].id (optional): a group sent with its id is renamed in place BEFORE existing
--     variant keys are taken, so renaming "Size" to "Sizes" keeps every variant (and its id).
--     Swaps (A<->B) go through a temporary name. Groups that are being removed are moved to a
--     temporary name first, so a rename can take their old name.
--  2. p_variants[].id (optional): a variant whose options changed (option added or removed)
--     is matched by id before the option key, and its option links are rewritten.
--  3. "deactivated" counts only variants that were still active (re-saving no longer reports
--     the same ordered variant every time).
-- Callers without ids behave exactly as before. Safe to re-run.

BEGIN;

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
  v_id uuid;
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

  -- Groups not kept (not sent by id, and not sent by name without an id) get out of the way.
  UPDATE public.product_option_groups og
     SET name = '__spv_drop_' || og.id::text
   WHERE og.product_id = p_product_id
     AND NOT EXISTS (
       SELECT 1 FROM jsonb_array_elements(COALESCE(p_groups, '[]'::jsonb)) x
        WHERE (NULLIF(x->>'id', '') IS NOT NULL AND (x->>'id')::uuid = og.id)
           OR (NULLIF(x->>'id', '') IS NULL AND lower(trim(x->>'name')) = lower(og.name)));

  -- Renames by id, through a temporary name so swapped names don't collide.
  UPDATE public.product_option_groups og
     SET name = '__spv_' || og.id::text
    FROM jsonb_array_elements(COALESCE(p_groups, '[]'::jsonb)) x
   WHERE og.product_id = p_product_id
     AND NULLIF(x->>'id', '') IS NOT NULL
     AND og.id = (x->>'id')::uuid
     AND og.name <> trim(x->>'name');
  UPDATE public.product_option_groups og
     SET name = trim(x->>'name')
    FROM jsonb_array_elements(COALESCE(p_groups, '[]'::jsonb)) x
   WHERE og.product_id = p_product_id
     AND NULLIF(x->>'id', '') IS NOT NULL
     AND og.id = (x->>'id')::uuid
     AND og.name = '__spv_' || og.id::text;

  -- Key of every existing variant ("colour=Clay|size=S"), taken after renames, before values change.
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

    -- Same variant by id first (its options may have changed), else by option key.
    v_id := NULLIF(v->>'id', '')::uuid;
    IF v_id IS NOT NULL THEN
      SELECT id INTO v_variant_id FROM _spv_existing WHERE id = v_id AND NOT matched;
    END IF;
    IF v_variant_id IS NULL THEN
      SELECT id INTO v_variant_id FROM _spv_existing WHERE key = v_key AND NOT matched LIMIT 1;
    END IF;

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
      -- Options may differ from before (matched by id): rewrite the links.
      DELETE FROM public.product_variant_options WHERE variant_id = v_variant_id;
      INSERT INTO public.product_variant_options (variant_id, option_value_id)
        SELECT v_variant_id, ov.id
          FROM jsonb_each_text(COALESCE(v->'options', '{}'::jsonb)) e
          JOIN public.product_option_groups og ON og.product_id = p_product_id AND lower(og.name) = lower(e.key)
          JOIN public.product_option_values ov ON ov.option_group_id = og.id AND ov.value = trim(e.value);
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
      UPDATE public.product_variants SET active = false, is_default = false, updated_at = now()
       WHERE id = r.id AND active;
      IF FOUND THEN
        v_deactivated := v_deactivated + 1;
      END IF;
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
