-- Checks for 20261221170000_stall_item_free_postage.sql. Everything is rolled back.
BEGIN;

DO $$
DECLARE s uuid; p uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products'
      AND column_name = 'free_postage' AND data_type = 'boolean' AND is_nullable = 'NO' AND column_default = 'false') THEN
    RAISE EXCEPTION 'free_postage is missing or has another shape';
  END IF;
  -- Buyers read items without signing in.
  IF NOT has_column_privilege('anon', 'public.products', 'free_postage', 'SELECT') THEN RAISE EXCEPTION 'buyers cannot read it'; END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.products'::regclass) THEN RAISE EXCEPTION 'row security is off'; END IF;

  SELECT id INTO s FROM public.stores LIMIT 1;
  IF s IS NULL THEN RAISE EXCEPTION 'no store to test with'; END IF;
  INSERT INTO public.products (store_id, name, price, stock) VALUES (s, 'free postage check', 10, 1) RETURNING id INTO p;
  IF (SELECT free_postage FROM public.products WHERE id = p) THEN RAISE EXCEPTION 'on by default'; END IF;
END $$;

ROLLBACK;
