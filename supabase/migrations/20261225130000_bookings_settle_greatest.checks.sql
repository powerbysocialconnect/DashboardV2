DO $$
DECLARE
  v_def text;
BEGIN
  SELECT pg_get_functiondef(p.oid)
  INTO v_def
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'settle_booking_refund_atomic';

  IF v_def IS NULL OR v_def NOT LIKE '%GREATEST(%' THEN
    RAISE EXCEPTION 'settle_booking_refund_atomic must use GREATEST';
  END IF;
END;
$$;
