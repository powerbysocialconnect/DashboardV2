-- Needs: 20261225120000_bookings_core.sql
-- Hardening migration addressing all Sage Step 2 & Step 3 review points:
-- 1. Duplicate payment-intent tracking & auto-refund on booking_refunds
-- 2. Hold-cap advisory locks on (store, ip) and (store, email)
-- 3. GDPR anonymisation guard for upcoming active bookings + scrubbing refund reasons & notification errors
-- 4. Atomic settle_booking_refund_atomic & transition_booking_status_atomic RPCs

ALTER TABLE public.booking_refunds
  ADD COLUMN IF NOT EXISTS payment_intent_id text;

ALTER TABLE public.booking_refunds
  DROP CONSTRAINT IF EXISTS booking_refunds_kind_check;

ALTER TABLE public.booking_refunds
  ADD CONSTRAINT booking_refunds_kind_check CHECK (kind IN (
    'client_cancel', 'owner_cancel', 'owner_decline', 'approval_expired',
    'late_payment_auto', 'duplicate_payment_auto', 'owner_manual'
  ));

CREATE UNIQUE INDEX IF NOT EXISTS booking_refunds_dup_pi_uidx
  ON public.booking_refunds (booking_id, payment_intent_id)
  WHERE kind = 'duplicate_payment_auto' AND payment_intent_id IS NOT NULL;

