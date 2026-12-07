-- Checks for 20261208_product_fields_v2.sql. Runs inside a transaction that is ROLLED BACK,
-- with its own fixture store, so it is safe on the test project and in `npm run db:dryrun`.
-- Prints NOTICE "PASS ..." per check; any failure raises an exception.
BEGIN;

CREATE TEMP TABLE _chk (owner_id uuid, other_id uuid, store_id uuid);
GRANT ALL ON _chk TO PUBLIC;
INSERT INTO _chk VALUES (gen_random_uuid(), gen_random_uuid(), gen_random_uuid());

INSERT INTO auth.users (id, email) SELECT owner_id, 'zz-owner-' || owner_id || '@example.test' FROM _chk;
INSERT INTO auth.users (id, email) SELECT other_id, 'zz-other-' || other_id || '@example.test' FROM _chk;
INSERT INTO public.stores (id, name, subdomain, owner_id, current_plan_name)
  SELECT store_id, 'zz check store', 'zz-check-' || left(store_id::text, 8), owner_id,
         (SELECT slug FROM public.plans ORDER BY max_products DESC NULLS LAST LIMIT 1)
  FROM _chk;
-- New stores start password-locked; open this one so the public read policy applies.
UPDATE public.stores SET access_mode = 'public', public_status = 'active', billing_status = 'active', is_disabled = false
 WHERE id = (SELECT store_id FROM _chk);

-- 1. Insert paths: old dashboard (active only) and new (status) both end up consistent.
INSERT INTO public.products (store_id, name, price, active) SELECT store_id, 'Petal Milk Serum', 20, false FROM _chk;
INSERT INTO public.products (store_id, name, price) SELECT store_id, 'Petal Milk Serum', 22 FROM _chk;
INSERT INTO public.products (store_id, name, price, status) SELECT store_id, 'Archived Thing', 5, 'archived' FROM _chk;
INSERT INTO public.products (store_id, name, price, visibility) SELECT store_id, 'Hidden Thing', 5, 'hidden' FROM _chk;
INSERT INTO public.products (store_id, name, price, visibility) SELECT store_id, 'Link Only', 5, 'catalog_hidden' FROM _chk;
INSERT INTO public.products (store_id, name, price) SELECT store_id, '!!!', 5 FROM _chk;

DO $$ BEGIN
  IF (SELECT count(*) FROM public.products p JOIN _chk c ON c.store_id = p.store_id
       WHERE p.name = 'Petal Milk Serum' AND p.active = false AND p.status = 'draft') <> 1 THEN
    RAISE EXCEPTION 'FAIL insert with active=false did not become draft';
  END IF;
  IF (SELECT count(*) FROM public.products p JOIN _chk c ON c.store_id = p.store_id
       WHERE p.name = 'Archived Thing' AND p.active = false AND p.status = 'archived') <> 1 THEN
    RAISE EXCEPTION 'FAIL insert with status=archived did not set active=false';
  END IF;
  RAISE NOTICE 'PASS insert keeps active and status in sync';
END $$;

-- 2. Handles: generated, unique per store, fallback for punctuation-only names.
DO $$ BEGIN
  IF (SELECT array_agg(handle ORDER BY handle) FROM public.products p JOIN _chk c ON c.store_id = p.store_id
       WHERE p.name = 'Petal Milk Serum') <> ARRAY['petal-milk-serum', 'petal-milk-serum-2'] THEN
    RAISE EXCEPTION 'FAIL handles not unique-suffixed: %', (SELECT array_agg(handle) FROM public.products p JOIN _chk c ON c.store_id = p.store_id WHERE p.name = 'Petal Milk Serum');
  END IF;
  IF (SELECT handle FROM public.products p JOIN _chk c ON c.store_id = p.store_id WHERE p.name = '!!!') <> 'product' THEN
    RAISE EXCEPTION 'FAIL punctuation-only name did not get handle "product"';
  END IF;
  BEGIN
    UPDATE public.products SET handle = 'petal-milk-serum'
     WHERE name = 'Archived Thing' AND store_id = (SELECT store_id FROM _chk);
    RAISE EXCEPTION 'FAIL duplicate handle in one store was allowed';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  BEGIN
    UPDATE public.products SET handle = 'Bad Handle'
     WHERE name = 'Archived Thing' AND store_id = (SELECT store_id FROM _chk);
    RAISE EXCEPTION 'FAIL invalid handle format was allowed';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  RAISE NOTICE 'PASS handles generated, unique per store, format enforced';
