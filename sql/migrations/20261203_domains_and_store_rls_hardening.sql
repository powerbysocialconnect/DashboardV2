-- B1: Custom Domains & Store RLS Hardening
-- Fixes A1 (protected store columns), A2 (drop overly-broad public read + scope anon SELECT + add public_stores view),
-- A3 (store_domains columns, constraints, indexes, RLS policies, grants),
-- and B1.4 (resolve_store_host SECURITY DEFINER RPC).

-- ============================================================================
-- 1. STORES: Drop loose owner update policies & add protected-columns trigger
-- ============================================================================

DROP POLICY IF EXISTS "Store owners can update their own store" ON public.stores;
DROP POLICY IF EXISTS "stores_merchant_update_own" ON public.stores;
DROP POLICY IF EXISTS "Owners can update safe store fields" ON public.stores;
DROP POLICY IF EXISTS "Public can read stores" ON public.stores;

DROP POLICY IF EXISTS "Owners can update own active stores" ON public.stores;
CREATE POLICY "Owners can update own active stores"
  ON public.stores
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = owner_id AND public_status <> 'trashed')
  WITH CHECK (auth.uid() = owner_id AND public_status <> 'trashed');

CREATE OR REPLACE FUNCTION public.protect_stores_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean := false;
BEGIN
  -- Allow service_role requests and direct SQL-editor/migration sessions (where JWT role is NULL)
  IF auth.role() = 'service_role'
     OR (auth.role() IS NULL AND auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin')) THEN
    RETURN NEW;
  END IF;

  -- Allow platform admins
  IF auth.uid() IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_admin = true
    ) INTO v_is_admin;

    IF v_is_admin THEN
      RETURN NEW;
    END IF;
  END IF;

  -- Reject changes to any protected column by non-admin / owner sessions
  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'Cannot modify protected store column: owner_id';
  END IF;
  IF NEW.subdomain IS DISTINCT FROM OLD.subdomain THEN
    RAISE EXCEPTION 'Cannot modify protected store column: subdomain';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Cannot modify protected store column: status';
  END IF;
  IF NEW.is_disabled IS DISTINCT FROM OLD.is_disabled THEN
    RAISE EXCEPTION 'Cannot modify protected store column: is_disabled';
  END IF;
  IF NEW.public_status IS DISTINCT FROM OLD.public_status THEN
    RAISE EXCEPTION 'Cannot modify protected store column: public_status';
  END IF;
  IF NEW.billing_status IS DISTINCT FROM OLD.billing_status THEN
    RAISE EXCEPTION 'Cannot modify protected store column: billing_status';
  END IF;
  IF NEW.grace_ends_at IS DISTINCT FROM OLD.grace_ends_at THEN
    RAISE EXCEPTION 'Cannot modify protected store column: grace_ends_at';
  END IF;
  IF NEW.current_plan_name IS DISTINCT FROM OLD.current_plan_name THEN
    RAISE EXCEPTION 'Cannot modify protected store column: current_plan_name';
  END IF;
  IF NEW.trial_ends_at IS DISTINCT FROM OLD.trial_ends_at THEN
    RAISE EXCEPTION 'Cannot modify protected store column: trial_ends_at';
  END IF;
  IF NEW.stripe_account_id IS DISTINCT FROM OLD.stripe_account_id THEN
    RAISE EXCEPTION 'Cannot modify protected store column: stripe_account_id';
  END IF;
  IF NEW.stripe_connected IS DISTINCT FROM OLD.stripe_connected THEN
    RAISE EXCEPTION 'Cannot modify protected store column: stripe_connected';
  END IF;
  IF NEW.stripe_profile_billing_disabled IS DISTINCT FROM OLD.stripe_profile_billing_disabled THEN
    RAISE EXCEPTION 'Cannot modify protected store column: stripe_profile_billing_disabled';
  END IF;
  IF NEW.custom_domain IS DISTINCT FROM OLD.custom_domain THEN
    RAISE EXCEPTION 'Cannot modify protected store column: custom_domain';
  END IF;
  IF NEW.domain_verified IS DISTINCT FROM OLD.domain_verified THEN
    RAISE EXCEPTION 'Cannot modify protected store column: domain_verified';
  END IF;
  IF NEW.custom_storefront_url IS DISTINCT FROM OLD.custom_storefront_url THEN
    RAISE EXCEPTION 'Cannot modify protected store column: custom_storefront_url';
  END IF;
  IF NEW.pause_reason IS DISTINCT FROM OLD.pause_reason THEN
    RAISE EXCEPTION 'Cannot modify protected store column: pause_reason';
  END IF;
  IF NEW.pause_note_private IS DISTINCT FROM OLD.pause_note_private THEN
    RAISE EXCEPTION 'Cannot modify protected store column: pause_note_private';
  END IF;
  IF NEW.public_notice_copy IS DISTINCT FROM OLD.public_notice_copy THEN
    RAISE EXCEPTION 'Cannot modify protected store column: public_notice_copy';
  END IF;
  IF NEW.paused_at IS DISTINCT FROM OLD.paused_at THEN
    RAISE EXCEPTION 'Cannot modify protected store column: paused_at';
  END IF;
  IF NEW.paused_by IS DISTINCT FROM OLD.paused_by THEN
    RAISE EXCEPTION 'Cannot modify protected store column: paused_by';
  END IF;
  IF NEW.scheduled_resume_at IS DISTINCT FROM OLD.scheduled_resume_at THEN
    RAISE EXCEPTION 'Cannot modify protected store column: scheduled_resume_at';
  END IF;
  IF NEW.trashed_at IS DISTINCT FROM OLD.trashed_at THEN
    RAISE EXCEPTION 'Cannot modify protected store column: trashed_at';
  END IF;
  IF NEW.trashed_by IS DISTINCT FROM OLD.trashed_by THEN
    RAISE EXCEPTION 'Cannot modify protected store column: trashed_by';
  END IF;
  IF NEW.purge_after IS DISTINCT FROM OLD.purge_after THEN
    RAISE EXCEPTION 'Cannot modify protected store column: purge_after';
  END IF;
  IF NEW.deleted_snapshot IS DISTINCT FROM OLD.deleted_snapshot THEN
    RAISE EXCEPTION 'Cannot modify protected store column: deleted_snapshot';
  END IF;
  IF NEW.launched_at IS DISTINCT FROM OLD.launched_at THEN
    RAISE EXCEPTION 'Cannot modify protected store column: launched_at';
  END IF;
  IF NEW.published_at IS DISTINCT FROM OLD.published_at THEN
    RAISE EXCEPTION 'Cannot modify protected store column: published_at';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_stores_protect_columns ON public.stores;
