-- PixeoCommerce blog: posts and categories. New tables only; no existing table is changed.
--  * blog_categories / blog_posts: owners (and platform admins, same as admin edit-store) manage
--    their own rows; the public reads only posts that are published and whose time has come,
--    of publicly accessible stores.
--  * "Scheduled" posts go public by themselves when published_at passes (no cron job needed):
--    the public policy accepts status published OR scheduled once published_at <= now().
--    The dashboard shows a scheduled post whose time has passed as Published.
-- Additive only and safe to re-run. Apply to live only after founder approval
-- (supabase-live-migration-safety).
--
-- Rollback: DROP TABLE public.blog_posts; DROP TABLE public.blog_categories;
--           DROP FUNCTION public.blog_post_category_same_store();
BEGIN;

CREATE TABLE IF NOT EXISTS public.blog_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  slug text NOT NULL CHECK (char_length(slug) <= 80 AND slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT blog_categories_store_slug_key UNIQUE (store_id, slug)
);

CREATE TABLE IF NOT EXISTS public.blog_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  slug text NOT NULL CHECK (char_length(slug) <= 80 AND slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  summary text NOT NULL DEFAULT '' CHECK (char_length(summary) <= 400),
  body_html text NOT NULL DEFAULT '' CHECK (octet_length(body_html) <= 110000),
  cover_url text NOT NULL DEFAULT '' CHECK (char_length(cover_url) <= 1000),
  cover_alt text NOT NULL DEFAULT '' CHECK (char_length(cover_alt) <= 160),
  category_id uuid REFERENCES public.blog_categories(id) ON DELETE SET NULL,
  tags text[] NOT NULL DEFAULT '{}'
    CHECK (cardinality(tags) <= 10 AND char_length(array_to_string(tags, ',')) <= 400),
  author_name text NOT NULL DEFAULT '' CHECK (char_length(author_name) <= 80),
  seo_title text NOT NULL DEFAULT '' CHECK (char_length(seo_title) <= 120),
  seo_description text NOT NULL DEFAULT '' CHECK (char_length(seo_description) <= 320),
  share_image_url text NOT NULL DEFAULT '' CHECK (char_length(share_image_url) <= 1000),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'published')),
  published_at timestamptz,
  -- Earlier web addresses of a published post; they redirect (301) to the current one.
  old_slugs text[] NOT NULL DEFAULT '{}' CHECK (cardinality(old_slugs) <= 20),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT blog_posts_store_slug_key UNIQUE (store_id, slug),
  CONSTRAINT blog_posts_live_has_date CHECK (status = 'draft' OR published_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_blog_posts_store_date ON public.blog_posts (store_id, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_blog_categories_store ON public.blog_categories (store_id, position);

DROP TRIGGER IF EXISTS blog_posts_updated_at ON public.blog_posts;
CREATE TRIGGER blog_posts_updated_at BEFORE UPDATE ON public.blog_posts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- A post may only use a category of its own store.
CREATE OR REPLACE FUNCTION public.blog_post_category_same_store() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.category_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.blog_categories c WHERE c.id = NEW.category_id AND c.store_id = NEW.store_id
  ) THEN
    RAISE EXCEPTION 'category belongs to another store' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS blog_posts_category_same_store ON public.blog_posts;
CREATE TRIGGER blog_posts_category_same_store BEFORE INSERT OR UPDATE OF category_id, store_id ON public.blog_posts
  FOR EACH ROW EXECUTE FUNCTION public.blog_post_category_same_store();

ALTER TABLE public.blog_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_posts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS blog_categories_owner_all ON public.blog_categories;
CREATE POLICY blog_categories_owner_all ON public.blog_categories FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stores s WHERE s.id = blog_categories.store_id AND s.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.stores s WHERE s.id = blog_categories.store_id AND s.owner_id = auth.uid()));
DROP POLICY IF EXISTS blog_categories_admin_all ON public.blog_categories;
CREATE POLICY blog_categories_admin_all ON public.blog_categories FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS blog_categories_public_read ON public.blog_categories;
CREATE POLICY blog_categories_public_read ON public.blog_categories FOR SELECT TO anon, authenticated
  USING (public.is_store_publicly_accessible(store_id));

DROP POLICY IF EXISTS blog_posts_owner_all ON public.blog_posts;
CREATE POLICY blog_posts_owner_all ON public.blog_posts FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stores s WHERE s.id = blog_posts.store_id AND s.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.stores s WHERE s.id = blog_posts.store_id AND s.owner_id = auth.uid()));
DROP POLICY IF EXISTS blog_posts_admin_all ON public.blog_posts;
CREATE POLICY blog_posts_admin_all ON public.blog_posts FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS blog_posts_public_read ON public.blog_posts;
CREATE POLICY blog_posts_public_read ON public.blog_posts FOR SELECT TO anon, authenticated
  USING (
    status IN ('published', 'scheduled')
    AND published_at IS NOT NULL AND published_at <= now()
    AND public.is_store_publicly_accessible(store_id)
  );

REVOKE ALL ON public.blog_categories, public.blog_posts FROM anon, authenticated;
GRANT SELECT ON public.blog_categories, public.blog_posts TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.blog_categories, public.blog_posts TO authenticated;
GRANT ALL ON public.blog_categories, public.blog_posts TO service_role;

COMMIT;