-- Update create_booking_atomic: lock (store, ip) and (store, email) before staff lock when enforcing hold caps
CREATE OR REPLACE FUNCTION public.create_booking_atomic(
  p_id uuid,
  p_store_id uuid,
  p_reference text,
  p_client_id uuid,
  p_staff_id uuid,
  p_service_id uuid,
  p_requested_any_staff boolean,
  p_source text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_buffer_before_mins integer,
  p_buffer_after_mins integer,
  p_timezone_snapshot text,
  p_service_name_snapshot text,
  p_service_price_type_snapshot text,
  p_service_price_minor_snapshot integer,
  p_service_duration_mins_snapshot integer,
  p_addons_snapshot jsonb,
  p_staff_name_snapshot text,
  p_client_name_snapshot text,
  p_client_email_snapshot text,
  p_client_phone_snapshot text,
  p_policy_snapshot jsonb,
  p_currency text,
  p_total_price_minor integer,
  p_deposit_amount_minor integer,
  p_status text,
  p_payment_status text,
  p_hold_expires_at timestamptz,
  p_approval_expires_at timestamptz,
  p_created_ip_hash text,
  p_client_notes text,
  p_private_notes text,
  p_manage_token_hash text,
  p_manage_token_expires_at timestamptz,
  p_actor_type text,
  p_actor_id uuid,
  p_check_time_blocks boolean DEFAULT true,
  p_enforce_hold_caps boolean DEFAULT true
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_range tstzrange;
  v_ip_holds integer;
  v_email_holds integer;
  v_row public.bookings;
BEGIN
  -- Canonical lock order: hold_ip -> hold_email -> staff_id (prevents cross-staff hold-cap races and deadlocks)
  IF p_enforce_hold_caps AND p_status = 'held' THEN
    IF p_created_ip_hash IS NOT NULL THEN
      PERFORM pg_advisory_xact_lock(hashtext('booking_hold_ip:' || p_store_id::text || ':' || p_created_ip_hash));
    END IF;
    IF p_client_email_snapshot IS NOT NULL THEN
      PERFORM pg_advisory_xact_lock(hashtext('booking_hold_email:' || p_store_id::text || ':' || lower(p_client_email_snapshot)));
    END IF;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('booking_staff:' || p_staff_id::text));
  PERFORM public.booking_sweep_expired_holds_for_staff(p_staff_id);

  v_range := tstzrange(
    p_starts_at - (p_buffer_before_mins * interval '1 minute'),
    p_ends_at + (p_buffer_after_mins * interval '1 minute'),
    '[)'
  );

  IF p_enforce_hold_caps AND p_status = 'held' THEN
    IF p_created_ip_hash IS NOT NULL THEN
      SELECT count(*) INTO v_ip_holds
      FROM public.bookings
      WHERE store_id = p_store_id
        AND status = 'held'
        AND hold_expires_at > now()
        AND created_ip_hash = p_created_ip_hash;
      IF v_ip_holds >= 2 THEN
        RAISE EXCEPTION 'HOLD_LIMIT_REACHED' USING ERRCODE = 'P0001';
      END IF;
    END IF;

    IF p_client_email_snapshot IS NOT NULL THEN
      SELECT count(*) INTO v_email_holds
      FROM public.bookings
      WHERE store_id = p_store_id
        AND status = 'held'
        AND hold_expires_at > now()
        AND lower(client_email_snapshot) = lower(p_client_email_snapshot);
      IF v_email_holds >= 2 THEN
        RAISE EXCEPTION 'HOLD_LIMIT_REACHED' USING ERRCODE = 'P0001';
      END IF;
    END IF;
  END IF;

  IF p_check_time_blocks THEN
    IF EXISTS (
      SELECT 1 FROM public.booking_time_blocks
      WHERE store_id = p_store_id
        AND staff_id = p_staff_id
        AND tstzrange(starts_at, ends_at, '[)') && v_range
    ) THEN
      RAISE EXCEPTION 'SLOT_TAKEN' USING ERRCODE = '23P01';
    END IF;
  END IF;

  INSERT INTO public.bookings (
    id, store_id, reference, client_id, staff_id, service_id,
    requested_any_staff, source,
    original_starts_at, starts_at, ends_at,
    buffer_before_mins, buffer_after_mins, occupied_range, timezone_snapshot,
    service_name_snapshot, service_price_type_snapshot, service_price_minor_snapshot,
    service_duration_mins_snapshot, addons_snapshot, staff_name_snapshot,
    client_name_snapshot, client_email_snapshot, client_phone_snapshot, policy_snapshot,
    currency, total_price_minor, deposit_amount_minor,
    status, payment_status, hold_expires_at, approval_expires_at,
    created_ip_hash, client_notes, private_notes,
    manage_token_hash, manage_token_expires_at
  )
  VALUES (
    COALESCE(p_id, gen_random_uuid()), p_store_id, p_reference, p_client_id, p_staff_id, p_service_id,
    p_requested_any_staff, p_source,
    p_starts_at, p_starts_at, p_ends_at,
    p_buffer_before_mins, p_buffer_after_mins, v_range, p_timezone_snapshot,
    p_service_name_snapshot, p_service_price_type_snapshot, p_service_price_minor_snapshot,
    p_service_duration_mins_snapshot, COALESCE(p_addons_snapshot, '[]'::jsonb), p_staff_name_snapshot,
    p_client_name_snapshot, p_client_email_snapshot, COALESCE(p_client_phone_snapshot, ''), COALESCE(p_policy_snapshot, '{}'::jsonb),
    p_currency, p_total_price_minor, p_deposit_amount_minor,
    p_status, p_payment_status, p_hold_expires_at, p_approval_expires_at,
    p_created_ip_hash, COALESCE(p_client_notes, ''), COALESCE(p_private_notes, ''),
    p_manage_token_hash, p_manage_token_expires_at
  )
  RETURNING * INTO v_row;

  INSERT INTO public.booking_events (
    store_id, booking_id, event_type, actor_type, actor_id, from_status, to_status, metadata
  )
  VALUES (
    p_store_id, v_row.id, 'created', p_actor_type, p_actor_id, NULL, v_row.status,
    jsonb_build_object('source', p_source, 'requested_any_staff', p_requested_any_staff)
  );

  RETURN v_row;
END;
$$;