CREATE TRIGGER trg_stores_protect_columns
  BEFORE UPDATE ON public.stores
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_stores_columns();

-- Restrict anon on public.stores to safe public columns only (no write grants)
REVOKE ALL ON public.stores FROM anon;
GRANT SELECT (
  id,
  name,
  subdomain,
  description,
  logo_url,
  currency,
  branding,
  social_links,
  footer_headline,
  footer_description,
  status,
  public_status,
  public_notice_copy,
  is_disabled,
  custom_storefront_url,
  stripe_connected
) ON public.stores TO anon;

-- Public-columns view for storefront reads
CREATE OR REPLACE VIEW public.public_stores AS
SELECT
  id,
  name,
  subdomain,
  description,
  logo_url,
  currency,
  branding,
  social_links,
  footer_headline,
  footer_description,
  status,
  public_status,
  public_notice_copy,
  is_disabled,
  custom_storefront_url,
  stripe_connected
FROM public.stores
WHERE is_disabled = false
  AND public_status IN ('active', 'paused_checkout');

GRANT SELECT ON public.public_stores TO anon, authenticated;

-- ============================================================================
-- 2. STORE_DOMAINS: Columns, constraints, indexes, RLS policies, and grants
-- ============================================================================

ALTER TABLE public.store_domains
  ADD COLUMN IF NOT EXISTS requested_via text NOT NULL DEFAULT 'self',
  ADD COLUMN IF NOT EXISTS vercel_verification jsonb,
  ADD COLUMN IF NOT EXISTS dns_records jsonb,
  ADD COLUMN IF NOT EXISTS last_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_error text,
  ADD COLUMN IF NOT EXISTS redirect_target text;

