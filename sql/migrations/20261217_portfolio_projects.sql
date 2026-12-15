-- Portfolio projects ("Project items") and the optional "what do you need" contact form question.
--  * store_projects: a store's portfolio projects. Owners (and platform admins) manage their own
--    rows; the public reads only visible projects of publicly accessible stores.
--  * store_contact_settings: the owner's question and choices for the website contact form.
--  * contact_messages.need_option: the choice a visitor picked (written by the service role only).
-- Additive only and safe to re-run. Apply to live only after founder approval.
BEGIN;

CREATE TABLE IF NOT EXISTS public.store_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  slug text NOT NULL CHECK (char_length(slug) <= 80 AND slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category text NOT NULL DEFAULT '' CHECK (char_length(category) <= 60),
  subtitle text NOT NULL DEFAULT '' CHECK (char_length(subtitle) <= 200),
  cover_url text NOT NULL DEFAULT '' CHECK (char_length(cover_url) <= 1000),
  body_html text NOT NULL DEFAULT '' CHECK (octet_length(body_html) <= 110000),
  gallery jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (CASE WHEN jsonb_typeof(gallery) = 'array' THEN jsonb_array_length(gallery) <= 8 ELSE false END),
  sort_order integer NOT NULL DEFAULT 0,
  is_visible boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_projects_store_slug_key UNIQUE (store_id, slug),
  -- A project on show needs its cover and at least one gallery photo.
  CONSTRAINT store_projects_visible_has_photos CHECK (
    NOT is_visible OR (cover_url <> '' AND CASE WHEN jsonb_typeof(gallery) = 'array' THEN jsonb_array_length(gallery) >= 1 ELSE false END)
  )
);

CREATE INDEX IF NOT EXISTS idx_store_projects_order ON public.store_projects (store_id, sort_order, created_at);

DROP TRIGGER IF EXISTS store_projects_updated_at ON public.store_projects;
CREATE TRIGGER store_projects_updated_at BEFORE UPDATE ON public.store_projects
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.store_projects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS store_projects_owner_all ON public.store_projects;
CREATE POLICY store_projects_owner_all ON public.store_projects FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_projects.store_id AND s.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_projects.store_id AND s.owner_id = auth.uid()));

DROP POLICY IF EXISTS store_projects_admin_all ON public.store_projects;
CREATE POLICY store_projects_admin_all ON public.store_projects FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS store_projects_public_read ON public.store_projects;
CREATE POLICY store_projects_public_read ON public.store_projects FOR SELECT TO anon, authenticated
  USING (is_visible AND public.is_store_publicly_accessible(store_id));

REVOKE ALL ON public.store_projects FROM anon, authenticated;
GRANT SELECT ON public.store_projects TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.store_projects TO authenticated;
GRANT ALL ON public.store_projects TO service_role;

CREATE TABLE IF NOT EXISTS public.store_contact_settings (
  store_id uuid PRIMARY KEY REFERENCES public.stores(id) ON DELETE CASCADE,
  need_label text NOT NULL DEFAULT '' CHECK (char_length(need_label) <= 80),
  need_options text[] NOT NULL DEFAULT '{}' CHECK (cardinality(need_options) <= 12),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.store_contact_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS store_contact_settings_owner_all ON public.store_contact_settings;
CREATE POLICY store_contact_settings_owner_all ON public.store_contact_settings FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_contact_settings.store_id AND s.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_contact_settings.store_id AND s.owner_id = auth.uid()));

DROP POLICY IF EXISTS store_contact_settings_admin_all ON public.store_contact_settings;
CREATE POLICY store_contact_settings_admin_all ON public.store_contact_settings FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS store_contact_settings_public_read ON public.store_contact_settings;
CREATE POLICY store_contact_settings_public_read ON public.store_contact_settings FOR SELECT TO anon, authenticated
  USING (public.is_store_publicly_accessible(store_id));

REVOKE ALL ON public.store_contact_settings FROM anon, authenticated;
GRANT SELECT ON public.store_contact_settings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.store_contact_settings TO authenticated;
GRANT ALL ON public.store_contact_settings TO service_role;

ALTER TABLE public.contact_messages ADD COLUMN IF NOT EXISTS need_option text;
ALTER TABLE public.contact_messages DROP CONSTRAINT IF EXISTS contact_messages_need_option_length;
ALTER TABLE public.contact_messages
  ADD CONSTRAINT contact_messages_need_option_length CHECK (need_option IS NULL OR char_length(need_option) <= 80);

COMMIT;
