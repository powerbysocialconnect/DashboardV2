-- Needs: 20261225120000_bookings_core.sql
-- Needs: 20261225120500_bookings_hardening.sql
-- Exclude expired 'held' bookings (hold_expires_at <= now()) from blocking client deletion/anonymisation.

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
      AND ends_at > now()
      AND (
        status IN ('pending_approval', 'confirmed', 'arrived')
        OR (status = 'held' AND (hold_expires_at IS NULL OR hold_expires_at > now()))
      )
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

REVOKE ALL ON FUNCTION public.anonymise_booking_client_atomic(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.anonymise_booking_client_atomic(uuid, uuid) TO service_role;
