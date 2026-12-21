-- Verification checks for 20261221180000_stall_trader_kind.sql
-- Run inside a transaction ending in ROLLBACK after applying the migration.

DO $$
DECLARE
  v_col_exists boolean;
  v_check_exists boolean;
  v_bad_rows bigint;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'stores'
      AND column_name = 'trader_kind'
      AND data_type = 'text'
      AND is_nullable = 'YES'
  ) INTO v_col_exists;

  IF NOT v_col_exists THEN
    RAISE EXCEPTION 'FAIL: public.stores.trader_kind text nullable column is missing';
  END IF;
  RAISE NOTICE 'PASS: public.stores.trader_kind column exists and is nullable text';

  SELECT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'stores_trader_kind_check'
      AND conrelid = 'public.stores'::regclass
  ) INTO v_check_exists;

  IF NOT v_check_exists THEN
    RAISE EXCEPTION 'FAIL: stores_trader_kind_check constraint is missing';
  END IF;
  RAISE NOTICE 'PASS: stores_trader_kind_check constraint exists';

  SELECT count(*)
  INTO v_bad_rows
  FROM public.stores
  WHERE trader_kind IS NOT NULL
    AND trader_kind NOT IN ('individual', 'company');

  IF v_bad_rows > 0 THEN
    RAISE EXCEPTION 'FAIL: found % rows with invalid trader_kind', v_bad_rows;
  END IF;
  RAISE NOTICE 'PASS: no existing rows have an invalid trader_kind';
END $$;
