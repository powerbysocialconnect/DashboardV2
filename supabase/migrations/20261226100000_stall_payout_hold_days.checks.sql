-- Checks for 20261226100000_stall_payout_hold_days.sql
BEGIN;

SET LOCAL lock_timeout = '5s';

DO $$
DECLARE
  v_nullable text;
  v_default text;
  v_type text;
  v_rls boolean;
  v_write_policies integer;
  v_owner uuid := gen_random_uuid();
  v_store uuid := gen_random_uuid();
  v_order_null uuid := gen_random_uuid();
  v_order_zero uuid := gen_random_uuid();
  v_order_seven uuid := gen_random_uuid();
  v_order_sixty uuid := gen_random_uuid();
  v_rejected boolean;
BEGIN
  -- 1. Column metadata: integer, nullable, no default.
  SELECT is_nullable, column_default, data_type
    INTO v_nullable, v_default, v_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'payout_hold_days';

  IF v_type IS DISTINCT FROM 'integer' OR v_nullable IS DISTINCT FROM 'YES' OR v_default IS NOT NULL THEN
    RAISE EXCEPTION 'payout_hold_days column metadata mismatch: type=%, nullable=%, default=%', v_type, v_nullable, v_default;
  END IF;

  -- 2. RLS enabled and no client INSERT/UPDATE/DELETE/ALL policies on orders.
  SELECT c.relrowsecurity INTO v_rls
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relname = 'orders';

  IF v_rls IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'RLS must be enabled on public.orders';
  END IF;

  SELECT count(*) INTO v_write_policies
  FROM pg_policies
  WHERE schemaname = 'public' AND tablename = 'orders' AND cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL');

  IF v_write_policies > 0 THEN
    RAISE EXCEPTION 'Unexpected write policy on public.orders: %', v_write_policies;
  END IF;

  -- 3. Seed an owner, store, and orders to test allowed values (NULL, 0, 7, 60) and rejected values (-1, 61).
  INSERT INTO auth.users (id, email) VALUES (v_owner, 'hold-check-owner@test.local');
  INSERT INTO public.stores (id, owner_id, name, subdomain)
  VALUES (v_store, v_owner, 'Hold Check Stall', 'hold-check-stall-test');

  INSERT INTO public.orders (id, store_id, total, status, payout_hold_days)
  VALUES
    (v_order_null,  v_store, 10, 'paid', NULL),
    (v_order_zero,  v_store, 10, 'paid', 0),
    (v_order_seven, v_store, 10, 'paid', 7),
    (v_order_sixty, v_store, 10, 'paid', 60);

  v_rejected := false;
  BEGIN
    INSERT INTO public.orders (id, store_id, total, status, payout_hold_days)
    VALUES (gen_random_uuid(), v_store, 10, 'paid', -1);
  EXCEPTION WHEN check_violation THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'payout_hold_days = -1 was not rejected';
  END IF;

  v_rejected := false;
  BEGIN
    INSERT INTO public.orders (id, store_id, total, status, payout_hold_days)
    VALUES (gen_random_uuid(), v_store, 10, 'paid', 61);
  EXCEPTION WHEN check_violation THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'payout_hold_days = 61 was not rejected';
  END IF;
END $$;

ROLLBACK;