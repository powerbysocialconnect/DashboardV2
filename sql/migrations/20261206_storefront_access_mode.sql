-- WS3: Storefront Password Mode, Secrets Isolation, Gate RPCs, & Unlock Rate Limiting
-- Idempotent migration draft. DO NOT apply to live project (lsfyeemzwegsakcosmxa) without founder approval.

-- 1. Non-secret access columns on public.stores (never store password hashes on public.stores)
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS access_mode text NOT NULL DEFAULT 'public',
  ADD COLUMN IF NOT EXISTS storefront_password_version integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS storefront_password_set_at timestamptz,
  ADD COLUMN IF NOT EXISTS storefront_page jsonb NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'stores_access_mode_check'
      AND conrelid = 'public.stores'::regclass
  ) THEN
    ALTER TABLE public.stores
      ADD CONSTRAINT stores_access_mode_check
      CHECK (access_mode IN ('public', 'password'));
  END IF;
END $$;

-- 2. Dedicated secrets table (RLS enabled, no policies, service_role only)
CREATE TABLE IF NOT EXISTS public.store_access_secrets (
  store_id uuid PRIMARY KEY REFERENCES public.stores(id) ON DELETE CASCADE,
  password_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.store_access_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.store_access_secrets FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.store_access_secrets TO service_role;

-- 3. Rate limit & audit log table for unlock attempts (service role only; no public RLS policies)
CREATE TABLE IF NOT EXISTS public.storefront_unlock_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  ip_hash text NOT NULL,
  success boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS storefront_unlock_attempts_store_ip_created_idx
  ON public.storefront_unlock_attempts (store_id, ip_hash, created_at DESC);

ALTER TABLE public.storefront_unlock_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.storefront_unlock_attempts FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.storefront_unlock_attempts TO service_role;

-- 4. Update store_effective_state (order: trashed > suspended_unpaid > disabled > paused_full > password_locked > paused_checkout > active)
-- Create 4-arg version without default first so existing 3-arg dependents can be updated cleanly before dropping 3-arg overload.
CREATE OR REPLACE FUNCTION public.store_effective_state(
  p_public_status text,
  p_billing_status text,
  p_is_disabled boolean,
  p_access_mode text
)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_public_status = 'trashed' THEN 'trashed'
    WHEN p_billing_status = 'suspended' THEN 'suspended_unpaid'
    WHEN p_is_disabled = true THEN 'disabled'
    WHEN p_public_status = 'paused_full' THEN 'paused_full'
    WHEN p_access_mode = 'password' THEN 'password_locked'
    WHEN p_public_status = 'paused_checkout' THEN 'paused_checkout'
    ELSE 'active'
  END;
$$;

-- 5. Update is_store_publicly_accessible so password-locked stores return false
CREATE OR REPLACE FUNCTION public.is_store_publicly_accessible(p_store_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.stores s
    WHERE s.id = p_store_id
      AND public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) IN ('active', 'paused_checkout')
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_store_publicly_accessible(uuid) TO anon, authenticated, service_role;

-- 6. Update resolve_store_host so password-locked stores are not returned as publicly accessible
CREATE OR REPLACE FUNCTION public.resolve_store_host(p_host text)
RETURNS TABLE(store_id uuid, subdomain text, public_status text, primary_domain text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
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
    AND public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) IN ('active', 'paused_checkout')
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
        AND public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) IN ('active', 'paused_checkout')
      LIMIT 1;
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_store_host(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_store_host(text) TO anon, authenticated, service_role;

-- 7. Drop, recreate, and re-grant resolve_store_gate to return password_locked, storefront_password_version, and storefront_page
DROP FUNCTION IF EXISTS public.resolve_store_gate(text);

CREATE FUNCTION public.resolve_store_gate(p_host text)
RETURNS TABLE(
  store_id uuid,
  subdomain text,
  effective_state text,
  public_notice_copy text,
  name text,
  logo_url text,
  primary_domain text,
  storefront_password_version integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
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
    public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) AS effective_state,
    CASE
      WHEN public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) IN ('paused_full', 'paused_checkout') THEN s.public_notice_copy
      ELSE NULL
    END AS public_notice_copy,
    s.name,
    s.logo_url,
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
    ) AS primary_domain,
    s.storefront_password_version
  FROM public.store_domains sd
  JOIN public.stores s ON s.id = sd.store_id
  WHERE lower(sd.domain) = v_host
    AND sd.verification_status = 'verified'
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
        public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) AS effective_state,
        CASE
          WHEN public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) IN ('paused_full', 'paused_checkout') THEN s.public_notice_copy
          ELSE NULL
        END AS public_notice_copy,
        s.name,
        s.logo_url,
        (
          SELECT pd.domain
          FROM public.store_domains pd
          WHERE pd.store_id = s.id
            AND pd.is_primary = true
            AND pd.verification_status = 'verified'
          LIMIT 1
        ) AS primary_domain,
        s.storefront_password_version
      FROM public.stores s
      WHERE s.subdomain = v_sub
      LIMIT 1;
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_store_gate(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_store_gate(text) TO anon, authenticated, service_role;

-- 8. Drop legacy 3-arg store_effective_state and add DEFAULT 'public' to the 4-arg version
DROP FUNCTION IF EXISTS public.store_effective_state(text, text, boolean);

CREATE OR REPLACE FUNCTION public.store_effective_state(
  p_public_status text,
  p_billing_status text,
  p_is_disabled boolean,
  p_access_mode text DEFAULT 'public'
)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_public_status = 'trashed' THEN 'trashed'
    WHEN p_billing_status = 'suspended' THEN 'suspended_unpaid'
    WHEN p_is_disabled = true THEN 'disabled'
    WHEN p_public_status = 'paused_full' THEN 'paused_full'
    WHEN p_access_mode = 'password' THEN 'password_locked'
    WHEN p_public_status = 'paused_checkout' THEN 'paused_checkout'
    ELSE 'active'
  END;
$$;

REVOKE ALL ON FUNCTION public.store_effective_state(text, text, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.store_effective_state(text, text, boolean, text) TO anon, authenticated, service_role;
