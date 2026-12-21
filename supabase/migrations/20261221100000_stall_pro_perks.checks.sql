-- Verification checks for 20261221100000_stall_pro_perks.sql
DO $$
BEGIN
  IF to_regclass('public.stall_discounts') IS NULL THEN
    RAISE EXCEPTION 'stall_discounts table missing';
  END IF;
  IF to_regclass('public.stall_discount_redemptions') IS NULL THEN
    RAISE EXCEPTION 'stall_discount_redemptions table missing';
  END IF;
  IF to_regclass('public.stall_sales') IS NULL THEN
    RAISE EXCEPTION 'stall_sales table missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_class WHERE relname = 'stall_discounts' AND relrowsecurity = true
  ) THEN
    RAISE EXCEPTION 'RLS not enabled on stall_discounts';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_class WHERE relname = 'stall_discount_redemptions' AND relrowsecurity = true
  ) THEN
    RAISE EXCEPTION 'RLS not enabled on stall_discount_redemptions';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_class WHERE relname = 'stall_sales' AND relrowsecurity = true
  ) THEN
    RAISE EXCEPTION 'RLS not enabled on stall_sales';
  END IF;

  IF to_regprocedure('public.reserve_stall_discount_slot(uuid,uuid,uuid,text,integer,timestamp with time zone)') IS NULL THEN
    RAISE EXCEPTION 'reserve_stall_discount_slot RPC missing';
  END IF;
  IF to_regprocedure('public.redeem_stall_discount_slot(uuid)') IS NULL THEN
    RAISE EXCEPTION 'redeem_stall_discount_slot RPC missing';
  END IF;
  IF to_regprocedure('public.release_stall_discount_slot(uuid)') IS NULL THEN
    RAISE EXCEPTION 'release_stall_discount_slot RPC missing';
  END IF;
END $$;