-- Update record_booking_payment_atomic: handle duplicate payment intents cleanly
CREATE OR REPLACE FUNCTION public.record_booking_payment_atomic(
  p_store_id uuid,
  p_booking_id uuid,
  p_paid_amount_minor integer,
  p_payment_intent_id text,
  p_checkout_session_id text,
  p_approval_mode text,
  p_approval_expiry_hours integer
)
RETURNS TABLE (
  outcome text,
  booking_status text,
  payment_status text,
  refund_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_cur public.bookings;
  v_target_status text;
  v_approval_expires timestamptz;
  v_refund_id uuid;
  v_blocked boolean;
BEGIN
  SELECT * INTO v_cur
  FROM public.bookings
  WHERE store_id = p_store_id AND id = p_booking_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('booking_staff:' || v_cur.staff_id::text));
  PERFORM public.booking_sweep_expired_holds_for_staff(v_cur.staff_id);

  SELECT * INTO v_cur
  FROM public.bookings
  WHERE store_id = p_store_id AND id = p_booking_id
  FOR UPDATE;

  IF v_cur.paid_at IS NOT NULL THEN
    -- Same payment intent replay -> idempotent no-op
    IF p_payment_intent_id IS NULL OR v_cur.stripe_payment_intent_id = p_payment_intent_id THEN
      RETURN QUERY SELECT 'already_recorded'::text, v_cur.status, v_cur.payment_status, NULL::uuid;
      RETURN;
    END IF;

    -- Different payment intent on an already-paid booking -> record duplicate_payment_auto refund row atomically
    INSERT INTO public.booking_refunds (
      store_id, booking_id, amount_minor, kind, reason, status, payment_intent_id
    )
    VALUES (
      p_store_id, v_cur.id, p_paid_amount_minor, 'duplicate_payment_auto',
      'Duplicate payment received for an already paid booking', 'pending', p_payment_intent_id
    )
    ON CONFLICT (booking_id, payment_intent_id)
      WHERE kind = 'duplicate_payment_auto' AND payment_intent_id IS NOT NULL
    DO NOTHING
    RETURNING id INTO v_refund_id;

    IF v_refund_id IS NULL THEN
      SELECT id INTO v_refund_id
      FROM public.booking_refunds
      WHERE booking_id = v_cur.id
        AND kind = 'duplicate_payment_auto'
        AND payment_intent_id = p_payment_intent_id;
      RETURN QUERY SELECT 'already_recorded'::text, v_cur.status, v_cur.payment_status, v_refund_id;
      RETURN;
    END IF;

    INSERT INTO public.booking_events (
      store_id, booking_id, event_type, actor_type, from_status, to_status, metadata
    )
    VALUES (
      p_store_id, v_cur.id, 'duplicate_payment_received', 'stripe', v_cur.status, v_cur.status,
      jsonb_build_object('payment_intent_id', p_payment_intent_id, 'amount_minor', p_paid_amount_minor, 'refund_id', v_refund_id)
    );

    RETURN QUERY SELECT 'duplicate_payment'::text, v_cur.status, v_cur.payment_status, v_refund_id;
    RETURN;
  END IF;

  v_target_status := CASE WHEN p_approval_mode = 'manual' THEN 'pending_approval' ELSE 'confirmed' END;
  v_approval_expires := CASE
    WHEN v_target_status = 'pending_approval'
    THEN LEAST(now() + (GREATEST(1, COALESCE(p_approval_expiry_hours, 48)) * interval '1 hour'), v_cur.starts_at)
    ELSE NULL
  END;

  IF v_cur.status = 'cancelled' THEN
    UPDATE public.bookings
    SET paid_amount_minor = p_paid_amount_minor,
        paid_at = now(),
        stripe_payment_intent_id = COALESCE(p_payment_intent_id, stripe_payment_intent_id),
        stripe_checkout_session_id = COALESCE(p_checkout_session_id, stripe_checkout_session_id),
        payment_status = 'paid'
    WHERE id = v_cur.id;

    INSERT INTO public.booking_refunds (
      store_id, booking_id, amount_minor, kind, reason, status, payment_intent_id
    )
    VALUES (
      p_store_id, v_cur.id, p_paid_amount_minor, 'late_payment_auto',
      'Payment received after booking was cancelled', 'pending', p_payment_intent_id
    )
    RETURNING id INTO v_refund_id;

    INSERT INTO public.booking_events (
      store_id, booking_id, event_type, actor_type, from_status, to_status, metadata
    )
    VALUES (
      p_store_id, v_cur.id, 'late_payment_on_cancelled', 'stripe', 'cancelled', 'cancelled',
      jsonb_build_object('paid_amount_minor', p_paid_amount_minor, 'refund_id', v_refund_id)
    );

    RETURN QUERY SELECT 'needs_late_refund'::text, 'cancelled'::text, 'paid'::text, v_refund_id;
    RETURN;
  END IF;

  IF v_cur.status = 'held' AND (v_cur.hold_expires_at IS NULL OR v_cur.hold_expires_at > now()) THEN
    UPDATE public.bookings
    SET status = v_target_status,
        payment_status = 'paid',
        paid_amount_minor = p_paid_amount_minor,
        paid_at = now(),
        hold_expires_at = NULL,
        approval_expires_at = v_approval_expires,
        stripe_payment_intent_id = COALESCE(p_payment_intent_id, stripe_payment_intent_id),
        stripe_checkout_session_id = COALESCE(p_checkout_session_id, stripe_checkout_session_id)
    WHERE id = v_cur.id;

    INSERT INTO public.booking_events (
      store_id, booking_id, event_type, actor_type, from_status, to_status, metadata
    )
    VALUES (
      p_store_id, v_cur.id, 'payment_confirmed', 'stripe', 'held', v_target_status,
      jsonb_build_object('paid_amount_minor', p_paid_amount_minor)
    );

    RETURN QUERY SELECT v_target_status, v_target_status, 'paid'::text, NULL::uuid;
    RETURN;
  END IF;

  IF v_cur.status IN ('expired', 'held') THEN
    SELECT EXISTS (
      SELECT 1 FROM public.booking_time_blocks
      WHERE store_id = p_store_id
        AND staff_id = v_cur.staff_id
        AND tstzrange(starts_at, ends_at, '[)') && v_cur.occupied_range
    ) INTO v_blocked;

    IF NOT v_blocked THEN
      BEGIN
        UPDATE public.bookings
        SET status = v_target_status,
            payment_status = 'paid',
            paid_amount_minor = p_paid_amount_minor,
            paid_at = now(),
            hold_expires_at = NULL,
            approval_expires_at = v_approval_expires,
            stripe_payment_intent_id = COALESCE(p_payment_intent_id, stripe_payment_intent_id),
            stripe_checkout_session_id = COALESCE(p_checkout_session_id, stripe_checkout_session_id)
        WHERE id = v_cur.id;

        INSERT INTO public.booking_events (
          store_id, booking_id, event_type, actor_type, from_status, to_status, metadata
        )
        VALUES (
          p_store_id, v_cur.id, 'late_payment_rebooked', 'stripe', v_cur.status, v_target_status,
          jsonb_build_object('paid_amount_minor', p_paid_amount_minor)
        );

        RETURN QUERY SELECT ('rebooked_' || v_target_status)::text, v_target_status, 'paid'::text, NULL::uuid;
        RETURN;
      EXCEPTION WHEN exclusion_violation THEN
        v_blocked := true;
      END;
    END IF;

    UPDATE public.bookings
    SET status = 'expired',
        paid_amount_minor = p_paid_amount_minor,
        paid_at = now(),
        stripe_payment_intent_id = COALESCE(p_payment_intent_id, stripe_payment_intent_id),
        stripe_checkout_session_id = COALESCE(p_checkout_session_id, stripe_checkout_session_id),
        payment_status = 'paid'
    WHERE id = v_cur.id;

    INSERT INTO public.booking_refunds (
      store_id, booking_id, amount_minor, kind, reason, status, payment_intent_id
    )
    VALUES (
      p_store_id, v_cur.id, p_paid_amount_minor, 'late_payment_auto',
      'Payment received after hold expired and slot was taken', 'pending', p_payment_intent_id
    )
    RETURNING id INTO v_refund_id;

    INSERT INTO public.booking_events (
      store_id, booking_id, event_type, actor_type, from_status, to_status, metadata
    )
    VALUES (
      p_store_id, v_cur.id, 'late_payment_slot_taken', 'stripe', v_cur.status, 'expired',
      jsonb_build_object('paid_amount_minor', p_paid_amount_minor, 'refund_id', v_refund_id)
    );

    RETURN QUERY SELECT 'needs_late_refund'::text, 'expired'::text, 'paid'::text, v_refund_id;
    RETURN;
  END IF;

  UPDATE public.bookings
  SET paid_amount_minor = p_paid_amount_minor,
      paid_at = now(),
      payment_status = 'paid',
      stripe_payment_intent_id = COALESCE(p_payment_intent_id, stripe_payment_intent_id),
      stripe_checkout_session_id = COALESCE(p_checkout_session_id, stripe_checkout_session_id)
  WHERE id = v_cur.id;

  RETURN QUERY SELECT v_cur.status, v_cur.status, 'paid'::text, NULL::uuid;
