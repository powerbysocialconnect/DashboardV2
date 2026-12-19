-- Checks for 20261224_vision_form_site.sql. One transaction, ROLLED BACK.
BEGIN;

CREATE TEMP TABLE _v (two uuid DEFAULT gen_random_uuid(), one uuid DEFAULT gen_random_uuid(),
                      web uuid DEFAULT gen_random_uuid(), shop uuid DEFAULT gen_random_uuid(),
                      bare uuid DEFAULT gen_random_uuid(), solo uuid DEFAULT gen_random_uuid(),
                      tpl uuid DEFAULT gen_random_uuid());
INSERT INTO _v DEFAULT VALUES;
GRANT SELECT ON _v TO authenticated, service_role;

INSERT INTO auth.users (id, email) SELECT u, 'zz-vis-' || u || '@example.test' FROM _v, LATERAL unnest(ARRAY[two, one]) u;
INSERT INTO public.profiles (id, email, full_name, is_admin)
  SELECT u, 'zz-' || u || '@example.test', 'zz test', false FROM _v, LATERAL unnest(ARRAY[two, one]) u
  ON CONFLICT (id) DO UPDATE SET is_admin = false;
-- The website is older, the store is newest: the old rule always picked the store.
INSERT INTO public.stores (id, name, subdomain, owner_id, current_plan_name, created_at)
  SELECT web, 'zz web', 'zz-web-' || left(web::text, 8), two, 'pro-site', now() - interval '30 days' FROM _v
  UNION ALL SELECT bare, 'zz bare', 'zz-bare-' || left(bare::text, 8), two, NULL, now() - interval '20 days' FROM _v
  UNION ALL SELECT shop, 'zz shop', 'zz-shop-' || left(shop::text, 8), two, 'starter-store', now() FROM _v
  UNION ALL SELECT solo, 'zz solo', 'zz-solo-' || left(solo::text, 8), one, NULL, now() FROM _v;
UPDATE public.profiles SET stripe_subscription_id = 'sub_zz_' || left(id::text, 8), subscription_status = 'active',
  subscription_plan = 'premium-store', subscription_current_period_end = now() + interval '20 days'
  WHERE id IN (SELECT unnest(ARRAY[two, one]) FROM _v);
INSERT INTO public.templates (id, name, required_subscription_plans)
  SELECT tpl, 'zz template', ARRAY['Pro Site'] FROM _v;

DO $$
DECLARE v record;
BEGIN
  SELECT * INTO v FROM _v;
  IF public.get_effective_access_plan(v.two, v.web) IS DISTINCT FROM 'pro-site' THEN RAISE EXCEPTION 'FAIL website plan'; END IF;
  IF public.get_effective_access_plan(v.two, v.shop) IS DISTINCT FROM 'starter-store' THEN RAISE EXCEPTION 'FAIL store plan'; END IF;
  RAISE NOTICE 'PASS each site answers with its own plan';
  IF public.get_effective_access_plan(v.two, v.bare) IS NOT NULL THEN RAISE EXCEPTION 'FAIL a site borrowed a plan'; END IF;
  RAISE NOTICE 'PASS a site without a plan does not borrow one when another site holds a plan';
  IF public.get_effective_access_plan(v.one, v.solo) IS DISTINCT FROM 'premium-store'
     OR public.get_effective_access_plan(v.one) IS DISTINCT FROM 'premium-store' THEN RAISE EXCEPTION 'FAIL one-site owner'; END IF;
  RAISE NOTICE 'PASS a one-site owner keeps the account plan, as before';
  IF public.get_effective_access_plan(v.one, v.web) IS NOT NULL THEN RAISE EXCEPTION 'FAIL plan of another owner''s site'; END IF;
  RAISE NOTICE 'PASS another owner''s site gives no plan';
  IF has_function_privilege('authenticated', 'public.get_effective_access_plan(uuid, uuid)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.get_effective_access_plan(uuid, uuid)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.get_effective_access_plan(uuid, uuid)', 'EXECUTE')
  THEN RAISE EXCEPTION 'FAIL function grants'; END IF;
  RAISE NOTICE 'PASS only the server can ask for a plan by site';
END $$;

