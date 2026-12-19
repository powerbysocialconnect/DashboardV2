-- Checks for 20261225_site_subscriptions.sql. One transaction, ROLLED BACK.
BEGIN;

CREATE TEMP TABLE _v (two uuid DEFAULT gen_random_uuid(), one uuid DEFAULT gen_random_uuid(),
                      legacy uuid DEFAULT gen_random_uuid(), fresh uuid DEFAULT gen_random_uuid(),
                      web uuid DEFAULT gen_random_uuid(), shop uuid DEFAULT gen_random_uuid(),
                      solo uuid DEFAULT gen_random_uuid(), leg_a uuid DEFAULT gen_random_uuid(),
                      leg_b uuid DEFAULT gen_random_uuid(), leg_other uuid DEFAULT gen_random_uuid(),
                      late uuid DEFAULT gen_random_uuid(), late_site uuid DEFAULT gen_random_uuid());
INSERT INTO _v DEFAULT VALUES;
-- The webhook writes as the server.
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true), set_config('request.jwt.claim.role', 'service_role', true);

INSERT INTO auth.users (id, email) SELECT u, 'zz-bill-' || u || '@example.test' FROM _v, LATERAL unnest(ARRAY[two, one, legacy, fresh, late]) u;
INSERT INTO public.profiles (id, email, full_name, is_admin)
  SELECT u, 'zz-' || u || '@example.test', 'zz test', false FROM _v, LATERAL unnest(ARRAY[two, one, legacy, fresh, late]) u
  ON CONFLICT (id) DO UPDATE SET is_admin = false;
INSERT INTO public.stores (id, name, subdomain, owner_id, current_plan_name, public_status, created_at)
  SELECT web, 'zz web', 'zz-web-' || left(web::text, 8), two, 'pro-site', 'active', now() - interval '30 days' FROM _v
  UNION ALL SELECT shop, 'zz shop', 'zz-shop-' || left(shop::text, 8), two, NULL, 'active', now() FROM _v
  UNION ALL SELECT solo, 'zz solo', 'zz-solo-' || left(solo::text, 8), one, NULL, 'active', now() FROM _v
  UNION ALL SELECT leg_a, 'zz a', 'zz-a-' || left(leg_a::text, 8), legacy, 'premium-store', 'active', now() - interval '9 days' FROM _v
  UNION ALL SELECT leg_b, 'zz b', 'zz-b-' || left(leg_b::text, 8), legacy, 'Premium Store', 'active', now() - interval '8 days' FROM _v
  UNION ALL SELECT leg_other, 'zz other', 'zz-o-' || left(leg_other::text, 8), legacy, 'basic-site', 'active', now() FROM _v
  UNION ALL SELECT late_site, 'zz late', 'zz-late-' || left(late_site::text, 8), late, 'pro-site', 'active', now() FROM _v;
UPDATE public.profiles SET stripe_subscription_id = 'sub_zz_legacy', subscription_status = 'active', subscription_plan = 'premium-store',
  subscription_current_period_end = now() + interval '20 days' WHERE id = (SELECT legacy FROM _v);

DO $$
DECLARE v record; r record; b public.store_billing_settings; s public.stores; p public.profiles;
        st text; want text; kept boolean;
        t timestamptz := now(); created timestamptz := now() - interval '1 day'; period_end timestamptz := now() + interval '20 days';
