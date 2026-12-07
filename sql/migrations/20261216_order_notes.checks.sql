-- Checks for 20261216_order_notes.sql. ROLLED BACK.
BEGIN;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='orders' AND column_name='customer_note') THEN
    RAISE EXCEPTION 'FAIL orders.customer_note missing'; END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='stores' AND column_name='order_notes_enabled') THEN
    RAISE EXCEPTION 'FAIL stores.order_notes_enabled missing'; END IF;
  IF EXISTS (SELECT 1 FROM public.stores WHERE order_notes_enabled IS NOT NULL) THEN
    RAISE EXCEPTION 'FAIL existing stores changed (should follow theme default)'; END IF;
  RAISE NOTICE 'PASS columns added; existing stores follow their theme default';
END $$;
DO $$ BEGIN
  BEGIN
    UPDATE public.orders SET customer_note = repeat('x', 501) WHERE id = (SELECT id FROM public.orders LIMIT 1);
    IF FOUND THEN RAISE EXCEPTION 'FAIL 501-character note accepted'; END IF;
  EXCEPTION WHEN check_violation THEN NULL; END;
  UPDATE public.orders SET customer_note = repeat('x', 500) WHERE id = (SELECT id FROM public.orders LIMIT 1);
  RAISE NOTICE 'PASS notes over 500 characters rejected, 500 accepted';
END $$;
DO $$ BEGIN
  IF NOT has_column_privilege('anon', 'public.stores', 'order_notes_enabled', 'select') THEN
    RAISE EXCEPTION 'FAIL anon cannot read stores.order_notes_enabled (storefront would break)'; END IF;
  IF NOT has_column_privilege('authenticated', 'public.stores', 'order_notes_enabled', 'select') THEN
    RAISE EXCEPTION 'FAIL authenticated cannot read stores.order_notes_enabled'; END IF;
  RAISE NOTICE 'PASS anon and authenticated can read stores.order_notes_enabled';
END $$;
DO $$
DECLARE missing text;
BEGIN
  -- Every column the public storefront selects (PUBLIC_STORE_SELECT) must be readable by anon.
  SELECT string_agg(c, ', ') INTO missing
    FROM unnest(ARRAY['id','name','subdomain','description','logo_url','currency','branding','social_links',
                      'footer_headline','footer_description','status','public_status','public_notice_copy',
                      'is_disabled','custom_storefront_url','stripe_connected','order_notes_enabled']) AS c
   WHERE NOT has_column_privilege('anon', 'public.stores', c, 'select');
  IF missing IS NOT NULL THEN RAISE EXCEPTION 'FAIL anon cannot read storefront columns: %', missing; END IF;
  RAISE NOTICE 'PASS anon can read every PUBLIC_STORE_SELECT column';
END $$;
ROLLBACK;
