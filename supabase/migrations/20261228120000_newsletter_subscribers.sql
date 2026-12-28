-- PixeoCommerce Newsletter Subscribers
-- Stores visitor newsletter sign-ups per store/website/stall with UK-compliant consent metadata,
-- strict RLS (no public or cross-owner reads), and atomic concurrency-safe plan limit enforcement.
--
-- Rollback: see 20261228120000_newsletter_subscribers.rollback.sql

CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  email text NOT NULL,
  consent_text text NOT NULL DEFAULT '',
  consented_at timestamptz NOT NULL DEFAULT now(),
  source_page text NOT NULL DEFAULT '/',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT newsletter_subscribers_email_normalized CHECK (
    email = lower(trim(email))
    AND length(email) >= 3
    AND length(email) <= 254
  ),
  CONSTRAINT newsletter_subscribers_store_email_key UNIQUE (store_id, email)
);

CREATE INDEX IF NOT EXISTS newsletter_subscribers_store_created_idx
  ON public.newsletter_subscribers (store_id, created_at DESC);

ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role manages newsletter subscribers" ON public.newsletter_subscribers;
CREATE POLICY "Service role manages newsletter subscribers"
  ON public.newsletter_subscribers
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Store owners can read own newsletter subscribers" ON public.newsletter_subscribers;
CREATE POLICY "Store owners can read own newsletter subscribers"
  ON public.newsletter_subscribers
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = newsletter_subscribers.store_id
        AND s.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Store owners can delete own newsletter subscribers" ON public.newsletter_subscribers;
CREATE POLICY "Store owners can delete own newsletter subscribers"
  ON public.newsletter_subscribers
  FOR DELETE
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = newsletter_subscribers.store_id
        AND s.owner_id = auth.uid()
    )
  );