END $$;

-- 3. Update paths: status drives active; active drives status (archived kept when turned off).
UPDATE public.products SET status = 'active' WHERE name = 'Archived Thing' AND store_id = (SELECT store_id FROM _chk);
UPDATE public.products SET active = false WHERE name = 'Archived Thing' AND store_id = (SELECT store_id FROM _chk);
DO $$ BEGIN
  IF (SELECT status FROM public.products WHERE name = 'Archived Thing' AND store_id = (SELECT store_id FROM _chk)) <> 'draft' THEN
    RAISE EXCEPTION 'FAIL active=false on an active product did not give draft';
  END IF;
END $$;
UPDATE public.products SET status = 'archived' WHERE name = 'Archived Thing' AND store_id = (SELECT store_id FROM _chk);
UPDATE public.products SET active = false, name = 'Archived Thing' WHERE name = 'Archived Thing' AND store_id = (SELECT store_id FROM _chk);
DO $$ BEGIN
  IF (SELECT status FROM public.products WHERE name = 'Archived Thing' AND store_id = (SELECT store_id FROM _chk)) <> 'archived' THEN
    RAISE EXCEPTION 'FAIL archived product lost archived status';
  END IF;
  RAISE NOTICE 'PASS updates keep active and status in sync';
END $$;

-- 4. Field checks.
DO $$ BEGIN
  BEGIN
    UPDATE public.products SET status = 'live' WHERE store_id = (SELECT store_id FROM _chk);
    RAISE EXCEPTION 'FAIL status=live accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    UPDATE public.products SET sale_starts_at = '2026-12-20', sale_ends_at = '2026-12-10' WHERE store_id = (SELECT store_id FROM _chk);
    RAISE EXCEPTION 'FAIL sale window ending before it starts accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    UPDATE public.products SET low_stock_threshold = -1 WHERE store_id = (SELECT store_id FROM _chk);
    RAISE EXCEPTION 'FAIL negative low-stock threshold accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  RAISE NOTICE 'PASS status, sale window and threshold checks';
END $$;

-- 5. Public read: only active + not hidden.
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SET LOCAL ROLE anon;
DO $$
DECLARE v_names text[];
BEGIN
  SELECT array_agg(name ORDER BY name) INTO v_names FROM public.products WHERE store_id = (SELECT store_id FROM _chk);
  IF v_names IS DISTINCT FROM ARRAY['!!!', 'Link Only', 'Petal Milk Serum'] THEN
    RAISE EXCEPTION 'FAIL anon sees %', v_names;
  END IF;
  RAISE NOTICE 'PASS anon reads active products incl. link-only, not draft/archived/hidden';
END $$;

-- 6. Cost per item: anon cannot read; owner can; other users cannot.
DO $$ BEGIN
  BEGIN
    PERFORM 1 FROM public.product_costs LIMIT 1;
    RAISE EXCEPTION 'FAIL anon can select product_costs';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS anon has no access to product_costs';
  END;
END $$;
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true) FROM _chk;
SET LOCAL ROLE authenticated;
INSERT INTO public.product_costs (product_id, cost_per_item)
  SELECT id, 12.34 FROM public.products WHERE store_id = (SELECT store_id FROM _chk) AND name = '!!!';
DO $$ BEGIN
  IF (SELECT count(*) FROM public.product_costs) <> 1 THEN
    RAISE EXCEPTION 'FAIL owner cannot read own product cost';
  END IF;
  -- Owner still sees drafts/hidden through the owner policy.
  IF (SELECT count(*) FROM public.products WHERE store_id = (SELECT store_id FROM _chk)) <> 6 THEN
    RAISE EXCEPTION 'FAIL owner does not see all own products';
  END IF;
  RAISE NOTICE 'PASS owner writes and reads own costs and sees all own products';
END $$;
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', other_id, 'role', 'authenticated')::text, true) FROM _chk;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.product_costs) <> 0 THEN
    RAISE EXCEPTION 'FAIL another user can read product costs';
  END IF;
  BEGIN
    INSERT INTO public.product_costs (product_id, cost_per_item)
      SELECT id, 1 FROM public.products WHERE store_id = (SELECT store_id FROM _chk) AND name = 'Link Only';
    RAISE EXCEPTION 'FAIL another user inserted a cost';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'PASS other users cannot read or write costs';
END $$;
RESET ROLE;

ROLLBACK;
