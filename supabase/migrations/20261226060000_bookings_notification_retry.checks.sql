-- Checks for 20261226060000_bookings_notification_retry.sql
DO $$
DECLARE
  v_store_id uuid := gen_random_uuid();
  v_owner_id uuid := gen_random_uuid();
  v_service_id uuid := gen_random_uuid();
  v_staff_id uuid := gen_random_uuid();
  v_b_failed uuid := gen_random_uuid();
  v_b_unknown uuid := gen_random_uuid();
  v_b_sticky uuid := gen_random_uuid();
  v_b_sent uuid := gen_random_uuid();
  v_b_perm uuid := gen_random_uuid();
  v_res record;
  v_sticky_flag boolean;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (v_owner_id, 'owner-notif@test.local');
  INSERT INTO public.stores (id, owner_id, name, subdomain)
  VALUES (v_store_id, v_owner_id, 'Notif Studio', 'notif-studio-test');

  INSERT INTO public.booking_services (id, store_id, name, duration_mins, price_minor)
  VALUES (v_service_id, v_store_id, 'Consult', 30, 0);

  INSERT INTO public.booking_staff (id, store_id, name)
  VALUES (v_staff_id, v_store_id, 'Alex');

  INSERT INTO public.bookings (
    id, store_id, service_id, staff_id, reference, status,
    starts_at, ends_at, original_starts_at, timezone_snapshot,
    service_name_snapshot, service_duration_mins_snapshot, service_price_type_snapshot,
    staff_name_snapshot, total_price_minor, currency,
    client_name_snapshot, client_email_snapshot
  )
  VALUES
    (v_b_failed, v_store_id, v_service_id, v_staff_id, 'BK-N1', 'expired',
     now() + interval '2 days', now() + interval '2 days 30 minutes', now() + interval '2 days', 'Europe/London',
     'Consult', 30, 'free', 'Alex', 0, 'GBP', 'Client 1', 'c1@test.local'),
    (v_b_unknown, v_store_id, v_service_id, v_staff_id, 'BK-N2', 'expired',
     now() + interval '3 days', now() + interval '3 days 30 minutes', now() + interval '3 days', 'Europe/London',
     'Consult', 30, 'free', 'Alex', 0, 'GBP', 'Client 2', 'c2@test.local'),
    (v_b_sticky, v_store_id, v_service_id, v_staff_id, 'BK-N5', 'expired',
     now() + interval '6 days', now() + interval '6 days 30 minutes', now() + interval '6 days', 'Europe/London',
     'Consult', 30, 'free', 'Alex', 0, 'GBP', 'Client 5', 'c5@test.local'),
    (v_b_sent, v_store_id, v_service_id, v_staff_id, 'BK-N3', 'expired',
     now() + interval '4 days', now() + interval '4 days 30 minutes', now() + interval '4 days', 'Europe/London',
     'Consult', 30, 'free', 'Alex', 0, 'GBP', 'Client 3', 'c3@test.local'),
    (v_b_perm, v_store_id, v_service_id, v_staff_id, 'BK-N4', 'expired',
     now() + interval '5 days', now() + interval '5 days 30 minutes', now() + interval '5 days', 'Europe/London',
     'Consult', 30, 'free', 'Alex', 0, 'GBP', 'Client 4', 'c4@test.local');

  -- 1. Known-failed (429, outcome_unknown=false) yesterday (>23h old): MUST be re-claimable today
  INSERT INTO public.booking_notifications (
    store_id, booking_id, channel, notification_type, dedup_key, recipient,
    status, retryable, outcome_unknown, attempts, next_retry_at, created_at
  ) VALUES (
    v_store_id, v_b_failed, 'email', 'client_request_expired', 'approval-expired:' || v_b_failed, 'c1@test.local',
    'failed', true, false, 1, now() - interval '24 hours', now() - interval '26 hours'
  );

  SELECT * INTO v_res FROM public.claim_booking_notification(
    v_store_id, v_b_failed, 'email', 'client_request_expired', 'approval-expired:' || v_b_failed, 'c1@test.local'
  );
  IF NOT v_res.claimed OR v_res.attempts <> 2 THEN
    RAISE EXCEPTION 'Expected known-failed >23h row to be reclaimed with attempts=2, got %', v_res;
  END IF;

  -- Overlapping run while lease is active must NOT claim
  SELECT * INTO v_res FROM public.claim_booking_notification(
    v_store_id, v_b_failed, 'email', 'client_request_expired', 'approval-expired:' || v_b_failed, 'c1@test.local'
  );
  IF v_res.claimed THEN
    RAISE EXCEPTION 'Expected overlapping claim to be refused while lease is active';
  END IF;

  -- 2. Unknown outcome yesterday (pending + expired lease >23h old): MUST NOT be reclaimed
  INSERT INTO public.booking_notifications (
    store_id, booking_id, channel, notification_type, dedup_key, recipient,
    status, retryable, outcome_unknown, attempts, lease_until, created_at
  ) VALUES (
    v_store_id, v_b_unknown, 'email', 'client_request_expired', 'approval-expired:' || v_b_unknown, 'c2@test.local',
    'pending', true, true, 1, now() - interval '25 hours', now() - interval '26 hours'
  );

  SELECT * INTO v_res FROM public.claim_booking_notification(
    v_store_id, v_b_unknown, 'email', 'client_request_expired', 'approval-expired:' || v_b_unknown, 'c2@test.local'
  );
  IF v_res.claimed THEN
    RAISE EXCEPTION 'Expected unknown-outcome >23h pending row NOT to be reclaimed';
  END IF;

  -- 3. Sticky latch: pending row reclaimed inside 23h sets outcome_unknown=true;
  --    even if later marked failed/retryable (e.g. 429), it MUST NOT be reclaimed after 23h.
  INSERT INTO public.booking_notifications (
    store_id, booking_id, channel, notification_type, dedup_key, recipient,
    status, retryable, outcome_unknown, attempts, lease_until, created_at
  ) VALUES (
    v_store_id, v_b_sticky, 'email', 'client_request_expired', 'approval-expired:' || v_b_sticky, 'c5@test.local',
    'pending', true, false, 1, now() - interval '10 minutes', now() - interval '1 hour'
  );

  SELECT * INTO v_res FROM public.claim_booking_notification(
    v_store_id, v_b_sticky, 'email', 'client_request_expired', 'approval-expired:' || v_b_sticky, 'c5@test.local'
  );
  IF NOT v_res.claimed THEN
    RAISE EXCEPTION 'Expected expired pending lease inside 23h to be reclaimed';
  END IF;

  SELECT outcome_unknown INTO v_sticky_flag FROM public.booking_notifications WHERE id = v_res.notification_id;
  IF NOT v_sticky_flag THEN
    RAISE EXCEPTION 'Expected reclaiming an expired pending lease to latch outcome_unknown=true';
  END IF;

  -- Simulate a later 429 marking status=failed (without clearing outcome_unknown) and aging past 23h
  UPDATE public.booking_notifications
  SET status = 'failed', retryable = true, lease_until = null,
      next_retry_at = now() - interval '1 hour',
      created_at = now() - interval '25 hours'
  WHERE id = v_res.notification_id;

  SELECT * INTO v_res FROM public.claim_booking_notification(
    v_store_id, v_b_sticky, 'email', 'client_request_expired', 'approval-expired:' || v_b_sticky, 'c5@test.local'
  );
  IF v_res.claimed THEN
    RAISE EXCEPTION 'Expected sticky outcome_unknown=true row marked failed NOT to be reclaimed after 23h';
  END IF;

  -- 4. Already sent: MUST NOT be reclaimed
  INSERT INTO public.booking_notifications (
    store_id, booking_id, channel, notification_type, dedup_key, recipient,
    status, retryable, attempts, sent_at, created_at
  ) VALUES (
    v_store_id, v_b_sent, 'email', 'client_request_expired', 'approval-expired:' || v_b_sent, 'c3@test.local',
    'sent', false, 1, now() - interval '26 hours', now() - interval '26 hours'
  );

  SELECT * INTO v_res FROM public.claim_booking_notification(
    v_store_id, v_b_sent, 'email', 'client_request_expired', 'approval-expired:' || v_b_sent, 'c3@test.local'
  );
  IF v_res.claimed THEN
    RAISE EXCEPTION 'Expected already-sent row NOT to be reclaimed';
  END IF;

  -- 5. Permanently failed (retryable=false): MUST NOT be reclaimed
  INSERT INTO public.booking_notifications (
    store_id, booking_id, channel, notification_type, dedup_key, recipient,
    status, retryable, attempts, created_at
  ) VALUES (
    v_store_id, v_b_perm, 'email', 'client_request_expired', 'approval-expired:' || v_b_perm, 'c4@test.local',
    'failed', false, 1, now() - interval '26 hours'
  );

  SELECT * INTO v_res FROM public.claim_booking_notification(
    v_store_id, v_b_perm, 'email', 'client_request_expired', 'approval-expired:' || v_b_perm, 'c4@test.local'
  );
  IF v_res.claimed THEN
    RAISE EXCEPTION 'Expected permanently failed row NOT to be reclaimed';
  END IF;
END;
$$;
