-- Checks for 20261219190000_stalls_plans.sql
DO $$
DECLARE
  v_owner uuid; v_store uuid; v_plan_before text;
BEGIN
  IF (SELECT array_agg(max_products ORDER BY max_products) FROM public.plans WHERE slug LIKE 'stall-%') IS DISTINCT FROM ARRAY[10, 40, 75] THEN
    RAISE EXCEPTION 'stall plan limits are wrong';
  END IF;

  SELECT s.owner_id INTO v_owner FROM public.stores s
    JOIN public.plans p ON p.slug = public.normalize_entitlement_plan(s.current_plan_name)
    WHERE s.owner_id IS NOT NULL LIMIT 1;
  IF v_owner IS NULL THEN RAISE EXCEPTION 'no seeded owner to test with'; END IF;
  v_plan_before := public.get_effective_access_plan(v_owner);

  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  INSERT INTO public.stores (owner_id, name, subdomain, lane, current_plan_name, created_at)
  VALUES (v_owner, 'Check Stall', 'check-stall-dryrun', 'stall', 'stall-basic', now() + interval '1 hour')
  RETURNING id INTO v_store;

  IF (SELECT plan_source FROM public.stores WHERE id = v_store) <> 'signup' THEN RAISE EXCEPTION 'plan_source default is wrong'; END IF;
  IF public.get_effective_access_plan(v_owner) IS DISTINCT FROM v_plan_before THEN
    RAISE EXCEPTION 'a stall changed the owner''s account plan: % to % (lane %)', v_plan_before, public.get_effective_access_plan(v_owner), (SELECT lane FROM public.stores WHERE id = v_store);
  END IF;

  BEGIN
    UPDATE public.stores SET plan_source = 'friend' WHERE id = v_store;
    RAISE EXCEPTION 'plan_source accepted an unknown value';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  -- An owner cannot give themselves a plan or leave the stall lane.
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  BEGIN
    UPDATE public.stores SET plan_source = 'admin_gift' WHERE id = v_store;
    RAISE EXCEPTION 'NOT_PROTECTED plan_source';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Cannot modify protected store column%' THEN RAISE; END IF;
  END;
  BEGIN
    UPDATE public.stores SET lane = NULL WHERE id = v_store;
    RAISE EXCEPTION 'NOT_PROTECTED lane';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Cannot modify protected store column%' THEN RAISE; END IF;
  END;
  BEGIN
    UPDATE public.stores SET current_plan_name = 'stall-pro' WHERE id = v_store;
    RAISE EXCEPTION 'NOT_PROTECTED current_plan_name';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Cannot modify protected store column%' THEN RAISE; END IF;
  END;

  -- Direct INSERT by authenticated user cannot self-upgrade to stall-pro.
  DECLARE v_self1 uuid; v_self2 uuid;
  BEGIN
    INSERT INTO public.stores (owner_id, name, subdomain, lane, current_plan_name)
    VALUES (v_owner, 'Self Stall 1', 'check-self-stall-1', 'stall', 'stall-pro')
    RETURNING id INTO v_self1;
    IF (SELECT current_plan_name FROM public.stores WHERE id = v_self1) IS DISTINCT FROM 'stall-basic' THEN
      RAISE EXCEPTION 'self-insert stall did not force stall-basic';
    END IF;

    INSERT INTO public.stores (owner_id, name, subdomain, lane, current_plan_name)
    VALUES (v_owner, 'Self Stall 2', 'check-self-stall-2', NULL, 'stall-pro')
    RETURNING id INTO v_self2;
    IF (SELECT current_plan_name FROM public.stores WHERE id = v_self2) IS NOT NULL THEN
      RAISE EXCEPTION 'self-insert non-stall did not clear stall-pro';
    END IF;

    PERFORM set_config('request.jwt.claim.role', 'service_role', true);
    DELETE FROM public.stores WHERE id IN (v_self1, v_self2);
  END;

  -- Direct product writes by authenticated users enforce Stall Basic / Plus plan limits.
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  BEGIN
    INSERT INTO public.products (store_id, name, price, pinned) VALUES (v_store, 'Pinned Basic', 10, true);
    RAISE EXCEPTION 'BASIC_PIN_ALLOWED';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'STALL_PLAN_LIMIT:pin_requires_plus' THEN RAISE; END IF;
  END;
  BEGIN
    INSERT INTO public.products (store_id, name, price, item_type) VALUES (v_store, 'Digital Basic', 10, 'digital');
    RAISE EXCEPTION 'BASIC_DIGITAL_ALLOWED';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'STALL_PLAN_LIMIT:digital_requires_pro' THEN RAISE; END IF;
  END;
  BEGIN
    INSERT INTO public.products (store_id, name, price, image_urls)
    VALUES (v_store, 'Too Many Photos', 10, ARRAY['a','b','c','d','e']);
    RAISE EXCEPTION 'BASIC_PHOTOS_ALLOWED';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'STALL_PLAN_LIMIT:photo_limit_exceeded' THEN RAISE; END IF;
  END;
  BEGIN
    INSERT INTO public.products (store_id, name, price, compare_at_price) VALUES (v_store, 'Sale Basic', 10, 20);
    RAISE EXCEPTION 'BASIC_SALE_ALLOWED';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'STALL_PLAN_LIMIT:sale_price_requires_plus' THEN RAISE; END IF;
  END;

  -- Upgrade stall to Plus: allows sale price and up to 3 pins, rejects 4th pin and digital.
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  UPDATE public.stores SET current_plan_name = 'stall-plus' WHERE id = v_store;
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  INSERT INTO public.products (store_id, name, price, compare_at_price, pinned)
    SELECT v_store, 'Plus Pin ' || n, 10, 15, true FROM generate_series(1, 3) n;
  BEGIN
    INSERT INTO public.products (store_id, name, price, pinned) VALUES (v_store, 'Plus Pin 4', 10, true);
    RAISE EXCEPTION 'PLUS_PIN_4_ALLOWED';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'STALL_PLAN_LIMIT:pin_limit_exceeded' THEN RAISE; END IF;
  END;
  BEGIN
    INSERT INTO public.products (store_id, name, price, item_type) VALUES (v_store, 'Plus Digital', 10, 'digital');
    RAISE EXCEPTION 'PLUS_DIGITAL_ALLOWED';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'STALL_PLAN_LIMIT:digital_requires_pro' THEN RAISE; END IF;
  END;

  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  DELETE FROM public.products WHERE store_id = v_store;
  UPDATE public.stores SET current_plan_name = 'stall-basic' WHERE id = v_store;

  INSERT INTO public.products (store_id, name, price)
    SELECT v_store, 'Item ' || n, 5 FROM generate_series(1, 10) n;
  BEGIN
    INSERT INTO public.products (store_id, name, price) VALUES (v_store, 'Item 11', 5);
    RAISE EXCEPTION 'NO_LIMIT';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'QUOTA_EXCEEDED:products%' THEN RAISE; END IF;
  END;

  DELETE FROM public.products WHERE store_id = v_store;
  DELETE FROM public.stores WHERE id = v_store;
END $$;
