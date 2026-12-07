-- Checks for 20261210_shipping_v2.sql. One transaction, ROLLED BACK; own fixture stores.
-- Safe on pixeocommerce-test and in `npm run db:dryrun`. NOTICE "PASS ..." per check.
BEGIN;

CREATE TEMP TABLE _chk (owner_id uuid, other_id uuid, store_id uuid, other_store uuid);
GRANT ALL ON _chk TO PUBLIC;
INSERT INTO _chk VALUES (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid());
INSERT INTO auth.users (id, email) SELECT owner_id, 'zz-ship-owner-' || owner_id || '@example.test' FROM _chk;
INSERT INTO auth.users (id, email) SELECT other_id, 'zz-ship-other-' || other_id || '@example.test' FROM _chk;
INSERT INTO public.stores (id, name, subdomain, owner_id) SELECT store_id, 'zz ship', 'zz-ship-' || left(store_id::text, 8), owner_id FROM _chk;
INSERT INTO public.stores (id, name, subdomain, owner_id) SELECT other_store, 'zz ship 2', 'zz-ship2-' || left(other_store::text, 8), other_id FROM _chk;

-- 1. Back-fill logic (re-run the same block for a store that only has legacy methods).
INSERT INTO public.shipping_methods (store_id, name, rate, estimated_days, active, sort_order)
  SELECT store_id, 'Standard', 4.5, '2-4 days', true, 1 FROM _chk
  UNION ALL SELECT store_id, 'Express', 9, '1 day', true, 2 FROM _chk;
DO $$
DECLARE s record; v_profile uuid; v_zone uuid;
BEGIN
  FOR s IN SELECT DISTINCT m.store_id FROM public.shipping_methods m
            WHERE m.store_id = (SELECT store_id FROM _chk)
              AND NOT EXISTS (SELECT 1 FROM public.shipping_profiles p WHERE p.store_id = m.store_id) LOOP
    INSERT INTO public.shipping_profiles (store_id, name, is_default) VALUES (s.store_id, 'General', true) RETURNING id INTO v_profile;
    INSERT INTO public.shipping_zones (profile_id, name, countries, position) VALUES (v_profile, 'UK & Ireland', ARRAY['GB','IE'], 0) RETURNING id INTO v_zone;
    INSERT INTO public.shipping_rates (zone_id, name, kind, amount, estimated_days, active, position)
      SELECT v_zone, COALESCE(NULLIF(trim(left(m.name, 80)), ''), 'Shipping'), 'flat', GREATEST(COALESCE(m.rate, 0), 0), left(m.estimated_days, 80), COALESCE(m.active, true), COALESCE(m.sort_order, 0)
        FROM public.shipping_methods m WHERE m.store_id = s.store_id;
  END LOOP;
END $$;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.shipping_profiles WHERE store_id = (SELECT store_id FROM _chk)) <> 1 THEN RAISE EXCEPTION 'FAIL profile count'; END IF;
  IF (SELECT countries FROM public.shipping_zones z JOIN public.shipping_profiles p ON p.id = z.profile_id WHERE p.store_id = (SELECT store_id FROM _chk)) <> ARRAY['GB','IE'] THEN RAISE EXCEPTION 'FAIL zone countries'; END IF;
  IF (SELECT array_agg(r.amount ORDER BY r.position) FROM public.shipping_rates r JOIN public.shipping_zones z ON z.id = r.zone_id JOIN public.shipping_profiles p ON p.id = z.profile_id WHERE p.store_id = (SELECT store_id FROM _chk)) <> ARRAY[4.50, 9.00]::numeric[] THEN RAISE EXCEPTION 'FAIL rate amounts'; END IF;
  RAISE NOTICE 'PASS legacy methods become 1 profile, 1 GB/IE zone, same flat rates';
END $$;

-- 2. Constraints.
DO $$ BEGIN
  BEGIN
    INSERT INTO public.shipping_profiles (store_id, name, is_default) SELECT store_id, 'Second', true FROM _chk;
    RAISE EXCEPTION 'FAIL second default profile allowed';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.shipping_rates (zone_id, name, kind) SELECT z.id, 'Free', 'free_over' FROM public.shipping_zones z JOIN public.shipping_profiles p ON p.id = z.profile_id WHERE p.store_id = (SELECT store_id FROM _chk);
    RAISE EXCEPTION 'FAIL free_over without threshold allowed';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.shipping_rates (zone_id, name, kind, min_value, max_value) SELECT z.id, 'W', 'weight', 5, 2 FROM public.shipping_zones z JOIN public.shipping_profiles p ON p.id = z.profile_id WHERE p.store_id = (SELECT store_id FROM _chk);
    RAISE EXCEPTION 'FAIL inverted range allowed';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE public.products SET hs_code = '12AB' WHERE false; -- syntax only
    INSERT INTO public.shipping_zones (profile_id, name, countries) SELECT id, 'Empty', '{}' FROM public.shipping_profiles WHERE store_id = (SELECT store_id FROM _chk);
    RAISE EXCEPTION 'FAIL zone with no countries allowed';
  EXCEPTION WHEN check_violation THEN NULL; END;
  RAISE NOTICE 'PASS one default profile, free_over needs threshold, ranges ordered, zones need countries';
END $$;

-- 3. Cross-store guards: another store's profile / pickup location cannot be used.
INSERT INTO public.shipping_profiles (store_id, name, is_default) SELECT other_store, 'Theirs', true FROM _chk;
INSERT INTO public.pickup_locations (store_id, name) SELECT other_store, 'Their shop' FROM _chk;
DO $$ BEGIN
  BEGIN
    INSERT INTO public.shipping_rates (zone_id, name, kind, pickup_location_id)
      SELECT z.id, 'Pickup', 'pickup', (SELECT id FROM public.pickup_locations WHERE store_id = (SELECT other_store FROM _chk))
        FROM public.shipping_zones z JOIN public.shipping_profiles p ON p.id = z.profile_id WHERE p.store_id = (SELECT store_id FROM _chk);
    RAISE EXCEPTION 'FAIL pickup location from another store accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  RAISE NOTICE 'PASS pickup location must belong to the same store';
END $$;

-- 4. RLS: owner sees own setup; other user sees none of it; anon has no access.
SELECT set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true) FROM _chk;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.shipping_rates) <> 2 THEN RAISE EXCEPTION 'FAIL owner sees % rates', (SELECT count(*) FROM public.shipping_rates); END IF;
  IF (SELECT count(*) FROM public.shipping_profiles) <> 1 THEN RAISE EXCEPTION 'FAIL owner sees other store profiles'; END IF;
  RAISE NOTICE 'PASS owner sees only own shipping setup';
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('sub', other_id, 'role', 'authenticated')::text, true) FROM _chk;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.shipping_rates) <> 0 THEN RAISE EXCEPTION 'FAIL other user sees rates'; END IF;
  BEGIN
    INSERT INTO public.shipping_profiles (store_id, name) SELECT store_id, 'Hijack' FROM _chk;
    RAISE EXCEPTION 'FAIL other user created a profile in my store';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE NOTICE 'PASS other users cannot read or write my shipping setup';
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
  BEGIN
    PERFORM 1 FROM public.shipping_rates LIMIT 1;
    RAISE EXCEPTION 'FAIL anon can read shipping_rates';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE NOTICE 'PASS anon has no direct access (storefront uses the quote route)';
END $$;
RESET ROLE;

ROLLBACK;
