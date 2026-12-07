-- Checks for 20261213_discount_free_shipping_rules.sql. ROLLED BACK.
BEGIN;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='discounts' AND column_name='free_shipping_max_rate') THEN
    RAISE EXCEPTION 'FAIL column missing'; END IF;
  IF EXISTS (SELECT 1 FROM public.discounts WHERE free_shipping_countries IS NOT NULL OR free_shipping_max_rate IS NOT NULL) THEN
    RAISE EXCEPTION 'FAIL existing discounts changed'; END IF;
  RAISE NOTICE 'PASS columns added; existing discounts unchanged (all countries, no cap)';
END $$;
DO $$ BEGIN
  BEGIN
    UPDATE public.discounts SET free_shipping_countries = ARRAY['uk'] WHERE id = (SELECT id FROM public.discounts LIMIT 1);
    IF FOUND THEN RAISE EXCEPTION 'FAIL bad country accepted'; END IF;
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE public.discounts SET free_shipping_max_rate = -1 WHERE id = (SELECT id FROM public.discounts LIMIT 1);
    IF FOUND THEN RAISE EXCEPTION 'FAIL negative cap accepted'; END IF;
  EXCEPTION WHEN check_violation THEN NULL; END;
  RAISE NOTICE 'PASS bad countries and negative caps rejected';
END $$;
ROLLBACK;
