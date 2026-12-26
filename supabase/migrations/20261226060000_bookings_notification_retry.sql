-- Needs: 20261225120000_bookings_core.sql
-- Sticky outcome_unknown marker on booking_notifications:
-- Once any attempt has an unknown outcome (crash mid-send, network timeout, or 5xx),
-- outcome_unknown latches true permanently so the notification is ONLY retried inside
-- Resend's 23h idempotency window (never past 23h, even if a later attempt gets 429).
-- Clear rejections (e.g. 429 with outcome_unknown = false) remain eligible for next-day retry.

ALTER TABLE public.booking_notifications
  ADD COLUMN IF NOT EXISTS outcome_unknown boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.claim_booking_notification(
  p_store_id uuid,
  p_booking_id uuid,
  p_channel text,
  p_notification_type text,
  p_dedup_key text,
  p_recipient text
)
RETURNS TABLE (
  claimed boolean,
  notification_id uuid,
  attempts integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_row public.booking_notifications;
BEGIN
  INSERT INTO public.booking_notifications (
    store_id, booking_id, channel, notification_type, dedup_key, recipient,
    status, attempts, lease_until, outcome_unknown
  )
  VALUES (
    p_store_id, p_booking_id, p_channel, p_notification_type, p_dedup_key, p_recipient,
    'pending', 1, now() + interval '2 minutes', false
  )
  ON CONFLICT (booking_id, channel, notification_type, dedup_key) DO NOTHING
  RETURNING * INTO v_row;

  IF FOUND THEN
    RETURN QUERY SELECT true, v_row.id, v_row.attempts;
    RETURN;
  END IF;

  -- Re-claim either:
  -- 1) A clearly rejected retryable row (outcome_unknown = false) even past 23h
  -- 2) An expired pending lease or outcome_unknown retryable row ONLY within 23h
  --    (reclaiming an expired pending lease latches outcome_unknown = true permanently)
  UPDATE public.booking_notifications
  SET status = 'pending',
      attempts = public.booking_notifications.attempts + 1,
      lease_until = now() + interval '2 minutes',
      outcome_unknown = public.booking_notifications.outcome_unknown
        OR (public.booking_notifications.status = 'pending'),
      updated_at = now()
  WHERE booking_id = p_booking_id
    AND channel = p_channel
    AND notification_type = p_notification_type
    AND dedup_key = p_dedup_key
    AND public.booking_notifications.attempts < 5
    AND (
      (
        status = 'failed'
        AND retryable = true
        AND outcome_unknown = false
        AND (next_retry_at IS NULL OR next_retry_at <= now())
      )
      OR (
        created_at > now() - interval '23 hours'
        AND (
          (status = 'pending' AND lease_until IS NOT NULL AND lease_until < now())
          OR (
            status = 'failed'
            AND retryable = true
            AND outcome_unknown = true
            AND (next_retry_at IS NULL OR next_retry_at <= now())
          )
        )
      )
    )
  RETURNING * INTO v_row;

  IF FOUND THEN
    RETURN QUERY SELECT true, v_row.id, v_row.attempts;
    RETURN;
  END IF;

  SELECT * INTO v_row
  FROM public.booking_notifications
  WHERE booking_id = p_booking_id
    AND channel = p_channel
    AND notification_type = p_notification_type
    AND dedup_key = p_dedup_key;

  RETURN QUERY SELECT false, v_row.id, v_row.attempts;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_booking_notification(uuid, uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_booking_notification(uuid, uuid, text, text, text, text) TO service_role;
