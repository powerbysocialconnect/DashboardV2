-- Verification checks for 20261225180000_bookings_approval_expiry.sql
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'expire_booking_approval_atomic'
  ) THEN
    RAISE EXCEPTION 'Missing function public.expire_booking_approval_atomic';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'bookings_pending_approval_expiry_idx'
  ) THEN
    RAISE EXCEPTION 'Missing index bookings_pending_approval_expiry_idx';
  END IF;
END;
$$;
