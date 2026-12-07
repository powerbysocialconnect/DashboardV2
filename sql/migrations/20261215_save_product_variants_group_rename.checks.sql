-- Checks for 20261215_save_product_variants_group_rename.sql (apply it first). One transaction, ROLLED BACK; own fixture stores.
-- Safe on pixeocommerce-test and in `npm run db:dryrun`. NOTICE "PASS ..." per check.
BEGIN;

CREATE TEMP TABLE _chk (owner_id uuid, other_id uuid, store_id uuid, product_id uuid, hidden_product uuid);
GRANT ALL ON _chk TO PUBLIC;
CREATE TEMP TABLE _ids (label text, id uuid);
GRANT ALL ON _ids TO PUBLIC;
INSERT INTO _chk VALUES (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid());
INSERT INTO auth.users (id, email) SELECT owner_id, 'zz-spvr-owner-' || owner_id || '@example.test' FROM _chk;
INSERT INTO auth.users (id, email) SELECT other_id, 'zz-spvr-other-' || other_id || '@example.test' FROM _chk;
INSERT INTO public.stores (id, name, subdomain, owner_id, current_plan_name)
  SELECT store_id, 'zz spv rename', 'zz-spvr-' || left(store_id::text, 8), owner_id,
         (SELECT slug FROM public.plans ORDER BY max_products DESC NULLS LAST LIMIT 1)
  FROM _chk;
UPDATE public.stores SET access_mode = 'public', public_status = 'active', billing_status = 'active', is_disabled = false
 WHERE id = (SELECT store_id FROM _chk);
INSERT INTO public.products (id, store_id, name, price) SELECT product_id, store_id, 'Linen Shirt', 40 FROM _chk;


SELECT set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true) FROM _chk;
SET LOCAL ROLE authenticated;

-- 1. 2x2 matrix, then rename "Size" to "Sizes" by group id: same groups, same variants.
DO $$
DECLARE res jsonb; size_id uuid; colour_id uuid; payload jsonb;
BEGIN
  res := public.save_product_variants((SELECT product_id FROM _chk),
    '[{"name":"Colour","values":[{"value":"Clay"},{"value":"Sage"}]},{"name":"Size","values":[{"value":"S"},{"value":"M"}]}]',
    '[{"options":{"Colour":"Clay","Size":"S"},"sku":"CS","stock":3},{"options":{"Colour":"Clay","Size":"M"},"sku":"CM"},
      {"options":{"Colour":"Sage","Size":"S"},"sku":"SS"},{"options":{"Colour":"Sage","Size":"M"},"sku":"SM"}]');
  IF res->>'created' <> '4' THEN RAISE EXCEPTION 'FAIL first save %', res; END IF;
  INSERT INTO _ids SELECT sku, id FROM public.product_variants WHERE product_id = (SELECT product_id FROM _chk);
  SELECT id INTO size_id FROM public.product_option_groups WHERE product_id = (SELECT product_id FROM _chk) AND name = 'Size';
  SELECT id INTO colour_id FROM public.product_option_groups WHERE product_id = (SELECT product_id FROM _chk) AND name = 'Colour';
  SELECT jsonb_agg(jsonb_build_object('id', i.id, 'sku', i.label, 'stock', CASE i.label WHEN 'CS' THEN 3 ELSE 0 END,
           'options', jsonb_build_object('Colour', CASE WHEN i.label LIKE 'C%' THEN 'Clay' ELSE 'Sage' END,
                                         'Sizes', right(i.label, 1))))
    INTO payload FROM _ids i;
  res := public.save_product_variants((SELECT product_id FROM _chk),
    jsonb_build_array(
      jsonb_build_object('id', colour_id, 'name', 'Colour', 'values', '[{"value":"Clay"},{"value":"Sage"}]'::jsonb),
      jsonb_build_object('id', size_id, 'name', 'Sizes', 'values', '[{"value":"S"},{"value":"M"}]'::jsonb)),
    payload);
  IF res->>'created' <> '0' OR res->>'deleted' <> '0' OR res->>'updated' <> '4' THEN RAISE EXCEPTION 'FAIL rename %', res; END IF;
  IF (SELECT name FROM public.product_option_groups WHERE id = size_id) <> 'Sizes' THEN RAISE EXCEPTION 'FAIL group not renamed in place'; END IF;
  IF EXISTS (SELECT id FROM public.product_variants WHERE product_id = (SELECT product_id FROM _chk) EXCEPT SELECT id FROM _ids) THEN
    RAISE EXCEPTION 'FAIL variant ids changed on rename'; END IF;
  IF (SELECT stock FROM public.product_variants WHERE id = (SELECT id FROM _ids WHERE label = 'CS')) <> 3 THEN RAISE EXCEPTION 'FAIL stock lost'; END IF;
  RAISE NOTICE 'PASS renaming an option by id keeps the group, variant ids and data';
