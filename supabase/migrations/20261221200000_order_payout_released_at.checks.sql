-- Verification checks for 20261221200000_order_payout_released_at.sql

DO $$
DECLARE
  v_col_exists boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'orders'
      AND column_name = 'payout_released_at'
      AND data_type = 'timestamp with time zone'
      AND is_nullable = 'YES'
  ) INTO v_col_exists;

  IF NOT v_col_exists THEN
    RAISE EXCEPTION 'FAIL: public.orders.payout_released_at timestamptz nullable column is missing';
  END IF;
  RAISE NOTICE 'PASS: public.orders.payout_released_at column exists and is nullable timestamptz';
END $$;
