-- Verification checks for 20261225120500_bookings_hardening.sql (PGlite dryrun)
DO $$
DECLARE
  v_user_id uuid := gen_random_uuid();
  v_store_id uuid := gen_random_uuid();
  v_svc_id uuid := gen_random_uuid();
  v_staff_id uuid := gen_random_uuid();
  v_client_id uuid := gen_random_uuid();
  v_booking public.bookings;
  v_p1 record;
  v_p2 record;
  v_p3 record;
  v_settle record;
  v_ref public.booking_refunds;
  v_err text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (v_user_id, 'owner@hardening.test');
  INSERT INTO public.stores (id, owner_id, name, subdomain) VALUES (v_store_id, v_user_id, 'Hardening Salon', 'hardening-salon');
  INSERT INTO public.booking_settings (store_id, enabled) VALUES (v_store_id, true);
  INSERT INTO public.booking_services (id, store_id, name, duration_mins, price_type, price_minor)
  VALUES (v_svc_id, v_store_id, 'Cut', 60, 'fixed', 5000);
  INSERT INTO public.booking_staff (id, store_id, name) VALUES (v_staff_id, v_store_id, 'Sam');
  INSERT INTO public.booking_clients (id, store_id, email, name) VALUES (v_client_id, v_store_id, 'c@test.local', 'Chris');

  v_booking := public.create_booking_atomic(
    gen_random_uuid(), v_store_id, 'BK-H1', v_client_id, v_staff_id, v_svc_id,
    false, 'online', now() + interval '2 days', now() + interval '2 days 1 hour',
    0, 0, 'Europe/London', 'Cut', 'fixed', 5000, 60, '[]'::jsonb, 'Sam',
    'Chris', 'c@test.local', '', '{}'::jsonb, 'GBP', 5000, 2000,
    'held', 'unpaid', now() + interval '35 minutes', NULL, 'ip1', '', '',
    'h-1', now() + interval '30 days', 'visitor', NULL, true, true
  );

  -- 1. First payment succeeds
  SELECT * INTO v_p1 FROM public.record_booking_payment_atomic(v_store_id, v_booking.id, 2000, 'pi_first', 'cs_1', 'instant', 48);
  IF v_p1.outcome <> 'confirmed' THEN RAISE EXCEPTION 'Expected confirmed, got %', v_p1; END IF;

  -- 2. Same PI replay -> already_recorded
  SELECT * INTO v_p2 FROM public.record_booking_payment_atomic(v_store_id, v_booking.id, 2000, 'pi_first', 'cs_1', 'instant', 48);
  IF v_p2.outcome <> 'already_recorded' OR v_p2.refund_id IS NOT NULL THEN RAISE EXCEPTION 'Expected already_recorded, got %', v_p2; END IF;

  -- 3. Second DIFFERENT PI -> duplicate_payment + refund row with payment_intent_id = pi_second
  SELECT * INTO v_p3 FROM public.record_booking_payment_atomic(v_store_id, v_booking.id, 2000, 'pi_second', 'cs_2', 'instant', 48);
  IF v_p3.outcome <> 'duplicate_payment' OR v_p3.refund_id IS NULL THEN RAISE EXCEPTION 'Expected duplicate_payment with refund_id, got %', v_p3; END IF;

  -- Settle duplicate PI refund -> must NOT alter booking's own refunded_amount_minor or payment_status
  SELECT * INTO v_settle FROM public.settle_booking_refund_atomic(v_store_id, v_p3.refund_id, 're_dup_1');
  IF v_settle.refunded_amount_minor <> 0 OR v_settle.payment_status <> 'paid' THEN
    RAISE EXCEPTION 'Duplicate PI refund must not consume booking own balance: %', v_settle;
  END IF;

  -- 4. Booking's own refund cap still allows full 2000 refund
  v_ref := public.create_booking_refund_atomic(v_store_id, v_booking.id, 2000, 'owner_cancel', 'Owner cancelled', v_user_id);
  SELECT * INTO v_settle FROM public.settle_booking_refund_atomic(v_store_id, v_ref.id, 're_own_1');
  IF v_settle.refunded_amount_minor <> 2000 OR v_settle.payment_status <> 'refunded' THEN
    RAISE EXCEPTION 'Expected refunded_amount_minor=2000 and payment_status=refunded, got %', v_settle;
  END IF;

  -- 5. GDPR anonymise must refuse while future confirmed booking is still live
  BEGIN
    PERFORM public.anonymise_booking_client_atomic(v_store_id, v_client_id);
    RAISE EXCEPTION 'Should refuse GDPR anonymise while upcoming confirmed booking exists';
  EXCEPTION WHEN raise_exception THEN
    GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT;
    IF v_err <> 'CLIENT_HAS_UPCOMING_BOOKINGS' THEN RAISE EXCEPTION 'Unexpected error: %', v_err; END IF;
  END;

  -- Cancel via transition_booking_status_atomic, then GDPR anonymise succeeds and scrubs refund reason
  PERFORM public.transition_booking_status_atomic(v_store_id, v_booking.id, ARRAY['confirmed'], 'cancelled', 'owner', v_user_id, 'owner', 'Closed');
  PERFORM public.anonymise_booking_client_atomic(v_store_id, v_client_id);
  IF (SELECT reason FROM public.booking_refunds WHERE id = v_ref.id) <> '' THEN
    RAISE EXCEPTION 'Expected booking_refunds.reason to be scrubbed';
  END IF;

  DELETE FROM public.stores WHERE id = v_store_id;
  RAISE NOTICE 'OK: all hardening checks passed';
END $$;
