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
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);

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
