DO $$
DECLARE
  v_def text;
BEGIN
  SELECT pg_get_functiondef(p.oid)
  INTO v_def
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'anonymise_booking_client_atomic';

  IF v_def IS NULL OR v_def NOT LIKE '%hold_expires_at > now()%' THEN
    RAISE EXCEPTION 'anonymise_booking_client_atomic must exclude expired holds';
  END IF;
END;
$$;
