-- Checks for 20261211_product_tabs.sql. One transaction, ROLLED BACK; own fixture stores.
BEGIN;

CREATE TEMP TABLE _chk (owner_id uuid, other_id uuid, store_id uuid, product_id uuid);
GRANT ALL ON _chk TO PUBLIC;
INSERT INTO _chk VALUES (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid());
INSERT INTO auth.users (id, email) SELECT owner_id, 'zz-tabs-owner-' || owner_id || '@example.test' FROM _chk;
INSERT INTO auth.users (id, email) SELECT other_id, 'zz-tabs-other-' || other_id || '@example.test' FROM _chk;
INSERT INTO public.stores (id, name, subdomain, owner_id, current_plan_name)
  SELECT store_id, 'zz tabs', 'zz-tabs-' || left(store_id::text, 8), owner_id,
         (SELECT slug FROM public.plans ORDER BY max_products DESC NULLS LAST LIMIT 1)
  FROM _chk;
UPDATE public.stores SET access_mode = 'public', public_status = 'active', billing_status = 'active', is_disabled = false
 WHERE id = (SELECT store_id FROM _chk);
INSERT INTO public.products (id, store_id, name, price) SELECT product_id, store_id, 'Linen Shirt', 40 FROM _chk;

-- 1. Seeding.
DO $$ BEGIN
  IF (SELECT array_agg(key ORDER BY position) FROM public.store_product_tabs WHERE store_id = (SELECT store_id FROM _chk))
     <> ARRAY['details','materials','size_fit','shipping_returns'] THEN RAISE EXCEPTION 'FAIL new store not seeded'; END IF;
  IF EXISTS (SELECT 1 FROM public.stores s WHERE NOT EXISTS (SELECT 1 FROM public.store_product_tabs t WHERE t.store_id = s.id)) THEN
    RAISE EXCEPTION 'FAIL an existing store has no tabs'; END IF;
  RAISE NOTICE 'PASS every store has the 4 standard tabs';
END $$;

-- 2. Constraints.
DO $$ BEGIN
  BEGIN
    INSERT INTO public.product_tab_overrides (product_id, tab_key) SELECT product_id, 'custom-abc' FROM _chk;
    RAISE EXCEPTION 'FAIL custom tab without title accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.store_product_tabs (store_id, key, title) SELECT store_id, 'custom-x', 'X' FROM _chk;
    RAISE EXCEPTION 'FAIL store tab with custom- key accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE public.store_product_tabs SET body_html = repeat('a', 102401) WHERE store_id = (SELECT store_id FROM _chk) AND key = 'details';
    RAISE EXCEPTION 'FAIL body over 100 KB accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  RAISE NOTICE 'PASS custom tabs need a title, store keys are clean, bodies max 100 KB';
END $$;

-- 3. Owner writes; other users cannot.
SELECT set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true) FROM _chk;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  UPDATE public.store_product_tabs SET body_html = '<p>Free UK returns</p>' WHERE key = 'shipping_returns' AND store_id = (SELECT store_id FROM _chk);
  UPDATE public.store_product_tabs SET enabled = false WHERE key = 'size_fit' AND store_id = (SELECT store_id FROM _chk);
  INSERT INTO public.product_tab_overrides (product_id, tab_key, body_html) SELECT product_id, 'materials', '<p>100% linen</p>' FROM _chk;
  INSERT INTO public.product_tab_overrides (product_id, tab_key, title, body_html, position) SELECT product_id, 'custom-care', 'Care', '<p>Cool wash</p>', 9 FROM _chk;
  RAISE NOTICE 'PASS owner edits store tabs and product overrides';
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('sub', other_id, 'role', 'authenticated')::text, true) FROM _chk;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  UPDATE public.store_product_tabs SET title = 'Hacked' WHERE store_id = (SELECT store_id FROM _chk);
  IF EXISTS (SELECT 1 FROM public.store_product_tabs WHERE title = 'Hacked') THEN RAISE EXCEPTION 'FAIL other user renamed tabs'; END IF;
  BEGIN
    INSERT INTO public.product_tab_overrides (product_id, tab_key, hidden) SELECT product_id, 'details', true FROM _chk;
    RAISE EXCEPTION 'FAIL other user added an override';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE NOTICE 'PASS other users cannot change my tabs';
END $$;
RESET ROLE;

-- 4. Public reads: enabled tabs only, overrides of visible products.
SET LOCAL ROLE anon;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.store_product_tabs WHERE store_id = (SELECT store_id FROM _chk)) <> 3 THEN
    RAISE EXCEPTION 'FAIL anon should see 3 enabled tabs, saw %', (SELECT count(*) FROM public.store_product_tabs WHERE store_id = (SELECT store_id FROM _chk)); END IF;
  IF (SELECT count(*) FROM public.product_tab_overrides WHERE product_id = (SELECT product_id FROM _chk)) <> 2 THEN
    RAISE EXCEPTION 'FAIL anon cannot read overrides'; END IF;
  RAISE NOTICE 'PASS storefront reads enabled tabs and product overrides';
END $$;
RESET ROLE;

ROLLBACK;