SET LOCAL ROLE authenticated;
DO $$
DECLARE v record; f public.vision_forms; web_sub text;
BEGIN
  SELECT * INTO v FROM _v;
  web_sub := 'zz-web-' || left(v.web::text, 8);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', v.two, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v.two::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  INSERT INTO public.vision_forms (user_id, brand_name, website_category, business_category, business_description, website_details, brand_style, subdomain, store_id, template_id)
    VALUES (v.two, 'zz', 'a', 'b', 'c', 'd', 'e', 'something-else', v.web, v.tpl) RETURNING * INTO f;
  IF f.store_id <> v.web OR f.subdomain <> web_sub THEN RAISE EXCEPTION 'FAIL form for the website'; END IF;
  RAISE NOTICE 'PASS a form for the older website is checked on its plan and takes its address';

  BEGIN
    INSERT INTO public.vision_forms (user_id, brand_name, website_category, business_category, business_description, website_details, brand_style, store_id, template_id) VALUES (v.two, 'zz', 'a', 'b', 'c', 'd', 'e', v.shop, v.tpl);
    RAISE EXCEPTION 'FAIL the store used the website''s plan';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM NOT LIKE '%another plan%' THEN RAISE; END IF;
    RAISE NOTICE 'PASS the store cannot use the website''s plan for a template';
  END;

  BEGIN
    INSERT INTO public.vision_forms (user_id, brand_name, website_category, business_category, business_description, website_details, brand_style, store_id) VALUES (v.two, 'zz', 'a', 'b', 'c', 'd', 'e', v.solo);
    RAISE EXCEPTION 'FAIL linked to another owner''s site';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM NOT LIKE '%does not belong%' THEN RAISE; END IF;
    RAISE NOTICE 'PASS another owner''s site is refused';
  END;

  BEGIN
    INSERT INTO public.vision_forms (user_id, brand_name, website_category, business_category, business_description, website_details, brand_style, store_id) VALUES (v.two, 'zz', 'a', 'b', 'c', 'd', 'e', v.bare);
    RAISE EXCEPTION 'FAIL a site without a plan submitted a form';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM NOT LIKE '%active plan%' THEN RAISE; END IF;
    RAISE NOTICE 'PASS a site without a plan is refused';
  END;

  INSERT INTO public.vision_forms (user_id, brand_name, website_category, business_category, business_description, website_details, brand_style, subdomain) VALUES (v.two, 'zz', 'a', 'b', 'c', 'd', 'e', upper(web_sub)) RETURNING * INTO f;
  IF f.store_id IS DISTINCT FROM v.web THEN RAISE EXCEPTION 'FAIL link by address'; END IF;
  RAISE NOTICE 'PASS the current main site (address only) links to the right site';

  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', v.one, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v.one::text, true);
  INSERT INTO public.vision_forms (user_id, brand_name, website_category, business_category, business_description, website_details, brand_style, subdomain) VALUES (v.one, 'zz', 'a', 'b', 'c', 'd', 'e', 'zz-no-such-site') RETURNING * INTO f;
  IF f.store_id IS NOT NULL OR f.subdomain <> 'zz-no-such-site' THEN RAISE EXCEPTION 'FAIL unknown address'; END IF;
  INSERT INTO public.vision_forms (user_id, brand_name, website_category, business_category, business_description, website_details, brand_style, store_id) VALUES (v.one, 'zz', 'a', 'b', 'c', 'd', 'e', v.solo);
  RAISE NOTICE 'PASS a one-site owner submits as before';
END $$;
RESET ROLE;

-- The admin choice and the build go through the same ownership rule, also for the server.
DO $$
DECLARE v record; f public.vision_forms;
BEGIN
  SELECT * INTO v FROM _v;
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  UPDATE public.vision_forms SET store_id = v.shop WHERE id = (SELECT id FROM public.vision_forms WHERE store_id = v.web LIMIT 1) RETURNING * INTO f;
  IF f.subdomain NOT LIKE 'zz-shop-%' THEN RAISE EXCEPTION 'FAIL address did not follow'; END IF;
  BEGIN
    UPDATE public.vision_forms SET store_id = v.solo WHERE id = f.id;
    RAISE EXCEPTION 'FAIL the server linked another owner''s site';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS moving a form works only within the owner''s sites';
  END;
  DELETE FROM public.stores WHERE id = v.shop;
  SELECT * INTO f FROM public.vision_forms WHERE id = f.id;
  IF f.id IS NULL OR f.store_id IS NOT NULL THEN RAISE EXCEPTION 'FAIL form after its site is deleted'; END IF;
  RAISE NOTICE 'PASS deleting a site keeps its form, unlinked';
END $$;

ROLLBACK;
