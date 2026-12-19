-- Verification checks for 20261220030000_stalls_money_review_fixes.sql
-- Run against pixeocommerce-test inside a rolled-back transaction.

BEGIN;

-- 0. orders.buyer_access_token is completely dropped
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'buyer_access_token'
  ) THEN
    RAISE EXCEPTION 'orders.buyer_access_token column must be dropped';
  END IF;
END $$;

-- 1. increment_product_stock_atomic exists and is service_role-only
DO $$
BEGIN
  IF to_regprocedure('public.increment_product_stock_atomic(uuid,integer)') IS NULL THEN
    RAISE EXCEPTION 'Missing increment_product_stock_atomic RPC';
  END IF;
  IF has_function_privilege('authenticated', 'public.increment_product_stock_atomic(uuid,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated must not execute increment_product_stock_atomic';
  END IF;
END $$;

-- 2. validate_product_digital_file_path rejects backslashes via position('\' in p) > 0
DO $$
DECLARE
  v_store_id uuid;
  v_failed boolean := false;
BEGIN
  SELECT id INTO v_store_id FROM public.stores LIMIT 1;
  IF v_store_id IS NOT NULL THEN
    BEGIN
      INSERT INTO public.products (store_id, name, price, digital_file_path)
      VALUES (v_store_id, 'Backslash test', 5.00, v_store_id::text || '\evil.pdf');
    EXCEPTION WHEN OTHERS THEN
      v_failed := true;
    END;
    IF NOT v_failed THEN
      RAISE EXCEPTION 'validate_product_digital_file_path did not reject backslash path';
    END IF;
  END IF;
END $$;

-- 3. Private stall-digital bucket exists and is not public
DO $$
DECLARE
  v_public boolean;
BEGIN
  SELECT public INTO v_public FROM storage.buckets WHERE id = 'stall-digital';
  IF v_public IS NULL THEN
    RAISE EXCEPTION 'Missing stall-digital storage bucket';
  END IF;
  IF v_public IS TRUE THEN
    RAISE EXCEPTION 'stall-digital storage bucket must be private (public = false)';
  END IF;
END $$;

ROLLBACK;
