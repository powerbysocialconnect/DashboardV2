-- Checks for 20261209_variants_v2.sql. One transaction, ROLLED BACK; own fixture stores.
-- Safe on pixeocommerce-test and in `npm run db:dryrun`. NOTICE "PASS ..." per check.
BEGIN;

CREATE TEMP TABLE _chk (owner_id uuid, other_id uuid, store_id uuid, product_id uuid, hidden_product uuid);
GRANT ALL ON _chk TO PUBLIC;
CREATE TEMP TABLE _ids (label text, id uuid);
GRANT ALL ON _ids TO PUBLIC;
INSERT INTO _chk VALUES (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid());
INSERT INTO auth.users (id, email) SELECT owner_id, 'zz-var-owner-' || owner_id || '@example.test' FROM _chk;
INSERT INTO auth.users (id, email) SELECT other_id, 'zz-var-other-' || other_id || '@example.test' FROM _chk;
INSERT INTO public.stores (id, name, subdomain, owner_id, current_plan_name)
  SELECT store_id, 'zz var', 'zz-var-' || left(store_id::text, 8), owner_id,
         (SELECT slug FROM public.plans ORDER BY max_products DESC NULLS LAST LIMIT 1)
  FROM _chk;
UPDATE public.stores SET access_mode = 'public', public_status = 'active', billing_status = 'active', is_disabled = false
 WHERE id = (SELECT store_id FROM _chk);
INSERT INTO public.products (id, store_id, name, price) SELECT product_id, store_id, 'Linen Shirt', 40 FROM _chk;

-- 1. Owner saves a 2x2 matrix through the RPC.
SELECT set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true) FROM _chk;
SET LOCAL ROLE authenticated;
DO $$
DECLARE res jsonb;
BEGIN
  res := public.save_product_variants((SELECT product_id FROM _chk),
    '[{"name":"Colour","values":[{"value":"Clay"},{"value":"Sage"}]},{"name":"Size","values":[{"value":"S"},{"value":"M"}]}]',
    '[{"options":{"Colour":"Clay","Size":"S"},"price":40,"stock":3,"cost":12},
      {"options":{"Colour":"Clay","Size":"M"},"price":40,"stock":2},
      {"options":{"Colour":"Sage","Size":"S"},"price":42,"stock":0,"sale_price":35},
      {"options":{"Colour":"Sage","Size":"M"},"price":42,"stock":5}]');
  IF res->>'created' <> '4' THEN RAISE EXCEPTION 'FAIL first save %', res; END IF;
  IF (SELECT count(*) FROM public.product_variant_options pvo JOIN public.product_variants v ON v.id = pvo.variant_id
       WHERE v.product_id = (SELECT product_id FROM _chk)) <> 8 THEN RAISE EXCEPTION 'FAIL option links'; END IF;
  IF (SELECT cost FROM public.product_variant_costs) <> 12 THEN RAISE EXCEPTION 'FAIL variant cost'; END IF;
  INSERT INTO _ids SELECT 'before', id FROM public.product_variants WHERE product_id = (SELECT product_id FROM _chk);
  RAISE NOTICE 'PASS owner saves options, variants, links and cost in one call';
END $$;

-- 2. Re-save the same matrix (option keys in another order, new prices): ids stay the same.
DO $$
DECLARE res jsonb;
BEGIN
  res := public.save_product_variants((SELECT product_id FROM _chk),
    '[{"name":"Colour","values":[{"value":"Clay"},{"value":"Sage"}]},{"name":"Size","values":[{"value":"S"},{"value":"M"}]}]',
    '[{"options":{"Size":"S","Colour":"Clay"},"price":45,"stock":3},
      {"options":{"Size":"M","Colour":"Clay"},"price":45,"stock":2},
      {"options":{"Size":"S","Colour":"Sage"},"price":45,"stock":0},
      {"options":{"Size":"M","Colour":"Sage"},"price":45,"stock":5}]');
  IF res->>'updated' <> '4' OR res->>'created' <> '0' THEN RAISE EXCEPTION 'FAIL re-save %', res; END IF;
  IF EXISTS (SELECT id FROM public.product_variants WHERE product_id = (SELECT product_id FROM _chk)
             EXCEPT SELECT id FROM _ids WHERE label = 'before') THEN RAISE EXCEPTION 'FAIL variant ids changed'; END IF;
  IF (SELECT count(*) FROM public.product_variants WHERE product_id = (SELECT product_id FROM _chk) AND price = 45) <> 4 THEN
    RAISE EXCEPTION 'FAIL prices not updated'; END IF;
  IF (SELECT count(*) FROM public.product_variant_costs) <> 1 THEN RAISE EXCEPTION 'FAIL cost dropped when omitted'; END IF;
  RAISE NOTICE 'PASS re-save keeps variant ids (cart lines and order links stay valid)';
END $$;
RESET ROLE;

-- 3. A variant with an order is deactivated, not deleted, when it leaves the matrix.
INSERT INTO public.orders (id, store_id, total) SELECT gen_random_uuid(), store_id, 45 FROM _chk;
INSERT INTO public.order_items (order_id, product_id, variant_id, quantity, price)
  SELECT (SELECT id FROM public.orders WHERE store_id = c.store_id LIMIT 1), c.product_id, v.id, 1, 45
    FROM _chk c JOIN public.product_variants v ON v.product_id = c.product_id
    JOIN public.product_variant_options pvo ON pvo.variant_id = v.id
    JOIN public.product_option_values ov ON ov.id = pvo.option_value_id AND ov.value = 'Clay'
    JOIN public.product_variant_options pvo2 ON pvo2.variant_id = v.id
    JOIN public.product_option_values ov2 ON ov2.id = pvo2.option_value_id AND ov2.value = 'S';
