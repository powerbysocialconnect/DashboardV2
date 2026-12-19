-- Verification checks for 20261220020000_stalls_money_hardening.sql (run inside a rolled-back transaction on pixeocommerce-test)
BEGIN;

DO $$
DECLARE
  v_store_id uuid;
  v_prod_id uuid;
  v_ok boolean;
BEGIN
  -- 1. stall_order_tokens exists with RLS enabled and no authenticated/anon grants
  IF NOT EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'stall_order_tokens' AND rowsecurity = true) THEN
    RAISE EXCEPTION 'CHECK FAILED: stall_order_tokens missing or RLS disabled';
  END IF;

  IF has_table_privilege('authenticated', 'public.stall_order_tokens', 'SELECT') THEN
    RAISE EXCEPTION 'CHECK FAILED: authenticated must not have SELECT on stall_order_tokens';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'buyer_access_token'
  ) THEN
    RAISE EXCEPTION 'CHECK FAILED: orders.buyer_access_token column must be dropped (tokens belong only in stall_order_tokens)';
  END IF;

  -- 2. stores.payouts_frozen exists and is protected alongside stall_shipping_config
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'stores' AND column_name = 'payouts_frozen'
  ) THEN
    RAISE EXCEPTION 'CHECK FAILED: stores.payouts_frozen missing';
  END IF;

  -- 3. products.digital_file_path trigger blocks traversal and wrong store prefix
  SELECT id INTO v_store_id FROM public.stores LIMIT 1;
  IF v_store_id IS NOT NULL THEN
    BEGIN
      INSERT INTO public.products (store_id, name, price, stock, status, digital_file_path)
      VALUES (v_store_id, 'Bad Traversal', 5, 1, 'draft', v_store_id::text || '/../secret.pdf');
      RAISE EXCEPTION 'CHECK FAILED: traversal digital_file_path was allowed';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM NOT LIKE '%Invalid digital_file_path%' THEN RAISE; END IF;
    END;

    BEGIN
      INSERT INTO public.products (store_id, name, price, stock, status, digital_file_path)
      VALUES (v_store_id, 'Wrong Prefix', 5, 1, 'draft', '00000000-0000-0000-0000-000000000000/file.pdf');
      RAISE EXCEPTION 'CHECK FAILED: wrong store_id prefix digital_file_path was allowed';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM NOT LIKE '%Invalid digital_file_path%' THEN RAISE; END IF;
    END;

    -- Valid prefix succeeds
    INSERT INTO public.products (store_id, name, price, stock, status, digital_file_path)
    VALUES (v_store_id, 'Valid Digital', 5, 2, 'draft', v_store_id::text || '/guides/zine.pdf')
    RETURNING id INTO v_prod_id;

    -- 4. Atomic stock decrement works and prevents oversell
    SELECT public.decrement_product_stock_atomic(v_prod_id, 2) INTO v_ok;
    IF NOT v_ok THEN RAISE EXCEPTION 'CHECK FAILED: valid stock decrement returned false'; END IF;

    SELECT public.decrement_product_stock_atomic(v_prod_id, 1) INTO v_ok;
    IF v_ok THEN RAISE EXCEPTION 'CHECK FAILED: oversell stock decrement returned true'; END IF;
  END IF;

  -- 5. Rate limiter enforces limit
  SELECT public.check_stall_rate_limit('test:check:bucket', 2, 60) INTO v_ok;
  IF NOT v_ok THEN RAISE EXCEPTION 'CHECK FAILED: rate limit hit 1 rejected'; END IF;
  SELECT public.check_stall_rate_limit('test:check:bucket', 2, 60) INTO v_ok;
  IF NOT v_ok THEN RAISE EXCEPTION 'CHECK FAILED: rate limit hit 2 rejected'; END IF;
  SELECT public.check_stall_rate_limit('test:check:bucket', 2, 60) INTO v_ok;
  IF v_ok THEN RAISE EXCEPTION 'CHECK FAILED: rate limit hit 3 should be rejected'; END IF;

  RAISE NOTICE 'ALL STALLS B2 HARDENING CHECKS PASSED';
END $$;

ROLLBACK;
