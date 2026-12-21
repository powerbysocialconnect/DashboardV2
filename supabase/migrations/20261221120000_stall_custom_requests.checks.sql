-- Verification checks for 20261221120000_stall_custom_requests.sql
DO $$
BEGIN
  IF to_regclass('public.stall_custom_requests') IS NULL THEN
    RAISE EXCEPTION 'stall_custom_requests table missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_class WHERE relname = 'stall_custom_requests' AND relrowsecurity = true
  ) THEN
    RAISE EXCEPTION 'RLS not enabled on stall_custom_requests';
  END IF;
END $$;