BEGIN
  SELECT * INTO v FROM _v;

  -- Which sites an old account subscription covers
  IF public.account_subscription_site_ids(v.legacy, 'sub_zz_legacy', 'premium-store') <> ARRAY[v.leg_a, v.leg_b] THEN RAISE EXCEPTION 'FAIL covered sites'; END IF;
  RAISE NOTICE 'PASS an account subscription covers the sites on its plan and no other';
  IF public.account_subscription_site_ids(v.one, 'sub_x', 'pro-site') <> ARRAY[v.solo] THEN RAISE EXCEPTION 'FAIL only site'; END IF;
  RAISE NOTICE 'PASS an only site is covered whatever its plan';

  -- A new subscription for one of two sites
  SELECT * INTO r FROM public.sync_site_stripe_billing('sub_zz_shop', t, 'active', period_end, 'cus_zz', created, v.two, 'growth-store', 'monthly', v.shop);
  IF r.user_id <> v.two OR r.store_ids <> ARRAY[v.shop] THEN RAISE EXCEPTION 'FAIL shop result %', r; END IF;
  SELECT * INTO b FROM public.store_billing_settings WHERE store_id = v.shop;
  IF b.stripe_subscription_id <> 'sub_zz_shop' OR b.subscription_plan <> 'growth-store' OR b.subscription_status <> 'active' THEN RAISE EXCEPTION 'FAIL shop row'; END IF;
  IF EXISTS (SELECT 1 FROM public.store_billing_settings WHERE store_id = v.web AND stripe_subscription_id IS NOT NULL) THEN RAISE EXCEPTION 'FAIL website touched'; END IF;
  SELECT * INTO p FROM public.profiles WHERE id = v.two;
  IF p.stripe_subscription_id IS NOT NULL OR p.subscription_plan IS NOT NULL OR p.stripe_customer_id <> 'cus_zz' THEN RAISE EXCEPTION 'FAIL profile of a two-site owner'; END IF;
  RAISE NOTICE 'PASS a subscription for the store does not touch the website or the account plan';
  -- The store has no plan name yet: the server writes it after this call.
  IF (SELECT is_disabled FROM public.stores WHERE id = v.shop) THEN RAISE EXCEPTION 'FAIL the first payment closed the store'; END IF;
  RAISE NOTICE 'PASS the first payment leaves a site without a plan open';

  -- Another site of the same owner gets its own; then the store's ends
  PERFORM public.sync_site_stripe_billing('sub_zz_web', t, 'active', period_end, 'cus_zz', created, v.two, 'pro-site', 'yearly', v.web);
  UPDATE public.stores SET current_plan_name = 'growth-store' WHERE id = v.shop;
  SELECT * INTO r FROM public.sync_site_stripe_billing('sub_zz_shop', t + interval '1 s', 'canceled', now(), 'cus_zz', created);
  IF r.store_ids <> ARRAY[v.shop] THEN RAISE EXCEPTION 'FAIL found by subscription id'; END IF;
  UPDATE public.stores SET current_plan_name = NULL WHERE id = v.shop;
  PERFORM public.sync_site_stripe_billing('sub_zz_shop', t + interval '2 s', 'canceled', now(), 'cus_zz', created);
  SELECT * INTO s FROM public.stores WHERE id = v.shop;
  IF NOT s.is_disabled OR NOT s.stripe_profile_billing_disabled THEN RAISE EXCEPTION 'FAIL ended store still open'; END IF;
  SELECT * INTO s FROM public.stores WHERE id = v.web;
  IF s.is_disabled THEN RAISE EXCEPTION 'FAIL website closed with the store'; END IF;
  RAISE NOTICE 'PASS when the store''s subscription ends only the store closes';

  -- Order and replacement
  SELECT * INTO r FROM public.sync_site_stripe_billing('sub_zz_shop', t, 'active', period_end, 'cus_zz', created);
  IF r.user_id IS NOT NULL THEN RAISE EXCEPTION 'FAIL older result accepted'; END IF;
  RAISE NOTICE 'PASS an older result is ignored';
  UPDATE public.stores SET current_plan_name = 'starter-store' WHERE id = v.shop;
  PERFORM public.sync_site_stripe_billing('sub_zz_shop2', t + interval '3 s', 'active', period_end, 'cus_zz', now(), v.two, 'starter-store', 'monthly', v.shop);
  SELECT * INTO s FROM public.stores WHERE id = v.shop;
  IF s.is_disabled THEN RAISE EXCEPTION 'FAIL store not opened again'; END IF;
  SELECT * INTO r FROM public.sync_site_stripe_billing('sub_zz_shop', t + interval '4 s', 'canceled', now(), 'cus_zz', created, v.two, NULL, NULL, v.shop);
  SELECT * INTO b FROM public.store_billing_settings WHERE store_id = v.shop;
  IF r.user_id IS NOT NULL OR b.stripe_subscription_id <> 'sub_zz_shop2' THEN RAISE EXCEPTION 'FAIL replaced subscription came back'; END IF;
  RAISE NOTICE 'PASS a new subscription opens the store again and the old one cannot take it back';

  -- Someone else's site
  SELECT * INTO r FROM public.sync_site_stripe_billing('sub_zz_bad', t, 'active', period_end, 'cus_bad', now(), v.two, 'pro-site', 'monthly', v.solo);
  IF EXISTS (SELECT 1 FROM public.store_billing_settings WHERE stripe_subscription_id = 'sub_zz_bad') THEN RAISE EXCEPTION 'FAIL paid for another owner''s site'; END IF;
  RAISE NOTICE 'PASS a subscription cannot be put on another owner''s site';

  -- One-site owner: the profile keeps its copy
  PERFORM public.sync_site_stripe_billing('sub_zz_solo', t, 'active', period_end, 'cus_solo', created, v.one, 'basic-site', 'monthly', v.solo);
  SELECT * INTO p FROM public.profiles WHERE id = v.one;
  SELECT * INTO b FROM public.store_billing_settings WHERE store_id = v.solo;
  IF p.stripe_subscription_id <> 'sub_zz_solo' OR p.subscription_plan <> 'basic-site' OR b.stripe_subscription_id <> 'sub_zz_solo' THEN RAISE EXCEPTION 'FAIL one-site owner'; END IF;
  RAISE NOTICE 'PASS a one-site owner''s account keeps the same plan as the site';

  -- Paid before the site exists
  SELECT * INTO r FROM public.sync_site_stripe_billing('sub_zz_fresh', t, 'active', period_end, 'cus_f', created, v.fresh, 'pro-site', 'monthly');
  SELECT * INTO p FROM public.profiles WHERE id = v.fresh;
  IF r.user_id <> v.fresh OR r.store_ids <> '{}' OR p.stripe_subscription_id <> 'sub_zz_fresh' THEN RAISE EXCEPTION 'FAIL no site yet'; END IF;
  RAISE NOTICE 'PASS a first subscription is kept on the account until there is a site';

  -- Old account subscription, without a site on it
  SELECT * INTO r FROM public.sync_site_stripe_billing('sub_zz_legacy', t, 'past_due', period_end, 'cus_l', created, NULL, 'premium-store', 'monthly');
  SELECT * INTO p FROM public.profiles WHERE id = v.legacy;
  IF r.store_ids <> ARRAY[v.leg_a, v.leg_b] OR p.subscription_status <> 'past_due' THEN RAISE EXCEPTION 'FAIL legacy %', r; END IF;
  RAISE NOTICE 'PASS an account subscription updates the sites it covers and the account';
  SELECT * INTO r FROM public.sync_site_stripe_billing('sub_zz_nobody', t, 'active', period_end, 'cus_n', created);
  IF r.user_id IS NOT NULL THEN RAISE EXCEPTION 'FAIL unknown subscription'; END IF;
  RAISE NOTICE 'PASS an unknown subscription changes nothing';

  -- The old main site code path leaves sites with their own subscription alone
  UPDATE public.store_billing_settings SET stripe_subscription_id = 'sub_zz_own' WHERE store_id = v.leg_b;
  UPDATE public.stores SET current_plan_name = NULL WHERE owner_id = v.legacy;
  PERFORM public.sync_profile_stripe_billing('sub_zz_legacy', t + interval '1 s', 'canceled', now(), 'cus_l', created);
  IF NOT (SELECT is_disabled FROM public.stores WHERE id = v.leg_a) OR (SELECT is_disabled FROM public.stores WHERE id = v.leg_b) THEN RAISE EXCEPTION 'FAIL old code path'; END IF;
  RAISE NOTICE 'PASS the old code path skips a site with its own subscription';

  -- Linking an account subscription: what a site already says about its billing
  FOREACH st IN ARRAY ARRAY['none', 'free', 'trial', 'suspended', 'canceled', 'past_due'] LOOP
    DELETE FROM public.store_billing_settings WHERE store_id = v.late_site;
    UPDATE public.profiles SET stripe_subscription_id = 'sub_zz_late', subscription_status = 'active', subscription_plan = 'pro-site',
      stripe_billing_checked_at = t - interval '1 hour' WHERE id = v.late;
    -- subscription_status gets its default, 'active', as on real rows.
    INSERT INTO public.store_billing_settings (store_id, billing_status) VALUES (v.late_site, NULLIF(st, 'none'));
    IF st IN ('canceled', 'past_due') THEN
      UPDATE public.store_billing_settings SET subscription_status = st WHERE store_id = v.late_site;
    END IF;
    PERFORM public.link_account_subscriptions();
    kept := st IN ('suspended', 'canceled', 'past_due');
    want := CASE WHEN kept THEN st ELSE 'active' END;
    SELECT * INTO b FROM public.store_billing_settings WHERE store_id = v.late_site;
    IF b.stripe_subscription_id IS DISTINCT FROM 'sub_zz_late' OR b.billing_status IS DISTINCT FROM want
       OR (st IN ('canceled', 'past_due') AND b.subscription_status <> st)
       OR (b.stripe_billing_checked_at IS NULL) IS DISTINCT FROM kept THEN
      RAISE EXCEPTION 'FAIL linking a % site: %', st, b;
    END IF;
  END LOOP;
  RAISE NOTICE 'PASS linking keeps suspended, canceled and past_due; only empty, free and trial are filled in';
  UPDATE public.store_billing_settings SET billing_status = 'suspended' WHERE store_id = v.late_site;
  IF public.link_account_subscriptions() <> 0 OR (SELECT billing_status FROM public.store_billing_settings WHERE store_id = v.late_site) <> 'suspended' THEN
    RAISE EXCEPTION 'FAIL linking again changed something';
  END IF;
  RAISE NOTICE 'PASS linking again changes nothing';

  -- A failed payment: seven days of grace, whatever the number of Stripe results
  UPDATE public.stores SET billing_status = 'past_due', grace_ends_at = now() + interval '3 days', current_plan_name = NULL WHERE id = v.late_site;
  PERFORM public.sync_site_stripe_billing('sub_zz_late', t + interval '1 s', 'past_due', now(), 'cus_late', created, NULL, 'pro-site', 'monthly');
  PERFORM public.sync_site_stripe_billing('sub_zz_late', t + interval '2 s', 'unpaid', now(), 'cus_late', created, NULL, 'pro-site', 'monthly');
  PERFORM public.sync_profile_stripe_billing('sub_zz_late', t + interval '3 s', 'past_due', now(), 'cus_late', created);
  IF (SELECT is_disabled FROM public.stores WHERE id = v.late_site) THEN RAISE EXCEPTION 'FAIL closed in its grace period'; END IF;
  RAISE NOTICE 'PASS a site in its grace period stays open on every later result';
  UPDATE public.stores SET is_disabled = true, stripe_profile_billing_disabled = true WHERE id = v.late_site;
  PERFORM public.sync_site_stripe_billing('sub_zz_late', t + interval '4 s', 'past_due', now(), 'cus_late', created, NULL, 'pro-site', 'monthly');
  IF (SELECT is_disabled FROM public.stores WHERE id = v.late_site) THEN RAISE EXCEPTION 'FAIL not opened again in its grace period'; END IF;
  RAISE NOTICE 'PASS a site that was closed too early opens again';
  UPDATE public.stores SET grace_ends_at = now() - interval '1 minute' WHERE id = v.late_site;
  PERFORM public.sync_site_stripe_billing('sub_zz_late', t + interval '5 s', 'past_due', now(), 'cus_late', created, NULL, 'pro-site', 'monthly');
  IF NOT (SELECT is_disabled FROM public.stores WHERE id = v.late_site) THEN RAISE EXCEPTION 'FAIL open after its grace period'; END IF;
  RAISE NOTICE 'PASS after the grace period the site closes';
  PERFORM public.sync_site_stripe_billing('sub_zz_late', t + interval '6 s', 'active', period_end, 'cus_late', created, NULL, 'pro-site', 'monthly');
  IF (SELECT is_disabled FROM public.stores WHERE id = v.late_site) THEN RAISE EXCEPTION 'FAIL paid but closed'; END IF;
  RAISE NOTICE 'PASS paying opens it again';

  -- A site deleted for good: the rest of its paid time is not for the owner's other sites
  DELETE FROM public.stores WHERE id = v.solo;
  INSERT INTO public.stores (id, name, subdomain, owner_id, public_status) VALUES (gen_random_uuid(), 'zz next', 'zz-next-' || left(v.one::text, 8), v.one, 'active');
  SELECT * INTO r FROM public.sync_site_stripe_billing('sub_zz_solo', t + interval '1 s', 'active', period_end, NULL, NULL, NULL, NULL, NULL, v.solo);
  SELECT * INTO p FROM public.profiles WHERE id = v.one;
  IF r.user_id <> v.one OR r.store_ids <> '{}' OR p.stripe_subscription_id IS NOT NULL OR p.subscription_status <> 'canceled'
     OR p.subscription_plan <> 'basic-site' OR p.stripe_customer_id <> 'cus_solo' THEN RAISE EXCEPTION 'FAIL deleted site % %', r, p; END IF;
  IF public.get_effective_access_plan(v.one) IS NOT NULL
     OR EXISTS (SELECT 1 FROM public.stores st JOIN public.store_billing_settings sb ON sb.store_id = st.id
                WHERE st.owner_id = v.one AND sb.stripe_subscription_id IS NOT NULL) THEN RAISE EXCEPTION 'FAIL another site uses a deleted site''s plan'; END IF;
  PERFORM public.sync_site_stripe_billing('sub_zz_solo', t + interval '2 s', 'canceled', now(), 'cus_solo', created, v.one, 'basic-site', 'monthly', v.solo);
  IF (SELECT stripe_subscription_id FROM public.profiles WHERE id = v.one) IS NOT NULL THEN RAISE EXCEPTION 'FAIL the account took the plan back'; END IF;
  RAISE NOTICE 'PASS the account lets go of the plan of a site that was deleted for good';

  IF has_function_privilege('authenticated', 'public.link_account_subscriptions()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.link_account_subscriptions()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.site_open_without_plan(uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.site_open_without_plan(uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.sync_site_stripe_billing(text,timestamptz,text,timestamptz,text,timestamptz,uuid,text,text,uuid)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.sync_site_stripe_billing(text,timestamptz,text,timestamptz,text,timestamptz,uuid,text,text,uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.account_subscription_site_ids(uuid,text,text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.sync_profile_stripe_billing(text,timestamptz,text,timestamptz,text,timestamptz,uuid,text,text)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.sync_site_stripe_billing(text,timestamptz,text,timestamptz,text,timestamptz,uuid,text,text,uuid)', 'EXECUTE')
  THEN RAISE EXCEPTION 'FAIL function grants'; END IF;
  RAISE NOTICE 'PASS only the server can write billing';
END $$;

ROLLBACK;
