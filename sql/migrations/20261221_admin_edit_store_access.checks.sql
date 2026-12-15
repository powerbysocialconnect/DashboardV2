-- Checks for 20261221_admin_edit_store_access.sql. One transaction, ROLLED BACK.
-- Covers: admin can save, another user cannot, and each save lands in the right store's History.
BEGIN;

CREATE TEMP TABLE _c (owner_id uuid DEFAULT gen_random_uuid(), other_id uuid DEFAULT gen_random_uuid(),
                      admin_id uuid DEFAULT gen_random_uuid(), store_id uuid DEFAULT gen_random_uuid(),
                      cat_id uuid DEFAULT gen_random_uuid(), product_id uuid DEFAULT gen_random_uuid(),
                      attr_id uuid DEFAULT gen_random_uuid(), profile_id uuid DEFAULT gen_random_uuid(),
                      zone_id uuid DEFAULT gen_random_uuid());
INSERT INTO _c DEFAULT VALUES;
GRANT SELECT ON _c TO authenticated;

INSERT INTO auth.users (id, email)
  SELECT u, 'zz-adm-' || u || '@example.test' FROM _c, LATERAL unnest(ARRAY[owner_id, other_id, admin_id]) u;
INSERT INTO public.profiles (id, email, full_name, is_admin) SELECT u, 'zz-' || u || '@example.test', 'zz test', false FROM _c, LATERAL unnest(ARRAY[owner_id, other_id]) u
  ON CONFLICT (id) DO UPDATE SET is_admin = false;
INSERT INTO public.profiles (id, email, full_name, is_admin) SELECT admin_id, 'zz-' || admin_id || '@example.test', 'zz test', true FROM _c
  ON CONFLICT (id) DO UPDATE SET is_admin = true;
INSERT INTO public.plans (slug, track, display_name, max_products)
  VALUES ('premium-store', 'store', 'Premium Store', NULL) ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.stores (id, name, subdomain, owner_id, current_plan_name)
  SELECT store_id, 'zz adm', 'zz-adm-' || left(store_id::text, 8), owner_id, 'premium-store' FROM _c;

SET LOCAL ROLE authenticated;
DO $$
DECLARE c record; n int; t text;
BEGIN
  SELECT * INTO c FROM _c;

  -- The owner saves: allowed, and never logged.
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', c.owner_id, 'role', 'authenticated')::text, true);
  INSERT INTO public.categories (id, store_id, name, slug) VALUES (c.cat_id, c.store_id, 'zz', 'zz-cat');

  -- The admin saves in every table, including the ones without a store_id.
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', c.admin_id, 'role', 'authenticated')::text, true);
  INSERT INTO public.products (id, store_id, name, price) VALUES (c.product_id, c.store_id, 'zz product', 1);
  INSERT INTO public.product_categories (product_id, category_id) VALUES (c.product_id, c.cat_id);
  INSERT INTO public.product_modifiers (product_id, kind, label) VALUES (c.product_id, 'text', 'Engraving');
  INSERT INTO public.store_attributes (id, store_id, name) VALUES (c.attr_id, c.store_id, 'zz colour');
  INSERT INTO public.store_attribute_values (attribute_id, value) VALUES (c.attr_id, 'Clay');
  INSERT INTO public.shipping_profiles (id, store_id, name) VALUES (c.profile_id, c.store_id, 'zz profile');
  INSERT INTO public.shipping_zones (id, profile_id, name, countries) VALUES (c.zone_id, c.profile_id, 'UK', ARRAY['GB']);
  INSERT INTO public.shipping_rates (zone_id, name, kind, amount) VALUES (c.zone_id, 'Post', 'flat', 3);
  UPDATE public.shipping_rates SET amount = 4 WHERE zone_id = c.zone_id;
  UPDATE public.shipping_rates SET amount = 5 WHERE zone_id = c.zone_id;

  -- Another signed-in user cannot touch any of it.
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', c.other_id, 'role', 'authenticated')::text, true);
  FOREACH t IN ARRAY ARRAY['products', 'product_categories', 'product_modifiers', 'store_attributes',
                           'store_attribute_values', 'shipping_profiles', 'shipping_zones', 'shipping_rates'] LOOP
    EXECUTE format('DELETE FROM public.%I', t);
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 0 THEN RAISE EXCEPTION 'FAIL another user deleted % row(s) from %', n, t; END IF;
  END LOOP;
  RAISE NOTICE 'PASS another signed-in user cannot change products, attributes or shipping';

  -- Deleting parents also removes their children. It must not fail.
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', c.admin_id, 'role', 'authenticated')::text, true);
  DELETE FROM public.products WHERE id = c.product_id;
  DELETE FROM public.store_attributes WHERE id = c.attr_id;
  DELETE FROM public.shipping_profiles WHERE id = c.profile_id;
  RAISE NOTICE 'PASS an admin can save and delete in every table';
END $$;
RESET ROLE;

DO $$
DECLARE c record; w text; n int;
BEGIN
  SELECT * INTO c FROM _c;
  FOREACH w IN ARRAY ARRAY['Products: added', 'Product Categories: added', 'Product Modifiers: added',
    'Store Attributes: added', 'Store Attribute Values: added', 'Shipping Profiles: added',
    'Shipping Zones: added', 'Shipping Rates: added', 'Shipping Rates: changed',
    'Products: removed', 'Store Attributes: removed', 'Shipping Profiles: removed'] LOOP
    SELECT count(*) INTO n FROM public.store_admin_actions a
      WHERE a.store_id = c.store_id AND a.admin_user_id = c.admin_id AND a.action_details ->> 'what' = w;
    IF n <> 1 THEN RAISE EXCEPTION 'FAIL History has % line(s) for "%", want 1', n, w; END IF;
  END LOOP;
  SELECT count(*) INTO n FROM public.store_admin_actions WHERE store_id = c.store_id AND admin_user_id <> c.admin_id;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL an owner or other user was logged'; END IF;
  RAISE NOTICE 'PASS every admin save is in the right store''s History once, owner saves are not';
END $$;

ROLLBACK;
