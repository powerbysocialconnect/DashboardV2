-- Needs: 20261225120000_bookings_core.sql
-- Needs: 20261225120500_bookings_hardening.sql
-- Ensure settle_booking_refund_atomic never lowers refunded_amount_minor below a Stripe-dashboard refund.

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
  v_effective_refunded integer;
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

  v_effective_refunded := GREATEST(COALESCE(v_booking.refunded_amount_minor, 0), v_total_refunded);

  v_next_payment_status := CASE
    WHEN v_ref.kind = 'late_payment_auto' THEN 'late_payment_refunded'
    WHEN v_effective_refunded >= v_booking.paid_amount_minor AND v_effective_refunded > 0 THEN 'refunded'
    WHEN v_effective_refunded > 0 THEN 'partially_refunded'
    ELSE v_booking.payment_status
  END;

  UPDATE public.bookings
  SET refunded_amount_minor = v_effective_refunded,
      payment_status = v_next_payment_status
  WHERE id = v_booking.id;

  INSERT INTO public.booking_events (
    store_id, booking_id, event_type, actor_type, metadata
  )
  VALUES (
    p_store_id, v_booking.id, 'refund_succeeded', 'stripe',
    jsonb_build_object('refund_id', v_ref.id, 'stripe_refund_id', p_stripe_refund_id, 'amount_minor', v_ref.amount_minor, 'kind', v_ref.kind)
  );

  RETURN QUERY SELECT v_effective_refunded, v_next_payment_status;
END;
$$;