END;
$$;

-- Update create_booking_refund_atomic: exclude duplicate_payment_auto from booking's own refund cap
CREATE OR REPLACE FUNCTION public.create_booking_refund_atomic(
  p_store_id uuid,
  p_booking_id uuid,
  p_amount_minor integer,
  p_kind text,
  p_reason text,
  p_created_by uuid DEFAULT NULL
)
RETURNS public.booking_refunds
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_booking public.bookings;
  v_committed integer;
  v_row public.booking_refunds;
BEGIN
  IF p_amount_minor IS NULL OR p_amount_minor <= 0 THEN
    RAISE EXCEPTION 'INVALID_REFUND_AMOUNT' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE store_id = p_store_id AND id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  SELECT COALESCE(SUM(amount_minor), 0) INTO v_committed
  FROM public.booking_refunds
  WHERE booking_id = p_booking_id
    AND kind <> 'duplicate_payment_auto'
    AND (
      status IN ('pending', 'succeeded')
      OR (status = 'failed' AND retryable = true)
    );

  IF v_committed + p_amount_minor > v_booking.paid_amount_minor THEN
    RAISE EXCEPTION 'REFUND_EXCEEDS_PAID' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.booking_refunds (
    store_id, booking_id, amount_minor, kind, reason, status, created_by, payment_intent_id
  )
  VALUES (
    p_store_id, p_booking_id, p_amount_minor, p_kind, COALESCE(p_reason, ''), 'pending', p_created_by, v_booking.stripe_payment_intent_id
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- Atomic refund settlement RPC (Sage Step 3 note)
CREATE OR REPLACE FUNCTION public.settle_booking_refund_atomic(
  p_store_id uuid,
  p_refund_id uuid,
  p_stripe_refund_id text
)
RETURNS TABLE (
  refunded_amount_minor integer,
  payment_status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_ref public.booking_refunds;
  v_booking public.bookings;
  v_total_refunded integer;
  v_next_payment_status text;
BEGIN
  SELECT * INTO v_ref
  FROM public.booking_refunds
  WHERE store_id = p_store_id AND id = p_refund_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'REFUND_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE store_id = p_store_id AND id = v_ref.booking_id
  FOR UPDATE;

  UPDATE public.booking_refunds
  SET status = 'succeeded',
      retryable = false,
      stripe_refund_id = p_stripe_refund_id,
      attempts = attempts + 1,
      last_error = NULL,
      updated_at = now()
  WHERE id = p_refund_id;

  IF v_ref.kind = 'duplicate_payment_auto' THEN
    -- Duplicate PI refund does not alter the booking's own paid/refunded balance
    INSERT INTO public.booking_events (
      store_id, booking_id, event_type, actor_type, metadata
    )
    VALUES (
      p_store_id, v_booking.id, 'duplicate_payment_refunded', 'stripe',
      jsonb_build_object('refund_id', v_ref.id, 'stripe_refund_id', p_stripe_refund_id, 'amount_minor', v_ref.amount_minor)
    );
    RETURN QUERY SELECT v_booking.refunded_amount_minor, v_booking.payment_status;
    RETURN;
  END IF;

  SELECT COALESCE(SUM(amount_minor), 0) INTO v_total_refunded
  FROM public.booking_refunds
  WHERE booking_id = v_booking.id
    AND kind <> 'duplicate_payment_auto'
    AND status = 'succeeded';

  v_next_payment_status := CASE
    WHEN v_ref.kind = 'late_payment_auto' THEN 'late_payment_refunded'
    WHEN v_total_refunded >= v_booking.paid_amount_minor AND v_total_refunded > 0 THEN 'refunded'
    WHEN v_total_refunded > 0 THEN 'partially_refunded'
    ELSE v_booking.payment_status
  END;

  UPDATE public.bookings
  SET refunded_amount_minor = v_total_refunded,
      payment_status = v_next_payment_status
  WHERE id = v_booking.id;

  INSERT INTO public.booking_events (
    store_id, booking_id, event_type, actor_type, metadata
  )
  VALUES (
    p_store_id, v_booking.id, 'refund_succeeded', 'stripe',
    jsonb_build_object('refund_id', v_ref.id, 'stripe_refund_id', p_stripe_refund_id, 'amount_minor', v_ref.amount_minor, 'kind', v_ref.kind)
  );

  RETURN QUERY SELECT v_total_refunded, v_next_payment_status;
END;
$$;

REVOKE ALL ON FUNCTION public.settle_booking_refund_atomic(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_booking_refund_atomic(uuid, uuid, text) TO service_role;

-- Atomic status-guarded transition RPC for cancel / approve / decline / arrived / completed / no_show
CREATE OR REPLACE FUNCTION public.transition_booking_status_atomic(
  p_store_id uuid,
  p_booking_id uuid,
  p_allowed_from text[],
  p_to_status text,
  p_actor_type text,
  p_actor_id uuid,
  p_cancelled_by text DEFAULT NULL,
  p_cancellation_reason text DEFAULT NULL
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_cur public.bookings;
  v_row public.bookings;
BEGIN
  SELECT * INTO v_cur
  FROM public.bookings
  WHERE store_id = p_store_id AND id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF NOT (v_cur.status = ANY(p_allowed_from)) THEN
    RAISE EXCEPTION 'INVALID_STATUS_TRANSITION' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.bookings
  SET status = p_to_status,
      cancelled_at = CASE WHEN p_to_status = 'cancelled' THEN now() ELSE cancelled_at END,
      cancelled_by = CASE WHEN p_to_status = 'cancelled' THEN COALESCE(p_cancelled_by, cancelled_by) ELSE cancelled_by END,
      cancellation_reason = CASE WHEN p_to_status = 'cancelled' AND p_cancellation_reason IS NOT NULL THEN p_cancellation_reason ELSE cancellation_reason END,
      ics_sequence = CASE WHEN p_to_status = 'cancelled' THEN ics_sequence + 1 ELSE ics_sequence END,
      approval_expires_at = CASE WHEN p_to_status <> 'pending_approval' THEN NULL ELSE approval_expires_at END
  WHERE id = v_cur.id
  RETURNING * INTO v_row;

  INSERT INTO public.booking_events (
    store_id, booking_id, event_type, actor_type, actor_id, from_status, to_status, metadata
  )
  VALUES (
    p_store_id, v_cur.id, 'status_changed', p_actor_type, p_actor_id, v_cur.status, p_to_status,
    CASE WHEN p_cancellation_reason IS NOT NULL AND p_cancellation_reason <> ''
      THEN jsonb_build_object('reason', p_cancellation_reason)
      ELSE '{}'::jsonb
    END
  );

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.transition_booking_status_atomic(uuid, uuid, text[], text, text, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.transition_booking_status_atomic(uuid, uuid, text[], text, text, uuid, text, text) TO service_role;

-- Update anonymise_booking_client_atomic: refuse if upcoming active bookings exist, and scrub refund reasons & notification errors
CREATE OR REPLACE FUNCTION public.anonymise_booking_client_atomic(
  p_store_id uuid,
  p_client_id uuid
)
RETURNS TABLE (
  mode text,
  scrubbed_bookings integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_has_paid boolean;
  v_booking_ids uuid[];
  v_scrubbed integer := 0;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.booking_clients
    WHERE store_id = p_store_id AND id = p_client_id
    FOR UPDATE
  ) THEN
    RAISE EXCEPTION 'CLIENT_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings
    WHERE store_id = p_store_id
      AND client_id = p_client_id
      AND status IN ('held', 'pending_approval', 'confirmed', 'arrived')
      AND ends_at > now()
  ) THEN
    RAISE EXCEPTION 'CLIENT_HAS_UPCOMING_BOOKINGS' USING ERRCODE = 'P0001';
  END IF;

  SELECT COALESCE(array_agg(id), ARRAY[]::uuid[]),
         COALESCE(bool_or(paid_amount_minor > 0), false)
  INTO v_booking_ids, v_has_paid
  FROM public.bookings
  WHERE store_id = p_store_id AND client_id = p_client_id;

  IF array_length(v_booking_ids, 1) IS NOT NULL THEN
    UPDATE public.bookings
    SET client_name_snapshot = 'Deleted client',
        client_email_snapshot = NULL,
        client_phone_snapshot = '',
        client_notes = '',
        private_notes = '',
        cancellation_reason = '',
        created_ip_hash = NULL,
        manage_token_hash = NULL,
        manage_token_version = manage_token_version + 1,
        manage_token_expires_at = now()
    WHERE id = ANY(v_booking_ids);

    GET DIAGNOSTICS v_scrubbed = ROW_COUNT;

    UPDATE public.booking_notifications
    SET recipient = '[redacted]', last_error = NULL, updated_at = now()
    WHERE booking_id = ANY(v_booking_ids);

    UPDATE public.booking_refunds
    SET reason = '', last_error = NULL, updated_at = now()
    WHERE booking_id = ANY(v_booking_ids);

    UPDATE public.booking_events
    SET metadata = '{"redacted": true}'::jsonb
    WHERE booking_id = ANY(v_booking_ids);
  END IF;

  IF v_has_paid THEN
    UPDATE public.booking_clients
    SET email = NULL,
        name = 'Deleted client',
        phone = '',
        private_notes = '',
        user_id = NULL,
        anonymised_at = now(),
        updated_at = now()
    WHERE store_id = p_store_id AND id = p_client_id;

    RETURN QUERY SELECT 'anonymised'::text, v_scrubbed;
  ELSE
    DELETE FROM public.booking_clients
    WHERE store_id = p_store_id AND id = p_client_id;

    RETURN QUERY SELECT 'deleted'::text, v_scrubbed;
  END IF;
END;
$$;
