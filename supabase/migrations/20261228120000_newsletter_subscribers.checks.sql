-- Dry-run checks for 20261228120000_newsletter_subscribers.sql
DO $$
DECLARE
  v_owner_a uuid := gen_random_uuid();
  v_owner_b uuid := gen_random_uuid();
  v_store_a uuid := gen_random_uuid();
  v_store_b uuid := gen_random_uuid();
  v_res RECORD;
  v_count integer;
BEGIN
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);

  INSERT INTO auth.users (id, email)
  VALUES
    (v_owner_a, 'owner-a-news@example.test'),
    (v_owner_b, 'owner-b-news@example.test');

  INSERT INTO public.stores (id, owner_id, subdomain, name, current_plan_name)
  VALUES
    (v_store_a, v_owner_a, 'news-a-test', 'News A', 'starter-store'),
    (v_store_b, v_owner_b, 'news-b-test', 'News B', 'launch-store');

  -- 1. Subscribe + duplicate check
  SELECT * INTO v_res FROM public.subscribe_newsletter_visitor(v_store_a, '  Alice@Example.com ', 'I agree', '/');
  IF v_res.status <> 'subscribed' OR v_res.current_subscribers <> 1 OR v_res.max_subscribers <> 500 THEN
    RAISE EXCEPTION 'Expected subscribed 1/500, got %', v_res;
  END IF;

  SELECT * INTO v_res FROM public.subscribe_newsletter_visitor(v_store_a, 'alice@example.com', 'I agree', '/');
  IF v_res.status <> 'duplicate' OR v_res.current_subscribers <> 1 THEN
    RAISE EXCEPTION 'Expected duplicate with count 1, got %', v_res;
  END IF;

  -- 2. Limit enforcement on launch-store (100) + upgrade to starter-store (500) + downgrade back (nothing deleted)
  INSERT INTO public.newsletter_subscribers (store_id, email)
  SELECT v_store_b, 'user' || g || '@example.test'
  FROM generate_series(1, 100) AS g;

  SELECT * INTO v_res FROM public.subscribe_newsletter_visitor(v_store_b, 'over@example.test', '', '/');
  IF v_res.status <> 'full' OR v_res.current_subscribers <> 100 OR v_res.max_subscribers <> 100 THEN
    RAISE EXCEPTION 'Expected full at 100/100, got %', v_res;
  END IF;

  UPDATE public.stores SET current_plan_name = 'starter-store' WHERE id = v_store_b;
  SELECT * INTO v_res FROM public.subscribe_newsletter_visitor(v_store_b, 'over@example.test', '', '/');
  IF v_res.status <> 'subscribed' OR v_res.current_subscribers <> 101 OR v_res.max_subscribers <> 500 THEN
    RAISE EXCEPTION 'Expected subscribed 101/500 after upgrade, got %', v_res;
  END IF;

  -- Downgrade back to launch-store: all 101 stay, new sign-up blocked.
  UPDATE public.stores SET current_plan_name = 'launch-store' WHERE id = v_store_b;
  SELECT COUNT(*) INTO v_count FROM public.newsletter_subscribers WHERE store_id = v_store_b;
  IF v_count <> 101 THEN
    RAISE EXCEPTION 'Downgrade deleted subscribers: expected 101, got %', v_count;
  END IF;
  SELECT * INTO v_res FROM public.subscribe_newsletter_visitor(v_store_b, 'blocked@example.test', '', '/');
  IF v_res.status <> 'full' THEN
    RAISE EXCEPTION 'Expected full after downgrade, got %', v_res;
  END IF;

  -- 2b. Functions are server-only: anon and authenticated must not be able to execute them,
  -- even where the project's default privileges grant new functions to them.
  IF has_function_privilege('anon', 'public.subscribe_newsletter_visitor(uuid, text, text, text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.subscribe_newsletter_visitor(uuid, text, text, text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.get_store_newsletter_entitlements(uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.get_store_newsletter_entitlements(uuid)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.newsletter_subscriber_limit(text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.newsletter_subscriber_limit(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon or authenticated can execute a newsletter function';
  END IF;

  -- 2b2. Full list: an address already on it and a new one get the same answer.
  -- (store B is on launch-store with 101 rows here, so it is full)
  SELECT * INTO v_res FROM public.subscribe_newsletter_visitor(v_store_b, 'user1@example.test', '', '/');
  IF v_res.status <> 'full' THEN
    RAISE EXCEPTION 'Full + existing address should answer full, got %', v_res.status;
  END IF;
  SELECT * INTO v_res FROM public.subscribe_newsletter_visitor(v_store_b, 'brand-new@example.test', '', '/');
  IF v_res.status <> 'full' THEN
    RAISE EXCEPTION 'Full + new address should answer full, got %', v_res.status;
  END IF;

  -- 2b3. Table rights: anon none, authenticated only SELECT and DELETE.
  IF has_table_privilege('anon', 'public.newsletter_subscribers', 'SELECT')
     OR has_table_privilege('authenticated', 'public.newsletter_subscribers', 'INSERT')
     OR has_table_privilege('authenticated', 'public.newsletter_subscribers', 'UPDATE') THEN
    RAISE EXCEPTION 'newsletter_subscribers table rights are too wide';
  END IF;

  -- 2c. A site with no plan name gets the smallest limit (100), never zero.
  UPDATE public.stores SET current_plan_name = NULL WHERE id = v_store_b;
  SELECT * INTO v_res FROM public.get_store_newsletter_entitlements(v_store_b);
  IF v_res.max_subscribers <> 100 THEN
    RAISE EXCEPTION 'Empty plan should get limit 100, got %', v_res.max_subscribers;
  END IF;
  UPDATE public.stores SET current_plan_name = 'launch-store' WHERE id = v_store_b;

  -- 3. RLS checks: anon cannot read; owner B cannot read or delete owner A
  PERFORM set_config('request.jwt.claim.role', 'anon', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  SET LOCAL ROLE anon;
  BEGIN
    SELECT COUNT(*) INTO v_count FROM public.newsletter_subscribers;
    RAISE EXCEPTION 'anon could read newsletter_subscribers (% rows)', v_count;
  EXCEPTION WHEN insufficient_privilege THEN
    NULL; -- expected: anon has no table rights at all
  END;
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', v_owner_b::text, true);
  SET LOCAL ROLE authenticated;
  SELECT COUNT(*) INTO v_count FROM public.newsletter_subscribers WHERE store_id = v_store_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Owner B should see 0 rows of Owner A, saw %', v_count;
  END IF;
  DELETE FROM public.newsletter_subscribers WHERE store_id = v_store_a;
  RESET ROLE;

  SELECT COUNT(*) INTO v_count FROM public.newsletter_subscribers WHERE store_id = v_store_a;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Owner B should not be able to delete Owner A subscriber';
  END IF;
END $$;