SELECT set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true) FROM _chk;
SET LOCAL ROLE authenticated;
DO $$
DECLARE res jsonb;
BEGIN
  res := public.save_product_variants((SELECT product_id FROM _chk),
    '[{"name":"Colour","values":[{"value":"Sage"}]},{"name":"Size","values":[{"value":"S"},{"value":"M"}]}]',
    '[{"options":{"Colour":"Sage","Size":"S"},"price":45},{"options":{"Colour":"Sage","Size":"M"},"price":45}]');
  IF res->>'deactivated' <> '1' OR res->>'deleted' <> '1' OR res->>'updated' <> '2' THEN RAISE EXCEPTION 'FAIL shrink %', res; END IF;
  IF (SELECT count(*) FROM public.product_variants WHERE product_id = (SELECT product_id FROM _chk) AND active = false) <> 1 THEN
    RAISE EXCEPTION 'FAIL ordered variant not kept'; END IF;
  RAISE NOTICE 'PASS ordered variant is kept inactive; unordered one is deleted';
END $$;
RESET ROLE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.order_items oi JOIN _chk c ON c.product_id = oi.product_id WHERE oi.variant_id IS NULL) THEN
    RAISE EXCEPTION 'FAIL order lost its variant link'; END IF;
  RAISE NOTICE 'PASS order history keeps its variant';
END $$;

-- 4. Limits and ownership.
SELECT set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true) FROM _chk;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    PERFORM public.save_product_variants((SELECT product_id FROM _chk), '[]',
      (SELECT jsonb_agg(jsonb_build_object('options', jsonb_build_object('N', i::text))) FROM generate_series(1, 101) i));
    RAISE EXCEPTION 'FAIL 101 variants accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  RAISE NOTICE 'PASS at most 100 variants per product';
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('sub', other_id, 'role', 'authenticated')::text, true) FROM _chk;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  BEGIN
    PERFORM public.save_product_variants((SELECT product_id FROM _chk), '[]', '[]');
    RAISE EXCEPTION 'FAIL other user saved variants';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  IF (SELECT count(*) FROM public.product_variant_costs) <> 0 THEN RAISE EXCEPTION 'FAIL other user sees costs'; END IF;
  BEGIN
    INSERT INTO public.product_modifiers (product_id, kind, label) SELECT product_id, 'text', 'Hijack' FROM _chk;
    RAISE EXCEPTION 'FAIL other user added a modifier';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.store_attributes (store_id, name) SELECT store_id, 'Hijack' FROM _chk;
    RAISE EXCEPTION 'FAIL other user added an attribute';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE NOTICE 'PASS other users cannot save variants, read costs, or add modifiers/attributes';
END $$;
RESET ROLE;

-- 5. Attributes, modifiers, public reads.
SELECT set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true) FROM _chk;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  INSERT INTO public.store_attributes (store_id, name, display) SELECT store_id, 'Colour', 'swatch' FROM _chk;
  INSERT INTO public.store_attribute_values (attribute_id, value, swatch_hex)
    SELECT id, 'Clay', '#B5654A' FROM public.store_attributes WHERE name = 'Colour';
  BEGIN
    INSERT INTO public.store_attributes (store_id, name) SELECT store_id, 'colour' FROM _chk;
    RAISE EXCEPTION 'FAIL duplicate attribute name accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.store_attribute_values (attribute_id, value, swatch_hex)
      SELECT id, 'Bad', 'red' FROM public.store_attributes WHERE name = 'Colour';
    RAISE EXCEPTION 'FAIL bad swatch accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  INSERT INTO public.product_modifiers (product_id, kind, label, required, max_length, price_delta)
    SELECT product_id, 'text', 'Monogram', false, 3, 5 FROM _chk;
  BEGIN
    INSERT INTO public.product_modifiers (product_id, kind, label, price_delta) SELECT product_id, 'text', 'Neg', -1 FROM _chk;
    RAISE EXCEPTION 'FAIL negative price delta accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  RAISE NOTICE 'PASS owner manages attributes and modifiers; bad values rejected';
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.product_modifiers m JOIN _chk c ON c.product_id = m.product_id) <> 1 THEN
    RAISE EXCEPTION 'FAIL anon cannot read modifiers of a public product'; END IF;
  IF (SELECT count(*) FROM public.store_attribute_values) < 1 THEN RAISE EXCEPTION 'FAIL anon cannot read swatches'; END IF;
  BEGIN
    PERFORM 1 FROM public.product_variant_costs LIMIT 1;
    RAISE EXCEPTION 'FAIL anon can read variant costs';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.save_product_variants((SELECT product_id FROM _chk), '[]', '[]');
    RAISE EXCEPTION 'FAIL anon can call save_product_variants';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE NOTICE 'PASS anon reads modifiers and swatches, never costs or the save RPC';
END $$;
RESET ROLE;

-- 6. order_items.modifiers default.
DO $$ BEGIN
  IF (SELECT modifiers FROM public.order_items oi JOIN _chk c ON c.product_id = oi.product_id LIMIT 1) <> '[]'::jsonb THEN
    RAISE EXCEPTION 'FAIL order_items.modifiers default'; END IF;
  RAISE NOTICE 'PASS order_items.modifiers defaults to []';
END $$;

ROLLBACK;
