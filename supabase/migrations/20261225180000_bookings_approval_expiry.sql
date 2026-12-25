-- Needs: 20261225120000_bookings_core.sql
-- Needs: 20261225120500_bookings_hardening.sql
-- =============================================================================
-- Bookings Approval Expiry RPC & Partial Index
-- Atomically expires overdue pending_approval requests, frees the slot, and
-- queues a single 'approval_expired' refund row if a deposit was paid.
-- Safe against concurrent owner approval/decline and duplicate sweeper runs.
-- =============================================================================

CREATE INDEX IF NOT EXISTS bookings_pending_approval_expiry_idx
  ON public.bookings (approval_expires_at)
  WHERE status = 'pending_approval' AND approval_expires_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.expire_booking_approval_atomic(
  p_store_id uuid,
  p_booking_id uuid
)
RETURNS TABLE (
  outcome text,
  booking_status text,
  refund_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_cur public.bookings;
  v_reserved integer := 0;
  v_to_refund integer := 0;
  v_refund_id uuid := NULL;
BEGIN
  SELECT * INTO v_cur
  FROM public.bookings
  WHERE id = p_booking_id AND store_id = p_store_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::text, NULL::uuid;
    RETURN;
  END IF;

  -- Race-safe: if owner just approved/declined or a parallel sweep already expired it, no-op.
  IF v_cur.status <> 'pending_approval' THEN
    RETURN QUERY SELECT 'already_handled'::text, v_cur.status, NULL::uuid;
    RETURN;
  END IF;

  IF v_cur.approval_expires_at IS NULL OR v_cur.approval_expires_at > now() THEN
    RETURN QUERY SELECT 'not_expired'::text, v_cur.status, NULL::uuid;
    RETURN;
  END IF;

  UPDATE public.bookings
  SET status = 'expired',
      updated_at = now()
  WHERE id = v_cur.id;

  INSERT INTO public.booking_events (
    store_id, booking_id, event_type, actor_type, from_status, to_status, metadata
  )
  VALUES (
    p_store_id,
    v_cur.id,
    'approval_expired',
    'system',
    'pending_approval',
    'expired',
    jsonb_build_object('approval_expires_at', v_cur.approval_expires_at)
  );

  -- Queue at most one full refund for any unrefunded paid deposit in the same transaction.
  SELECT COALESCE(SUM(amount_minor), 0) INTO v_reserved
  FROM public.booking_refunds
  WHERE booking_id = v_cur.id
    AND (
      status IN ('pending', 'succeeded')
      OR (status = 'failed' AND retryable = true)
    );

  v_to_refund := GREATEST(0, COALESCE(v_cur.paid_amount_minor, 0) - v_reserved);

  IF v_to_refund > 0 THEN
    INSERT INTO public.booking_refunds (
      store_id, booking_id, amount_minor, kind, reason, status
    )
    VALUES (
      p_store_id,
      v_cur.id,
      v_to_refund,
      'approval_expired',
      'Booking request expired before owner responded',
      'pending'
    )
    RETURNING id INTO v_refund_id;

    RETURN QUERY SELECT 'expired_with_refund'::text, 'expired'::text, v_refund_id;
    RETURN;
  END IF;

  RETURN QUERY SELECT 'expired_no_refund'::text, 'expired'::text, NULL::uuid;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_booking_approval_atomic(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_booking_approval_atomic(uuid, uuid) TO service_role;
