-- Checks for 20261222_categories_close_open_update.sql. One transaction, ROLLED BACK.
BEGIN;

CREATE TEMP TABLE _c (owner_id uuid DEFAULT gen_random_uuid(), other_id uuid DEFAULT gen_random_uuid(),
                      admin_id uuid DEFAULT gen_random_uuid(), store_id uuid DEFAULT gen_random_uuid(),
                      cat_id uuid DEFAULT gen_random_uuid());
INSERT INTO _c DEFAULT VALUES;
GRANT SELECT ON _c TO authenticated;

INSERT INTO auth.users (id, email)
  SELECT u, 'zz-cat-' || u || '@example.test' FROM _c, LATERAL unnest(ARRAY[owner_id, other_id, admin_id]) u;
INSERT INTO public.profiles (id, email, full_name, is_admin) SELECT u, 'zz-' || u || '@example.test', 'zz test', false FROM _c, LATERAL unnest(ARRAY[owner_id, other_id]) u
  ON CONFLICT (id) DO UPDATE SET is_admin = false;
INSERT INTO public.profiles (id, email, full_name, is_admin) SELECT admin_id, 'zz-' || admin_id || '@example.test', 'zz test', true FROM _c
  ON CONFLICT (id) DO UPDATE SET is_admin = true;
INSERT INTO public.stores (id, name, subdomain, owner_id)
  SELECT store_id, 'zz cat', 'zz-cat-' || left(store_id::text, 8), owner_id FROM _c;
-- The hole shows on open stores (their categories are readable by everyone), so the test store must be open.
UPDATE public.stores SET public_status = 'active', billing_status = 'active', is_disabled = false, access_mode = 'public'
  WHERE id = (SELECT store_id FROM _c);
DO $$ BEGIN
  IF NOT public.is_store_publicly_accessible((SELECT store_id FROM _c)) THEN
    RAISE EXCEPTION 'FAIL the test store is not open, so this check would prove nothing';
  END IF;
END $$;
INSERT INTO public.categories (id, store_id, name, slug) SELECT cat_id, store_id, 'Original', 'zz-original' FROM _c;

SET LOCAL ROLE authenticated;
DO $$
DECLARE c record; n int;
BEGIN
  SELECT * INTO c FROM _c;

  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', c.other_id, 'role', 'authenticated')::text, true);
  UPDATE public.categories SET name = 'Hijacked' WHERE id = c.cat_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL another user changed % row(s)', n; END IF;
  RAISE NOTICE 'PASS another signed-in user cannot change the category';

  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', c.owner_id, 'role', 'authenticated')::text, true);
  UPDATE public.categories SET name = 'By owner' WHERE id = c.cat_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL the owner cannot change the category'; END IF;
  RAISE NOTICE 'PASS the owner still can';

  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', c.admin_id, 'role', 'authenticated')::text, true);
  UPDATE public.categories SET name = 'By admin' WHERE id = c.cat_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL a platform admin cannot change the category'; END IF;
  RAISE NOTICE 'PASS a platform admin still can';
END $$;

ROLLBACK;
