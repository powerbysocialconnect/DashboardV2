-- RLS and constraint checks for 20261217_portfolio_projects.sql. Everything is ROLLED BACK.
BEGIN;
INSERT INTO auth.users (id, email) VALUES
  ('a0000000-0000-0000-0000-000000000001', 'owner-a@example.test'),
  ('b0000000-0000-0000-0000-000000000002', 'owner-b@example.test');
INSERT INTO public.profiles (id, email, full_name) VALUES
  ('a0000000-0000-0000-0000-000000000001', 'owner-a@example.test', 'Owner'),
  ('b0000000-0000-0000-0000-000000000002', 'owner-b@example.test', 'Owner')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.stores (id, owner_id, name, subdomain, public_status, access_mode) VALUES
  ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'A', 'portfolio-a', 'active', 'public'),
  ('b1000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'B', 'portfolio-b', 'active', 'public');
-- New stores are password protected by default; open them for the public checks.
UPDATE public.stores SET access_mode = 'public' WHERE subdomain IN ('portfolio-a', 'portfolio-b');
INSERT INTO public.store_projects (store_id, title, slug, cover_url, gallery, is_visible) VALUES
  ('a1000000-0000-0000-0000-000000000001', 'Shown', 'shown', 'c', '[{"url":"g"}]', true),
  ('a1000000-0000-0000-0000-000000000001', 'Draft', 'draft', '', '[]', false),
  ('b1000000-0000-0000-0000-000000000002', 'B draft', 'b-draft', '', '[]', false);
INSERT INTO public.store_contact_settings (store_id, need_options) VALUES
  ('a1000000-0000-0000-0000-000000000001', ARRAY['Website']);

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
DO $$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM public.store_projects;
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL anon sees % projects (expected only the visible one)', n; END IF;
  BEGIN
    INSERT INTO public.store_projects (store_id, title, slug) VALUES ('a1000000-0000-0000-0000-000000000001', 'x', 'x');
    RAISE EXCEPTION 'FAIL anon inserted a project';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    UPDATE public.store_contact_settings SET need_label = 'x';
    RAISE EXCEPTION 'FAIL anon updated contact settings';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE NOTICE 'PASS anon reads only visible projects and writes nothing';
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
DO $$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM public.store_projects WHERE store_id = 'a1000000-0000-0000-0000-000000000001';
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL another owner sees % of store A projects', n; END IF;
  UPDATE public.store_projects SET title = 'taken' WHERE store_id = 'a1000000-0000-0000-0000-000000000001';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL another owner updated store A projects'; END IF;
  DELETE FROM public.store_projects WHERE store_id = 'a1000000-0000-0000-0000-000000000001';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL another owner deleted store A projects'; END IF;
  BEGIN
    INSERT INTO public.store_projects (store_id, title, slug) VALUES ('a1000000-0000-0000-0000-000000000001', 'x', 'x');
    RAISE EXCEPTION 'FAIL another owner inserted into store A';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  UPDATE public.store_contact_settings SET need_label = 'taken';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL another owner updated store A contact settings'; END IF;
  SELECT count(*) INTO n FROM public.store_projects WHERE store_id = 'b1000000-0000-0000-0000-000000000002';
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL owner cannot see own draft'; END IF;
  RAISE NOTICE 'PASS owners manage only their own store';
END $$;

SELECT set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
DO $$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM public.store_projects WHERE store_id = 'a1000000-0000-0000-0000-000000000001';
  IF n <> 2 THEN RAISE EXCEPTION 'FAIL owner A sees % of 2 own projects', n; END IF;
  INSERT INTO public.store_projects (store_id, title, slug) VALUES ('a1000000-0000-0000-0000-000000000001', 'New', 'new');
  BEGIN
    INSERT INTO public.store_projects (store_id, title, slug) VALUES ('a1000000-0000-0000-0000-000000000001', 'Dup', 'new');
    RAISE EXCEPTION 'FAIL duplicate slug accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    UPDATE public.store_projects SET is_visible = true WHERE slug = 'new';
    RAISE EXCEPTION 'FAIL visible without photos accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE public.store_projects SET gallery = (SELECT jsonb_agg(i) FROM generate_series(1,9) i) WHERE slug = 'new';
    RAISE EXCEPTION 'FAIL 9 gallery photos accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE public.store_projects SET slug = 'Bad Slug' WHERE slug = 'new';
    RAISE EXCEPTION 'FAIL bad slug accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  RAISE NOTICE 'PASS owner can manage; slug, photo and gallery rules hold';
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
UPDATE public.stores SET public_status = 'paused_full' WHERE id = 'a1000000-0000-0000-0000-000000000001';
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
DO $$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM public.store_projects;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL paused store projects are public'; END IF;
  SELECT count(*) INTO n FROM public.store_contact_settings;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL paused store contact settings are public'; END IF;
  RAISE NOTICE 'PASS offline stores expose nothing';
END $$;
RESET ROLE;
ROLLBACK;
