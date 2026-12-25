-- Verification checks for 20261225190000_bookings_atomic_saves.sql (runs in PGlite via npm run db:dryrun)
DO $$
DECLARE
  v_user_id uuid := gen_random_uuid();
  v_store_a uuid := gen_random_uuid();
  v_store_b uuid := gen_random_uuid();
  v_svc_a uuid := gen_random_uuid();
  v_svc_b uuid := gen_random_uuid();
  v_staff_a uuid := gen_random_uuid();
  v_staff_b uuid := gen_random_uuid();
  v_count integer;
  v_fn text;
BEGIN
  -- 1. Verify all 5 RPCs exist and are restricted to service_role only
  FOREACH v_fn IN ARRAY ARRAY[
    'public.replace_booking_service_addons_atomic(uuid,uuid,jsonb)',
    'public.replace_booking_service_staff_overrides_atomic(uuid,uuid,jsonb)',
    'public.replace_booking_staff_hours_atomic(uuid,uuid,jsonb)',
    'public.replace_booking_staff_overrides_atomic(uuid,uuid,jsonb)',
    'public.replace_booking_business_closures_atomic(uuid,jsonb)'
  ] LOOP
    IF has_function_privilege('anon', v_fn, 'EXECUTE')
       OR has_function_privilege('authenticated', v_fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'anon/authenticated must not have EXECUTE on %', v_fn;
    END IF;
    IF NOT has_function_privilege('service_role', v_fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'service_role must have EXECUTE on %', v_fn;
    END IF;
  END LOOP;

  -- Seed two stores, services, and staff
  INSERT INTO auth.users (id, email) VALUES (v_user_id, 'atomic-owner@test.local');
  INSERT INTO public.stores (id, owner_id, name, subdomain) VALUES
    (v_store_a, v_user_id, 'Atomic Salon A', 'atomic-salon-a'),
    (v_store_b, v_user_id, 'Atomic Salon B', 'atomic-salon-b');
  INSERT INTO public.booking_services (id, store_id, name, duration_mins, price_type, price_minor) VALUES
    (v_svc_a, v_store_a, 'Cut A', 60, 'fixed', 5000),
    (v_svc_b, v_store_b, 'Cut B', 60, 'fixed', 5000);
  INSERT INTO public.booking_staff (id, store_id, name) VALUES
    (v_staff_a, v_store_a, 'Alice'),
    (v_staff_b, v_store_b, 'Bob');

  -- 2. booking_service_addons: normal replace, refused insert keeps old rows, foreign service_id refused
  PERFORM public.replace_booking_service_addons_atomic(
    v_store_a, v_svc_a,
    '[{"name":"Scalp Massage","extra_duration_mins":15,"extra_price_minor":1200,"is_active":true}]'::jsonb
  );
  SELECT count(*) INTO v_count FROM public.booking_service_addons WHERE service_id = v_svc_a AND name = 'Scalp Massage';
  IF v_count <> 1 THEN RAISE EXCEPTION 'Expected 1 addon after normal save, got %', v_count; END IF;

  BEGIN
    PERFORM public.replace_booking_service_addons_atomic(
      v_store_a, v_svc_a,
      '[{"name":"Bad Extra","extra_duration_mins":999,"extra_price_minor":500}]'::jsonb
    );
    RAISE EXCEPTION 'Invalid addon duration should have failed';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
  SELECT count(*) INTO v_count FROM public.booking_service_addons WHERE service_id = v_svc_a AND name = 'Scalp Massage';
  IF v_count <> 1 THEN RAISE EXCEPTION 'Old addon was lost after refused insert'; END IF;

  BEGIN
    PERFORM public.replace_booking_service_addons_atomic(v_store_a, v_svc_b, '[]'::jsonb);
    RAISE EXCEPTION 'Foreign service_id should have failed';
  EXCEPTION WHEN no_data_found THEN
    NULL;
  END;

  -- 3. booking_staff_services (service staff overrides): normal replace, refused insert keeps old rows, foreign staff_id refused
  PERFORM public.replace_booking_service_staff_overrides_atomic(
    v_store_a, v_svc_a,
    jsonb_build_array(jsonb_build_object('staff_id', v_staff_a, 'enabled', true, 'price_minor_override', 6500, 'duration_mins_override', 75))
  );
  SELECT count(*) INTO v_count FROM public.booking_staff_services WHERE service_id = v_svc_a AND staff_id = v_staff_a AND price_minor_override = 6500;
  IF v_count <> 1 THEN RAISE EXCEPTION 'Expected 1 staff override after normal save, got %', v_count; END IF;

  BEGIN
    PERFORM public.replace_booking_service_staff_overrides_atomic(
      v_store_a, v_svc_a,
      jsonb_build_array(jsonb_build_object('staff_id', v_staff_a, 'enabled', true, 'price_minor_override', -100))
    );
    RAISE EXCEPTION 'Negative price override should have failed';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
  SELECT count(*) INTO v_count FROM public.booking_staff_services WHERE service_id = v_svc_a AND staff_id = v_staff_a AND price_minor_override = 6500;
  IF v_count <> 1 THEN RAISE EXCEPTION 'Old staff override was lost after refused insert'; END IF;

  BEGIN
    PERFORM public.replace_booking_service_staff_overrides_atomic(
      v_store_a, v_svc_a,
      jsonb_build_array(jsonb_build_object('staff_id', v_staff_b, 'enabled', true, 'price_minor_override', 7000))
    );
    RAISE EXCEPTION 'Foreign staff_id should have failed';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
  SELECT count(*) INTO v_count FROM public.booking_staff_services WHERE service_id = v_svc_a AND staff_id = v_staff_a AND price_minor_override = 6500;
  IF v_count <> 1 THEN RAISE EXCEPTION 'Old staff override was lost after foreign staff_id refusal'; END IF;

  -- 4. booking_staff_hours: normal replace, overlapping hours refused without wiping old rows, foreign staff_id refused
  PERFORM public.replace_booking_staff_hours_atomic(
    v_store_a, v_staff_a,
    '[{"day_of_week":1,"start_minute":540,"end_minute":1020}]'::jsonb
  );
  SELECT count(*) INTO v_count FROM public.booking_staff_hours WHERE staff_id = v_staff_a AND day_of_week = 1 AND start_minute = 540 AND end_minute = 1020;
  IF v_count <> 1 THEN RAISE EXCEPTION 'Expected 1 staff hour row after normal save, got %', v_count; END IF;

  BEGIN
    PERFORM public.replace_booking_staff_hours_atomic(
      v_store_a, v_staff_a,
      '[{"day_of_week":1,"start_minute":540,"end_minute":780},{"day_of_week":1,"start_minute":720,"end_minute":1020}]'::jsonb
    );
    RAISE EXCEPTION 'Overlapping staff hours should have failed';
  EXCEPTION WHEN exclusion_violation THEN
    NULL;
  END;
  SELECT count(*) INTO v_count FROM public.booking_staff_hours WHERE staff_id = v_staff_a AND day_of_week = 1 AND start_minute = 540 AND end_minute = 1020;
  IF v_count <> 1 THEN RAISE EXCEPTION 'Old staff hours were lost after overlapping insert refusal'; END IF;

  BEGIN
    PERFORM public.replace_booking_staff_hours_atomic(v_store_a, v_staff_b, '[]'::jsonb);
    RAISE EXCEPTION 'Foreign staff_id for hours should have failed';
  EXCEPTION WHEN no_data_found THEN
    NULL;
  END;

  -- 5. booking_staff_overrides: normal replace, invalid override refused without wiping old rows, foreign staff_id refused
  PERFORM public.replace_booking_staff_overrides_atomic(
    v_store_a, v_staff_a,
    '[{"override_date":"2026-06-15","kind":"day_off","note":"Holiday"}]'::jsonb
  );
  SELECT count(*) INTO v_count FROM public.booking_staff_overrides WHERE staff_id = v_staff_a AND override_date = DATE '2026-06-15';
  IF v_count <> 1 THEN RAISE EXCEPTION 'Expected 1 staff override after normal save, got %', v_count; END IF;

  BEGIN
    PERFORM public.replace_booking_staff_overrides_atomic(
      v_store_a, v_staff_a,
      '[{"override_date":"2026-06-16","kind":"extra_hours","start_minute":600,"end_minute":500}]'::jsonb
    );
    RAISE EXCEPTION 'Invalid extra_hours should have failed';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
  SELECT count(*) INTO v_count FROM public.booking_staff_overrides WHERE staff_id = v_staff_a AND override_date = DATE '2026-06-15';
  IF v_count <> 1 THEN RAISE EXCEPTION 'Old staff override was lost after refused insert'; END IF;

  BEGIN
    PERFORM public.replace_booking_staff_overrides_atomic(v_store_a, v_staff_b, '[]'::jsonb);
    RAISE EXCEPTION 'Foreign staff_id for overrides should have failed';
  EXCEPTION WHEN no_data_found THEN
    NULL;
  END;

  -- 6. booking_business_closures: normal replace, duplicate closure_date refused without wiping old rows, unknown store refused
  PERFORM public.replace_booking_business_closures_atomic(
    v_store_a,
    '[{"closure_date":"2026-12-25","reason":"Christmas"}]'::jsonb
  );
  SELECT count(*) INTO v_count FROM public.booking_business_closures WHERE store_id = v_store_a AND closure_date = DATE '2026-12-25';
  IF v_count <> 1 THEN RAISE EXCEPTION 'Expected 1 closure after normal save, got %', v_count; END IF;

  BEGIN
    PERFORM public.replace_booking_business_closures_atomic(
      v_store_a,
      '[{"closure_date":"2026-12-26","reason":"Dup 1"},{"closure_date":"2026-12-26","reason":"Dup 2"}]'::jsonb
    );
    RAISE EXCEPTION 'Duplicate closure_date should have failed';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
  SELECT count(*) INTO v_count FROM public.booking_business_closures WHERE store_id = v_store_a AND closure_date = DATE '2026-12-25';
  IF v_count <> 1 THEN RAISE EXCEPTION 'Old closure was lost after refused insert'; END IF;

  BEGIN
    PERFORM public.replace_booking_business_closures_atomic(gen_random_uuid(), '[]'::jsonb);
    RAISE EXCEPTION 'Unknown store_id should have failed';
  EXCEPTION WHEN no_data_found THEN
    NULL;
  END;
END;
$$;
