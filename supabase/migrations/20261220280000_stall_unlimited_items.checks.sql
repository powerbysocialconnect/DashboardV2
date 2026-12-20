-- Checks for 20261220280000_stall_unlimited_items.sql (run on the TEST database only; rolls back).
BEGIN;
DO $$
DECLARE
  v_owner uuid;
  v_store uuid;
  i int;
  v_max int;
BEGIN
  SELECT s.owner_id INTO v_owner FROM public.stores s WHERE s.owner_id IS NOT NULL LIMIT 1;
  IF v_owner IS NULL THEN RAISE EXCEPTION 'no seeded owner to test with'; END IF;

  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  INSERT INTO public.stores (owner_id, name, subdomain, lane, current_plan_name)
  VALUES (v_owner, 'Unlimited Check', 'check-unlimited-items', 'stall', 'stall-basic')
  RETURNING id INTO v_store;

  -- Default: capped at 10, 11th insert fails.
  FOR i IN 1..10 LOOP
    INSERT INTO public.products (store_id, name, price) VALUES (v_store, 'Item ' || i, 5);
  END LOOP;
  BEGIN
    INSERT INTO public.products (store_id, name, price) VALUES (v_store, 'Item 11', 5);
    RAISE EXCEPTION 'CAP_NOT_ENFORCED';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM = 'CAP_NOT_ENFORCED' THEN RAISE; END IF;
  END;

  -- Override lifts the cap (admin / service_role writes the flag).
  UPDATE public.stores SET unlimited_items = true, unlimited_items_at = now() WHERE id = v_store;
  SELECT max_products INTO v_max FROM public.get_store_entitlements(v_store);
  IF v_max IS NOT NULL THEN RAISE EXCEPTION 'max_products should be NULL when unlimited, got %', v_max; END IF;
  INSERT INTO public.products (store_id, name, price) VALUES (v_store, 'Item 11', 5);

  -- Owner (authenticated) cannot flip the flag.
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  BEGIN
    UPDATE public.stores SET unlimited_items = false WHERE id = v_store;
    RAISE EXCEPTION 'OWNER_UPDATE_ALLOWED';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM = 'OWNER_UPDATE_ALLOWED' THEN RAISE; END IF;
  END;
END $$;
ROLLBACK;
