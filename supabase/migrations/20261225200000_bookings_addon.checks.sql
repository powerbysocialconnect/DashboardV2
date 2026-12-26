-- Checks for 20261225200000_bookings_addon.sql
DO $$
DECLARE
  v_owner uuid; v_store uuid; v_self uuid; r jsonb; v_row public.stores;
  t0 timestamptz := now(); v_set text;
BEGIN
  SELECT owner_id INTO v_owner FROM public.stores WHERE owner_id IS NOT NULL LIMIT 1;
  IF v_owner IS NULL THEN RAISE EXCEPTION 'no seeded owner to test with'; END IF;
  IF EXISTS (SELECT 1 FROM public.stores WHERE bookings_addon_active OR bookings_addon_admin_grant) THEN
    RAISE EXCEPTION 'the migration must not switch the add-on on for anybody';
  END IF;

  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  INSERT INTO public.stores (owner_id, name, subdomain, current_plan_name)
  VALUES (v_owner, 'Check Bookings', 'check-bookings-addon', 'pro-site') RETURNING id INTO v_store;

  -- First payment, then the same event again.
  r := public.sync_bookings_addon(v_store, 'sub_a', 'active', 'monthly', t0 + interval '30 days', false, t0);
  IF r->>'outcome' <> 'applied' THEN RAISE EXCEPTION 'first sync: %', r; END IF;
  r := public.sync_bookings_addon(v_store, 'sub_a', 'active', 'monthly', t0 + interval '30 days', false, t0);
  IF r->>'outcome' <> 'applied' THEN RAISE EXCEPTION 'repeated sync: %', r; END IF;

  -- A failed renewal gives no access; an older answer cannot bring it back; a newer one can.
  PERFORM public.sync_bookings_addon(v_store, 'sub_a', 'past_due', 'monthly', t0, false, t0 + interval '2 minutes');
  IF (SELECT bookings_addon_active FROM public.stores WHERE id = v_store) THEN RAISE EXCEPTION 'past_due counts as paid'; END IF;
  r := public.sync_bookings_addon(v_store, 'sub_a', 'active', 'monthly', t0, false, t0 + interval '1 minute');
  IF r->>'outcome' <> 'stale' THEN RAISE EXCEPTION 'older answer: %', r; END IF;
  r := public.sync_bookings_addon(v_store, 'sub_a', 'active', 'monthly', t0, false, t0 + interval '3 minutes');
  IF r->>'outcome' <> 'applied' THEN RAISE EXCEPTION 'recovery: %', r; END IF;

  -- A second paid subscription is refused; an unpaid one is ignored.
  r := public.sync_bookings_addon(v_store, 'sub_b', 'active', 'yearly', t0, false, t0 + interval '4 minutes');
  IF r->>'outcome' <> 'duplicate' OR r->>'current' <> 'sub_a' THEN RAISE EXCEPTION 'second subscription: %', r; END IF;
  r := public.sync_bookings_addon(v_store, 'sub_b', 'incomplete', 'yearly', t0, false, t0 + interval '4 minutes');
  IF r->>'outcome' <> 'ignored' THEN RAISE EXCEPTION 'unpaid second subscription: %', r; END IF;

  -- Buying again after a failed payment hands back the old one to end.
  PERFORM public.sync_bookings_addon(v_store, 'sub_a', 'unpaid', 'monthly', t0, false, t0 + interval '5 minutes');
  r := public.sync_bookings_addon(v_store, 'sub_b', 'active', 'yearly', t0, false, t0 + interval '6 minutes');
  IF r->>'outcome' <> 'applied' OR r->>'previous' IS DISTINCT FROM 'sub_a' THEN RAISE EXCEPTION 'replace unpaid: %', r; END IF;
  r := public.sync_bookings_addon(v_store, 'sub_a', 'canceled', 'monthly', t0, false, t0 + interval '7 minutes');
  IF r->>'outcome' <> 'ignored' THEN RAISE EXCEPTION 'late end of the old one: %', r; END IF;

  -- An ended subscription never comes back, but a new one may be bought.
  PERFORM public.sync_bookings_addon(v_store, 'sub_b', 'canceled', 'yearly', t0, false, t0 + interval '8 minutes');
  r := public.sync_bookings_addon(v_store, 'sub_b', 'active', 'yearly', t0, false, t0 + interval '9 minutes');
  IF r->>'outcome' <> 'stale' THEN RAISE EXCEPTION 'ended subscription came back: %', r; END IF;
  UPDATE public.stores SET bookings_addon_checkout_session_id = 'cs_1', bookings_addon_admin_grant = true WHERE id = v_store;
  r := public.sync_bookings_addon(v_store, 'sub_c', 'active', 'monthly', t0, true, t0 + interval '10 minutes');
  SELECT * INTO v_row FROM public.stores WHERE id = v_store;
  IF r->>'outcome' <> 'applied' OR r->>'previous' IS NOT NULL OR NOT v_row.bookings_addon_active
     OR NOT v_row.bookings_addon_cancel_at_period_end OR v_row.bookings_addon_checkout_session_id IS NOT NULL THEN
    RAISE EXCEPTION 'buy again: % %', r, row_to_json(v_row);
  END IF;
  -- Stripe never touches the admin grant.
  PERFORM public.sync_bookings_addon(v_store, 'sub_c', 'canceled', 'monthly', t0, true, t0 + interval '11 minutes');
  IF NOT (SELECT bookings_addon_admin_grant FROM public.stores WHERE id = v_store) THEN RAISE EXCEPTION 'the grant was wiped'; END IF;
  r := public.sync_bookings_addon(gen_random_uuid(), 'sub_x', 'active', 'monthly', t0, false, t0);
  IF r->>'outcome' <> 'missing' THEN RAISE EXCEPTION 'missing website: %', r; END IF;

  -- An owner cannot switch it on, on an update or on an insert.
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  FOREACH v_set IN ARRAY ARRAY[
    'bookings_addon_active = true', 'bookings_addon_admin_grant = false', 'bookings_addon_status = ''active''',
    'bookings_addon_subscription_id = ''sub_z''', 'bookings_addon_interval = ''yearly''', 'bookings_addon_period_end = now() + interval ''1 year''',
    'bookings_addon_cancel_at_period_end = false', 'bookings_addon_checked_at = NULL', 'bookings_addon_checkout_session_id = ''cs_z'''
  ] LOOP
    BEGIN
      EXECUTE format('UPDATE public.stores SET %s WHERE id = %L', v_set, v_store);
      RAISE EXCEPTION 'NOT_PROTECTED %', v_set;
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM NOT LIKE 'Cannot modify protected store column%' THEN RAISE; END IF;
    END;
  END LOOP;
  UPDATE public.stores SET name = 'Check Bookings 2' WHERE id = v_store;
  INSERT INTO public.stores (owner_id, name, subdomain, bookings_addon_active, bookings_addon_admin_grant)
  VALUES (v_owner, 'Self', 'check-bookings-self', true, true) RETURNING id INTO v_self;
  IF EXISTS (SELECT 1 FROM public.stores WHERE id = v_self AND (bookings_addon_active OR bookings_addon_admin_grant)) THEN
    RAISE EXCEPTION 'an owner created a website with the add-on on';
  END IF;

  IF has_function_privilege('authenticated', 'public.sync_bookings_addon(uuid,text,text,text,timestamptz,boolean,timestamptz)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.sync_bookings_addon(uuid,text,text,text,timestamptz,boolean,timestamptz)', 'EXECUTE') THEN
    RAISE EXCEPTION 'sync_bookings_addon must be service role only';
  END IF;
  IF has_column_privilege('anon', 'public.stores', 'bookings_addon_active', 'SELECT') THEN
    RAISE EXCEPTION 'visitors must not read the add-on columns';
  END IF;

  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  DELETE FROM public.stores WHERE id IN (v_store, v_self);
  PERFORM set_config('request.jwt.claim.role', '', true);
END $$;
