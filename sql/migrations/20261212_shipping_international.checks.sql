-- Checks for 20261212_shipping_international.sql. Needs 20261210_shipping_v2 applied first. ROLLED BACK.
BEGIN;

CREATE TEMP TABLE _chk (owner_id uuid, store_id uuid);
INSERT INTO _chk VALUES (gen_random_uuid(), gen_random_uuid());
INSERT INTO auth.users (id, email) SELECT owner_id, 'zz-intl-' || owner_id || '@example.test' FROM _chk;
INSERT INTO public.stores (id, name, subdomain, owner_id) SELECT store_id, 'zz intl', 'zz-intl-' || left(store_id::text, 8), owner_id FROM _chk;

DO $$
DECLARE v_profile uuid;
BEGIN
  IF (SELECT country FROM public.stores WHERE id = (SELECT store_id FROM _chk)) IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL new stores must not get a default country'; END IF;
  UPDATE public.stores SET country = 'US' WHERE id = (SELECT store_id FROM _chk);
  BEGIN
    UPDATE public.stores SET country = 'usa' WHERE id = (SELECT store_id FROM _chk);
    RAISE EXCEPTION 'FAIL bad store country accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  RAISE NOTICE 'PASS store country is optional ISO-2';

  INSERT INTO public.shipping_profiles (store_id, name, is_default) SELECT store_id, 'General', true FROM _chk RETURNING id INTO v_profile;
  INSERT INTO public.shipping_zones (profile_id, name, countries, position) VALUES (v_profile, 'Domestic', ARRAY['US'], 0);
  INSERT INTO public.shipping_zones (profile_id, name, countries, position) VALUES (v_profile, 'Rest of world', ARRAY['*'], 1);
  BEGIN
    INSERT INTO public.shipping_zones (profile_id, name, countries, position) VALUES (v_profile, 'Bad', ARRAY['us'], 2);
    RAISE EXCEPTION 'FAIL lower-case country accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.shipping_zones (profile_id, name, countries, position) VALUES (v_profile, 'Bad', ARRAY['EUROPE'], 2);
    RAISE EXCEPTION 'FAIL region name accepted as a country';
  EXCEPTION WHEN check_violation THEN NULL; END;
  IF EXISTS (SELECT 1 FROM public.shipping_zones WHERE NOT public.valid_shipping_countries(countries)) THEN
    RAISE EXCEPTION 'FAIL existing zones have invalid countries'; END IF;
  RAISE NOTICE 'PASS zones take ISO-2 codes or * (rest of world)';
END $$;

ROLLBACK;
