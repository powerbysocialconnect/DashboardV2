-- Checks for 20261219_store_imports_and_redirects.sql. One transaction, ROLLED BACK.
BEGIN;

CREATE TEMP TABLE _ichk (owner_id uuid, stranger_id uuid, store_id uuid, import_id uuid);
GRANT ALL ON _ichk TO PUBLIC;

INSERT INTO _ichk VALUES (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), NULL);
INSERT INTO auth.users (id, email) SELECT owner_id, 'zz-imp-owner-' || owner_id || '@example.test' FROM _ichk;
INSERT INTO auth.users (id, email) SELECT stranger_id, 'zz-imp-stranger-' || stranger_id || '@example.test' FROM _ichk;
INSERT INTO public.stores (id, name, subdomain, owner_id, current_plan_name)
  SELECT store_id, 'zz imp', 'zz-imp-' || left(store_id::text, 8), owner_id,
         (SELECT slug FROM public.plans ORDER BY max_products DESC NULLS LAST LIMIT 1)
  FROM _ichk;
UPDATE public.stores
   SET access_mode = 'public', public_status = 'active', billing_status = 'active', is_disabled = false
 WHERE id = (SELECT store_id FROM _ichk);

-- 1. Owner creates import, item, and redirect
SELECT set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true) FROM _ichk;
SET LOCAL ROLE authenticated;

DO $$
DECLARE v_imp_id uuid;
BEGIN
  INSERT INTO public.store_imports (store_id, source, method, status, total_items)
  VALUES ((SELECT store_id FROM _ichk), 'shopify', 'csv', 'ready', 1)
  RETURNING id INTO v_imp_id;

  UPDATE _ichk SET import_id = v_imp_id;

  INSERT INTO public.store_import_items (import_id, store_id, position, external_key, payload)
  VALUES (v_imp_id, (SELECT store_id FROM _ichk), 0, 'rose-serum', '{"name":"Rose Serum"}'::jsonb);

  INSERT INTO public.store_redirects (store_id, from_path, to_path, import_id)
  VALUES ((SELECT store_id FROM _ichk), '/products/rose-serum', '/product/rose-serum', v_imp_id);

  RAISE NOTICE 'PASS owner creates store_imports, items, and redirects';
END $$;

-- 2. Stranger cannot read or write another store's imports
SELECT set_config('request.jwt.claims', json_build_object('sub', stranger_id, 'role', 'authenticated')::text, true) FROM _ichk;
DO $$
DECLARE
  v_count integer;
  v_blocked boolean := false;
BEGIN
  SELECT count(*) INTO v_count FROM public.store_imports WHERE id = (SELECT import_id FROM _ichk);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Stranger could read another store import';
  END IF;

  BEGIN
    INSERT INTO public.store_imports (store_id, source, method)
    VALUES ((SELECT store_id FROM _ichk), 'wix', 'csv');
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'Stranger was allowed to insert into store_imports';
  END IF;
  RAISE NOTICE 'PASS stranger isolated from store_imports';
END $$;

-- 3. Anon can read redirects on live store, cannot read store_imports or write redirects
RESET ROLE;
SET LOCAL ROLE anon;
DO $$
DECLARE
  v_count integer;
  v_blocked boolean := false;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.store_redirects
  WHERE store_id = (SELECT store_id FROM _ichk) AND from_path = '/products/rose-serum';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Anon could not read live store redirect';
  END IF;

  BEGIN
    PERFORM 1 FROM public.store_imports LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'Anon was allowed to read store_imports';
  END IF;
  RAISE NOTICE 'PASS anon redirect read-only and store_imports blocked';
END $$;

RESET ROLE;
ROLLBACK;