END $$;

-- 2. Add an option; Clay/S is sent with its id on Clay/S/Cotton: kept, links rewritten.
DO $$
DECLARE res jsonb; size_id uuid; colour_id uuid;
BEGIN
  SELECT id INTO size_id FROM public.product_option_groups WHERE product_id = (SELECT product_id FROM _chk) AND name = 'Sizes';
  SELECT id INTO colour_id FROM public.product_option_groups WHERE product_id = (SELECT product_id FROM _chk) AND name = 'Colour';
  res := public.save_product_variants((SELECT product_id FROM _chk),
    jsonb_build_array(
      jsonb_build_object('id', colour_id, 'name', 'Colour', 'values', '[{"value":"Clay"}]'::jsonb),
      jsonb_build_object('id', size_id, 'name', 'Sizes', 'values', '[{"value":"S"}]'::jsonb),
      '{"name":"Material","values":[{"value":"Cotton"},{"value":"Wool"}]}'::jsonb),
    jsonb_build_array(
      jsonb_build_object('id', (SELECT id FROM _ids WHERE label = 'CS'), 'sku', 'CS', 'stock', 3,
                         'options', '{"Colour":"Clay","Sizes":"S","Material":"Cotton"}'::jsonb),
      '{"options":{"Colour":"Clay","Sizes":"S","Material":"Wool"}}'::jsonb));
  IF res->>'created' <> '1' OR res->>'updated' <> '1' THEN RAISE EXCEPTION 'FAIL add option %', res; END IF;
  IF (SELECT string_agg(ov.value, ',' ORDER BY ov.value) FROM public.product_variant_options pvo
        JOIN public.product_option_values ov ON ov.id = pvo.option_value_id
       WHERE pvo.variant_id = (SELECT id FROM _ids WHERE label = 'CS')) <> 'Clay,Cotton,S' THEN
    RAISE EXCEPTION 'FAIL links not rewritten'; END IF;
  RAISE NOTICE 'PASS a variant sent with its id keeps that id when an option is added';
END $$;
RESET ROLE;

-- 3. An ordered variant is turned off once; later saves don't count it again.
INSERT INTO public.orders (id, store_id, total) SELECT gen_random_uuid(), store_id, 45 FROM _chk;
INSERT INTO public.order_items (order_id, product_id, variant_id, quantity, price)
  SELECT (SELECT id FROM public.orders WHERE store_id = c.store_id LIMIT 1), c.product_id, v.id, 1, 45
    FROM _chk c JOIN public.product_variants v ON v.product_id = c.product_id
   WHERE v.id <> (SELECT id FROM _ids WHERE label = 'CS') AND v.active
   LIMIT 1;
SELECT set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true) FROM _chk;
SET LOCAL ROLE authenticated;
DO $$
DECLARE res jsonb; res2 jsonb; groups jsonb; variants jsonb;
BEGIN
  groups := '[{"name":"Colour","values":[{"value":"Clay"}]},{"name":"Sizes","values":[{"value":"S"}]},{"name":"Material","values":[{"value":"Cotton"}]}]';
  variants := jsonb_build_array(jsonb_build_object('id', (SELECT id FROM _ids WHERE label = 'CS'),
                'options', '{"Colour":"Clay","Sizes":"S","Material":"Cotton"}'::jsonb));
  res := public.save_product_variants((SELECT product_id FROM _chk), groups, variants);
  res2 := public.save_product_variants((SELECT product_id FROM _chk), groups, variants);
  IF res->>'deactivated' <> '1' OR res2->>'deactivated' <> '0' THEN RAISE EXCEPTION 'FAIL deactivated count % %', res, res2; END IF;
  RAISE NOTICE 'PASS an ordered variant is reported as turned off once';
END $$;
RESET ROLE;

ROLLBACK;