-- Mirrors lib/newsletter/limits.ts SUBSCRIBER_LIMITS, including the display-name aliases that lib/billing/resolveStorePlan.ts
-- accepts but the shared normalize_entitlement_plan() does not (premium-website, pro-website, website-and-blog, ...). NULL means unlimited; an unrecognized or empty plan gets the smallest limit (100) so the box always works.
CREATE OR REPLACE FUNCTION public.newsletter_subscriber_limit(p_plan_slug text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_plan_slug
    WHEN 'launch-store' THEN 100
    WHEN 'starter-site' THEN 100
    WHEN 'stall-basic' THEN 100
    WHEN 'starter-store' THEN 500
    WHEN 'basic-site' THEN 500
    WHEN 'stall-plus' THEN 500
    WHEN 'growth-store' THEN 2000
    WHEN 'growth-site' THEN 2000
    WHEN 'stall-pro' THEN 2000
    WHEN 'maintain-store' THEN 2000
    WHEN 'maintain-site' THEN 2000
    WHEN 'premium-store' THEN 10000
    WHEN 'premium-site' THEN 10000
    WHEN 'premium-website' THEN 10000
    WHEN 'pro-store' THEN NULL
    WHEN 'pro-site' THEN NULL
    WHEN 'pro-website' THEN NULL
    WHEN 'website-and-blog' THEN NULL
    WHEN 'website-and-store-and-blog' THEN NULL
    WHEN 'website-blog' THEN NULL
    WHEN 'website-store-blog' THEN NULL
    WHEN 'website-bookings-blog' THEN NULL
    WHEN 'custom-store' THEN NULL
    WHEN 'custom-site' THEN NULL
    ELSE 100
  END;
$$;

-- Resolves the dynamic subscriber limit and current count from the store's active plan
-- (checking active admin plan override first, matching get_store_entitlements).
CREATE OR REPLACE FUNCTION public.get_store_newsletter_entitlements(p_store_id uuid)
RETURNS TABLE(
  store_id uuid,
  plan_slug text,
  max_subscribers integer,
  current_subscribers integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_owner uuid;
  v_plan_raw text;
  v_slug text;
  v_max integer;
  v_count integer;
BEGIN
  SELECT s.owner_id, s.current_plan_name
  INTO v_owner, v_plan_raw
  FROM public.stores s
  WHERE s.id = p_store_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store not found: %', p_store_id;
  END IF;

  SELECT public.normalize_entitlement_plan(o.plan_slug)
  INTO v_slug
  FROM public.get_active_admin_plan_override(v_owner) o;

  IF v_slug IS NULL THEN
    v_slug := public.normalize_entitlement_plan(v_plan_raw);
  END IF;

  -- New site, trial or unresolved plan: smallest limit, never closed.
  v_max := public.newsletter_subscriber_limit(coalesce(v_slug, ''));

  SELECT COUNT(*)::integer
  INTO v_count
  FROM public.newsletter_subscribers ns
  WHERE ns.store_id = p_store_id;

  RETURN QUERY SELECT p_store_id, v_slug, v_max, v_count;
END;
$function$;

-- Atomically records a newsletter sign-up while locking the store row so concurrent sign-ups
-- cannot exceed the plan limit. Duplicates return status = 'duplicate' without failing.
CREATE OR REPLACE FUNCTION public.subscribe_newsletter_visitor(
  p_store_id uuid,
  p_email text,
  p_consent_text text DEFAULT '',
  p_source_page text DEFAULT '/'
)
RETURNS TABLE(
  status text,
  current_subscribers integer,
  max_subscribers integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_email text;
  v_consent text;
  v_source text;
  v_ent RECORD;
BEGIN
  v_email := lower(trim(coalesce(p_email, '')));
  IF length(v_email) < 3 OR length(v_email) > 254 THEN
    RAISE EXCEPTION 'INVALID_EMAIL';
  END IF;

  v_consent := left(trim(coalesce(p_consent_text, '')), 500);
  v_source := left(trim(coalesce(p_source_page, '')), 300);
  IF v_source = '' THEN
    v_source := '/';
  END IF;

  -- Serialize concurrent sign-ups for the same store so two simultaneous requests
  -- at (limit - 1) cannot both pass the cap check.
  PERFORM 1 FROM public.stores s WHERE s.id = p_store_id FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'STORE_NOT_FOUND';
  END IF;

  SELECT * INTO v_ent FROM public.get_store_newsletter_entitlements(p_store_id);

  -- Full is checked BEFORE duplicate on purpose: on a full list an address that is already
  -- on it and a new one get the same answer, so nobody can use the box to test whether an
  -- address is subscribed.
  IF v_ent.max_subscribers IS NOT NULL AND v_ent.current_subscribers >= v_ent.max_subscribers THEN
    RETURN QUERY SELECT 'full'::text, v_ent.current_subscribers, v_ent.max_subscribers;
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.newsletter_subscribers ns
    WHERE ns.store_id = p_store_id
      AND ns.email = v_email
  ) THEN
    RETURN QUERY SELECT 'duplicate'::text, v_ent.current_subscribers, v_ent.max_subscribers;
    RETURN;
  END IF;

  INSERT INTO public.newsletter_subscribers (
    store_id,
    email,
    consent_text,
    consented_at,
    source_page
  )
  VALUES (
    p_store_id,
    v_email,
    v_consent,
    now(),
    v_source
  )
  ON CONFLICT (store_id, email) DO NOTHING;

  RETURN QUERY SELECT
    'subscribed'::text,
    (v_ent.current_subscribers + 1)::integer,
    v_ent.max_subscribers;
END;
$function$;

-- Table rights: the server (service_role) does all visitor writes and the owner screens use the
-- admin client. Default privileges would otherwise hand anon and authenticated every right, so
-- take them back. authenticated keeps only SELECT and DELETE, which the owner policies above
-- scope to the signed-in owner's own sites (defence in depth); anon gets nothing.
REVOKE ALL ON TABLE public.newsletter_subscribers FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.newsletter_subscribers TO authenticated;
GRANT ALL ON TABLE public.newsletter_subscribers TO service_role;

-- The functions are SECURITY DEFINER and only ever called by the server with the admin client.
-- Default privileges on this project grant functions to anon and authenticated directly, so revoke
-- those explicitly (same pattern as protect_stores_stall_columns).
REVOKE ALL ON FUNCTION public.newsletter_subscriber_limit(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.newsletter_subscriber_limit(text) TO service_role;

REVOKE ALL ON FUNCTION public.get_store_newsletter_entitlements(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_store_newsletter_entitlements(uuid) TO service_role;

REVOKE ALL ON FUNCTION public.subscribe_newsletter_visitor(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.subscribe_newsletter_visitor(uuid, text, text, text) TO service_role;
