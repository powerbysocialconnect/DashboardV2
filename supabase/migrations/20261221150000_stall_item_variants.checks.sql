-- Checks for 20261221150000_stall_item_variants.sql. Everything is rolled back.
BEGIN;

DO $$
DECLARE f regprocedure;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.sync_stall_item_stock(uuid)','public.save_stall_item_variants(uuid,jsonb,jsonb)',
    'public.decrement_variant_stock_atomic(uuid,uuid,integer)','public.increment_variant_stock_atomic(uuid,uuid,integer)']::regprocedure[] LOOP
    IF has_function_privilege('anon', f, 'EXECUTE') OR has_function_privilege('authenticated', f, 'EXECUTE') THEN
      RAISE EXCEPTION 'browser can run %', f;
    END IF;
    IF NOT has_function_privilege('service_role', f, 'EXECUTE') THEN RAISE EXCEPTION 'server cannot run %', f; END IF;
  END LOOP;
  IF has_function_privilege('anon', 'public.variant_has_orders(uuid)', 'EXECUTE') THEN RAISE EXCEPTION 'anon can run variant_has_orders'; END IF;
  -- Offers and chats, with their new variant columns, are for the server only: row security on, no policies.
  IF EXISTS (SELECT 1 FROM pg_class WHERE oid IN ('public.stall_offers'::regclass, 'public.stall_threads'::regclass) AND NOT relrowsecurity)
     OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename IN ('stall_offers', 'stall_threads')) THEN
    RAISE EXCEPTION 'the browser may read offers or chats';
  END IF;
END $$;

SET LOCAL ROLE service_role;

DO $$
DECLARE
  s uuid; p uuid; other uuid; clay uuid; ink uuid; th uuid; res jsonb;
  grp jsonb := '[{"name":"Colour","values":[{"value":"Clay"},{"value":"Ink"}]}]';
BEGIN
  SELECT id INTO s FROM public.stores LIMIT 1;
  IF s IS NULL THEN RAISE EXCEPTION 'no store to test with'; END IF;
  INSERT INTO public.products (store_id, name, price, stock) VALUES (s, 'variant check', 40, 1) RETURNING id INTO p;
  INSERT INTO public.products (store_id, name, price, stock) VALUES (s, 'variant check other', 40, 7) RETURNING id INTO other;

  PERFORM public.save_stall_item_variants(p, grp, '[
    {"options":{"Colour":"Clay"},"price":45,"stock":3},
    {"options":{"Colour":"Ink"},"price":"","stock":2}]');
  IF (SELECT stock FROM public.products WHERE id = p) <> 5 THEN RAISE EXCEPTION 'total not 5'; END IF;
  SELECT id INTO clay FROM public.product_variants WHERE product_id = p AND price = 45;
  SELECT id INTO ink FROM public.product_variants WHERE product_id = p AND price IS NULL;

  -- Takes from one variant only, and never below zero.
  IF NOT public.decrement_variant_stock_atomic(p, clay, 2) THEN RAISE EXCEPTION 'decrement failed'; END IF;
  IF public.decrement_variant_stock_atomic(p, clay, 2) THEN RAISE EXCEPTION 'oversold'; END IF;
  IF public.decrement_variant_stock_atomic(other, clay, 1) THEN RAISE EXCEPTION 'took stock through another item'; END IF;
  IF public.decrement_variant_stock_atomic(p, clay, 0) OR public.decrement_variant_stock_atomic(p, clay, NULL) THEN RAISE EXCEPTION 'took nothing'; END IF;
  IF (SELECT stock FROM public.product_variants WHERE id = clay) <> 1 OR (SELECT stock FROM public.product_variants WHERE id = ink) <> 2
     OR (SELECT stock FROM public.products WHERE id = p) <> 3 THEN RAISE EXCEPTION 'wrong stock after sale'; END IF;
  IF NOT public.increment_variant_stock_atomic(p, clay, 2) THEN RAISE EXCEPTION 'put back failed'; END IF;
  IF (SELECT stock FROM public.products WHERE id = p) <> 5 THEN RAISE EXCEPTION 'total wrong after put back'; END IF;

  -- A stall order line keeps the variant: removing Clay switches it off.
  INSERT INTO public.orders (store_id, products, total)
    VALUES (s, jsonb_build_array(jsonb_build_object('product_id', p, 'variant_id', clay, 'quantity', 1)), 45);
  IF NOT public.variant_has_orders(clay) THEN RAISE EXCEPTION 'stall order not seen'; END IF;
  IF public.variant_has_orders(ink) THEN RAISE EXCEPTION 'ink has no order'; END IF;
  res := public.save_stall_item_variants(p, '[{"name":"Colour","values":[{"value":"Ink"}]}]', '[{"options":{"Colour":"Ink"},"stock":4}]');
  IF (res->>'deactivated')::int <> 1 OR (res->>'deleted')::int <> 0 THEN RAISE EXCEPTION 'ordered variant not kept: %', res; END IF;
  IF (SELECT stock FROM public.products WHERE id = p) <> 4 THEN RAISE EXCEPTION 'switched-off stock still counted'; END IF;

  -- An offer keeps its variant too.
  INSERT INTO public.stall_threads (store_id, product_id, item_title, buyer_name, buyer_email) VALUES (s, p, 'check', 'check', 'check@example.com') RETURNING id INTO th;
  INSERT INTO public.stall_offers (thread_id, product_id, variant_id, amount_pence, made_by, expires_at) VALUES (th, p, ink, 100, 'buyer', now() + interval '1 day');
  IF NOT public.variant_has_orders(ink) THEN RAISE EXCEPTION 'offer not seen'; END IF;

  -- Someone else's signed-in account learns nothing: always "keep".
  PERFORM set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  IF NOT public.variant_has_orders(gen_random_uuid()) THEN RAISE EXCEPTION 'a stranger can probe orders'; END IF;
  PERFORM set_config('request.jwt.claims', '', true);
  IF public.variant_has_orders(gen_random_uuid()) THEN RAISE EXCEPTION 'the server gets a wrong yes'; END IF;

  -- The offer outlives its variant.
  INSERT INTO public.product_variants (product_id, stock, active) VALUES (other, 1, true) RETURNING id INTO clay;
  UPDATE public.stall_offers SET variant_id = clay WHERE thread_id = th;
  DELETE FROM public.product_variants WHERE id = clay;
  IF NOT EXISTS (SELECT 1 FROM public.stall_offers WHERE thread_id = th AND variant_id IS NULL) THEN RAISE EXCEPTION 'offer went with its variant'; END IF;
  UPDATE public.stall_offers SET variant_id = ink WHERE thread_id = th;

  -- Every option switched off: nothing left to sell.
  UPDATE public.product_variants SET active = false WHERE product_id = p;
  PERFORM public.sync_stall_item_stock(p);
  IF (SELECT stock FROM public.products WHERE id = p) <> 0 THEN RAISE EXCEPTION 'switched-off item still in stock'; END IF;
  UPDATE public.product_variants SET active = true WHERE id = ink;
  PERFORM public.sync_stall_item_stock(p);

  -- Options removed: a plain item again, and the sync leaves its quantity alone.
  PERFORM public.save_stall_item_variants(p, '[]', '[]');
  IF (SELECT stock FROM public.products WHERE id = p) <> 4 THEN RAISE EXCEPTION 'plain stock changed'; END IF;
END $$;

ROLLBACK;
SELECT 'stall_item_variants checks passed' AS result;
