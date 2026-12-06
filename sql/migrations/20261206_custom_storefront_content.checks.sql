-- Post-apply checks for 20261206_custom_storefront_content.sql. Run AFTER the founder approves and applies the migration.
-- Everything happens in one transaction that is ROLLED BACK: no data is left behind. Needs a role that can SET ROLE
-- (postgres / SQL editor). Prints NOTICE "PASS ..." per check; any failure raises an exception and aborts.
-- Uses the Driptonia store (id below) and its real owner; the test product exists only inside the transaction.
BEGIN;

CREATE TEMP TABLE _chk (store_id uuid, owner_id uuid, product_id uuid);
GRANT ALL ON _chk TO PUBLIC;
INSERT INTO _chk
  SELECT s.id, s.owner_id, gen_random_uuid()
  FROM public.stores s
  WHERE s.id = '4bc18a65-32c9-4008-922a-9b0c9a390797' OR s.subdomain = 'driptonia-test'
  ORDER BY (s.id = '4bc18a65-32c9-4008-922a-9b0c9a390797') DESC
  LIMIT 1;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM _chk) THEN RAISE EXCEPTION 'Driptonia store not found'; END IF;
END $$;

-- Fixture as the service role (what the dashboard API uses).
SET LOCAL ROLE service_role;
INSERT INTO public.products (id, store_id, name, price, stock, active)
  SELECT product_id, store_id, 'zz-check product', 10, 1, true FROM _chk;

-- 1. dashboard PUT still saves: service role writes custom_content and the store-wide row.
UPDATE public.products SET custom_content = '{"badge":"sale"}'::jsonb WHERE id = (SELECT product_id FROM _chk);
INSERT INTO public.store_custom_content (store_id, schema_key, content)
  SELECT store_id, 'driptonia', '{"header":{"wordmark":"X"}}'::jsonb FROM _chk
  ON CONFLICT (store_id) DO UPDATE SET content = EXCLUDED.content;
DO $$ BEGIN
  IF (SELECT custom_content->>'badge' FROM public.products WHERE id = (SELECT product_id FROM _chk)) <> 'sale' THEN
    RAISE EXCEPTION 'FAIL service role could not save custom_content';
  END IF;
  RAISE NOTICE 'PASS dashboard PUT (service role) saves products.custom_content and store_custom_content';
END $$;
RESET ROLE;

-- 2. authenticated owner: normal product save works, custom_content write is rejected, direct store content write rejected.
SELECT set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true) FROM _chk;
SET LOCAL ROLE authenticated;
UPDATE public.products SET name = 'zz-check renamed', price = 12 WHERE id = (SELECT product_id FROM _chk);
DO $$ BEGIN
  IF (SELECT price FROM public.products WHERE id = (SELECT product_id FROM _chk)) <> 12 THEN
    RAISE EXCEPTION 'FAIL owner could not save a normal product edit';
  END IF;
  RAISE NOTICE 'PASS owner product save (name, price) still works';
END $$;

DO $$ BEGIN
  BEGIN
    UPDATE public.products SET custom_content = '{"badge":"new"}'::jsonb WHERE id = (SELECT product_id FROM _chk);
    RAISE EXCEPTION 'FAIL owner PATCH to products.custom_content was allowed';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS owner UPDATE of products.custom_content rejected';
  END;
  BEGIN
    INSERT INTO public.products (store_id, name, price, stock, custom_content)
      SELECT store_id, 'zz-check insert', 1, 1, '{"badge":"new"}'::jsonb FROM _chk;
    RAISE EXCEPTION 'FAIL owner INSERT with custom_content was allowed';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS owner INSERT with non-empty custom_content rejected';
  END;
  BEGIN
    INSERT INTO public.store_custom_content (store_id, schema_key, content)
      SELECT store_id, 'driptonia', '{}'::jsonb FROM _chk ON CONFLICT (store_id) DO UPDATE SET content = '{"x":1}'::jsonb;
    RAISE EXCEPTION 'FAIL owner write to store_custom_content was allowed';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN
    RAISE NOTICE 'PASS owner write to store_custom_content rejected (RLS)';
  END;
END $$;
-- owner can still read their own store content
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.store_custom_content WHERE store_id = (SELECT store_id FROM _chk)) THEN
    RAISE EXCEPTION 'FAIL owner cannot read store_custom_content';
  END IF;
  RAISE NOTICE 'PASS owner can read store_custom_content';
END $$;
RESET ROLE;

-- 3. public storefront read still works (anon), for both tables.
SET LOCAL ROLE anon;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.products WHERE id = (SELECT product_id FROM _chk)) THEN
    RAISE EXCEPTION 'FAIL anon cannot read the product (is the store publicly accessible?)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.store_custom_content WHERE store_id = (SELECT store_id FROM _chk)) THEN
    RAISE EXCEPTION 'FAIL anon cannot read store_custom_content';
  END IF;
  RAISE NOTICE 'PASS public (anon) read of products and store_custom_content works';
END $$;
RESET ROLE;

ROLLBACK;
