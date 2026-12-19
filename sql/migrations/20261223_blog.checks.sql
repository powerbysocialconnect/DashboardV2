-- RLS and constraint checks for 20261223_blog.sql. Everything is ROLLED BACK.
BEGIN;
INSERT INTO auth.users (id, email) VALUES
  ('a0000000-0000-0000-0000-0000000000b1', 'blog-a@example.test'),
  ('b0000000-0000-0000-0000-0000000000b2', 'blog-b@example.test');
INSERT INTO public.profiles (id, email, full_name) VALUES
  ('a0000000-0000-0000-0000-0000000000b1', 'blog-a@example.test', 'Owner'),
  ('b0000000-0000-0000-0000-0000000000b2', 'blog-b@example.test', 'Owner')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.stores (id, owner_id, name, subdomain, public_status, access_mode) VALUES
  ('a1000000-0000-0000-0000-0000000000b1', 'a0000000-0000-0000-0000-0000000000b1', 'A', 'blog-a', 'active', 'public'),
  ('b1000000-0000-0000-0000-0000000000b2', 'b0000000-0000-0000-0000-0000000000b2', 'B', 'blog-b', 'active', 'public');
UPDATE public.stores SET access_mode = 'public' WHERE subdomain IN ('blog-a', 'blog-b');
INSERT INTO public.blog_categories (id, store_id, name, slug) VALUES
  ('c1000000-0000-0000-0000-0000000000b1', 'a1000000-0000-0000-0000-0000000000b1', 'News', 'news'),
  ('c2000000-0000-0000-0000-0000000000b2', 'b1000000-0000-0000-0000-0000000000b2', 'Other', 'other');
INSERT INTO public.blog_posts (store_id, title, slug, status, published_at) VALUES
  ('a1000000-0000-0000-0000-0000000000b1', 'Published', 'published', 'published', now() - interval '1 day'),
  ('a1000000-0000-0000-0000-0000000000b1', 'Draft', 'draft', 'draft', NULL),
  ('a1000000-0000-0000-0000-0000000000b1', 'Scheduled later', 'later', 'scheduled', now() + interval '1 day'),
  ('a1000000-0000-0000-0000-0000000000b1', 'Scheduled and due', 'due', 'scheduled', now() - interval '1 minute'),
  ('b1000000-0000-0000-0000-0000000000b2', 'B draft', 'b-draft', 'draft', NULL);

-- Constraints (as the table owner)
DO $$ BEGIN
  BEGIN
    INSERT INTO public.blog_posts (store_id, title, slug, status) VALUES ('a1000000-0000-0000-0000-0000000000b1', 'x', 'x', 'published');
    RAISE EXCEPTION 'FAIL a published post without a date was accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.blog_posts (store_id, title, slug) VALUES ('a1000000-0000-0000-0000-0000000000b1', 'x', 'Bad Slug');
    RAISE EXCEPTION 'FAIL a bad slug was accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.blog_posts (store_id, title, slug) VALUES ('a1000000-0000-0000-0000-0000000000b1', 'x', 'published');
    RAISE EXCEPTION 'FAIL a duplicate slug was accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.blog_posts (store_id, title, slug, category_id)
      VALUES ('a1000000-0000-0000-0000-0000000000b1', 'x', 'cat-x', 'c2000000-0000-0000-0000-0000000000b2');
    RAISE EXCEPTION 'FAIL a category of another store was accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  RAISE NOTICE 'PASS constraints';
END $$;

-- Deleting a category keeps its posts
DO $$ DECLARE n int; BEGIN
  INSERT INTO public.blog_posts (store_id, title, slug, category_id)
    VALUES ('a1000000-0000-0000-0000-0000000000b1', 'In news', 'in-news', 'c1000000-0000-0000-0000-0000000000b1');
  DELETE FROM public.blog_categories WHERE id = 'c1000000-0000-0000-0000-0000000000b1';
  SELECT count(*) INTO n FROM public.blog_posts WHERE slug = 'in-news' AND category_id IS NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL deleting a category did not keep its post'; END IF;
  RAISE NOTICE 'PASS category delete keeps posts';
END $$;

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
DO $$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM public.blog_posts;
  IF n <> 2 THEN RAISE EXCEPTION 'FAIL anon sees % posts (expected published and due)', n; END IF;
  SELECT count(*) INTO n FROM public.blog_posts WHERE slug IN ('draft', 'later', 'b-draft');
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL anon sees a draft or a future post'; END IF;
  BEGIN
    INSERT INTO public.blog_posts (store_id, title, slug) VALUES ('a1000000-0000-0000-0000-0000000000b1', 'x', 'anon-x');
    RAISE EXCEPTION 'FAIL anon inserted a post';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE NOTICE 'PASS visitors see published posts only and write nothing';
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
DO $$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM public.blog_posts WHERE store_id = 'a1000000-0000-0000-0000-0000000000b1';
  IF n <> 2 THEN RAISE EXCEPTION 'FAIL another owner sees % of store A posts (only the public ones)', n; END IF;
  UPDATE public.blog_posts SET title = 'taken' WHERE store_id = 'a1000000-0000-0000-0000-0000000000b1';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL another owner updated store A posts'; END IF;
  DELETE FROM public.blog_posts WHERE store_id = 'a1000000-0000-0000-0000-0000000000b1';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL another owner deleted store A posts'; END IF;
  BEGIN
    INSERT INTO public.blog_posts (store_id, title, slug) VALUES ('a1000000-0000-0000-0000-0000000000b1', 'x', 'intruder');
    RAISE EXCEPTION 'FAIL another owner inserted into store A';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.blog_categories (store_id, name, slug) VALUES ('a1000000-0000-0000-0000-0000000000b1', 'x', 'intruder');
    RAISE EXCEPTION 'FAIL another owner inserted a category into store A';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  SELECT count(*) INTO n FROM public.blog_posts WHERE store_id = 'b1000000-0000-0000-0000-0000000000b2';
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL owner cannot see own draft'; END IF;
  RAISE NOTICE 'PASS owners manage only their own posts';
END $$;

RESET ROLE;
SELECT 'ALL BLOG CHECKS PASSED' AS result;
ROLLBACK;