UPDATE public.store_domains
SET domain = lower(domain)
WHERE domain <> lower(domain);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.store_domains'::regclass
      AND conname = 'chk_store_domains_requested_via'
  ) THEN
    ALTER TABLE public.store_domains
      ADD CONSTRAINT chk_store_domains_requested_via
      CHECK (requested_via IN ('self', 'concierge', 'admin'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.store_domains'::regclass
      AND conname = 'chk_store_domains_domain_lowercase'
  ) THEN
    ALTER TABLE public.store_domains
      ADD CONSTRAINT chk_store_domains_domain_lowercase
      CHECK (domain = lower(domain));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.store_domains'::regclass
      AND conname = 'chk_store_domains_verification_status'
  ) THEN
    ALTER TABLE public.store_domains
      ADD CONSTRAINT chk_store_domains_verification_status
      CHECK (verification_status IN ('pending', 'verifying', 'verified', 'failed', 'removed'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.store_domains'::regclass
      AND conname = 'chk_store_domains_ssl_status'
  ) THEN
    ALTER TABLE public.store_domains
      ADD CONSTRAINT chk_store_domains_ssl_status
      CHECK (ssl_status IN ('pending', 'active', 'failed'));
  END IF;
END
$$;

ALTER TABLE public.store_domains
  DROP CONSTRAINT IF EXISTS store_domains_domain_key;

DROP INDEX IF EXISTS public.idx_store_domains_domain;

CREATE UNIQUE INDEX IF NOT EXISTS idx_store_domains_lower_domain
  ON public.store_domains (lower(domain));

CREATE UNIQUE INDEX IF NOT EXISTS idx_store_domains_one_primary_per_store
  ON public.store_domains (store_id)
  WHERE is_primary = true;

ALTER TABLE public.store_domains ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read verified store domains" ON public.store_domains;
CREATE POLICY "Public can read verified store domains"
  ON public.store_domains
  FOR SELECT
  TO anon, authenticated
  USING (verification_status = 'verified');

DROP POLICY IF EXISTS "Owners can view own store domains" ON public.store_domains;
CREATE POLICY "Owners can view own store domains"
  ON public.store_domains
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = store_domains.store_id
        AND s.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Admins can manage store domains" ON public.store_domains;
CREATE POLICY "Admins can manage store domains"
  ON public.store_domains
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.is_admin = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.is_admin = true
    )
  );

REVOKE ALL ON public.store_domains FROM anon;
GRANT SELECT (id, store_id, domain, is_primary, verification_status, ssl_status, redirect_target) ON public.store_domains TO anon;

REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.store_domains FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.store_domains TO authenticated;

-- ============================================================================
-- 3. RPC: resolve_store_host(p_host text)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.resolve_store_host(p_host text)
RETURNS TABLE (
  store_id uuid,
  subdomain text,
  public_status text,
  primary_domain text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_host text;
  v_sub text;
BEGIN
  v_host := lower(trim(trailing '.' from split_part(coalesce(p_host, ''), ':', 1)));
  IF v_host = '' THEN
    RETURN;
  END IF;

  -- 1. Verified custom domain match
  RETURN QUERY
  SELECT
    s.id AS store_id,
    s.subdomain,
    s.public_status,
    COALESCE(
      (
        SELECT pd.domain
        FROM public.store_domains pd
        WHERE pd.store_id = s.id
          AND pd.is_primary = true
          AND pd.verification_status = 'verified'
        LIMIT 1
      ),
      NULL
    ) AS primary_domain
  FROM public.store_domains sd
  JOIN public.stores s ON s.id = sd.store_id
  WHERE lower(sd.domain) = v_host
    AND sd.verification_status = 'verified'
    AND s.is_disabled = false
    AND s.public_status IN ('active', 'paused_checkout')
  LIMIT 1;

  IF FOUND THEN
    RETURN;
  END IF;

  -- 2. Subdomain match (*.pixeocommerce.com, *.localhost, *.local)
  IF v_host LIKE '%.pixeocommerce.com' OR v_host LIKE '%.localhost' OR v_host LIKE '%.local' THEN
    v_sub := split_part(v_host, '.', 1);
    IF v_sub <> '' AND v_sub NOT IN ('www', 'admin', 'dashboard', 'api', 'app') THEN
      RETURN QUERY
      SELECT
        s.id AS store_id,
        s.subdomain,
        s.public_status,
        (
          SELECT pd.domain
          FROM public.store_domains pd
          WHERE pd.store_id = s.id
            AND pd.is_primary = true
            AND pd.verification_status = 'verified'
          LIMIT 1
        ) AS primary_domain
      FROM public.stores s
      WHERE s.subdomain = v_sub
        AND s.is_disabled = false
        AND s.public_status IN ('active', 'paused_checkout')
      LIMIT 1;
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_store_host(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_store_host(text) TO anon, authenticated, service_role;
