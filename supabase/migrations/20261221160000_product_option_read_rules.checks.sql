-- Checks for 20261221160000_product_option_read_rules.sql. Everything is rolled back.
-- Who may read options and variants, on a stall and on a normal store, in every store state.
BEGIN;
SET LOCAL lock_timeout = '5s';
-- Test data only: skip the triggers that guard owner and billing fields. All undone by the ROLLBACK.
SET LOCAL session_replication_role = replica;

DO $$
DECLARE
  own uuid; stall uuid; shop uuid; stall_owner uuid; helper uuid; shop_owner uuid; stranger uuid; ids uuid[];
  st record; w record; sid uuid; kind text; pid uuid; g uuid; ov uuid; v uuid; seen int; want boolean; is_open boolean; n int := 0;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND cmd = 'SELECT'
      AND tablename IN ('product_option_groups', 'product_option_values', 'product_variants', 'product_variant_options')
      GROUP BY tablename HAVING count(*) <> 1) THEN
    RAISE EXCEPTION 'an option table must have exactly one read rule';
  END IF;

  SELECT array_agg(x.id) INTO ids FROM (SELECT f.id FROM public.profiles f WHERE NOT coalesce(f.is_admin, false)
    AND NOT EXISTS (SELECT 1 FROM public.stores s WHERE s.owner_id = f.id)
    AND NOT EXISTS (SELECT 1 FROM public.stall_members m WHERE m.user_id = f.id) ORDER BY f.id LIMIT 4) x;
  IF coalesce(array_length(ids, 1), 0) < 4 THEN RAISE EXCEPTION 'needs 4 test accounts that own nothing'; END IF;
  stall_owner := ids[1]; helper := ids[2]; shop_owner := ids[3]; stranger := ids[4];
  SELECT id INTO stall FROM public.stores WHERE lane = 'stall' LIMIT 1;
  SELECT id INTO shop FROM public.stores WHERE coalesce(lane, 'store') = 'store' LIMIT 1;
  IF stall IS NULL OR shop IS NULL THEN RAISE EXCEPTION 'needs a stall and a store'; END IF;
  UPDATE public.stores SET owner_id = stall_owner WHERE id = stall;
  UPDATE public.stores SET owner_id = shop_owner WHERE id = shop;
  INSERT INTO public.stall_members (store_id, user_id) VALUES (stall, helper);

  FOREACH sid IN ARRAY ARRAY[stall, shop] LOOP
    FOREACH kind IN ARRAY ARRAY['live', 'draft', 'hidden'] LOOP
      INSERT INTO public.products (store_id, name, price, status, visibility, active)
        VALUES (sid, 'rule check ' || kind, 1, CASE WHEN kind = 'draft' THEN 'draft' ELSE 'active' END,
                CASE WHEN kind = 'hidden' THEN 'hidden' ELSE 'visible' END, kind <> 'draft') RETURNING id INTO pid;
      INSERT INTO public.product_option_groups (product_id, name) VALUES (pid, 'Colour') RETURNING id INTO g;
      INSERT INTO public.product_option_values (option_group_id, value) VALUES (g, 'Pink') RETURNING id INTO ov;
      INSERT INTO public.product_variants (product_id, price, stock) VALUES (pid, 1, 1) RETURNING id INTO v;
      INSERT INTO public.product_variant_options (variant_id, option_value_id) VALUES (v, ov);

      FOR st IN SELECT * FROM (VALUES
          ('open', 'active', 'active', false, 'public'), ('checkout paused', 'paused_checkout', 'active', false, 'public'),
          ('paused', 'paused_full', 'active', false, 'public'), ('disabled', 'active', 'active', true, 'public'),
          ('password', 'active', 'active', false, 'password'), ('unpaid', 'active', 'suspended', false, 'public'),
          ('trashed', 'trashed', 'active', false, 'public')) x(name, ps, bs, dis, am) LOOP
        UPDATE public.stores SET public_status = st.ps, billing_status = st.bs, is_disabled = st.dis, access_mode = st.am WHERE id = sid;
        is_open := st.name IN ('open', 'checkout paused');
        own := CASE WHEN sid = stall THEN stall_owner ELSE shop_owner END;
        FOR w IN SELECT * FROM (VALUES ('visitor', NULL::uuid), ('stall owner', stall_owner), ('stall helper', helper),
            ('store owner', shop_owner), ('stranger', stranger)) y(who, uid) LOOP
          want := w.uid IS NOT DISTINCT FROM own
            OR (is_open AND (kind = 'live' OR (sid = stall AND w.who = 'stall helper')));
          PERFORM set_config('request.jwt.claims', CASE WHEN w.uid IS NULL THEN '{"role":"anon"}'
            ELSE json_build_object('role', 'authenticated', 'sub', w.uid)::text END, true);
          PERFORM set_config('role', CASE WHEN w.uid IS NULL THEN 'anon' ELSE 'authenticated' END, true);
          SELECT (SELECT count(*) FROM public.product_option_groups WHERE id = g)
               + (SELECT count(*) FROM public.product_option_values WHERE id = ov)
               + (SELECT count(*) FROM public.product_variants WHERE id = v)
               + (SELECT count(*) FROM public.product_variant_options WHERE variant_id = v) INTO seen;
          PERFORM set_config('role', 'postgres', true);
          IF seen <> (CASE WHEN want THEN 4 ELSE 0 END) THEN
            RAISE EXCEPTION '% reads % of 4 rows of a % item, store %, % (expected %)', w.who, seen, kind, st.name,
              CASE WHEN sid = stall THEN 'stall' ELSE 'normal store' END, want;
          END IF;
          n := n + 1;
        END LOOP;
      END LOOP;
    END LOOP;
  END LOOP;

  -- An owner can still add options and get the new rows back, as the store editor does.
  UPDATE public.stores SET public_status = 'paused_full', billing_status = 'active', is_disabled = false, access_mode = 'public' WHERE id = shop;
  PERFORM set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', shop_owner)::text, true);
  PERFORM set_config('role', 'authenticated', true);
  INSERT INTO public.product_option_groups (product_id, name) VALUES (pid, 'Size') RETURNING id INTO g;
  INSERT INTO public.product_option_values (option_group_id, value) VALUES (g, 'M') RETURNING id INTO ov;
  INSERT INTO public.product_variants (product_id, price, stock) VALUES (pid, 2, 2) RETURNING id INTO v;
  INSERT INTO public.product_variant_options (variant_id, option_value_id) VALUES (v, ov) RETURNING variant_id INTO v;
  UPDATE public.product_variants SET stock = 3 WHERE id = v;
  DELETE FROM public.product_variants WHERE id = v;
  IF NOT FOUND THEN RAISE EXCEPTION 'the owner cannot delete a variant'; END IF;
  PERFORM set_config('role', 'postgres', true);
  RAISE NOTICE 'read rules: % cases passed', n;
END $$;

ROLLBACK;
