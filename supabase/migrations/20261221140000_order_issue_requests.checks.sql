-- Checks for 20261221140000_order_issue_requests.sql. Everything is rolled back.
BEGIN;

-- 1. Nobody but the server can reach the tables or functions, and the server cannot rewrite money or history.
DO $$
DECLARE t text; f regprocedure;
BEGIN
  FOREACH t IN ARRAY ARRAY['order_issue_policy','store_issue_settings','order_issue_requests','order_issue_photos','order_issue_events'] LOOP
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = ('public.' || t)::regclass) THEN RAISE EXCEPTION 'RLS off on %', t; END IF;
    IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t) THEN RAISE EXCEPTION 'unexpected policy on %', t; END IF;
    IF has_table_privilege('authenticated', 'public.' || t, 'SELECT,INSERT,UPDATE,DELETE')
       OR has_table_privilege('anon', 'public.' || t, 'SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'browser access to %', t; END IF;
  END LOOP;
  IF has_column_privilege('service_role', 'public.order_issue_requests', 'status', 'UPDATE')
     OR has_column_privilege('service_role', 'public.order_issue_requests', 'refund_minor', 'UPDATE')
     OR has_table_privilege('service_role', 'public.order_issue_requests', 'INSERT,DELETE')
     OR has_table_privilege('service_role', 'public.order_issue_events', 'UPDATE,DELETE') THEN
    RAISE EXCEPTION 'service_role can change status, money or history directly';
  END IF;
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
           AND (p.proname LIKE 'order\_issue\_%' OR p.proname = 'stall_link_buyer') LOOP
    IF has_function_privilege('anon', f, 'EXECUTE') OR has_function_privilege('authenticated', f, 'EXECUTE') THEN
      RAISE EXCEPTION 'browser can run %', f;
    END IF;
  END LOOP;
  IF (SELECT public FROM storage.buckets WHERE id = 'order-issue-evidence') IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'evidence bucket missing or public';
  END IF;
END $$;

CREATE FUNCTION pg_temp.expect(what text, got jsonb, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF (CASE WHEN (got->>'ok')::boolean THEN 'ok' ELSE got->>'code' END) IS DISTINCT FROM want THEN
    RAISE EXCEPTION '%: wanted %, got %', what, want, got;
  END IF;
END $$;

-- 2. The whole life of a request.
DO $$
DECLARE
  buyer uuid := gen_random_uuid(); stranger uuid := gen_random_uuid(); seller uuid := gen_random_uuid();
  st uuid := gen_random_uuid(); a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  d uuid := gen_random_uuid(); e uuid; s uuid := gen_random_uuid(); cust uuid := gen_random_uuid();
  j jsonb; r uuid; o public.orders;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (buyer, 'issue-buyer@example.test'), (stranger, 'issue-x@example.test'), (seller, 'issue-s@example.test');
  INSERT INTO public.stores (id, name, subdomain) VALUES (st, 'Issue check', 'issue-check-' || left(st::text, 8));
  -- Stall orders: 20.00 item + 3.00 postage + 1.70 Buyer Protection. Seller gets 23.00.
  INSERT INTO public.orders (id, store_id, status, payment_status, total, subtotal, shipping_cost, is_stall_order,
      buyer_user_id, seller_payout_minor, buyer_protection_fee_minor, payout_status)
    SELECT x, st, 'paid', 'paid', 24.70, 20, 3, true, buyer, 2300, 170, 'held' FROM unnest(ARRAY[a, b, c, d]) x;

  -- The return time promised at purchase is kept: none for a private seller, unless they offer it.
  IF (SELECT return_days_at_purchase FROM public.orders WHERE id = a) IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'private return days not 0'; END IF;

  PERFORM pg_temp.expect('stranger', public.order_issue_open(a, stranger, 'damaged', 'Arrived broken in two', NULL, 2470), 'not_found');
  PERFORM pg_temp.expect('null buyer', public.order_issue_open(a, NULL, 'damaged', 'Arrived broken in two', NULL, 2470), 'not_found');
  PERFORM pg_temp.expect('too much', public.order_issue_open(a, buyer, 'damaged', 'Arrived broken in two', NULL, 2471), 'amount');
  j := public.order_issue_open(a, buyer, 'damaged', 'Arrived broken in two', NULL, 2470);
  PERFORM pg_temp.expect('open', j, 'ok');
  r := (j->>'id')::uuid;
  IF (SELECT payout_status FROM public.orders WHERE id = a) <> 'frozen' THEN RAISE EXCEPTION 'payout not frozen'; END IF;
  PERFORM pg_temp.expect('second open', public.order_issue_open(a, buyer, 'damaged', 'Arrived broken in two', NULL, 100), 'already_open');

  -- Photos: owner only, limited, no double uploads.
  PERFORM pg_temp.expect('photo stranger', public.order_issue_add_photo(r, stranger, 'image/png', 10, repeat('a', 64)), 'not_found');
  FOR i IN 1..5 LOOP
    PERFORM pg_temp.expect('photo', public.order_issue_add_photo(r, buyer, 'image/png', 10, repeat(i::text, 64)), 'ok');
  END LOOP;
  PERFORM pg_temp.expect('photo six', public.order_issue_add_photo(r, buyer, 'image/png', 10, repeat('6', 64)), 'photo_limit');

  -- Buyer cannot escalate early, act as somebody else, or approve.
  PERFORM pg_temp.expect('early', public.order_issue_transition(r, 'escalate', 'buyer', buyer), 'too_early');
  PERFORM pg_temp.expect('stranger cancel', public.order_issue_transition(r, 'cancel', 'buyer', stranger), 'not_found');
  PERFORM pg_temp.expect('buyer reject', public.order_issue_transition(r, 'reject', 'buyer', buyer, 'x'), 'action');
  PERFORM pg_temp.expect('co-owner reject', public.order_issue_transition(r, 'reject', 'co_owner', seller, 'x'), 'action');
  PERFORM pg_temp.expect('buyer approve', public.order_issue_reserve_refund(r, 'buyer', buyer, true, NULL, NULL), 'action');
  PERFORM pg_temp.expect('no reason', public.order_issue_transition(r, 'reject', 'seller', seller, '  '), 'note');

  -- Seller says no, buyer escalates once, PixeoCommerce says no: final, payout back on hold.
  PERFORM pg_temp.expect('reject', public.order_issue_transition(r, 'reject', 'seller', seller, 'It was fine when posted'), 'ok');
  IF (SELECT payout_status FROM public.orders WHERE id = a) <> 'frozen' THEN RAISE EXCEPTION 'payout let go before the buyer could escalate'; END IF;
  PERFORM pg_temp.expect('new instead of escalate', public.order_issue_open(a, buyer, 'damaged', 'Arrived broken in two', NULL, 100), 'escalate_instead');
  PERFORM pg_temp.expect('escalate', public.order_issue_transition(r, 'escalate', 'buyer', buyer), 'ok');
  IF (SELECT resolved_at FROM public.order_issue_requests WHERE id = r) IS NOT NULL THEN RAISE EXCEPTION 'reopened request still resolved'; END IF;
  PERFORM pg_temp.expect('seller overrules', public.order_issue_transition(r, 'reject', 'seller', seller, 'no'), 'status');
  PERFORM pg_temp.expect('admin reject', public.order_issue_transition(r, 'reject', 'admin', seller, 'Photos show no damage'), 'ok');
  SELECT * INTO o FROM public.orders WHERE id = a;
  IF o.payout_status <> 'held' OR o.problem_reason IS NOT NULL THEN RAISE EXCEPTION 'payout not back on hold: %', o.payout_status; END IF;
  PERFORM pg_temp.expect('escalate twice', public.order_issue_transition(r, 'escalate', 'buyer', buyer), 'escalated_before');
  PERFORM pg_temp.expect('open after final', public.order_issue_open(a, buyer, 'other', 'Trying again anyway', NULL, 100), 'closed');

  -- Partial refund: limits, one at a time, then the rest of the payout can go out.
  r := (public.order_issue_open(b, buyer, 'damaged', 'One of two is chipped', NULL, 1000)->>'id')::uuid;
  PERFORM pg_temp.expect('no deduction', public.order_issue_reserve_refund(r, 'seller', seller, false, 1000, NULL), 'amount');
  PERFORM pg_temp.expect('deduction over refund', public.order_issue_reserve_refund(r, 'seller', seller, false, 1000, 1001), 'amount');
  PERFORM pg_temp.expect('over paid', public.order_issue_reserve_refund(r, 'seller', seller, false, 2470, 1000), 'amount');
  PERFORM pg_temp.expect('partial', public.order_issue_reserve_refund(r, 'seller', seller, false, 1000, 1000), 'ok');
  PERFORM pg_temp.expect('double approve', public.order_issue_reserve_refund(r, 'seller', seller, false, 1000, 1000), 'status');
  PERFORM pg_temp.expect('stripe no', public.order_issue_fail_refund(r, 'declined', false), 'ok');
  SELECT * INTO o FROM public.orders WHERE id = b;
  IF o.issue_refunded_minor <> 0 OR o.issue_seller_deduction_minor <> 0 THEN RAISE EXCEPTION 'reservation not given back'; END IF;
  PERFORM pg_temp.expect('partial again', public.order_issue_reserve_refund(r, 'seller', seller, false, 1000, 1000), 'ok');
  PERFORM pg_temp.expect('finalize', public.order_issue_finalize_refund(r, 're_1', 1000), 'ok');
  PERFORM pg_temp.expect('finalize twice', public.order_issue_finalize_refund(r, 're_1', 1000), 'ok');
  SELECT * INTO o FROM public.orders WHERE id = b;
  IF o.refunded_amount <> 10 OR o.payment_status <> 'paid' OR o.payout_status <> 'held' OR o.issue_seller_deduction_minor <> 1000 THEN
    RAISE EXCEPTION 'partial refund recorded wrong: % % %', o.refunded_amount, o.payment_status, o.payout_status;
  END IF;
  -- A second request may take only what is left, all of it.
  PERFORM pg_temp.expect('over the rest', public.order_issue_open(b, buyer, 'other', 'The other one broke too', NULL, 1471), 'amount');
  r := (public.order_issue_open(b, buyer, 'other', 'The other one broke too', NULL, 1470)->>'id')::uuid;
  j := public.order_issue_reserve_refund(r, 'admin', seller, true, NULL, NULL);
  IF (j->>'refund_minor')::int <> 1470 OR (j->>'deduction_minor')::int <> 1300 THEN RAISE EXCEPTION 'full rest wrong: %', j; END IF;
  PERFORM public.order_issue_finalize_refund(r, 're_2', 2470);
  SELECT * INTO o FROM public.orders WHERE id = b;
  IF o.payment_status <> 'refunded' OR o.payout_status <> 'refunded' OR o.refunded_amount <> 24.70 THEN RAISE EXCEPTION 'full refund recorded wrong'; END IF;

  -- After a reversal the refund may only go forward.
  r := (public.order_issue_open(c, buyer, 'damaged', 'Broken in the post', NULL, 1000)->>'id')::uuid;
  PERFORM public.order_issue_reserve_refund(r, 'seller', seller, false, 1000, 1000);
  UPDATE public.order_issue_requests SET stripe_transfer_reversal_id = 'trr_1' WHERE id = r;
  PERFORM pg_temp.expect('fail after reversal', public.order_issue_fail_refund(r, 'x', true), 'reversed');

  -- Late seller: the system escalates, also when the seller only replied. An order refunded elsewhere closes its request.
  r := (public.order_issue_open(d, buyer, 'not_received', 'It never turned up', NULL, 2470)->>'id')::uuid;
  PERFORM pg_temp.expect('system early', public.order_issue_transition(r, 'escalate', 'system', NULL), 'status');
  UPDATE public.order_issue_requests SET status = 'under_review', respond_by = now() - interval '1 minute' WHERE id = r;
  PERFORM pg_temp.expect('system', public.order_issue_transition(r, 'escalate', 'system', NULL), 'ok');
  UPDATE public.orders SET payment_status = 'refunded' WHERE id = d;
  IF (SELECT status FROM public.order_issue_requests WHERE id = r) <> 'refunded' THEN RAISE EXCEPTION 'request left open on a refunded order'; END IF;

  -- Private link: works without an account, only when the server says it checked the link, and joins the account later.
  e := gen_random_uuid();
  INSERT INTO public.orders (id, store_id, status, payment_status, total, subtotal, is_stall_order, seller_payout_minor, payout_status, address)
    VALUES (e, st, 'paid', 'paid', 20, 20, true, 2000, 'held', '{"email": "Issue-Buyer@example.test"}');
  PERFORM pg_temp.expect('guest without link', public.order_issue_open(e, NULL, 'damaged', 'Arrived broken in two', NULL, 100), 'not_found');
  PERFORM pg_temp.expect('null link', public.order_issue_open(e, NULL, 'damaged', 'Arrived broken in two', NULL, 100, NULL), 'not_found');
  r := (public.order_issue_open(e, NULL, 'damaged', 'Arrived broken in two', NULL, 100, true)->>'id')::uuid;
  PERFORM pg_temp.expect('guest photo without link', public.order_issue_add_photo(r, NULL, 'image/png', 10, repeat('a', 64)), 'not_found');
  PERFORM pg_temp.expect('guest photo', public.order_issue_add_photo(r, NULL, 'image/png', 10, repeat('a', 64), true), 'ok');
  PERFORM pg_temp.expect('guest reply without link', public.order_issue_transition(r, 'reply', 'buyer', NULL, 'Hello'), 'not_found');
  PERFORM pg_temp.expect('guest reply', public.order_issue_transition(r, 'reply', 'buyer', NULL, 'Hello', 'all', true), 'ok');
  PERFORM public.stall_link_buyer(buyer, 'issue-buyer@example.test');
  IF (SELECT buyer_user_id FROM public.order_issue_requests WHERE id = r) IS DISTINCT FROM buyer THEN RAISE EXCEPTION 'guest request not joined'; END IF;
  -- Past the time to answer, a stall seller can only say yes.
  UPDATE public.order_issue_requests SET respond_by = now() WHERE id = r;
  PERFORM pg_temp.expect('late no', public.order_issue_transition(r, 'reject', 'seller', seller, 'no'), 'late');

  -- Stores: linked by proven email, and PixeoCommerce can only advise.
  INSERT INTO public.customers (id, store_id, email) VALUES (cust, st, 'Issue-Buyer@example.test');
  INSERT INTO public.orders (id, store_id, customer_id, status, payment_status, total) VALUES (s, st, cust, 'paid', 'paid', 30);
  PERFORM public.stall_link_buyer(stranger, 'issue-x@example.test');
  IF (SELECT buyer_user_id FROM public.orders WHERE id = s) IS NOT NULL THEN RAISE EXCEPTION 'linked to the wrong person'; END IF;
  PERFORM public.stall_link_buyer(buyer, 'issue-buyer@example.test');
  r := (public.order_issue_open(s, buyer, 'wrong_item', 'Sent the blue one', NULL, 3000)->>'id')::uuid;
  UPDATE public.order_issue_requests SET respond_by = now() - interval '1 minute' WHERE id = r;
  PERFORM pg_temp.expect('store escalate', public.order_issue_transition(r, 'escalate', 'buyer', buyer), 'ok');
  PERFORM pg_temp.expect('admin store refund', public.order_issue_reserve_refund(r, 'admin', seller, true, NULL, NULL), 'store_decides');
  PERFORM pg_temp.expect('admin store reject', public.order_issue_transition(r, 'reject', 'admin', seller, 'x'), 'store_decides');
  PERFORM pg_temp.expect('advise', public.order_issue_transition(r, 'advise', 'admin', seller, 'We think a refund is fair'), 'ok');
  PERFORM pg_temp.expect('store partial', public.order_issue_reserve_refund(r, 'seller', seller, false, 1200, 999), 'ok');
  PERFORM public.order_issue_finalize_refund(r, 're_3', 1200);
  SELECT * INTO o FROM public.orders WHERE id = s;
  IF o.payment_status <> 'partially_refunded' OR o.issue_seller_deduction_minor <> 0 THEN RAISE EXCEPTION 'store partial recorded wrong'; END IF;

  -- Deleting the order keeps the photo rows, so their files can still be removed.
  DELETE FROM public.orders WHERE id = a;
  IF (SELECT count(*) FROM public.order_issue_photos WHERE request_id IS NULL) <> 5 THEN RAISE EXCEPTION 'photo rows lost with the order'; END IF;
END $$;

ROLLBACK;
