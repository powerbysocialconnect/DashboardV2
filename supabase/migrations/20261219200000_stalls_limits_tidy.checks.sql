-- Checks for 20261219200000_stalls_limits_tidy.sql
DO $$
DECLARE
  v_owner uuid;
  v_self_stall uuid;
  v_space_store uuid;
  v_pro_stall uuid;
  v_item uuid;
BEGIN
  SELECT s.owner_id INTO v_owner FROM public.stores s WHERE s.owner_id IS NOT NULL LIMIT 1;
  IF v_owner IS NULL THEN RAISE EXCEPTION 'no seeded owner to test with'; END IF;

  -- (B) Self-insert with 'Stall Pro' (space, mixed case) is stripped when lane IS NULL.
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  INSERT INTO public.stores (owner_id, name, subdomain, lane, current_plan_name)
  VALUES (v_owner, 'Space Stall', 'check-space-stall', NULL, ' Stall Pro ')
  RETURNING id INTO v_space_store;
  IF (SELECT current_plan_name FROM public.stores WHERE id = v_space_store) IS NOT NULL THEN
    RAISE EXCEPTION 'Stall Pro with spaces was not cleared on self-insert';
  END IF;

  -- (B) Authenticated UPDATE to 'Stall Pro' is rejected.
  BEGIN
    UPDATE public.stores SET current_plan_name = 'Stall Pro' WHERE id = v_space_store;
    RAISE EXCEPTION 'UPDATE_STALL_PRO_ALLOWED';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Cannot modify protected store column%' THEN RAISE; END IF;
  END;

  -- (A) Self-inserted stall (lane forced to NULL, current_plan_name='stall-basic') still triggers product limits.
  INSERT INTO public.stores (owner_id, name, subdomain, lane, current_plan_name)
  VALUES (v_owner, 'Self Lane Null', 'check-self-lane-null', 'stall', 'Stall Pro')
  RETURNING id INTO v_self_stall;
  IF (SELECT lane FROM public.stores WHERE id = v_self_stall) IS NOT NULL
     OR (SELECT current_plan_name FROM public.stores WHERE id = v_self_stall) IS DISTINCT FROM 'stall-basic' THEN
    RAISE EXCEPTION 'self-insert stall did not normalize lane/plan';
  END IF;
  BEGIN
    INSERT INTO public.products (store_id, name, price, pinned) VALUES (v_self_stall, 'Pin Blocked', 10, true);
    RAISE EXCEPTION 'SELF_STALL_PIN_ALLOWED';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'STALL_PLAN_LIMIT:pin_requires_plus' THEN RAISE; END IF;
  END;

  -- (C) Downgraded seller with over-limit Pro item can still update unrelated fields (e.g. stock),
  --     while edits to restricted columns (e.g. image_urls) are still blocked.
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  INSERT INTO public.stores (owner_id, name, subdomain, lane, current_plan_name)
  VALUES (v_owner, 'Downgrade Check', 'check-downgrade-stall', 'stall', 'stall-pro')
  RETURNING id INTO v_pro_stall;

  INSERT INTO public.products (store_id, name, price, compare_at_price, pinned, item_type, image_urls, stock)
  VALUES (v_pro_stall, 'Pro Digital Item', 15, 25, true, 'digital', ARRAY['a','b','c','d','e','f'], 5)
  RETURNING id INTO v_item;

  -- Downgrade to Basic.
  UPDATE public.stores SET current_plan_name = 'stall-basic' WHERE id = v_pro_stall;

  -- Unrelated stock edit by authenticated seller succeeds.
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  UPDATE public.products SET stock = 2, description = 'Updated after downgrade' WHERE id = v_item;
  IF (SELECT stock FROM public.products WHERE id = v_item) <> 2 THEN
    RAISE EXCEPTION 'downgraded seller stock update did not persist';
  END IF;

  -- Editing image_urls while still over Basic cap is blocked.
  BEGIN
    UPDATE public.products SET image_urls = ARRAY['a','b','c','d','e','f','g'] WHERE id = v_item;
    RAISE EXCEPTION 'DOWNGRADED_PHOTO_EDIT_ALLOWED';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'STALL_PLAN_LIMIT:photo_limit_exceeded' THEN RAISE; END IF;
  END;

  -- Cleanup.
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  DELETE FROM public.products WHERE store_id IN (v_self_stall, v_space_store, v_pro_stall);
  DELETE FROM public.stores WHERE id IN (v_self_stall, v_space_store, v_pro_stall);
END $$;
