-- Checks for 20261218_editor_menus_and_drafts.sql. One transaction, ROLLED BACK; own fixture stores.
BEGIN;

CREATE TEMP TABLE _mchk (owner_id uuid, stranger_id uuid, store_id uuid, menu_id uuid);
GRANT ALL ON _mchk TO PUBLIC;

INSERT INTO _mchk VALUES (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), NULL);
INSERT INTO auth.users (id, email) SELECT owner_id, 'zz-menu-owner-' || owner_id || '@example.test' FROM _mchk;
INSERT INTO auth.users (id, email) SELECT stranger_id, 'zz-menu-stranger-' || stranger_id || '@example.test' FROM _mchk;
INSERT INTO public.stores (id, name, subdomain, owner_id, current_plan_name)
  SELECT store_id, 'zz menu', 'zz-menu-' || left(store_id::text, 8), owner_id,
         (SELECT slug FROM public.plans ORDER BY max_products DESC NULLS LAST LIMIT 1)
  FROM _mchk;
UPDATE public.stores
   SET access_mode = 'public', public_status = 'active', billing_status = 'active', is_disabled = false
 WHERE id = (SELECT store_id FROM _mchk);

-- 1. Verify draft columns exist on store_theme_configs
DO $$
DECLARE v_count integer;
BEGIN
  SELECT count(*) INTO v_count
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'store_theme_configs'
    AND column_name IN (
      'draft_theme_code',
      'draft_theme_settings',
      'draft_homepage_layout',
      'draft_updated_at',
      'published_at'
    );
  IF v_count <> 5 THEN
    RAISE EXCEPTION 'Expected 5 draft/publish columns on store_theme_configs, found %', v_count;
  END IF;
  RAISE NOTICE 'PASS draft/publish columns exist on store_theme_configs';
END $$;

-- 2. Owner creates menu and replaces 2-level items atomically via RPC
SELECT set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true) FROM _mchk;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  v_menu_id uuid;
  v_res jsonb;
  v_blocked boolean := false;
BEGIN
  INSERT INTO public.store_menus (store_id, handle, title, location)
  VALUES ((SELECT store_id FROM _mchk), 'header', 'Header menu', 'header')
  RETURNING id INTO v_menu_id;

  UPDATE _mchk SET menu_id = v_menu_id;

  v_res := public.replace_store_menu_items(
    v_menu_id,
    'Main header',
    'header',
    '[{"label":"Shop","link_type":"custom","target_url":"/collections/all","children":[{"label":"New in","link_type":"custom","target_url":"/collections/new"}]}]'::jsonb
  );
  IF (v_res->>'item_count')::integer <> 2 THEN
    RAISE EXCEPTION 'Expected 2 inserted menu items, got %', v_res;
  END IF;

  -- Depth > 2 must fail
  BEGIN
    PERFORM public.replace_store_menu_items(
      v_menu_id,
      'Main header',
      'header',
      '[{"label":"L1","link_type":"custom","target_url":"/","children":[{"label":"L2","link_type":"custom","target_url":"/","children":[{"label":"L3","link_type":"custom","target_url":"/"}]}]}]'::jsonb
    );
  EXCEPTION WHEN invalid_parameter_value THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'Depth-3 menu nesting was not blocked';
  END IF;

  RAISE NOTICE 'PASS owner creates menu and replaces 2-level items via RPC';
END $$;

-- 3. Non-owner cannot modify or insert into another store's menu
SELECT set_config('request.jwt.claims', json_build_object('sub', stranger_id, 'role', 'authenticated')::text, true) FROM _mchk;
DO $$
DECLARE v_blocked boolean := false;
BEGIN
  BEGIN
    INSERT INTO public.store_menu_items (menu_id, label, link_type, target_url, position)
    VALUES ((SELECT menu_id FROM _mchk), 'Hijack', 'custom', 'https://evil.example', 1);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'Stranger was allowed to insert into store_menu_items';
  END IF;
  RAISE NOTICE 'PASS stranger blocked from store_menu_items write';
END $$;

-- 4. Anon can read live store menu and items, cannot write
RESET ROLE;
SET LOCAL ROLE anon;
DO $$
DECLARE
  v_count integer;
  v_blocked boolean := false;
BEGIN
  SELECT count(*) INTO v_count FROM public.store_menus WHERE id = (SELECT menu_id FROM _mchk);
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Anon could not read live store menu (count=%)', v_count;
  END IF;

  SELECT count(*) INTO v_count FROM public.store_menu_items WHERE menu_id = (SELECT menu_id FROM _mchk);
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'Anon could not read live store menu items (count=%)', v_count;
  END IF;

  BEGIN
    INSERT INTO public.store_menus (store_id, handle, title, location)
    VALUES ((SELECT store_id FROM _mchk), 'anon-menu', 'Anon', 'custom');
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'Anon was allowed to insert into store_menus';
  END IF;
  RAISE NOTICE 'PASS anon read-only verified on store_menus and store_menu_items';
END $$;

RESET ROLE;
ROLLBACK;
