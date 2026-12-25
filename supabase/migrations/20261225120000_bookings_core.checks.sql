-- Verification checks for 20261225120000_bookings_core.sql (runs in PGlite via npm run db:dryrun)

DO $$
DECLARE
  v_user_id uuid := gen_random_uuid();
  v_store_a uuid := gen_random_uuid();
  v_store_b uuid := gen_random_uuid();
  v_cat_a uuid := gen_random_uuid();
  v_svc_a uuid := gen_random_uuid();
  v_staff_a uuid := gen_random_uuid();
  v_staff_b uuid := gen_random_uuid();
  v_client_a uuid := gen_random_uuid();
  v_booking_1 public.bookings;
  v_booking_2 public.bookings;
  v_booking_3 public.bookings;
  v_pay record;
  v_ref1 public.booking_refunds;
  v_ref2 public.booking_refunds;
  v_gdpr record;
  v_err text;
  v_rls_count integer;
BEGIN
  -- 1. Verify RLS enabled on all 16 tables
  SELECT count(*) INTO v_rls_count
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname IN (
      'booking_settings','booking_business_hours','booking_business_closures',
      'booking_service_categories','booking_services','booking_service_addons',
      'booking_staff','booking_staff_services','booking_staff_hours',
      'booking_staff_overrides','booking_time_blocks','booking_clients',
      'bookings','booking_refunds','booking_events','booking_notifications'
    )
    AND c.relrowsecurity = true;
  IF v_rls_count <> 16 THEN
    RAISE EXCEPTION 'Expected 16 booking tables with RLS enabled, got %', v_rls_count;
  END IF;

  -- 1b. Verify zero anon/authenticated policies on booking tables and no EXECUTE on atomic RPCs
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename LIKE 'booking%'
  ) THEN
    RAISE EXCEPTION 'Expected zero client RLS policies on booking tables';
  END IF;
  IF has_function_privilege('anon', 'public.create_time_block_atomic(uuid,uuid,timestamptz,timestamptz,text,uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.create_time_block_atomic(uuid,uuid,timestamptz,timestamptz,text,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon/authenticated must not have EXECUTE on atomic booking RPCs';
  END IF;

  -- Seed two stores
  INSERT INTO auth.users (id, email) VALUES (v_user_id, 'owner@test.local');
  INSERT INTO public.stores (id, owner_id, name, subdomain) VALUES
    (v_store_a, v_user_id, 'Salon A', 'salon-a-check'),
    (v_store_b, v_user_id, 'Salon B', 'salon-b-check');

  INSERT INTO public.booking_settings (store_id, enabled, timezone, currency, deposit_type, deposit_value)
  VALUES (v_store_a, true, 'Europe/London', 'GBP', 'fixed', 2000);

  INSERT INTO public.booking_service_categories (id, store_id, name) VALUES (v_cat_a, v_store_a, 'Hair');
  INSERT INTO public.booking_services (id, store_id, category_id, name, duration_mins, price_type, price_minor, buffer_before_mins, buffer_after_mins)
  VALUES (v_svc_a, v_store_a, v_cat_a, 'Cut & Finish', 60, 'fixed', 6500, 0, 15);

  INSERT INTO public.booking_staff (id, store_id, name) VALUES (v_staff_a, v_store_a, 'Hannah');
  INSERT INTO public.booking_staff (id, store_id, name) VALUES (v_staff_b, v_store_b, 'Other Staff');

  -- 2. Cross-tenant composite FK must reject linking store B staff to store A booking
  BEGIN
    INSERT INTO public.booking_staff_services (store_id, staff_id, service_id)
    VALUES (v_store_a, v_staff_b, v_svc_a);
    RAISE EXCEPTION 'Cross-tenant FK should have failed';
  EXCEPTION WHEN foreign_key_violation THEN
    RAISE NOTICE 'OK: cross-tenant composite FK rejected';
  END;

  -- 3. Deleting category sets service.category_id = NULL without touching store_id
  DELETE FROM public.booking_service_categories WHERE id = v_cat_a;
  IF (SELECT category_id FROM public.booking_services WHERE id = v_svc_a) IS NOT NULL THEN
    RAISE EXCEPTION 'Expected category_id to be NULL after category delete';
  END IF;
  RAISE NOTICE 'OK: ON DELETE SET NULL (category_id) works';

  INSERT INTO public.booking_clients (id, store_id, email, name, phone)
  VALUES (v_client_a, v_store_a, 'client@test.local', 'Alex', '07700900000');

  -- 4. Booking overlap protection including buffer_after_mins (10:00-11:00 + 15m buffer -> occupied 10:00-11:15)
  v_booking_1 := public.create_booking_atomic(
    gen_random_uuid(), v_store_a, 'BK-001', v_client_a, v_staff_a, v_svc_a,
    false, 'online',
    '2027-01-12 10:00:00+00'::timestamptz, '2027-01-12 11:00:00+00'::timestamptz,
    0, 15, 'Europe/London',
    'Cut & Finish', 'fixed', 6500, 60, '[]'::jsonb, 'Hannah',
    'Alex', 'client@test.local', '07700900000', '{}'::jsonb,
    'GBP', 6500, 2000, 'held', 'unpaid',
    now() + interval '35 minutes', NULL, 'iphash1', '', '',
    'hash1', now() + interval '30 days', 'visitor', NULL, true, true
  );

  -- Overlapping into the 15-minute buffer (11:05-12:05) must fail with 23P01
  BEGIN
    PERFORM public.create_booking_atomic(
      gen_random_uuid(), v_store_a, 'BK-002', v_client_a, v_staff_a, v_svc_a,
      false, 'online',
      '2027-01-12 11:05:00+00'::timestamptz, '2027-01-12 12:05:00+00'::timestamptz,
      0, 0, 'Europe/London',
      'Cut & Finish', 'fixed', 6500, 60, '[]'::jsonb, 'Hannah',
      'Alex', 'client@test.local', '07700900000', '{}'::jsonb,
      'GBP', 6500, 0, 'confirmed', 'none',
      NULL, NULL, 'iphash2', '', '',
      'hash2', now() + interval '30 days', 'visitor', NULL, true, true
    );
    RAISE EXCEPTION 'Overlapping booking inside buffer should have failed';
  EXCEPTION WHEN exclusion_violation THEN
    RAISE NOTICE 'OK: bookings_no_staff_overlap rejected buffer overlap (23P01)';
  END;

  -- Back-to-back at 11:15-12:15 must succeed
  v_booking_2 := public.create_booking_atomic(
    gen_random_uuid(), v_store_a, 'BK-003', v_client_a, v_staff_a, v_svc_a,
    false, 'online',
    '2027-01-12 11:15:00+00'::timestamptz, '2027-01-12 12:15:00+00'::timestamptz,
    0, 0, 'Europe/London',
    'Cut & Finish', 'fixed', 6500, 60, '[]'::jsonb, 'Hannah',
    'Alex', 'client@test.local', '07700900000', '{}'::jsonb,
    'GBP', 6500, 0, 'confirmed', 'none',
    NULL, NULL, 'iphash2', '', '',
    'hash3', now() + interval '30 days', 'visitor', NULL, true, true
  );
  RAISE NOTICE 'OK: back-to-back booking after buffer succeeded';

  -- 5. Time block overlapping active booking must fail with 23P01
  BEGIN
    PERFORM public.create_time_block_atomic(
      v_store_a, v_staff_a,
      '2027-01-12 11:30:00+00'::timestamptz, '2027-01-12 12:00:00+00'::timestamptz,
      'Lunch', v_user_id
    );
    RAISE EXCEPTION 'Overlapping time block should have failed';
  EXCEPTION WHEN exclusion_violation THEN
    RAISE NOTICE 'OK: create_time_block_atomic rejected overlap with active booking';
  END;

  -- 6. record_booking_payment_atomic on cancelled booking records paid_at + paid_amount_minor + refund row in one txn
  UPDATE public.bookings SET status = 'cancelled', cancelled_at = now(), cancelled_by = 'client' WHERE id = v_booking_1.id;
  SELECT * INTO v_pay FROM public.record_booking_payment_atomic(
    v_store_a, v_booking_1.id, 2000, 'pi_late_1', 'cs_late_1', 'instant', 48
  );
  IF v_pay.outcome <> 'needs_late_refund' OR v_pay.refund_id IS NULL THEN
    RAISE EXCEPTION 'Expected needs_late_refund with refund_id, got %', v_pay;
  END IF;
  IF (SELECT paid_amount_minor FROM public.bookings WHERE id = v_booking_1.id) <> 2000 THEN
    RAISE EXCEPTION 'Expected paid_amount_minor=2000 on cancelled booking';
  END IF;
  RAISE NOTICE 'OK: late payment on cancelled booking recorded payment and refund row atomically';

  -- 7. Refund accounting: definite rejection (retryable=false) does NOT block a subsequent refund attempt,
  --    whereas retryable timeout (retryable=true) DOES reserve the balance.
  UPDATE public.booking_refunds SET status = 'failed', retryable = false, last_error = 'definite_reject' WHERE id = v_pay.refund_id;
  v_ref1 := public.create_booking_refund_atomic(v_store_a, v_booking_1.id, 2000, 'late_payment_auto', 'Retry after permanent reject', NULL);
  UPDATE public.booking_refunds SET status = 'failed', retryable = true, last_error = 'timeout' WHERE id = v_ref1.id;
  BEGIN
    PERFORM public.create_booking_refund_atomic(v_store_a, v_booking_1.id, 2000, 'late_payment_auto', 'Should be blocked by retryable timeout', NULL);
    RAISE EXCEPTION 'Second refund row should be blocked while retryable timeout is unresolved';
  EXCEPTION WHEN raise_exception THEN
    GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT;
    IF v_err <> 'REFUND_EXCEEDS_PAID' THEN
      RAISE EXCEPTION 'Unexpected error: %', v_err;
    END IF;
    RAISE NOTICE 'OK: retryable timeout blocks duplicate refund row while definite rejection does not';
  END;

  -- 8. UK GDPR scrub anonymises client with paid booking and scrubs booking PII
  SELECT * INTO v_gdpr FROM public.anonymise_booking_client_atomic(v_store_a, v_client_a);
  IF v_gdpr.mode <> 'anonymised' OR v_gdpr.scrubbed_bookings <> 2 THEN
    RAISE EXCEPTION 'Unexpected GDPR result: %', v_gdpr;
  END IF;
  IF (SELECT client_email_snapshot FROM public.bookings WHERE id = v_booking_1.id) IS NOT NULL THEN
    RAISE EXCEPTION 'Expected client_email_snapshot to be scrubbed';
  END IF;
  RAISE NOTICE 'OK: UK GDPR scrub works';

  -- 9. Store cascade delete works cleanly with DEFERRABLE INITIALLY DEFERRED staff FK
  DELETE FROM public.stores WHERE id = v_store_a;
  DELETE FROM public.stores WHERE id = v_store_b;
  RAISE NOTICE 'OK: Store cascade delete succeeded with deferred staff FK';
END $$;
